#!/usr/bin/env python3
"""Deploie le frontend Wikiaction sur Cloudflare Pages, puis verifie le resultat.

Pourquoi ce script existe (et pas une ligne de shell avec $(cat token)) :
le systeme de securite Hermes redige les motifs `$(cat <fichier_secret>)` en ***,
ce qui casse silencieusement une commande shell contenant le token. En Python,
`open(...).read().strip()` fonctionne toujours.

Usage :
    python3 tools/wk-deploy.py staging     # deploy + verification
    python3 tools/wk-deploy.py prod
    python3 tools/wk-deploy.py staging --no-verify
"""
import json
import os
import re
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ACCOUNT = '467c2cb1fd6c9debee232698d0f8e434'
PROJECT = 'wikiaction'
URLS = {'staging': 'https://staging.wikiaction.pages.dev',
        'prod': 'https://wikiaction.org'}
TOKEN_PATHS=[os.path.expanduser('~/.hermes/secrets/cf_token.txt'),
               '/home/hermeswebui/.hermes/secrets/cf_token.txt',
               '/home/gaia/.hermes/secrets/cf_token.txt']


def nvm_dir():
    for p in (os.path.expanduser('~/.nvm'),
              '/home/gaia/.hermes/profiles/hermes-g/home/.nvm',
              '/home/hermeswebui/.nvm'):
        if os.path.isdir(os.path.join(p, 'versions')):
            return p
    return os.path.expanduser('~/.nvm')


def token():
    for p in TOKEN_PATHS:
        if os.path.exists(p):
            return open(p).read().strip()
    sys.exit('Token Cloudflare introuvable')


def invariants(folder):
    sys.path.insert(0, os.path.join(ROOT, 'tools'))
    from wk_invariants import check_folder, report
    ok, problemes = check_folder(os.path.join(ROOT, folder))
    return report(ok, problemes, folder)


def syntaxe_js(folder):
    """Le mono-fichier contient ~12 000 lignes de JS inline : une erreur de
    syntaxe casse tout le site et ne se voit pas dans un diff."""
    sys.path.insert(0, os.path.join(ROOT, 'tools'))
    from importlib import import_module
    mod = import_module('wk-check-inline-js')
    return mod.check(os.path.join(ROOT, folder, 'index.html'))


def curl(url, extra=None):
    cmd = ['curl', '-s', '-o', '/dev/null', '-w', '%{http_code}|%{content_type}|%{size_download}']
    cmd += ['--max-time', '30', '-L', url]
    return subprocess.run(cmd, capture_output=True, text=True).stdout.strip()


def curl_head(url, header):
    out = subprocess.run(['curl', '-sI', '--max-time', '30', '-L', url],
                         capture_output=True, text=True).stdout
    m = re.search(header + r':\s*([^\r\n]+)', out, re.I)
    return m.group(1).strip() if m else None


def verify(target, folder):
    """Verifie le deploiement, en tolerant la propagation (jusqu'a ~2 min).

    Pourquoi : la verification immediate apres `wrangler pages deploy` peut lire
    encore l'ancienne version (propagation CDN courte mais reelle, constatee sur
    wikiaction.org). Un echec immediat n'est donc pas un echec.
    """
    import time
    deadline = time.time() + 120
    attempt = 0
    while True:
        attempt += 1
        ok, checks = run_checks(target, folder)
        if ok or time.time() > deadline:
            break
        print('   (tentative %d : %d controle(s) pas encore a jour, nouvelle tentative...)' % (attempt, len([1 for _, v in checks if not v])))
        time.sleep(10)
    for c, v in checks:
        print('   %s %s' % ('OK  ' if v else 'ECHEC', c))
    return ok


def run_checks(target, folder):
    base = URLS[target]
    html = subprocess.run(['curl', '-s', '--max-time', '30', '-L', base + '/'],
                          capture_output=True, text=True).stdout
    checks = []
    checks.append(('robots.txt servi en texte', curl(base + '/robots.txt').split('|')[1].startswith('text/plain')))
    checks.append(('sitemap.xml servi en XML', 'xml' in curl(base + '/sitemap.xml').split('|')[1]))
    checks.append(('manifest.json servi en JSON', 'json' in curl(base + '/manifest.json').split('|')[1]))
    checks.append(('apple-touch-icon.png servi', curl(base + '/apple-touch-icon.png').split('|')[1].startswith('image/png')))
    checks.append(('URL inconnue servie par le fallback SPA (200, pas de regression)', curl(base + '/inexistant-xyz-hermes').split('|')[0] == '200'))
    checks.append(('noindex cote client sur routes inconnues', 'seoSetNoindex' in html))
    pid = re.search(r'/projets/([0-9a-f-]{36})', open(os.path.join(ROOT, folder, 'sitemap.xml')).read())
    if pid:
        checks.append(('page projet = 200 (indexable)', curl('%s/projets/%s' % (base, pid.group(1))).split('|')[0] == '200'))
        # Phase 4 : les meta de la fiche sont injectees par la fonction Pages.
        # On lit le HTML SERVI (sans JavaScript) : c'est ce que voit un robot.
        fiche = subprocess.run(['curl', '-s', '--max-time', '30', '-L',
                                '%s/fr/projets/%s' % (base, pid.group(1))],
                               capture_output=True, text=True).stdout
        titre = re.search(r'<title>([^<]*)</title>', fiche)
        checks.append(('meta de fiche projet : titre propre au projet',
                       bool(titre) and 'Plateforme' not in titre.group(1)))
        checks.append(('meta de fiche projet : canonical de la fiche',
                       ('/fr/projets/' + pid.group(1)) in fiche and 'rel="canonical"' in fiche))
        checks.append(('meta de fiche projet : hreflang dans le HTML servi',
                       fiche.count('hreflang="') >= 6))
        checks.append(('meta de fiche projet : description du projet',
                       'og:description' in fiche and 'actions collectives' not in fiche.split('og:description')[1][:200]))
    checks.append(('racine redirigee en 301 vers /fr/',
                   subprocess.run(['curl', '-s', '-o', '/dev/null', '-w', '%{http_code}', '--max-time', '20', base + '/'],
                                  capture_output=True, text=True).stdout.strip() == '301'))
    # Phase 4 (poids) : les dictionnaires des autres langues sont dehors, charges a la
    # demande. On verifie qu'ils sont SERVIS et qu'ils ne sont PLUS dans le HTML.
    urls = json.load(open(os.path.join(ROOT, 'src', 'parts', 'dict', '_urls.json'))) \
        if os.path.isfile(os.path.join(ROOT, 'src', 'parts', 'dict', '_urls.json')) else {}
    if not urls:
        import re as _re
        m = _re.search(r'"([a-z]{2})":"(/i18n/[^"]+)"', html)
        urls = {m.group(1): m.group(2)} if m else {}
    for lg, url in sorted(urls.items()):
        # ⛔ Un 200 ne prouve RIEN sur CF Pages : le repli SPA sert index.html
        # (text/html) pour TOUTE URL inconnue. Il faut le TYPE DE CONTENU — sinon un
        # dictionnaire absent passe pour servi. Pire : la regle d'en-tete de /i18n/*
        # s'applique aussi au repli, qui se retrouve mis en cache a la place du
        # dictionnaire (constate le 2026-09-24 : les langues retombaient en francais
        # alors que ce controle etait vert). On reessaie, la propagation etant courte.
        type_vu, ok = '', False
        for _ in range(6):
            type_vu = subprocess.run(['curl', '-s', '-o', '/dev/null', '-w', '%{content_type}',
                                      '--max-time', '20', base + url],
                                     capture_output=True, text=True).stdout.strip()
            if 'javascript' in type_vu:
                ok = True
                break
            time.sleep(10)
        checks.append(('dictionnaire %s servi en JS (%s -> %s)' % (lg, url, type_vu or 'aucun'), ok))
    import re as _re2
    injectees = _re2.findall(r'/i18n/[a-z]{2}\.[0-9a-f]{8}\.js', html)
    checks.append(('adresses des dictionnaires injectees dans la page (%d)' % len(injectees),
                   len(injectees) >= len(urls)))
    # ⛔ Un dictionnaire ABSENT doit repondre 404. Sans ce controle, CF Pages sert
    # la coquille SPA en 200 (text/html) : le navigateur declenchait `onload` du
    # <script> et `t()` retombait sur le francais sans aucun signe visible.
    _code = subprocess.run(['curl', '-s', '-o', '/dev/null', '-w', '%{http_code}',
                            '--max-time', '20', base + '/i18n/__absent__.js'],
                           capture_output=True, text=True).stdout.strip()
    checks.append(('dictionnaire absent -> 404 (%s)' % _code, _code == '404'))
    checks.append(('HSTS present', curl_head(base + '/', 'strict-transport-security') is not None))
    checks.append(('CSP appliquee (et non report-only)', curl_head(base + '/', 'content-security-policy') is not None and curl_head(base + '/', 'content-security-policy-report-only') is None))
    checks.append(('canonical dynamique present', 'seoUpdateCanonical' in html))
    checks.append(('JSON-LD present', 'application/ld+json' in html))
    checks.append(('SRI sur leaflet', 'integrity="sha384-' in html))
    checks.append(('script qrcode mort supprime', 'qrcode@1.5.3' not in html))
    checks.append(('marqueur i18n intact', 'wiki-lang-btn' in html))
    checks.append(('renderMarkdown intact', 'function renderMarkdown' in html))
    checks.append(('detection hostname API intacte', "window.location.hostname === 'wikiaction.org'" in html))
    checks.append(('backend Railway intact', 'wikiaction-backend-production.up.railway.app' in html))
    ko = [c for c, ok in checks if not ok]
    return not ko, checks


def main():
    target = 'staging' if 'staging' in sys.argv else ('prod' if 'prod' in sys.argv else None)
    if not target:
        sys.exit('Usage: wk-deploy.py staging|prod [--no-verify]')
    folder = target
    # Le build ecrit prod/ et staging/ depuis src/ et refuse de continuer si un
    # invariant ou la syntaxe JS est casse : on ne publie jamais un artefact
    # edite a la main.
    if '--no-build' not in sys.argv:
        # Phase 4 : les meta par projet sont regenerees depuis l'API AVANT le build.
        # Elles vivent dans src/functions/meta-projets.js, donc le build les propage.
        # ⛔ API injoignable -> le fichier existant est conserve (jamais de meta videes).
        r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'wk-prerender.py')],
                           capture_output=True, text=True)
        print((r.stdout or r.stderr).rstrip())
        if r.returncode != 0:
            print('   ⚠ prerender en echec : les meta existantes sont conservees, on continue.')
        # Fichiers techniques (robots, sitemap, _redirects, _headers, manifest, icones) :
        # le sitemap liste les pages projet EN VIVANT. Sans cette etape, un projet
        # supprime reste indexable dans le sitemap indefiniment — c'est arrive au
        # retrait du doublon « Ruelles en scene ». Meme tolerance que le prerender :
        # API injoignable -> l'existant est conserve, jamais de sitemap vide.
        r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'wk-phase0-assets.py')],
                           capture_output=True, text=True)
        print((r.stdout or r.stderr).rstrip())
        if r.returncode != 0:
            print('   ⚠ phase0-assets en echec : les fichiers techniques existants sont conserves, on continue.')
        r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'wk-build.py')],
                           capture_output=True, text=True)
        print(r.stdout.rstrip() or r.stderr.rstrip())
        if r.returncode != 0:
            sys.exit('⛔ Build refuse : deploiement annule.')
    if not invariants(folder):
        sys.exit('Invariants casses : deploiement refuse.')
    if not syntaxe_js(folder):
        sys.exit('Syntaxe JS invalide : deploiement refuse.')
    env = dict(os.environ, CLOUDFLARE_API_TOKEN=token(), CLOUDFLARE_ACCOUNT_ID=ACCOUNT)
    # ⛔ La branche de production doit etre EXPLICITE. Sans `--branch`, wrangler
    # prend la branche git courante : depuis un clone en HEAD detache (ou une
    # branche de travail), le deploiement part en PREVIEW et la production ne
    # bouge pas — sans la moindre erreur. Constaté le 2026-09-24.
    branch = ' --branch=staging' if target == 'staging' else ' --branch=main'
    # ⛔ nvm n'existe pas sur toutes les machines du parc (sur hercules, wrangler
    # est installe dans /usr/local/bin). L'ancienne version s'arretait en silence
    # (`[ -s nvm.sh ] && ... && wrangler`) : code de sortie 1, aucune sortie, et un
    # message final qui ne dit pas pourquoi. On charge nvm s'il est la, sinon on
    # utilise le wrangler du PATH.
    # ⛔ `bash -lc` ouvre un shell de CONNEXION : il recharge /etc/profile et
    # ~/.profile, donc le PATH du processus appelant est perdu. Sur une machine
    # ou wrangler vient d'un Node telecharge hors nvm (pas de nvm.sh), le script
    # echouait alors sur `wrangler: command not found` — exactement le cas que le
    # commentaire ci-dessous dit gerer. On réinjecte donc le PATH courant.
    cmd = ('export PATH="%s:$PATH"; export NVM_DIR="%s"; [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"; '
           'cd %s && wrangler pages deploy . --project-name=%s%s --commit-dirty=true'
           % (os.environ.get('PATH', ''), nvm_dir(), os.path.join(ROOT, folder), PROJECT, branch))
    r = subprocess.run(['bash', '-lc', cmd], env=env, capture_output=True, text=True, timeout=900)
    print(r.stdout[-800:] if r.returncode == 0 else r.stdout[-300:] + r.stderr[-800:])
    if r.returncode != 0:
        sys.exit('Echec du deploiement')
    if '--no-verify' in sys.argv:
        return
    print('Verification de %s :' % URLS[target])
    if not verify(target, folder):
        sys.exit('⛔ Verifications en echec apres deploiement')
    print('Tout est vert sur %s' % URLS[target])


if __name__ == '__main__':
    main()

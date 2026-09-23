#!/usr/bin/env python3
"""Synchronise khawa.org sur la version actuelle de wikiaction.org.

khawa.org est un MIROIR de Wikiaction : meme code, meme base de donnees (le
backend khawa partage la base Railway), mais une identite de domaine distincte.

Usage:
    python3 tools/wk-sync-khawa.py            # synchronise et deploie
    python3 tools/wk-sync-khawa.py --dry-run  # montre ce qui serait change

Le script part TOUJOURS de prod/ (la source de verite de wikiaction), applique
les regles de marque, puis deploie sur le projet Cloudflare Pages 'khawa'.

DISCRETION : ce miroir ne doit jamais etre annonce depuis wikiaction.org.
Ne pas ajouter de lien vers khawa.org dans le site, la page de maintenance ou
les redirections. Aucune redirection automatique ne doit exister entre les deux.
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ACCOUNT = '467c2cb1fd6c9debee232698d0f8e434'
def nvm_dir():
    """nvm n'est pas toujours dans $HOME/.nvm (sur Gaia il est dans le profil Hermes)."""
    for p in (os.path.expanduser('~/.nvm'),
              '/home/gaia/.hermes/profiles/hermes-g/home/.nvm',
              '/home/hermeswebui/.nvm'):
        if os.path.isdir(os.path.join(p, 'versions')):
            return p
    return os.path.expanduser('~/.nvm')


PROJECT = 'khawa'

# Fichiers texte autres que index.html : le miroir doit porter SON domaine.
# Sans ca, le sitemap de khawa.org annoncerait des URLs wikiaction.org et le
# manifeste s'appellerait Wikiaction.
KHAWA_TEXT_FILES = ['404.html', 'robots.txt', 'sitemap.xml', 'manifest.json']
KHAWA_TEXT_RULES = [
    ("https://wikiaction.org", "https://khawa.org"),
    ("<title>Wikiaction — Plateforme d'actions collectives</title>",
     "<title>Khawa — Plateforme d'actions collectives</title>"),
    ("<title>Page introuvable — Wikiaction</title>",
     "<title>Page introuvable — Khawa</title>"),
    ('"name": "Wikiaction"', '"name": "Khawa"'),
    ('"short_name": "Wikiaction"', '"short_name": "Khawa"'),
    ('"name":"Wikiaction"', '"name":"Khawa"'),
]

# Regles de marque : reproduisent exactement ce que le khawa.org actuel applique.
# Les cles de theme (wikiaction-theme) sont volontairement laissees identiques.
REPLACEMENTS = [
    # 1. detection du domaine -> API dediee
    ("const API = (window.location.hostname === 'wikiaction.org' || window.location.hostname === 'www.wikiaction.org' || window.location.hostname.includes('pages.dev')) ? 'https://wikiaction-backend-production.up.railway.app' : window.location.origin + basePath;",
     "const API = (window.location.hostname === 'khawa.org' || window.location.hostname === 'www.khawa.org') ? 'https://api.khawa.org' : window.location.origin + basePath;"),
    # 2. titre de l'onglet
    ("<title>Wikiaction — Plateforme d'actions collectives</title>",
     "<title>Khawa — Plateforme d'actions collectives</title>"),
    # 3. URLs absolues (og, partage social, logo)
    ("https://wikiaction.org", "https://khawa.org"),
    # 4. texte alternatif du logo
    ('alt="wikiaction.org"', 'alt="khawa.org"'),
    # 5. adresse de confidentialite
    ("privacy@wikiaction.org", "privacy@khawa.org"),
    # 6. stockage local
    ("wikiaction_lang", "khawa_lang"),
    ("wikiaction_token", "khawa_token"),
]


def token():
    for p in (os.path.expanduser('~/.hermes/secrets/cf_token.txt'),
              '/home/gaia/.hermes/secrets/cf_token.txt'):
        if os.path.exists(p):
            return open(p).read().strip()
    sys.exit('Token Cloudflare introuvable')


def main():
    dry = '--dry-run' in sys.argv
    src = os.path.join(ROOT, 'prod')
    if not os.path.isdir(src):
        sys.exit('Dossier prod/ introuvable : ' + src)

    work = tempfile.mkdtemp(prefix='khawa-sync-')
    try:
        # copie de prod/ sans les artefacts wrangler
        shutil.copytree(src, work, dirs_exist_ok=True,
                        ignore=shutil.ignore_patterns('.wrangler'))

        total = 0
        idx = os.path.join(work, 'index.html')
        s = open(idx, encoding='utf-8').read()
        for old, new in REPLACEMENTS:
            n = s.count(old)
            if n == 0:
                print('  ⚠ regle sans effet (a verifier) : %s' % old[:60])
            else:
                print('  %-58s %3d remplacement(s)' % (old[:58], n))
            total += n
            s = s.replace(old, new)
        open(idx, 'w', encoding='utf-8').write(s)
        print('Total : %d remplacements' % total)

        # controle : aucune trace de wikiaction dans l API ni dans le titre
        assert 'wikiaction-backend-production' not in s, 'API wikiaction encore presente !'
        assert 'wikiaction_lang' not in s and 'wikiaction_token' not in s, 'stockage local non converti !'

        # Fichiers techniques : meme domaine que le miroir, sinon khawa.org
        # publierait le sitemap et le manifeste de wikiaction.
        # 404.html est une copie de index.html -> il faut les MEMES regles de marque
        # (stockage local, API, courriel), pas seulement le domaine.
        for name in KHAWA_TEXT_FILES:
            fp = os.path.join(work, name)
            if not os.path.isfile(fp):
                print('  ⚠ %s absent de prod/ (rien a convertir)' % name)
                continue
            t = open(fp, encoding='utf-8').read()
            rules = REPLACEMENTS if name.endswith('.html') else KHAWA_TEXT_RULES
            n = 0
            for old, new in rules:
                c = t.count(old)
                if c:
                    t = t.replace(old, new)
                    n += c
            open(fp, 'w', encoding='utf-8').write(t)
            if name.endswith('.html'):
                assert 'wikiaction-backend-production' not in t, '%s : API wikiaction encore presente !' % name
                assert 'wikiaction_lang' not in t and 'wikiaction_token' not in t, '%s : stockage local non converti !' % name
            # ⛔ Ne PAS convertir les adresses courriel : contact@wikiaction.org est
            # une boite reelle, contact@khawa.org n'existe pas -> un message envoye
            # la disparaitrait en silence. On exclut donc les courriels du controle.
            sans_courriels = re.sub(r'[\w.+-]+@wikiaction\.org', '', t)
            assert 'wikiaction.org' not in sans_courriels, '%s contient encore wikiaction.org !' % name
            print('  %-16s %3d remplacement(s)' % (name, n))

        # Garde-fou : le miroir ne doit pas publier une version qui a perdu un correctif
        if '--force' not in sys.argv:
            from wk_invariants import check_html, report
            ok, problemes = check_html(s, 'khawa/index.html')
            if not report(ok, problemes, 'khawa (apres regles de marque)'):
                return
        print('Controles OK')

        if dry:
            print('--dry-run : rien deploie. Fichiers prepares dans ' + work)
            return

        env = dict(os.environ, CLOUDFLARE_API_TOKEN=token(), CLOUDFLARE_ACCOUNT_ID=ACCOUNT)
        cmd = ('export NVM_DIR="%s" && [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" && '
               'cd %s && wrangler pages deploy . --project-name=%s --commit-dirty=true'
               % (nvm_dir(), work, PROJECT))
        r = subprocess.run(['bash', '-lc', cmd], env=env, capture_output=True, text=True, timeout=600)
        print(r.stdout[-500:] if r.returncode == 0 else (r.stdout[-300:] + r.stderr[-600:]))
        if r.returncode != 0:
            sys.exit('Echec du deploiement')
        print('khawa.org est synchronise sur la version actuelle de wikiaction.org')
    finally:
        if not dry:
            shutil.rmtree(work, ignore_errors=True)


if __name__ == '__main__':
    main()
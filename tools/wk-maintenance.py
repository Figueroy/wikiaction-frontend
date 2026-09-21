#!/usr/bin/env python3
"""Met wikiaction.org EN LIGNE ou EN MAINTENANCE. Simple et reversible.

Usage:
    python3 tools/wk-maintenance.py offline   # page de maintenance
    python3 tools/wk-maintenance.py online    # site normal
    python3 tools/wk-maintenance.py status    # etat actuel

Prerequis : wrangler (via nvm) et le token Cloudflare dans ~/.hermes/secrets/cf_token.txt

Pourquoi ca marche : les fichiers sont commites dans ce depot, donc le script
fonctionne depuis n'importe quelle machine qui clone le repo. Aucun changement
de DNS, aucune purge de cache : Cloudflare Pages sert le dernier deploiement.
Le retour en ligne est immediat (< 10 s).
"""
import json
import os
import subprocess
import sys
import urllib.request

def nvm_dir():
    """nvm n'est pas toujours dans $HOME/.nvm (sur Gaia il est dans le profil Hermes)."""
    for p in (os.path.expanduser('~/.nvm'),
              '/home/gaia/.hermes/profiles/hermes-g/home/.nvm',
              '/home/hermeswebui/.nvm'):
        if os.path.isdir(os.path.join(p, 'versions')):
            return p
    return os.path.expanduser('~/.nvm')


PROJECT = 'wikiaction'
ACCOUNT = '467c2cb1fd6c9debee232698d0f8e434'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TARGETS = {'online': 'prod', 'offline': 'maintenance'}


def token():
    for p in (os.path.expanduser('~/.hermes/secrets/cf_token.txt'),
              '/home/gaia/.hermes/secrets/cf_token.txt'):
        if os.path.exists(p):
            return open(p).read().strip()
    sys.exit('Token Cloudflare introuvable (~/.hermes/secrets/cf_token.txt)')


def deploy(folder):
    path = os.path.join(ROOT, folder)
    if not os.path.isdir(path):
        sys.exit('Dossier absent : %s' % path)
    # Garde-fou : ne jamais publier une version qui a perdu un correctif.
    # (la page de maintenance n'est pas concernee : elle n'a pas d'API)
    if folder == 'prod' and '--force' not in sys.argv:
        from wk_invariants import check_folder, report
        ok, problemes = check_folder(path)
        if not report(ok, problemes, folder + '/index.html'):
            return False
    env = dict(os.environ, CLOUDFLARE_API_TOKEN=token(), CLOUDFLARE_ACCOUNT_ID=ACCOUNT)
    cmd = ('export NVM_DIR="%s" && [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" && '
           'cd %s && wrangler pages deploy . --project-name=%s --commit-dirty=true'
           % (nvm_dir(), path, PROJECT))
    r = subprocess.run(['bash', '-lc', cmd], env=env, capture_output=True, text=True, timeout=600)
    ok = r.returncode == 0
    print(r.stdout[-600:] if ok else (r.stdout[-400:] + r.stderr[-600:]))
    return ok


def status():
    url = ('https://api.cloudflare.com/client/v4/accounts/%s/pages/projects/%s/deployments?per_page=1'
           % (ACCOUNT, PROJECT))
    rq = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + token()})
    d = json.loads(urllib.request.urlopen(rq, timeout=30).read())
    dep = d['result'][0]
    print('Dernier deploiement : %s | env=%s | %s'
          % (dep['created_on'][:19], dep.get('environment'), dep.get('url', '')))
    return dep


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ('online', 'offline', 'status'):
        sys.exit(__doc__)
    what = sys.argv[1]
    if what == 'status':
        status()
        return
    folder = TARGETS[what]
    print('Deploiement de %s (dossier %s/) ...' % (what, folder))
    if deploy(folder):
        print('TERMINE : wikiaction.org est maintenant %s'
              % ('EN LIGNE' if what == 'online' else 'EN MAINTENANCE'))
        status()
    else:
        sys.exit('ECHEC du deploiement')


if __name__ == '__main__':
    main()
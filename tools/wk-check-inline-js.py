#!/usr/bin/env python3
"""Verifie la syntaxe de TOUS les blocs JS inline de prod/ et staging/.

Pourquoi : index.html est un mono-fichier de ~12 000 lignes dont le JS est
inline. Une erreur de syntaxe ne se voit ni a l'oeil ni dans un diff, et elle
casse tout le site. Ce controle tourne en CI et avant chaque deploiement.

Exclut les blocs `<script type="application/ld+json">` (ce n'est pas du JS).

Usage : python3 tools/wk-check-inline-js.py [fichier.html ...]
Sortie : code 1 si au moins un bloc est invalide.
"""
import os
import re
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLOCKS = re.compile(r'<script(?![^>]*src=)(?![^>]*ld\+json)[^>]*>(.*?)</script>', re.S)


def node_bin():
    """`node` n'est pas toujours dans le PATH (nvm installe hors PATH sur Fedora)."""
    from shutil import which
    found = which('node')
    if found:
        return found
    import glob
    for p in sorted(glob.glob(os.path.expanduser('~/.nvm/versions/node/*/bin/node')), reverse=True):
        if os.path.exists(p):
            return p
    sys.exit('node introuvable (nvm installe ?) : controle de syntaxe impossible.')


NODE = None


def check_texte(html, label):
    """Verifie la syntaxe des blocs JS d'un HTML deja en memoire.

    Necessaire depuis la Phase 3 : le fichier source contient des marqueurs
    `@@INCLUDE:...@@` (invalides en JS) — c'est donc le HTML ASSEMBLE qu'il faut
    controler, jamais le gabarit.
    """
    global NODE
    if NODE is None:
        NODE = node_bin()
    blocs = [b for b in BLOCKS.findall(html) if b.strip()]
    erreurs = 0
    for i, b in enumerate(blocs):
        tmp = tempfile.mktemp(suffix='.js')
        with open(tmp, 'w', encoding='utf-8') as f:
            f.write(b)
        r = subprocess.run([NODE, '--check', tmp], capture_output=True, text=True)
        os.unlink(tmp)
        if r.returncode != 0:
            erreurs += 1
            premiere = (r.stderr.strip().splitlines() or ['?'])[0]
            print('  ⛔ %s bloc %d : %s' % (label, i, premiere[:160]))
    print('  %-34s %d bloc(s) JS, %d erreur(s)' % (label, len(blocs), erreurs))
    return erreurs == 0


def check(path):
    return check_texte(open(path, encoding='utf-8').read(), os.path.relpath(path, ROOT))


def main():
    fichiers = sys.argv[1:] or [os.path.join(ROOT, d, 'index.html') for d in ('prod', 'staging')]
    if not all(check(f) for f in fichiers):
        sys.exit('⛔ Syntaxe JS invalide : ne pas deployer.')
    print('Syntaxe JS OK')


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Build deterministe du frontend Wikiaction : src/ -> prod/ et staging/.

POURQUOI CE SCRIPT EXISTE
Le frontend etait trois copies du meme fichier de 803 Ko (`prod/`, `staging/`,
`maintenance/`), patchees a la main. Chaque correctif devait etre applique deux
fois, et un commit produit depuis une copie non a jour annulait silencieusement
un correctif deja livre (arrive trois fois). Avec une source unique + ce build,
la classe de bug disparait : on edite `src/`, le build ecrit les deux cibles.

GARANTIES
- Refuse de construire si un invariant ou la syntaxe JS est casse (on ne
  propage jamais une regression vers les deux cibles).
- Verifie apres ecriture que chaque fichier est BYTE POUR BYTE identique a src/.
- `--check` ne modifie rien et sort en erreur si une cible a derive de src/ :
  c'est le detecteur de derive utilise par la CI (quelqu'un a edite prod/ a la
  main au lieu d'editer src/ ?).

Usage :
    python3 tools/wk-build.py            # ecrit prod/ et staging/
    python3 tools/wk-build.py --check    # detecte la derive, n'ecrit rien
"""
import filecmp
import hashlib
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
TARGETS = ('prod', 'staging')
# maintenance/ n'est pas construit : c'est une page autonome servie par
# tools/wk-maintenance.py, pas la coquille SPA.


def sha(p):
    return hashlib.sha256(open(p, 'rb').read()).hexdigest()


def fichiers_src():
    out = []
    for dp, dn, fn in os.walk(SRC):
        dn[:] = [d for d in dn if not d.startswith('.')]
        for f in fn:
            if f.startswith('.'):
                continue
            p = os.path.join(dp, f)
            out.append(os.path.relpath(p, SRC))
    return sorted(out)


def controles():
    """Refuse de construire sur des controles casses."""
    sys.path.insert(0, os.path.join(ROOT, 'tools'))
    from wk_invariants import check_folder, report
    ok, problemes = check_folder(SRC)
    if not report(ok, problemes, 'src'):
        return False
    from importlib import import_module
    mod = import_module('wk-check-inline-js')
    return mod.check(os.path.join(SRC, 'index.html'))


def derive(target):
    """Liste des fichiers ou la cible differe de src/ (ou manque)."""
    diffs = []
    src_files = fichiers_src()
    for rel in src_files:
        a, b = os.path.join(SRC, rel), os.path.join(ROOT, target, rel)
        if not os.path.isfile(b) or not filecmp.cmp(a, b, shallow=False):
            diffs.append(rel)
    cible = os.path.join(ROOT, target)
    for dp, dn, fn in os.walk(cible):
        dn[:] = [d for d in dn if not d.startswith('.')]
        for f in fn:
            if f.startswith('.'):
                continue
            rel = os.path.relpath(os.path.join(dp, f), cible)
            if rel not in src_files:
                diffs.append('%s (en trop, absent de src/)' % rel)
    return diffs


def main():
    check_only = '--check' in sys.argv
    if not os.path.isdir(SRC):
        sys.exit('src/ introuvable : rien a construire.')
    fichiers = fichiers_src()

    if check_only:
        ko = False
        for t in TARGETS:
            diffs = derive(t)
            if diffs:
                ko = True
                print('⛔ %s a derive de src/ :' % t)
                for d in diffs[:20]:
                    print('   -', d)
                if len(diffs) > 20:
                    print('   ... et %d autre(s)' % (len(diffs) - 20))
            else:
                print('  %-8s a jour (%d fichier(s))' % (t, len(fichiers)))
        if ko:
            sys.exit('⛔ Derive detectee. Editer src/ puis lancer tools/wk-build.py '
                     '— ne jamais modifier prod/ ou staging/ a la main.')
        print('Aucune derive : prod/ et staging/ correspondent a src/')
        return

    print('Controles avant construction :')
    if not controles():
        sys.exit('⛔ Controles casses : construction refusee.')

    for t in TARGETS:
        cible = os.path.join(ROOT, t)
        os.makedirs(cible, exist_ok=True)
        ecrits, inchanges = 0, 0
        for rel in fichiers:
            a, b = os.path.join(SRC, rel), os.path.join(cible, rel)
            os.makedirs(os.path.dirname(b), exist_ok=True)
            if os.path.isfile(b) and filecmp.cmp(a, b, shallow=False):
                inchanges += 1
                continue
            shutil.copyfile(a, b)
            ecrits += 1
            assert sha(a) == sha(b), 'copie non conforme pour %s' % rel
        print('  %-8s %2d fichier(s) ecrit(s), %2d inchange(s)' % (t, ecrits, inchanges))

    # Verification finale : aucune derive ne doit subsister apres un build.
    restant = [d for t in TARGETS for d in derive(t)]
    if restant:
        sys.exit('⛔ Derive apres construction : %s' % restant[:5])
    print('Build termine : prod/ et staging/ sont identiques a src/, octet pour octet.')


if __name__ == '__main__':
    main()

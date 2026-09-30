#!/usr/bin/env python3
"""Phase 4 — meta par projet (prerender) : genere l'index utilise par la fonction Pages.

CE QUE CA PRODUIT
  src/functions/meta-projets.js — titres/descriptions par projet ET par langue,
  recuperes a la publication. La fonction Pages (`_middleware.js`) s'en sert pour
  reecrire le <head> de chaque fiche.

POURQUOI PAS DES FICHIERS HTML PAR PROJET
  Une page prerendue = une copie de la coquille (834 Ko) : 112 projets x 5 langues
  x 834 Ko ~= 465 Mo dans le depot. Un petit index + une fonction fait le meme
  travail, reste frais a chaque build, et ne coute rien a stocker.

⛔ Ce fichier est genere : ne pas l'editer a la main.
"""
import json
import os
import subprocess
import sys
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = 'https://wikiaction-backend-production.up.railway.app'
CIBLE = os.path.join(ROOT, 'src', 'functions', 'meta-projets.js')


def langues():
    conf = json.load(open(os.path.join(ROOT, 'src', 'languages.json'), encoding='utf-8'))
    return conf['langues'], conf['defaut']


def projets():
    out = subprocess.run(['curl', '-s', '--max-time', '45', API + '/project/listData'],
                         capture_output=True, text=True, timeout=90).stdout
    data = json.loads(out)
    liste = data.get('projects') or []
    if not liste:
        sys.exit('⛔ aucun projet renvoye par %s/project/listData' % API)
    return liste


def entree(p, lgs, defaut):
    """Titres/descriptions par langue : la racine est le francais, `translations` le reste."""
    tr = p.get('translations') or {}
    fiche = {}
    titre_fr = (p.get('title') or '').strip()
    desc_fr = (p.get('description') or '').strip()
    if titre_fr:
        fiche[defaut] = {'t': titre_fr, 'd': desc_fr}
    for lg in lgs:
        t = tr.get(lg) or {}
        titre = (t.get('title') or '').strip()
        if titre:
            fiche[lg] = {'t': titre, 'd': (t.get('description') or '').strip()}
    return fiche


def js(lgs, defaut, donnees):
    lignes = [
        '// GENERE par tools/wk-prerender.py — ne pas editer a la main.',
        '// Titres et descriptions par projet et par langue, pour src/functions/_middleware.js.',
        'export const LANGUES = [%s];' % ', '.join("'%s'" % l for l in lgs),
        "export const LANGUE_DEFAUT = '%s';" % defaut,
        "export const GENERE = '%s';" % datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'export const PROJETS = %s;' % json.dumps(donnees, ensure_ascii=False, separators=(',', ':')),
        '',
    ]
    return '\n'.join(lignes)


def main():
    lgs, defaut = langues()
    liste = projets()
    donnees = {}
    incomplets = []
    for p in liste:
        pid = p.get('id')
        if not pid:
            continue
        fiche = entree(p, lgs, defaut)
        if fiche:
            donnees[pid] = fiche
        if len(fiche) < len(lgs):
            incomplets.append((pid, sorted(fiche.keys())))

    contenu = js(lgs, defaut, donnees) if '--check' not in sys.argv else None
    if contenu is None:
        print('  %d projet(s) indexe(s) sur %d' % (len(donnees), len(liste)))
        return
    ancien = open(CIBLE, encoding='utf-8').read() if os.path.exists(CIBLE) else ''

    # On ne compare pas la date (elle change a chaque appel), mais on compare
    # TOUT le reste, liste des langues comprise. Comparer seulement la partie
    # apres `PROJETS` faisait passer l'ajout d'une langue pour « inchange » :
    # le fichier n'etait jamais reecrit, donc le middleware continuait de servir
    # l'ancienne liste et les nouvelles adresses /de/, /ru/, /zh/, /ar/ n'etaient
    # pas reconnues comme des langues.
    def sans_date(txt):
        return '\n'.join(l for l in txt.split('\n')
                         if not l.startswith('export const GENERE'))

    if sans_date(ancien) == sans_date(contenu):
        print('  meta-projets.js : inchange (%d projet(s))' % len(donnees))
        return
    open(CIBLE, 'w', encoding='utf-8').write(contenu)
    print('  meta-projets.js : ecrit — %d projet(s) sur %d, %d langue(s)'
          % (len(donnees), len(liste), len(lgs)))

    absentes = sum(len(lgs) - len(k) for _, k in incomplets)
    if incomplets:
        print('  ⚠ %d projet(s) sans traduction complete (%d langue(s) manquante(s)) :'
              % (len(incomplets), absentes))
        for pid, dispo in incomplets[:8]:
            print('     %s : %s' % (pid[:8], ','.join(dispo)))
        if len(incomplets) > 8:
            print('     … et %d autre(s)' % (len(incomplets) - 8))
        print('     (la fonction retombe sur le francais pour ces langues)')


if __name__ == '__main__':
    main()

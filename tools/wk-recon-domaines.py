#!/usr/bin/env python3
"""Reconnaissance Phase 3 : quels domaines sont CONTIGUS dans le monolithe ?

Un domaine n'est extractible sans risque que si ses fonctions forment un span
contigu, sans fonction d'un autre domaine intercalee. Ce script mesure ca et
classe les candidats par taille de span.

Aucune ecriture.
"""
import collections
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, 'src', 'index.html')

PREFIXES = [
    ('msg', 'messagerie'), ('adm', 'admin'), ('cp', 'assistant de creation'),
    ('bubble', 'bulles accueil'), ('map', 'carte'), ('leaf', 'carte'),
    ('stats', 'statistiques'), ('forum', 'forum'), ('engage', 'engagement'),
    ('sign', 'signature'), ('dash', 'tableau de bord'), ('render', 'rendu'),
    ('load', 'chargement'), ('t', 'traduction'), ('i18n', 'traduction'),
    ('update', 'mises a jour'), ('show', 'affichage'), ('toggle', 'bascule'),
]


def domaine(nom):
    n = nom.lower()
    for p, label in PREFIXES:
        if n.startswith(p):
            return label
    return 'autre'


def main():
    h = open(INDEX, encoding='utf-8').read()
    lignes = h.split('\n')
    decls = []          # (ligne, nom, domaine)
    for i, l in enumerate(lignes, 1):
        m = re.match(r'^\s*(?:async\s+)?function\s+(\w+)\s*\(', l)
        if m:
            decls.append((i, m.group(1), domaine(m.group(1))))
    print('fonctions de premier niveau : %d' % len(decls))
    print()
    par_dom = collections.defaultdict(list)
    for i, n, d in decls:
        par_dom[d].append((i, n))

    print('%-22s %5s %8s %10s %s' % ('domaine', 'nb', '1re ligne', 'etendue', 'contigu ?'))
    for d, items in sorted(par_dom.items(), key=lambda kv: kv[1][0][0]):
        lignes_d = [i for i, _ in items]
        premiere, derniere = min(lignes_d), max(lignes_d)
        etendue = derniere - premiere
        intercale = [(i, n, dd) for i, n, dd in decls
                     if premiere < i < derniere and dd != d]
        etat = 'OUI' if not intercale else 'non (%d etrangeres)' % len(intercale)
        print('%-22s %5d %8d %10d %s' % (d, len(items), premiere, etendue, etat))
        if intercale and len(intercale) <= 6:
            for i, n, dd in intercale[:6]:
                print('        ligne %-6d %-28s (%s)' % (i, n, dd))


if __name__ == '__main__':
    main()

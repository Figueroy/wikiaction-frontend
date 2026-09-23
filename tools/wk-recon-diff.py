#!/usr/bin/env python3
"""Reconnaissance : qu'est-ce qui differe reellement entre prod/ et staging/ ?

Sert a savoir si une SOURCE UNIQUE est possible (donc un build deterministe) ou
s'il faut des differences par cible. Aucun fichier n'est modifie.
"""
import hashlib
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def h(p):
    return hashlib.sha256(open(p, 'rb').read()).hexdigest()[:12]


def files(d):
    return {f for f in os.listdir(os.path.join(ROOT, d)) if not f.startswith('.')}


def main():
    prod, stag, maint = files('prod'), files('staging'), files('maintenance')
    print('uniquement dans prod      :', sorted(prod - stag))
    print('uniquement dans staging   :', sorted(stag - prod))
    print('uniquement dans maintenance:', sorted(maint - (prod | stag)))
    print()
    print('%-26s %-10s %s' % ('fichier', 'etat', 'tailles'))
    for f in sorted(prod.intersection(stag)):
        a, b = os.path.join(ROOT, 'prod', f), os.path.join(ROOT, 'staging', f)
        same = h(a) == h(b)
        print('  %-24s %-10s %8d / %8d' % (f, 'IDENTIQUE' if same else 'DIFFERENT',
                                          os.path.getsize(a), os.path.getsize(b)))


if __name__ == '__main__':
    main()

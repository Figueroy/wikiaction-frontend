#!/usr/bin/env python3
"""Mesure la surface d'un passage aux langues par URL (Phase 4).

Compte ce qu'il faudrait toucher : liens internes, appels de navigation, coeur
i18n, routes. Aucune ecriture.
"""
import glob
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
FICHIERS = sorted(glob.glob(os.path.join(SRC, 'parts', 'js', '*.js'))) + \
           sorted(glob.glob(os.path.join(SRC, 'parts', 'html', '*.html'))) + \
           [os.path.join(SRC, 'index.html')]


def compter(motif, regex=False):
    n = 0
    detail = {}
    for f in FICHIERS:
        t = open(f, encoding='utf-8').read()
        c = len(re.findall(motif, t)) if regex else t.count(motif)
        if c:
            detail[os.path.relpath(f, SRC)] = c
            n += c
    return n, detail


def main():
    print('fichiers analyses : %d' % len(FICHIERS))
    for libelle, motif, rx in [
        ('liens internes ${basePath}/...', r'\$\{basePath\}/', True),
        ('appels navigate(...)',           r"navigate\('[a-z-]+'", True),
        ('window.location.pathname',       'window.location.pathname', False),
        ('routeToPage',                    'routeToPage', False),
        ('switchLang / langue courante',   r'switchLang|currentLang|getLang\(', True),
        ('stockage local de la langue',    'wikiaction_lang', False),
        ('t() appels de traduction',       r'\bt\(', True),
        ('cle de traduction t(T...',       r"t\('", True),
    ]:
        n, detail = compter(motif, rx)
        top = ', '.join('%s:%d' % (k.split('/')[-1], v) for k, v in sorted(detail.items(), key=lambda x: -x[1])[:4])
        print('  %-34s %5d   %s' % (libelle, n, top))


if __name__ == '__main__':
    main()

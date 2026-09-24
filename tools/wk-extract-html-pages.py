#!/usr/bin/env python3
"""Phase 3 — extraction des blocs HTML de pages vers src/parts/html/<id>.html.

Chaque page est un conteneur `<div class="page" id="page-<id>">`. Un span va du
debut d'un conteneur au debut du SUIVANT : contigu, donc l'assemblage reste
identique caractere pour caractere.

La DERNIERE page (sans conteneur suivant) utilise une AUTRE borne : le debut du
dernier bloc `<script>`. C'est la seule fiable ; les assertions refusent tout
span contenant un `<script>` ou un conteneur imbrique.
La borne « conteneur suivant » est une convention du fichier, pas une analyse
HTML : si un jour un conteneur change de forme, l'assertion echoue au lieu de
produire un decoupage faux.

Usage :
    python3 tools/wk-extract-html-pages.py [--check]
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, 'src', 'index.html')
PARTS = os.path.join(ROOT, 'src', 'parts', 'html')
CONTAINER = re.compile(r'<div class="page" id="page-([\w-]+)"')


def main():
    h = open(INDEX, encoding='utf-8').read()
    conteneurs = [(m.start(), m.group(1)) for m in CONTAINER.finditer(h)]
    if not conteneurs:
        print('Aucun conteneur de page trouve (deja extraits ?).')
        return
    print('%d conteneur(s) de page ; la derniere (« %s ») utilise la borne <script>.' % (len(conteneurs), conteneurs[-1][1]))

    # On extrait de la fin vers le debut : les offsets des conteneurs precedents
    # restent valides.
    total = 0
    for i in range(len(conteneurs) - 2, -1, -1):
        debut, pid = conteneurs[i]
        fin = conteneurs[i + 1][0]
        span = h[debut:fin]
        assert span.startswith('<div class="page" id="page-%s"' % pid), 'span inattendu pour %s' % pid
        assert CONTAINER.search(span[10:]) is None, 'un conteneur est imbrique dans %s' % pid
        marker = '@@INCLUDE:parts/html/%s.html@@' % pid
        taille = len(span.encode('utf-8')) / 1024
        total += taille
        print('  %-16s %6.1f Ko, %4d lignes -> parts/html/%s.html' % (pid, taille, span.count('\n') + 1, pid))
        if '--check' in sys.argv:
            continue
        os.makedirs(PARTS, exist_ok=True)
        with open(os.path.join(PARTS, '%s.html' % pid), 'w', encoding='utf-8') as f:
            f.write(span)
        h = h[:debut] + marker + h[fin:]
    # Borne de fin de la DERNIERE page : le debut du dernier bloc <script>.
    # C'est la seule borne fiable — il n'y a pas de conteneur suivant.
    debut, pid = conteneurs[-1]
    i = h.find('<script', debut)
    assert i > debut, 'aucun <script> apres la derniere page'
    fin = h.rfind('\n', debut, i) + 1
    span = h[debut:fin]
    assert span.startswith('<div class="page" id="page-%s"' % pid), 'span inattendu pour %s' % pid
    assert CONTAINER.search(span[10:]) is None, 'conteneur imbrique dans %s' % pid
    assert '<script' not in span, '<script> dans la derniere page : borne a revoir'
    marker = '@@INCLUDE:parts/html/%s.html@@' % pid
    taille = len(span.encode('utf-8')) / 1024
    total += taille
    print('  %-16s %6.1f Ko, %4d lignes -> parts/html/%s.html (derniere page, borne = <script>)'
          % (pid, taille, span.count('\n') + 1, pid))
    if '--check' not in sys.argv:
        os.makedirs(PARTS, exist_ok=True)
        with open(os.path.join(PARTS, '%s.html' % pid), 'w', encoding='utf-8') as f:
            f.write(span)
        h = h[:debut] + marker + h[fin:]

    if '--check' in sys.argv:
        print('Total a extraire : %.0f Ko. --check : rien ecrit.' % total)
        return
    with open(INDEX, 'w', encoding='utf-8') as f:
        f.write(h)
    print('Total extrait : %.0f Ko ; src/index.html -> %d caracteres' % (total, len(h)))


if __name__ == '__main__':
    main()

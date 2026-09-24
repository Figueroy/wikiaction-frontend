#!/usr/bin/env python3
"""Phase 3 — extrait le bloc CSS principal (~107 Ko) vers src/parts/main.css.

Meme principe que tools/wk-extract-i18n.py : on extrait le SPAN EXACT du contenu
du premier bloc `<style>` et on le remplace par un marqueur d'inclusion. Le build
reinsere le fichier a la place du marqueur, donc la sortie assemblee doit rester
**octet pour octet identique**.

Le marqueur est place DANS la balise `<style>` : s'il n'etait pas resolu, le CSS
serait invalide — l'echec est donc visible au build et en CI, jamais silencieux.

Usage :
    python3 tools/wk-extract-css.py            # applique
    python3 tools/wk-extract-css.py --check    # montre le plan sans ecrire
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, 'src', 'index.html')
PART = os.path.join(ROOT, 'src', 'parts', 'main.css')
MARKER = '@@INCLUDE:parts/main.css@@'


def main():
    h = open(INDEX, encoding='utf-8').read()
    if MARKER in h:
        print('Deja extrait (marqueur present) : rien a faire.')
        return
    m = re.search(r'<style[^>]*>', h)
    assert m, 'aucun bloc <style> dans index.html'
    debut = m.end()
    fin = h.index('</style>', debut)
    span = h[debut:fin]
    assert len(span) > 50000, 'bloc CSS trop petit (%d octets) : mauvaise cible ?' % len(span)
    print('Span a extraire : offsets %d..%d (%.0f Ko, %d lignes)' % (
        debut, fin, len(span.encode('utf-8')) / 1024, span.count('\n') + 1))
    print('Premieres lignes : %r' % span[:60])
    print('Dernieres lignes : %r' % span[-60:])
    if '--check' in sys.argv:
        print('--check : rien ecrit.')
        return
    os.makedirs(os.path.dirname(PART), exist_ok=True)
    with open(PART, 'w', encoding='utf-8') as f:
        f.write(span)
    nouveau = h[:debut] + MARKER + h[fin:]
    with open(INDEX, 'w', encoding='utf-8') as f:
        f.write(nouveau)
    print('Ecrit : src/parts/main.css (%.0f Ko)' % (os.path.getsize(PART) / 1024))
    print('src/index.html : %d -> %d caracteres' % (len(h), len(nouveau)))


if __name__ == '__main__':
    main()

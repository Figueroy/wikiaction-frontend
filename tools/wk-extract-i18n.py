#!/usr/bin/env python3
"""Phase 3 — extrait le domaine i18n du monolithe vers src/parts/i18n.js.

Principe : on extrait un SPAN CONTIGU exact (les dictionnaires `hi_TRANSLATIONS`
et `TRANSLATIONS`) et on le remplace par un marqueur d'inclusion. Le build
reinsere le contenu du fichier a la place du marqueur : la sortie doit rester
**octet pour octet identique**. C'est ce qui rend l'extraction verifiable — et
donc reversible.

Usage :
    python3 tools/wk-extract-i18n.py            # applique
    python3 tools/wk-extract-i18n.py --check    # montre le plan sans ecrire
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, 'src', 'index.html')
PART = os.path.join(ROOT, 'src', 'parts', 'i18n.js')
MARKER = '@@INCLUDE:parts/i18n.js@@'


def fin_objet(h, debut):
    """Index juste apres l'accolade fermante (et un ';' eventuel) de l'objet ouvert apres `debut`."""
    i = h.index('{', debut)
    profondeur = 0
    while i < len(h):
        c = h[i]
        if c == '{':
            profondeur += 1
        elif c == '}':
            profondeur -= 1
            if profondeur == 0:
                j = i + 1
                if j < len(h) and h[j] == ';':
                    j += 1
                return j
        i += 1
    raise AssertionError('accolade fermante introuvable')


def plan(h):
    m1 = re.search(r'(?m)^\s*(?:const|var|let)\s+hi_TRANSLATIONS\s*=', h)
    assert m1, 'declaration hi_TRANSLATIONS introuvable'
    debut = h.rfind('\n', 0, m1.start()) + 1          # debut de la ligne
    fin_hi = fin_objet(h, m1.start())

    m2 = re.search(r'(?m)^\s*(?:const|var|let)\s+TRANSLATIONS\s*=', h[fin_hi:])
    assert m2, 'declaration TRANSLATIONS introuvable'
    debut_t = fin_hi + m2.start()
    # le texte entre les deux doit etre uniquement des espaces (span contigu propre)
    entre = h[fin_hi:debut_t]
    assert entre.strip() == '', 'contenu inattendu entre les deux dictionnaires : %r' % entre[:80]
    fin_t = fin_objet(h, debut_t)
    return debut, fin_t


def main():
    h = open(INDEX, encoding='utf-8').read()
    if MARKER in h:
        print('Deja extrait (marqueur present) : rien a faire.')
        return
    debut, fin = plan(h)
    span = h[debut:fin]
    print('Span a extraire : offsets %d..%d (%.0f Ko, %d lignes)' % (
        debut, fin, len(span) / 1024, span.count('\n') + 1))
    print('Premiere ligne : %r' % span.split('\n')[0][:70])
    print('Derniere ligne : %r' % span.rstrip().split('\n')[-1][:70])
    assert span.lstrip().startswith('const hi_TRANSLATIONS'), 'le span ne commence pas ou prevu'
    assert 'hi_TRANSLATIONS' in span and 'TRANSLATIONS' in span
    if '--check' in sys.argv:
        print('--check : rien ecrit.')
        return
    os.makedirs(os.path.dirname(PART), exist_ok=True)
    with open(PART, 'w', encoding='utf-8') as f:
        f.write(span)
    nouveau = h[:debut] + MARKER + h[fin:]
    with open(INDEX, 'w', encoding='utf-8') as f:
        f.write(nouveau)
    print('Ecrit : src/parts/i18n.js (%.0f Ko)' % (os.path.getsize(PART) / 1024))
    print('src/index.html : %d -> %d octets' % (len(h), len(nouveau)))


if __name__ == '__main__':
    main()

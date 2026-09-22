#!/usr/bin/env python3
"""wk_i18n.py — ecriture sure des traductions de projet Wikiaction.

⛔ POURQUOI CE MODULE
`translations` doit etre {lang: {title, description, solution, mobilization}}.
Une sequence (liste/tuple) de 3 elements passe inapercue a l'oeil — elle contient
du contenu valide — mais casse l'affichage : le frontend lit translations[lg].title.
Cette erreur a ete commise DEUX fois. Ce module la rend impossible.

Usage :
    from wk_i18n import translations, verifier

    tr = translations({
        'en': ("titre EN", "description EN", "solution EN", "mobilisation EN"),
        'es': (...),
    })
    verifier(tr)          # leve une exception si la structure est mauvaise
    json.dumps(tr)        # a passer dans l'UPDATE
"""
from typing import Any

LANGS = ('en', 'es', 'it', 'hi')


def translations(brut):
    """Convertit {lang: (titre, description, solution, mobilisation)} en objets.

    Accepte aussi {lang: {title, ...}} (deja au bon format) et le renvoie tel quel.
    Leve une exception des qu'un champ obligatoire manque.
    """
    out = {}
    for lg, val in brut.items():
        if isinstance(val, dict):
            obj = dict(val)
        elif isinstance(val, (tuple, list)):
            if len(val) != 4:
                raise ValueError(
                    "%s : attendu (titre, description, solution, mobilisation), recu %d element(s)"
                    % (lg, len(val)))
            obj = dict(zip(('title', 'description', 'solution', 'mobilization'), val))
        else:
            raise TypeError("%s : dict ou tuple attendu, recu %s" % (lg, type(val).__name__))

        for champ in ('title', 'description', 'solution', 'mobilization'):
            if not obj.get(champ):
                raise ValueError("%s : champ '%s' vide" % (lg, champ))
        if not isinstance(obj['title'], str):
            raise TypeError("%s : title doit etre une chaine" % lg)
        out[lg] = obj
    return out


def verifier(translations_):
    """Controle une structure deja en base (ou avant ecriture).

    Leve AssertionError si une langue n'est pas un objet avec un titre non vide.
    Retourne la liste des problemes (vide si tout va bien) sans lever, si strict=False.
    """
    problemes = []
    if not isinstance(translations_, dict):
        raise AssertionError("translations doit etre un dict, recu %s"
                             % type(translations_).__name__)
    for lg, val in translations_.items():
        if not isinstance(val, dict):
            problemes.append("%s est un %s (sequence interdite)" % (lg, type(val).__name__))
        elif not val.get('title'):
            problemes.append("%s sans 'title'" % lg)
        elif not val.get('description'):
            problemes.append("%s sans 'description'" % lg)
    if problemes:
        raise AssertionError('translations invalides : ' + ' ; '.join(problemes))
    return problemes


def depuis_base(valeur: Any):
    """Normalise ce que la base renvoie (str JSON, dict, ou sequence) en dict sur."""
    import json
    if isinstance(valeur, str):
        valeur = json.loads(valeur)
    if not isinstance(valeur, dict):
        raise AssertionError('translations illisible : %s' % type(valeur).__name__)
    return valeur


if __name__ == '__main__':
    # auto-test
    ok = translations({'en': ("Title", "Description", "Solution", "Mobilization")})
    assert isinstance(ok['en'], dict) and ok['en']['title'] == 'Title'
    verifier(ok)
    print('auto-test 1 : tuple converti -> OK')

    for mauvais in ({'en': ("a", "b", "c")},                       # 3 elements
                    {'en': ["a", "b", "c", "d"], 'es': {'title': ''}},  # titre vide
                    {'en': "texte"}):                              # ni dict ni sequence
        try:
            verifier(translations(mauvais))
            print('auto-test ECHEC : %r aurait du lever' % (mauvais,))
        except Exception as e:
            print('auto-test 2 : rejete -> %s' % str(e)[:64])

    try:
        verifier({'en': ["a", "b", "c"]})
        print('auto-test ECHEC : liste en base aurait du lever')
    except AssertionError as e:
        print('auto-test 3 : liste en base rejetee -> OK')
    print('module pret.')

#!/usr/bin/env python3
"""Invariants du frontend Wikiaction — verifies AVANT chaque deploiement.

Pourquoi : le fichier index.html est modifie par plusieurs personnes et plusieurs
machines. Un commit produit a partir d'une copie non a jour peut remettre en place
d'anciennes lignes et annuler silencieusement un correctif (arrive 3 fois le
2026-09-20 : URL d'API relatives, longueur du mot de passe, libelle des bulles).

Principe : chaque entree declare un motif qui DOIT etre present (ou absent).
Si un invariant casse, le deploiement est refuse avec un message explicite.

Utilisation en urgence : ajouter --force a la commande de deploiement.
"""

# (motif, doit_etre_present, explication)
INVARIANTS = [
    ("fetch('/", False,
     "appel API en URL relative : sur Cloudflare Pages il interroge le site statique, "
     "qui renvoie du HTML -> 'Error loading profile' et messagerie cassee"),
    ('fetch("/', False,
     "appel API en URL relative (guillemets doubles)"),
    ("fetch(`/", False,
     "appel API en URL relative (backticks)"),

    ("fetch(API + '/user/public-profile", True,
     "le profil public doit passer par API + '/...'"),
    ("fetch(API + '/message/", True,
     "la messagerie doit passer par API + '/...'"),

    ("'Min. 6", False,
     "le formulaire de mot de passe annonce 6 caracteres alors que le serveur en exige 8"),
    ('minlength="8"', True,
     "le champ mot de passe doit exiger 8 caracteres"),
    ("password.length < 8", True,
     "le formulaire d'engagement doit exiger 8 caracteres"),

    ("width: max-content", True,
     "libelle des bulles : sans largeur fixee il se replie en colonne ou deborde de l'ecran"),
    ("white-space: normal", True,
     "libelle des bulles : 'nowrap' fait deborder le texte hors de l'ecran"),

    ("'projects.map-title'", True,
     "la cle i18n du titre de la carte est absente (le titre s'affiche brut)"),

    ("project/bubbleData", True,
     "l'accueil doit utiliser l'endpoint allege /project/bubbleData"),
    ("project/listData", True,
     "la liste doit utiliser l'endpoint allege /project/listData"),
]


def check_html(html, label='index.html'):
    """Verifie les invariants sur le contenu d'un index.html. Retourne (ok, problemes)."""
    problemes = []
    for motif, doit_present, explication in INVARIANTS:
        present = motif in html
        if doit_present and not present:
            problemes.append("MANQUE  %-32s -> %s" % (motif[:32], explication))
        elif not doit_present and present:
            problemes.append("REVENU  %-32s -> %s" % (motif[:32], explication))
    return (len(problemes) == 0), problemes


def check_folder(folder):
    """Verifie un dossier de deploiement (prod/, staging/). Retourne (ok, problemes)."""
    import os
    path = os.path.join(folder, 'index.html')
    if not os.path.isfile(path):
        return False, ['index.html introuvable dans %s' % folder]
    with open(path, encoding='utf-8') as f:
        return check_html(f.read(), folder)


def report(ok, problemes, label):
    """Affiche le resultat. Retourne ok (utilisable directement)."""
    if ok:
        print('  Invariants OK (%d controles)' % len(INVARIANTS))
        return True
    print('')
    print('  ⛔ DEPLOIEMENT REFUSE — %s a regresse :' % label)
    for p in problemes:
        print('     ' + p)
    print('')
    print('  Ces motifs correspondent a des correctifs deja appliques. La version locale')
    print('  a probablement ete editee depuis une copie non a jour du depot.')
    print('  Corriger, ou forcer avec --force si c\'est volontaire.')
    return False
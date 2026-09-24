#!/usr/bin/env python3
"""Phase 3 — extraction d'un domaine JS du monolithe vers src/parts/js/<nom>.js.

GENERIQUE et REUTILISABLE : les tranches sont declarees dans SLICES, ancrees sur
des NOMS DE FONCTIONS (jamais sur des numeros de ligne, qui bougent).

    debut : premiere fonction de la tranche (incluse)
    fin   : fonction SUIVANTE, exclue — la tranche s'arrete juste avant sa ligne

Le span extrait est CONTIGU : tout ce qui se trouve entre les deux ancres part
avec lui (variables, commentaires, fonctions intercalees). Comme le marqueur est
remplace au build exactement a la meme position, la sortie assemblee doit rester
**identique caractere pour caractere** — c'est la condition de surete, verifiee
apres chaque extraction par comparaison d'empreinte.

Usage :
    python3 tools/wk-extract-slice.py project-flow           # applique
    python3 tools/wk-extract-slice.py project-flow --check   # plan seulement
    python3 tools/wk-extract-slice.py --liste                # tranches connues
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, 'src', 'index.html')

SLICES = {
    # Flux projet : assistant de creation (cp*), detail projet, actions,
    # publication, QR, onglet traductions.
    'project-flow': dict(debut='cpAddActionToEdit', fin='awUpdateProgress'),
    # Admin : helpers + page de pilotage interne.
    'admin': dict(debut='admKey', fin='stFiche'),
    # Messagerie : sondage, conversations, recherche, chat, envoi, badge.
    'messaging': dict(debut='msgStartConvPolling', fin='initAddressAutocomplete'),
    # Accueil : graphique a bulles (init, couleurs, chargement, animation).
    'bubbles': dict(debut='initBubbles', fin='showProjectSigners'),
    # --- Tranches du script final : le reste du JS, decoupe en 3 parties
    # contiguës, nommees par leur contenu dominant (les domaines s'y entrelacent,
    # d'ou des noms de plages plutot que de domaines purs).
    'core': dict(debut='checkMobile', fin='cpGoToActionStep'),
    'wizard-and-actions': dict(debut='cpGoToActionStep', fin='downloadIcs'),
    'views-and-search': dict(debut='downloadIcs', fin='__fin_script__'),
}


def declaration(h, nom):
    """Offset du debut d'une declaration de premier niveau `nom`.

    ⚠️ Une declaration peut se trouver sur la MEME ligne qu'un marqueur
    d'inclusion deja insere — c'est le cas quand un span precedent se terminait
    au debut de cette ligne :

        @@INCLUDE:parts/js/core.js@@        function cpGoToActionStep(step) {

    L'ancre doit rester trouvable dans ce cas (sinon l'extraction suivante echoue
    avec « fonction introuvable »), et l'offset renvoye doit se situer APRES le
    marqueur : le nouveau marqueur sera insere la, sans toucher au precedent.
    """
    motif = (r'(?m)^(?:@@INCLUDE:[A-Za-z0-9_./-]+@@)*\s*(?:async\s+)?function\s+%s\s*\('
             % re.escape(nom))
    m = re.search(motif, h)
    if not m:
        sys.exit('⛔ fonction introuvable : %s' % nom)
    # plusieurs marqueurs peuvent etre colles en tete de ligne : on se place apres
    # le dernier, pour ne modifier aucun des precedents.
    prefixe = re.match(r'(?:@@INCLUDE:[A-Za-z0-9_./-]+@@)+', m.group(0))
    base = m.start() + (prefixe.end() if prefixe else 0)
    return h.rfind('\n', 0, base) + 1 if not prefixe else base


def fin_script(h):
    """Offset de la ligne du `</script>` FINAL.

    Borne sure pour la derniere tranche : elle s'arrete avant la fermeture du
    bloc, donc les balises de fin de document ne partent pas dans le morceau.
    """
    i = h.rindex('</script>')
    return h.rfind('\n', 0, i) + 1


def main():
    if '--liste' in sys.argv or len(sys.argv) < 2:
        print('tranches connues :')
        for k, v in SLICES.items():
            print('  %-16s de %s a %s (exclu)' % (k, v['debut'], v['fin']))
        return
    nom = sys.argv[1]
    if nom not in SLICES:
        sys.exit('⛔ tranche inconnue : %s (voir --liste)' % nom)
    conf = SLICES[nom]
    part = os.path.join(ROOT, 'src', 'parts', 'js', '%s.js' % nom)
    marker = '@@INCLUDE:parts/js/%s.js@@' % nom

    h = open(INDEX, encoding='utf-8').read()
    if marker in h:
        print('Deja extrait (« %s » present) : rien a faire.' % nom)
        return
    debut = declaration(h, conf['debut'])
    fin = fin_script(h) if conf['fin'] == '__fin_script__' else declaration(h, conf['fin'])
    assert debut < fin, 'bornes inversees'
    span = h[debut:fin]
    nb = len(re.findall(r'(?m)^\s*(?:async\s+)?function\s+\w+\s*\(', span))
    print('Tranche « %s » : offsets %d..%d' % (nom, debut, fin))
    print('  %.0f Ko, %d lignes, %d fonctions de premier niveau' % (
        len(span.encode('utf-8')) / 1024, span.count('\n') + 1, nb))
    print('  debut : %r' % span.split('\n')[0][:70])
    print('  fin   : %r' % span.rstrip().split('\n')[-1][:70])
    assert span.lstrip().startswith(('function', 'async function')), 'la tranche ne commence pas par une fonction'
    if '--check' in sys.argv:
        print('--check : rien ecrit.')
        return
    os.makedirs(os.path.dirname(part), exist_ok=True)
    with open(part, 'w', encoding='utf-8') as f:
        f.write(span)
    nouveau = h[:debut] + marker + h[fin:]
    with open(INDEX, 'w', encoding='utf-8') as f:
        f.write(nouveau)
    print('Ecrit : src/parts/js/%s.js (%.0f Ko)' % (nom, os.path.getsize(part) / 1024))
    print('src/index.html : %d -> %d caracteres' % (len(h), len(nouveau)))


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Build deterministe du frontend Wikiaction : src/ -> prod/ et staging/.

POURQUOI CE SCRIPT EXISTE
Le frontend etait trois copies du meme fichier de 803 Ko (`prod/`, `staging/`,
`maintenance/`), patchees a la main. Chaque correctif devait etre applique deux
fois, et un commit produit depuis une copie non a jour annulait silencieusement
un correctif deja livre (arrive trois fois). Avec une source unique + ce build,
la classe de bug disparait : on edite `src/`, le build ecrit les deux cibles.

PHASE 3 — INCLUSIONS
`src/index.html` peut contenir des marqueurs `@@INCLUDE:parts/fichier.js@@`.
Le build les remplace par le contenu du fichier (recursivement) et ecrit un HTML
AUTONOME : la production reste un seul fichier, aucun chargement au runtime, donc
aucun changement de comportement ni de coupure reseau possible.
`src/parts/` n'est PAS deploye : c'est du source.
Un marqueur non resolu est une erreur fatale (il produirait un HTML avec
`@@INCLUDE...@@` en clair dans le JS, donc une erreur de syntaxe : on echoue ici,
avant tout deploiement).

GARANTIES
- Refuse de construire si un invariant ou la syntaxe JS du HTML ASSEMBLE est casse.
- Verifie apres ecriture que chaque fichier est BYTE POUR BYTE ce que src/ produit.
- `--check` ne modifie rien et sort en erreur si une cible a derive de src/ :
  c'est le detecteur de derive utilise par la CI (quelqu'un a edite prod/ a la
  main au lieu d'editer src/ ?).
- Garde anti-perte : refuse d'ecraser un artefact edite a la main depuis le
  dernier build (`tools/.build-manifest.json`).

Usage :
    python3 tools/wk-build.py            # ecrit prod/ et staging/
    python3 tools/wk-build.py --check    # detecte la derive, n'ecrit rien
    python3 tools/wk-build.py --force    # ecrase un artefact edite a la main
"""
import hashlib
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src')
TARGETS = ('prod', 'staging')
PARTS = 'parts'          # source seule, jamais deployee
# maintenance/ n'est pas construit : c'est une page autonome servie par
# tools/wk-maintenance.py, pas la coquille SPA.
MARQUEUR = re.compile(r'@@INCLUDE:([A-Za-z0-9_./-]+)@@')


def sha_bytes(b):
    return hashlib.sha256(b).hexdigest()


def sha(p):
    return sha_bytes(open(p, 'rb').read())


def resoudre(contenu, origine, profondeur=0):
    """Remplace les marqueurs d'inclusion par le contenu des fichiers."""
    assert profondeur < 10, 'inclusions imbriquees trop profondes (boucle ?) depuis %s' % origine

    def rempl(m):
        rel = m.group(1)
        chemin = os.path.join(SRC, rel)
        if not os.path.isfile(chemin):
            sys.exit('⛔ %s : inclusion introuvable -> %s' % (origine, rel))
        texte = open(chemin, encoding='utf-8').read()
        return resoudre(texte, rel, profondeur + 1)

    return MARQUEUR.sub(rempl, contenu)


def injecter_langues(texte):
    """Remplace les jetons de langue par la liste de src/languages.json.

    C'est ce qui rend l'ajout d'une langue « zero code » : le JS recoit la liste
    au build, il ne la connait pas en dur.
    """
    conf = json.load(open(os.path.join(SRC, 'languages.json'), encoding='utf-8'))
    liste = '[' + ', '.join("'%s'" % lg for lg in conf['langues']) + ']'
    texte = texte.replace('___LANGUES___', liste)
    texte = texte.replace('___LANGUE_DEFAUT___', "'%s'" % conf['defaut'])
    texte = texte.replace('___DICT_URLS___',
                          json.dumps(lire_urls_dict(), ensure_ascii=False, sort_keys=True))
    for jeton in ('___LANGUES___', '___LANGUE_DEFAUT___', '___DICT_URLS___'):
        if jeton in texte:
            sys.exit('⛔ jeton non resolu : %s' % jeton)
    return texte


def lire_urls_dict():
    """Table langue -> adresse versionnee des dictionnaires charges a la demande.

    ⛔ Garde-fou : chaque langue declaree doit avoir SON dictionnaire. Sans ce
    controle, une langue s'afficherait en francais sans que rien ne le signale.
    """
    chemin = os.path.join(SRC, 'parts', 'dict', '_urls.json')
    conf = json.load(open(os.path.join(SRC, 'languages.json'), encoding='utf-8'))
    if not os.path.isfile(chemin):
        sys.exit('⛔ %s absent : lancer tools/wk-extract-dict.py' % chemin)
    urls = json.load(open(chemin, encoding='utf-8'))
    manquantes = [lg for lg in conf['langues'] if lg != conf['defaut'] and lg not in urls]
    if manquantes:
        sys.exit('⛔ dictionnaire(s) externe(s) absent(s) : %s' % ', '.join(manquantes))
    return urls


def fichiers_dict():
    """Dictionnaires externes : (chemin relatif dans la cible, chemin source)."""
    out = []
    for lg, url in sorted(lire_urls_dict().items()):
        nom = url.split('/')[-1]
        src = os.path.join(SRC, 'parts', 'dict', nom)
        if not os.path.isfile(src):
            sys.exit('⛔ dictionnaire de %s introuvable : %s' % (lg, src))
        out.append((os.path.join('i18n', nom), src))
    return out


def fichiers_deployes():
    """Tout ce que la cible doit contenir : les fichiers de src/ + les dictionnaires."""
    return sorted(fichiers_src() + [rel for rel, _ in fichiers_dict()])


def contenu_attendu(rel):
    """Contenu (types str/bytes) que la cible DOIT contenir pour ce fichier source."""
    # Les dictionnaires charges a la demande vivent dans src/parts/dict/ mais se
    # deploient dans i18n/ : leur source n'est pas a la racine de src/.
    if rel.startswith('i18n' + os.sep):
        p = os.path.join(SRC, 'parts', 'dict', os.path.basename(rel))
        if not os.path.isfile(p):
            sys.exit('⛔ dictionnaire source introuvable : %s' % p)
        return open(p, 'rb').read()
    p = os.path.join(SRC, rel)
    if rel.endswith('.html'):
        brut = open(p, encoding='utf-8').read()
        assemble = resoudre(brut, rel)
        if MARQUEUR.search(assemble):
            sys.exit('⛔ marqueur non resolu dans %s' % rel)
        return injecter_langues(assemble)
    return open(p, 'rb').read()


MANIFESTE = os.path.join(ROOT, 'tools', '.build-manifest.json')


def lire_manifeste():
    """Empreintes des artefacts tels que le DERNIER build les a ecrits.

    Sert a distinguer deux situations qui se ressemblent :
    - src/ a change, l'artefact est simplement en retard  -> ecraser (normal) ;
    - l'artefact a ete edite a la main depuis le dernier build -> REFUSER
      (sinon le build efface ce travail en silence, ce qui est arrive le
      2026-09-23 avec la page /admin/stack).
    """
    if os.path.isfile(MANIFESTE):
        try:
            return json.load(open(MANIFESTE, encoding='utf-8'))
        except Exception:
            return {}
    return {}


def ecrire_manifeste():
    data = {}
    for rel in fichiers_src():
        c = contenu_attendu(rel)
        data[rel] = sha_bytes(c if isinstance(c, bytes) else c.encode('utf-8'))
    with open(MANIFESTE, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=1, sort_keys=True)


def fichiers_src():
    """Fichiers de src/ qui partent en production (parts/ exclu)."""
    out = []
    for dp, dn, fn in os.walk(SRC):
        dn[:] = [d for d in dn if not d.startswith('.')]
        if os.path.relpath(dp, SRC).split(os.sep)[0] == PARTS:
            continue
        for f in fn:
            if f.startswith('.'):
                continue
            out.append(os.path.relpath(os.path.join(dp, f), SRC))
    return sorted(out)


def editions_manuelles(manifeste):
    """Artefacts modifies a la main : ni le contenu attendu, ni celui du dernier build."""
    suspects = []
    for t in TARGETS:
        for rel in fichiers_src():
            b = os.path.join(ROOT, t, rel)
            if not os.path.isfile(b):
                continue
            attendu_src = contenu_attendu(rel)
            if not isinstance(attendu_src, bytes):
                attendu_src = attendu_src.encode('utf-8')
            if sha(b) == sha_bytes(attendu_src):
                continue
            dernier = manifeste.get(rel)
            if dernier and sha(b) != dernier:
                suspects.append('%s/%s' % (t, rel))
    return suspects


def controles():
    """Refuse de construire sur des controles casses (sur le HTML ASSEMBLE)."""
    sys.path.insert(0, os.path.join(ROOT, 'tools'))
    from wk_invariants import check_functions, check_html, report
    assemble = contenu_attendu('index.html')
    ok, problemes = check_html(assemble, 'src (assemble)')
    if not report(ok, problemes, 'src'):
        return False
    # Le source des fonctions n'est pas dans le HTML assemble : controle a part.
    ok, problemes = check_functions(os.path.join(ROOT, 'src'))
    if not report(ok, problemes, 'src/functions'):
        return False
    from importlib import import_module
    mod = import_module('wk-check-inline-js')
    return mod.check_texte(assemble, 'src/index.html (assemble)')


def derive(target):
    """Fichiers ou la cible differe de ce que src/ produit (ou manque / en trop)."""
    diffs = []
    src_files = fichiers_deployes()
    for rel in src_files:
        b = os.path.join(ROOT, target, rel)
        if not os.path.isfile(b):
            diffs.append(rel)
            continue
        attendu = contenu_attendu(rel)
        if not isinstance(attendu, bytes):
            attendu = attendu.encode('utf-8')
        if open(b, 'rb').read() != attendu:
            diffs.append(rel)
    cible = os.path.join(ROOT, target)
    for dp, dn, fn in os.walk(cible):
        dn[:] = [d for d in dn if not d.startswith('.')]
        for f in fn:
            if f.startswith('.'):
                continue
            rel = os.path.relpath(os.path.join(dp, f), cible)
            if rel not in src_files:
                diffs.append('%s (en trop, absent de src/)' % rel)
    return diffs


def main():
    check_only = '--check' in sys.argv
    if not os.path.isdir(SRC):
        sys.exit('src/ introuvable : rien a construire.')
    fichiers = fichiers_deployes()

    if check_only:
        ko = False
        for t in TARGETS:
            diffs = derive(t)
            if diffs:
                ko = True
                print('⛔ %s a derive de src/ :' % t)
                for d in diffs[:20]:
                    print('   -', d)
                if len(diffs) > 20:
                    print('   ... et %d autre(s)' % (len(diffs) - 20))
            else:
                print('  %-8s a jour (%d fichier(s))' % (t, len(fichiers)))
        if ko:
            sys.exit('⛔ Derive detectee. Editer src/ puis lancer tools/wk-build.py '
                     '— ne jamais modifier prod/ ou staging/ a la main.')
        print('Aucune derive : prod/ et staging/ correspondent a ce que src/ produit')
        return

    print('Controles avant construction (sur le HTML assemble) :')
    if not controles():
        sys.exit('⛔ Controles casses : construction refusee.')

    # ⛔ Garde-fou anti-perte : un artefact modifie A LA MAIN depuis le dernier
    # build serait ecrase ici, en silence. On refuse et on demande de porter le
    # changement dans src/ (c'est arrive le 2026-09-23 : page /admin/stack).
    manifeste = lire_manifeste()
    suspects = editions_manuelles(manifeste)
    if suspects and '--force' not in sys.argv:
        print('')
        print('⛔ prod/ ou staging/ a ete modifie a la main depuis le dernier build :')
        for s in suspects[:10]:
            print('   -', s)
        print('')
        print('   Le build ECRASERAIT ce travail. Porte la modification dans src/ puis relance :')
        print('     git show HEAD:%s | diff - src/index.html     # voir ce qui est en jeu' % suspects[0])
        print('     git diff <commit-avant>..<commit-apres> -- prod/index.html > /tmp/x.diff')
        print('     git apply /tmp/src.diff && python3 tools/wk-build.py')
        print('   Ecraser deliberement (le travail sera perdu) : ajouter --force')
        sys.exit('⛔ Construction refusee pour ne rien perdre.')

    for t in TARGETS:
        cible = os.path.join(ROOT, t)
        os.makedirs(cible, exist_ok=True)
        ecrits, inchanges = 0, 0
        for rel in fichiers:
            b = os.path.join(cible, rel)
            os.makedirs(os.path.dirname(b), exist_ok=True)
            attendu = contenu_attendu(rel)
            if not isinstance(attendu, bytes):
                attendu = attendu.encode('utf-8')
            if os.path.isfile(b) and open(b, 'rb').read() == attendu:
                inchanges += 1
                continue
            with open(b, 'wb') as f:
                f.write(attendu)
            ecrits += 1
        # Elagage : un dictionnaire dont l'empreinte a change (nouveau SEL ou
        # contenu modifie) laisse son ancien fichier derriere lui. Le build ne
        # doit pas seulement ecrire les fichiers attendus, il doit aussi retirer
        # ceux qui ne le sont plus, sinon `--check` (et donc la CI) refuse le
        # commit pour un fichier « en trop » que personne n'a ecrit a la main.
        # On ne touche QU'AUX fichiers presents dans la liste des dictionnaires
        # generates : tout le reste de l'arborescence est laisse intact.
        attendus = set(fichiers)
        purges = 0
        for dp, dn, fn in os.walk(cible):
            for f in fn:
                if f.startswith('.'):
                    continue
                rel = os.path.relpath(os.path.join(dp, f), cible)
                if rel in attendus:
                    continue
                if os.path.dirname(rel) != 'i18n' or not re.match(r'^[a-z]{2}\.[0-9a-f]{8}\.js$', f):
                    continue
                os.remove(os.path.join(dp, f))
                purges += 1
        print('  %-8s %2d fichier(s) ecrit(s), %2d inchange(s)%s'
              % (t, ecrits, inchanges,
                 ', %d ancien(s) dictionnaire(s) retire(s)' % purges if purges else ''))

    restant = [d for t in TARGETS for d in derive(t)]
    if restant:
        sys.exit('⛔ Derive apres construction : %s' % restant[:5])
    ecrire_manifeste()
    print('Build termine : prod/ et staging/ correspondent a src/, octet pour octet.')


if __name__ == '__main__':
    main()

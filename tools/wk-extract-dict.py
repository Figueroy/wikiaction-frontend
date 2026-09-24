#!/usr/bin/env python3
"""Phase 4 (poids) — sortir les dictionnaires du fichier servi.

PROBLEME : `src/parts/i18n.js` contient les CINQ langues. Le fichier servi les
embarque toutes, donc un visiteur quebecois telecharge aussi l'italien et le
hindi. Mesure : 839 Ko -> 653 Ko brut, 173 Ko -> 130 Ko compresse, soit **25%**
du poids transfere qui ne sert a personne.

CE QUE FAIT CE SCRIPT
  1. Extrait les langues AUTRES que la langue par defaut vers
     `src/parts/dict/<lang>.<empreinte>.js` — un fichier autonome qui s'enregistre :
         window.__enregistrerDictionnaire('it', { ... });
  2. Les retire de `src/parts/i18n.js`. Le francais RESTE en place : c'est le
     repli quand une cle manque, il ne doit jamais dependre du reseau.
  3. Ecrit `src/parts/dict/_urls.json` (langue -> adresse versionnee), que le
     build injecte dans la page.

⛔ Le nom du fichier porte l'empreinte de son contenu : cache pour toujours sans
jamais servir une version perimee.  ⛔ Idempotent.
⛔ Changer SEL (voir plus bas) renomme TOUS les dictionnaires : c'est la maniere
d'invalider les caches des navigateurs qui auraient garde une reponse sous une
ancienne adresse.  Relancer ce script suffit (il re-empreinte les fichiers sortis,
meme quand i18n.js ne contient plus les autres langues).
"""
import hashlib
import json
import os
import re
import subprocess
import sys

# ⛔ SEL D'EMPREINTE — a changer UNE FOIS, volontairement.
# Le nom du fichier = sha256(SEL + contenu). Changer le sel renomme TOUS les
# dictionnaires d'un coup, ce qui invalide les caches des navigateurs qui auraient
# garde une reponse sous les anciennes adresses.
# A change le 2026-09-24 : pendant la panne du repli SPA, la coquille HTML a pu etre
# servie (et mise en cache, en-tete immutable) A LA PLACE d'un dictionnaire. Les
# adresses changeant, ces navigateurs ne demanderont plus jamais les anciennes.
SEL = 'sel-2026-09-24'

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
I18N = os.path.join(ROOT, 'src', 'parts', 'i18n.js')
DICT = os.path.join(ROOT, 'src', 'parts', 'dict')
NODE = os.path.expanduser('~/.nvm/versions/node/v20.20.2/bin/node')


def langue_defaut():
    conf = json.load(open(os.path.join(ROOT, 'src', 'languages.json'), encoding='utf-8'))
    return conf['defaut']


def span_objet(texte, i):
    """Fin (exclue) de l'objet qui commence a l'accolade `i`."""
    prof = 0
    for j in range(i, len(texte)):
        if texte[j] == '{':
            prof += 1
        elif texte[j] == '}':
            prof -= 1
            if prof == 0:
                return j + 1
    raise ValueError('accolade non fermee')


def prochaine_entree(corps, defaut):
    """Premiere entree `lang: { ... }` (ou `lang: identifiant`) autre que le defaut."""
    for cle in re.finditer(r'\n([ \t]*)([a-zA-Z_]{2,7})\s*:\s*', corps):
        lang = cle.group(2)
        if lang == defaut:
            continue
        debut = cle.end()
        if debut >= len(corps):
            continue
        if corps[debut] == '{':
            fin = span_objet(corps, debut)
            return cle, lang, corps[debut:fin], fin
        nb = re.match(r'[A-Za-z_][A-Za-z0-9_]*\s*,?', corps[debut:])
        if nb:
            return cle, lang, None, debut + nb.end()
    return None


def extraire(texte, defaut):
    """Retourne (nouveau texte, {langue: source de l'objet})."""
    blocs = {}
    m = re.search(r'^([ \t]*)(const|var|let)\s+hi_TRANSLATIONS\s*=\s*\{', texte, re.M)
    if m:
        i = texte.index('{', m.end() - 1)
        fin = span_objet(texte, i)
        blocs['hi'] = texte[i:fin]
        fin_dec = fin + 1 if texte[fin:fin + 1] == ';' else fin
        texte = texte[:m.start()] + texte[fin_dec:]

    m = re.search(r'^([ \t]*)(const|var|let)\s+TRANSLATIONS\s*=\s*\{', texte, re.M)
    if not m:
        raise SystemExit('⛔ declaration TRANSLATIONS introuvable')
    i = texte.index('{', m.end() - 1)
    fin = span_objet(texte, i)
    corps = texte[i + 1:fin]

    # ⛔ Chaque retrait invalide les decalages : on repart de zero a chaque tour.
    while True:
        entree = prochaine_entree(corps, defaut)
        if not entree:
            break
        cle, lang, bloc, fin_valeur = entree
        if bloc is not None and lang not in blocs:
            blocs[lang] = bloc
        apres = corps[fin_valeur:fin_valeur + 1]
        fin_entree = fin_valeur + 1 if apres == ',' else fin_valeur
        corps = corps[:cle.start()] + corps[fin_entree:]

    return texte[:i + 1] + corps + texte[fin:], blocs


def ecrire(lang, bloc, dic):
    contenu = ("// Genere par tools/wk-extract-dict.py — ne pas editer a la main.\n"
               "// Ne pas renommer : le nom du fichier porte l'empreinte de son contenu.\n"
               "// Dictionnaire %s, charge a la demande (absent du fichier servi).\n"
               "window.__enregistrerDictionnaire('%s', %s);\n" % (lang, lang, bloc))
    empreinte = hashlib.sha256((SEL + contenu).encode('utf-8')).hexdigest()[:8]
    chemin = os.path.join(dic, '%s.%s.js' % (lang, empreinte))
    if not os.path.exists(chemin):
        open(chemin, 'w', encoding='utf-8').write(contenu)
    for f in os.listdir(dic):
        if f.startswith(lang + '.') and f != os.path.basename(chemin):
            os.remove(os.path.join(dic, f))
    return '/i18n/%s.%s.js' % (lang, empreinte), chemin


def renommer(dic):
    """Dictionnaires deja sortis : recalcule leur empreinte avec le sel courant.

    Sans ce chemin, changer SEL resterait sans effet — l'extraction ne se rejoue pas
    (i18n.js ne contient plus les autres langues), donc les adresses ne changeraient
    jamais et un navigateur garderait l'ancienne.
    """
    chemin_urls = os.path.join(dic, '_urls.json')
    urls = json.load(open(chemin_urls, encoding='utf-8')) if os.path.exists(chemin_urls) else {}
    if not urls:
        raise SystemExit('⛔ %s absent ou vide : rien a re-empreinter' % chemin_urls)
    nouveau = {}
    for lang in sorted(urls):
        ancien = os.path.join(dic, os.path.basename(urls[lang]))
        if not os.path.exists(ancien):
            raise SystemExit('⛔ dictionnaire introuvable : %s' % ancien)
        contenu = open(ancien, encoding='utf-8').read()
        empreinte = hashlib.sha256((SEL + contenu).encode('utf-8')).hexdigest()[:8]
        cible = os.path.join(dic, '%s.%s.js' % (lang, empreinte))
        etat = 'inchange'
        if cible != ancien:
            os.replace(ancien, cible)
            etat = 'etait %s' % os.path.basename(ancien)
        print('  %-3s -> %-26s (%s)' % (lang, '/i18n/' + os.path.basename(cible), etat))
        nouveau[lang] = '/i18n/%s.%s.js' % (lang, empreinte)
    if nouveau != urls:
        json.dump(nouveau, open(chemin_urls, 'w', encoding='utf-8'),
                  ensure_ascii=False, indent=2, sort_keys=True)
        print('  _urls.json reecrit (sel = %s)' % SEL)
    else:
        print('  empreintes deja a jour (sel = %s)' % SEL)
    return nouveau


def main():
    defaut = langue_defaut()
    texte = open(I18N, encoding='utf-8').read()
    if 'hi_TRANSLATIONS' not in texte:
        # Deja sortis : plus rien a extraire, mais on peut re-empreinter (changement de SEL).
        print('  dictionnaires : deja sortis — re-empreinte')
        renommer(DICT)
        return

    nouveau, blocs = extraire(texte, defaut)
    if len(blocs) < 2:
        raise SystemExit('⛔ dictionnaires etrangers introuvables : structure inattendue '
                         '(trouve : %s)' % sorted(blocs))

    tmp = '/tmp/i18n-apres.js'
    open(tmp, 'w', encoding='utf-8').write(nouveau)
    if not os.path.exists(NODE):
        raise SystemExit('⛔ node introuvable : %s' % NODE)
    r = subprocess.run([NODE, '--check', tmp], capture_output=True, text=True)
    if r.returncode != 0:
        raise SystemExit('⛔ le fichier restant ne compile pas :\n%s' % r.stderr[:400])

    os.makedirs(DICT, exist_ok=True)
    urls = {}
    for lang in sorted(blocs):
        urls[lang], chemin = ecrire(lang, blocs[lang], DICT)
        print('  %-3s -> %-26s %d Ko' % (lang, urls[lang], os.path.getsize(chemin) // 1024))
    json.dump(urls, open(os.path.join(DICT, '_urls.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=2, sort_keys=True)

    avant = len(texte.encode('utf-8'))
    open(I18N, 'w', encoding='utf-8').write(nouveau)
    print('  i18n.js : %d Ko -> %d Ko (%d Ko de source en moins)'
          % (avant // 1024, len(nouveau.encode('utf-8')) // 1024,
             (avant - len(nouveau.encode('utf-8'))) // 1024))
    print('  langues sorties : %s' % ', '.join(sorted(urls)))


if __name__ == '__main__':
    main()

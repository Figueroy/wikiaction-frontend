#!/usr/bin/env python3
"""Ajoute/modifie des cles i18n Wikiaction, dans les DEUX endroits qui les portent.

POURQUOI CE SCRIPT EXISTE
Une cle existe en `fr` dans `src/parts/i18n.js` (inline, repli de `t()`) et, pour
en/es/it/hi, dans `src/parts/dict/<lang>.<empreinte>.js`. Le nom du fichier de
dictionnaire porte **l'empreinte de son contenu** : editer le fichier a la main
laisse l'ancienne empreinte en place, donc soit le cache `immutable` continue de
servir la vieille version, soit le build echoue sur un dictionnaire absent.
Faire les trois operations a la main (reecrire, renommer, mettre a jour
`_urls.json`) est exactement le genre de tache qu'on rate une fois sur deux.

CE QUE FAIT LE SCRIPT
  1. `fr`  : remplace la ligne de la cle dans `i18n.js`, ou l'insere apres l'ancre
             declaree dans `_apres`.
  2. autres: lit le dictionnaire en l'EVALUANT dans node avec un `window` simule
             (ce sont des litteraux JS a guillemets simples, `json.loads` echoue
             dessus), applique les memes regles, puis reecrit via la meme fonction
             d'ecriture que `tools/wk-extract-dict.py` (empreinte dans le nom,
             suppression de l'ancien fichier) et met a jour `_urls.json`.

USAGE
    python3 patch-i18n.py valeurs.json
    python3 tools/wk-build.py            # OBLIGATOIRE ensuite

valeurs.json :
    {
      "fr": {"about.data-item5": "..."},
      "en": {"about.data-item5": "..."},
      "es": {...}, "it": {...}, "hi": {...},
      "_apres": {"about.data-item5": "about.data-item4"}
    }
`_apres` sert uniquement aux cles ABSENTES (insertion apres l'ancre nommee).
Les assertions refusent d'ecrire si une cle attendue manque, si l'ancre est
introuvable, ou si une valeur n'est pas une chaine : aucun patch partiel.

⛔ Le texte de repli en dur dans le gabarit HTML (`src/parts/html/*.html`) doit
etre mis a jour separement : c'est ce que voient les robots, qui n'executent pas
le JS. Une correction seulement i18n laisse une version fausse indexee.
"""
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
I18N = os.path.join(ROOT, 'src', 'parts', 'i18n.js')
DICT = os.path.join(ROOT, 'src', 'parts', 'dict')


def node():
    """node est hors PATH sur les machines Hermes (nvm)."""
    trouve = shutil.which('node')
    if trouve:
        return trouve
    base = os.path.expanduser('~/.nvm/versions/node')
    if os.path.isdir(base):
        for v in sorted(os.listdir(base), reverse=True):
            p = os.path.join(base, v, 'bin', 'node')
            if os.path.isfile(p):
                return p
    sys.exit('⛔ node introuvable (nvm non source)')


NODE = node()


def js_echappe(v):
    """Echappement d'une chaine pour un litteral JS a guillemets simples.

    Les sauts de ligne doivent etre echappes : `conditions.body` (conditions
    d'utilisation, un bloc HTML multi-ligne) contient des \n. Sans ce
    remplacement, le dictionnaire ecrit porte un vrai saut de ligne dans un
    litteral a guillemets simples : le fichier est invalide en JS, la langue ne
    se charge plus, et `t()` retombe silencieusement sur le francais.
    """
    return (v.replace('\\', '\\\\')
             .replace("'", "\\'")
             .replace('\r', '\\r')
             .replace('\n', '\\n'))


def patch_fr(valeurs, apres):
    lignes = io.open(I18N, encoding='utf-8').read().split('\n')
    faits = set()
    cles = set(valeurs)
    for i, l in enumerate(lignes):
        m = re.match(r"^(\s*)'([^']+)':\s*'", l)
        if m and m.group(2) in cles:
            lignes[i] = "%s'%s': '%s'," % (m.group(1), m.group(2), js_echappe(valeurs[m.group(2)]))
            faits.add(m.group(2))
    for cle in sorted(cles - faits):
        ancre = apres.get(cle)
        assert ancre, 'cle FR absente et sans ancre declaree : %s' % cle
        for i, l in enumerate(lignes):
            m = re.match(r"^(\s*)'%s':\s*'" % re.escape(ancre), l)
            if m:
                lignes.insert(i + 1, "%s'%s': '%s'," % (m.group(1), cle, js_echappe(valeurs[cle])))
                faits.add(cle)
                break
    manquantes = sorted(cles - faits)
    assert not manquantes, 'cles FR non appliquees : %s' % manquantes
    io.open(I18N, 'w', encoding='utf-8').write('\n'.join(lignes))
    print('  fr : %d cle(s) -> i18n.js' % len(faits))


def ecrire_dict(lang, obj):
    """Reproduit `ecrire()` de tools/wk-extract-dict.py : contenu -> empreinte -> fichier.

    La coherence avec le generateur n'est pas cosmetique : si le format s'ecarte,
    une re-extraction ulterieure produirait une autre empreinte pour le meme
    contenu et invaliderait le cache pour rien.
    """
    corps = ',\n'.join("                '%s': '%s'" % (js_echappe(k), js_echappe(v))
                       for k, v in obj.items())
    contenu = ("// Genere par tools/wk-extract-dict.py — ne pas editer a la main.\n"
               "// Ne pas renommer : le nom du fichier porte l'empreinte de son contenu.\n"
               "// Dictionnaire %s, charge a la demande (absent du fichier servi).\n"
               "window.__enregistrerDictionnaire('%s', {\n%s\n});\n" % (lang, lang, corps))
    emp = hashlib.sha256(contenu.encode('utf-8')).hexdigest()[:8]
    chemin = os.path.join(DICT, '%s.%s.js' % (lang, emp))
    io.open(chemin, 'w', encoding='utf-8').write(contenu)
    for f in os.listdir(DICT):
        if f.startswith(lang + '.') and f != os.path.basename(chemin):
            os.remove(os.path.join(DICT, f))
    return '/i18n/%s.%s.js' % (lang, emp)


def lire_dict(lang, chemin):
    """Litteral JS, pas du JSON : on l'evalue dans node avec un window simule."""
    r = subprocess.run(
        [NODE, '-e',
         "global.window={};global.window.__enregistrerDictionnaire=function(l,o){"
         "if(l!=='%s')throw new Error('langue '+l);"
         "process.stdout.write(JSON.stringify(o));};require('%s');" % (lang, chemin)],
        capture_output=True, text=True)
    assert r.returncode == 0, r.stderr[:400]
    return json.loads(r.stdout)


def patch_dicts(valeurs, apres):
    urls = {}
    for lang, kv in valeurs.items():
        existants = [f for f in os.listdir(DICT) if f.startswith(lang + '.')]
        assert len(existants) == 1, 'attendu 1 dictionnaire pour %s : %s' % (lang, existants)
        obj = lire_dict(lang, os.path.join(DICT, existants[0]))
        assert all(isinstance(v, str) for v in obj.values()), 'dictionnaire %s non plat' % lang
        for k, v in kv.items():
            if k in obj:
                obj[k] = v
            else:
                ancre = apres.get(k)
                assert ancre and ancre in obj, ('cle absente et sans ancre', lang, k)
                items = {}
                for kk, vv in obj.items():
                    items[kk] = vv
                    if kk == ancre:
                        items[k] = v
                obj = items
        urls[lang] = ecrire_dict(lang, obj)
        print('  %s : %d cle(s) -> %s' % (lang, len(kv), urls[lang]))
    chemin_urls = os.path.join(DICT, '_urls.json')
    conf = json.load(io.open(chemin_urls, encoding='utf-8'))
    conf.update(urls)
    json.dump(conf, io.open(chemin_urls, 'w', encoding='utf-8'),
              ensure_ascii=False, indent=2, sort_keys=True)
    print('  _urls.json :', json.dumps(conf, sort_keys=True))


if __name__ == '__main__':
    assert len(sys.argv) == 2, 'usage : patch-i18n.py valeurs.json'
    data = json.load(io.open(sys.argv[1], encoding='utf-8'))
    apres = data.pop('_apres', {})
    fr = data.pop('fr')
    patch_fr(fr, apres)
    patch_dicts(data, apres)
    print('\nMaintenant : python3 tools/wk-build.py (puis wk-deploy.py staging -> prod)')

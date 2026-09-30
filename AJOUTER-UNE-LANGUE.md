# Ajouter une langue à Wikiaction

Ce guide décrit la marche à suivre complète, et les pièges qui ont réellement
coûté du temps lors de l'ajout de l'allemand, du russe, du chinois et de
l'arabe (septembre 2026).

## En résumé

Une langue d'interface s'ajoute en **quatre endroits**, dont deux sont pilotés
par un seul fichier. Les traductions des **projets** sont un chantier à part.

| Endroit | Fichier | Pourquoi |
|---|---|---|
| 1. La liste des langues | `src/languages.json` | Source unique, injectée au build |
| 2. Le dictionnaire | `src/parts/dict/<lang>.<empreinte>.js` | Les libellés de l'interface |
| 3. Les sélecteurs | `src/index.html` | Les options sont **en dur** (deux menus) |
| 4. Les locales SEO | `src/functions/_middleware.js` | La table `LOCALES` (`og:locale`) |

Puis régénérer l'index prérendu, construire, et vérifier.

---

## 1. La liste des langues

`src/languages.json` est la source de vérité :

```json
{ "langues": ["fr", "en", "es", "it", "hi", "de", "ru", "zh", "ar"], "defaut": "fr" }
```

Le build y lit la liste et l'injecte dans `const LANGUAGES = ___LANGUES___`.
Le sélecteur, les adresses `/<lang>/…` et les balises `hreflang` s'adaptent
seuls : le middleware lit la liste au lieu de la coder en dur.

**Garde-fou utile :** le build **refuse de construire** si une langue déclarée
n'a pas son dictionnaire, avec le message
`⛔ langue déclarée sans dictionnaire`. C'est volontaire : sans ce contrôle, une
langue s'afficherait en français sans que rien ne le signale.

## 2. Le dictionnaire

Le français est écrit **en clair dans `src/parts/i18n.js`** (c'est le repli de
`t()`). Les autres langues vivent dans `src/parts/dict/<lang>.<empreinte>.js`.

⛔ **Le nom du fichier porte l'empreinte de son contenu.** Éditer le fichier à
la main laisse l'ancienne empreinte en place : soit le cache `immutable`
continue de servir la vieille version, soit le build échoue. Il faut donc
toujours passer par l'outil :

```bash
# Ajouter ou modifier des clés (l'outil réécrit, renomme et met à jour _urls.json)
python3 scripts/patch-i18n.py valeurs.json
python3 tools/wk-build.py        # OBLIGATOIRE ensuite
```

`valeurs.json` a la forme `{"fr": {...}, "en": {...}, ..., "_apres": {"cle": "ancre"}}`.
`_apres` ne sert qu'aux clés **absentes** : il indique après quelle clé insérer.

**Pour une langue neuve**, dont le dictionnaire n'existe pas encore,
`patch-i18n.py` ne suffit pas (il exige qu'un dictionnaire existe déjà). Créer
le fichier par la même fonction d'écriture que la chaîne :

```python
import importlib.util, os
spec = importlib.util.spec_from_file_location('p', 'scripts/patch-i18n.py')
P = importlib.util.module_from_spec(spec); spec.loader.exec_module(P)
objet = {"cle.i18n": "texte traduit", ...}      # toutes les clés, dans l'ordre de l'anglais
url = P.ecrire_dict("de", objet)                # écrit de.<empreinte>.js et supprime l'ancien
```

Puis reporter `url` dans `src/parts/dict/_urls.json`.

Après chaque rotation, **supprimer les dictionnaires orphelins** dans `prod/i18n/`
et `staging/i18n/` : `wk-build.py` ne les supprime pas, il échoue dessus
(« en plus, absent de src/ »). Garder uniquement les noms présents dans
`src/parts/dict/`, puis reconstruire.

## 3. Les sélecteurs de langue

Les options sont **écrites en dur** dans `src/index.html`, dans **deux menus** :
`#lang-dropdown-desktop` et `#lang-dropdown-mobile`. Il y a aussi deux
`<select>` (`#lang-select` et `#lang-select-mobile`) qui ne sont pas affichés
mais que le code synchronise.

Le drapeau est décoratif : **garder le nom de la langue en texte**. C'est ce que
lisent les lecteurs d'écran, et Windows ne dessine pas les drapeaux (il affiche
alors les deux lettres du pays).

## 4. Les locales SEO

`src/functions/_middleware.js` porte une table `LOCALES` (`fr: 'fr_CA'`, …).
Ajouter une entrée par langue. Vérifier aussi si la table contient déjà la
langue : elle avait été préparée d'avance ici, ce qui a évité une étape.

## 5. L'index prérendu

```bash
python3 tools/wk-prerender.py
```

⛔ **Piège corrigé depuis :** ce script comparait l'ancien et le nouveau contenu
en ignorant tout ce qui précède `export const PROJETS`. Ajouter une langue était
donc considéré comme « inchangé », le fichier n'était jamais réécrit, et le
middleware continuait de servir l'ancienne liste : les adresses `/de/`, `/ru/`
n'étaient pas reconnues comme des langues. La comparaison porte maintenant sur
tout, sauf la ligne de date.

Le script signale ensuite les projets sans traduction complète, et la fonction
retombe sur le français pour ceux-là.

## 6. Le sens de lecture (arabe, hébreu, persan…)

Le code posait `lang` mais jamais `dir`. Pour une langue de droite à gauche :

- déclarer la langue dans `LANGUES_RTL` (dans `core.js`) ;
- le document reçoit alors `dir="rtl"`, et c'est ce qui fait basculer toute la
  mise en page.

**Convertir les alignements physiques en logiques**, sinon ils restent du mauvais
côté : `text-align: right` → `text-align: end`, `left` → `start`. C'était le cas
de quatre règles seulement (`.desc-col-solution`, le compteur du wizard, deux
étiquettes).

⚠️ Une langue n'implique pas un sens de lecture par sa police : ne pas déduire
le RTL du drapeau du pays.

## 7. Traduire les textes des projets

Les textes vivent dans `Projects.translations` (jsonb), sous la forme
`{langue: {title, description, solution, mobilization}}`. Attention : le wizard
code **en dur** la liste des langues traduisibles (`['en','es','it','hi']`) et
affiche 16 zones de texte. Avec huit langues il en faudrait 32 dans le même
écran : **l'écran de traduction doit être repensé** (une langue à la fois) avant
d'aller plus loin.

Deux règles non négociables, tirées de mesures :

1. **Traduire depuis l'original, jamais depuis une traduction existante.** Les
   traductions en place sont tronquées sur les projets les plus documentés
   (médiane 1 145 caractères pour les tronquées contre 496 pour les correctes) :
   partir d'elles recopierait le défaut.
2. **Contrôler le rapport de longueur, par langue.** Le chinois écrit la même
   chose en trois fois moins de caractères : un seuil unique refuse à tort
   toutes les traductions chinoises valides. Mesure : `zh` ≥ 0,20 ; allemand et
   russe ≥ 0,65 ; les autres ≥ 0,55.

⚠️ **Les marqueurs ne sont pas du texte.** `{count}`, `{plural}`, `{n}`, `{date}`
sont des trous que le code remplit. Un modèle les supprime volontiers quand ils
semblent inutiles — le chinois n'a pas de pluriel, il supprimait `{plural}`. Le
contrôle doit comparer les marqueurs entrée/sortie, et la consigne doit dire de
les recopier **même s'ils paraissent superflus**.

### Les liens de sources

Pour que le lecteur puisse vérifier une source dans sa langue, résoudre
l'adresse officielle de chaque source citée (la FAO, le GIEC, l'UICN publient en
plusieurs langues) — mais **vérifier chaque adresse par une requête réelle**
(code 200 et page non vide) avant de l'écrire. Un lien inventé envoie le lecteur
sur une page morte : mieux vaut une source nommée sans lien.

## 8. Vérifier

1. Le build passe sans « langue déclarée sans dictionnaire ».
2. `wk-deploy.py staging` annonce le bon nombre de dictionnaires
   (« adresses des dictionnaires injectées dans la page (8) »).
3. Charger `/<langue>/` et contrôler : `document.documentElement.lang`,
   `dir` pour le RTL, et qu'**aucune clé brute** n'apparaît (une chaîne qui
   ressemble à `truc.machin` dans le texte visible).
4. Le titre de l'onglet est dans la bonne langue, et une **fiche projet** garde
   bien son titre propre (le code ne l'écrase pas).
5. Avant la production : `wk-deploy.py prod`.

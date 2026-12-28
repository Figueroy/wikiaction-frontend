# Wikiaction Frontend

SPA vanilla HTML/CSS/JS pour la plateforme Wikiaction.
Frontend = Cloudflare Pages, source de vérité = ce dépôt GitHub. Le backend est sur Railway.

**Vous voulez faire tourner votre propre Wikiaction ?** Ne recréez pas l'infrastructure à la
main : le dépôt **`wikiaction-selfhosted`** installe une copie complète (site, API, base,
courriels captifs, jeu de démonstration) avec `docker compose up -d`, sans compte chez Railway,
Cloudflare ni aucun autre fournisseur. C'est la voie recommandée pour reprendre le projet.

## Structure

- **`src/`** — **la source unique.** C'est le seul endroit où on édite.
- `prod/` — artefact généré, déployé sur wikiaction.org
- `staging/` — artefact généré, déployé sur staging.wikiaction.pages.dev
- `maintenance/` — page hors ligne autonome (`tools/wk-maintenance.py offline`)
- `tools/` — scripts de patch, de build, de contrôle et de déploiement

## Langues dans l'URL (Phase 4)

La langue est le **premier segment du chemin** : `/fr/projets/xxx`, `/en/projects`…
La racine `wikiaction.org/` **redirige en 301 vers `/fr/`** (langue par défaut), et
les anciennes adresses non préfixées sont redirigées une à une par `_redirects`.
Pourquoi : sans adresses distinctes, `hreflang` est impossible et Google n'indexe
qu'une seule langue.

- **`src/languages.json` est LA source des langues** (`langues`, `defaut`). Le build
  injecte la liste dans le JS (jetons `___LANGUES___`, `___LANGUE_DEFAUT___`) et
  `tools/wk-phase0-assets.py` s'en sert pour le sitemap et `_redirects`.
  ⛔ **Ajouter une langue ne demande aucune ligne de code** : une entrée ici + son
  dictionnaire dans `parts/i18n.js` (+ les traductions des projets en base).
- `sitemap.xml` : une entrée par langue × page, avec les renvois `xhtml:link` —
  585 entrées aujourd'hui (117 pages × 5 langues), 6 renvois chacune.
- `robots.txt` : les zones privées sont interdites **dans chaque langue**.
- Outils : `tools/wk-phase4-langues.py` (routeur, `hreflang`), `tools/wk-phase4-liens.py`
  (normalisation des URL écrites), `tools/wk-test-langues.py` (test du routeur sous Node).

### Meta par projet (prerender)

Chaque fiche a son propre titre, sa description et son aperçu de partage, **dans sa
langue**, présents dans le HTML servi (donc lisibles par un robot qui n'exécute pas
le JavaScript). C'est une **fonction Pages**, pas des fichiers statiques : une page
prerendue = une copie de la coquille (834 Ko), soit ~465 Mo pour 112 projets × 5
langues — inacceptable dans le dépôt.

- `tools/wk-prerender.py` → `src/functions/meta-projets.js` (index généré depuis
  l'API, régénéré à chaque déploiement ; API injoignable = index conservé).
- `src/functions/_middleware.js` réécrit le `<head>` des fiches ; en cas d'erreur il
  retombe sur le statique (jamais de page cassée).
- `src/_routes.json` restreint la fonction aux fiches projet : le reste du site reste
  servi en statique.
- ⛔ `wrangler pages dev`/`deploy` cherchent `functions/` **relativement au dossier
  courant** : lancer la commande depuis le dossier de déploiement, sinon la fonction
  est silencieusement absente.

⛔ Toute écriture d'URL passe par `history.pushState`/`replaceState`, **interceptés**
dans `core.js` : c'est le seul point qui garantit qu'une adresse porte toujours sa
langue. Corriger les ~20 sites un par un reviendrait à en oublier au prochain ajout.

Reste à faire : les nouvelles langues (chinois, allemand, russe : du contenu à produire,
pas du développement). L'arabe demande en plus un chantier de mise en page RTL.
Décision : pas de mention « cette page existe en X » — le sélecteur de langues suffit.

### Poids : les dictionnaires sont chargés à la demande

Le fichier servi n'embarque plus que la langue par défaut : les autres sont
récupérées au moment où le visiteur les demande. **20 % de poids transféré en
moins** (173 → 139 Ko compressés, mesuré avant/après) — pas « la moitié » : seul
le poids *compressé* compte, et du texte répétitif se compresse bien.

- `tools/wk-extract-dict.py` → `src/parts/dict/<lang>.<empreinte>.js` (le nom porte
  l'empreinte du contenu : cache `immutable`, jamais de version périmée).
- Le **français reste inline** : c'est le repli quand une clé manque, il ne doit
  jamais dépendre du réseau.
- `tools/wk-phase4-dict.py` branche le chargement (`chargerDictionnaire`), le
  changement de langue et l'attente au démarrage.
- Les dictionnaires sont désormais dans les fichiers déployés (`i18n/`) et donc
  dans la détection de dérive.

## Structure de `src/` et inclusions (Phase 3)

```
src/
  index.html        # gabarit de 14 Ko : structure + marqueurs d'inclusion
  parts/            # domaines extraits — SOURCE SEULE, jamais déployée
    i18n.js         # dictionnaires hi_TRANSLATIONS + TRANSLATIONS (191 Ko)
    main.css        # contenu du premier bloc <style> (110 Ko)
    js/
      project-flow.js      # flux projet : assistant, détail, actions, QR (103 Ko)
      core.js              # socle : mobile, SEO, auth, projets, filtres (88 Ko, 65 fonctions)
      wizard-and-actions.js # assistant + actions (118 Ko, 65 fonctions)
      views-and-search.js  # calendrier, forum, réseau, stats, recherche (118 Ko, 65 fonctions)
      admin.js             # page de pilotage interne (14 Ko)
      messaging.js         # messagerie (9 Ko)
      bubbles.js           # graphique à bulles (18 Ko)
    html/           # 16 blocs de page (about, create-project, conditions, …) — 70 Ko
  logo-w.png, robots.txt, sitemap.xml, manifest.json, _headers, _redirects, …
```

État : le gabarit est passé de **834 Ko à 14 Ko**. La sortie assemblée est restée
**identique octet pour octet** à chaque extraction (empreinte `19dd3cb5…`), et les
artefacts n'ont jamais été réécrits. Reste à découper : les helpers transverses du
gabarit (markdown, dates, i18n runtime) si le besoin s'en fait sentir.

`src/index.html` peut contenir des marqueurs `@@INCLUDE:parts/fichier.js@@`. Le
build les remplace par le contenu du fichier et écrit un **HTML autonome** : la
production reste un seul fichier, aucun chargement au runtime, donc aucun
changement de comportement ni de coupure réseau possible.

Règles :
- **Un marqueur non résolu est une erreur fatale** (il produirait `@@INCLUDE…@@`
  dans le JS, donc une erreur de syntaxe) : le build échoue avant tout déploiement.
- `src/parts/` **ne part jamais en production** — `wk-build.py` l'exclut.
- **Les contrôles portent sur le HTML assemblé** (`prod/index.html`), jamais sur
  le gabarit : `wk-check-inline-js.py prod/index.html staging/index.html`. Le
  gabarit contient un marqueur, invalide en JS.
- Extractions : une par domaine, chacune vérifiée par l'**égalité d'empreinte de
  la sortie assemblée** avant/après (voir `tools/wk-extract-i18n.py` comme modèle).
  Une extraction qui change un seul octet de la sortie doit être refusée.



## ⛔ Règle d'or : on édite `src/`, jamais `prod/` ou `staging/`

`prod/` et `staging/` sont **produits** par le build. Les modifier à la main crée une
dérive que la CI refuse (`wk-build.py --check`) — c'est exactement le mécanisme qui a
fait annuler silencieusement des correctifs trois fois.

## Déploiement

```bash
python3 tools/wk-deploy.py staging    # build -> invariants -> deploy -> vérifications live
python3 tools/wk-deploy.py prod
```

`wk-deploy.py` construit d'abord (`wk-build.py`), qui refuse de continuer si un
invariant ou la syntaxe JS est cassé, puis vérifie le site en ligne en réessayant
jusqu'à 2 min : après un `wrangler pages deploy`, la vérification immédiate peut
encore lire l'ANCIENNE version (propagation CDN). Un échec immédiat n'est pas un échec.

Ordre obligatoire : `git fetch` → éditer `src/` → build → contrôles → commit → push →
deploy staging → vérifier → deploy prod. Ne jamais déployer depuis un clone en retard
sur `origin/main` : on écraserait le live avec une version qui ignore les commits des
autres.

## Build et détection de dérive

```bash
python3 tools/wk-build.py           # écrit prod/ et staging/ depuis src/
python3 tools/wk-build.py --check   # sort en erreur si une cible a dérivé (utilisé par la CI)
python3 tools/wk-build.py --force   # écrase un artefact édité à la main (travail perdu)
```

**⛔ Le build refuse d'écraser un artefact modifié à la main.** `tools/.build-manifest.json`
enregistre les empreintes des artefacts tels que le dernier build les a écrits. Si un
artefact ne correspond **ni** à `src/` **ni** au manifeste, c'est qu'il a été édité
directement depuis le dernier build : le build s'arrête au lieu d'effacer ce travail en
silence. (C'est arrivé : une page `/admin/stack` poussée directement dans `prod/` et
`staging/`.) La marche à suivre est affichée, en résumé : porter le changement dans
`src/index.html` puis relancer.

Le build vérifie après écriture que chaque fichier est **octet pour octet** identique à
`src/`, et il détecte aussi les fichiers en trop dans les cibles.

## Contrôles avant tout déploiement

```bash
python3 tools/wk-check-inline-js.py src/index.html
cd tools && python3 -c "from wk_invariants import check_folder, report; report(*check_folder('../src'), 'src')"
```

Tout tourne aussi en CI (`.github/workflows/invariants.yml`).

## Fichiers techniques (générés dans `src/`, ne pas éditer à la main)

`robots.txt`, `sitemap.xml` (projets tirés de l'API), `manifest.json`, `_headers`,
`_redirects`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` :

```bash
python3 tools/wk-phase0-assets.py    # régénère dans src/, puis build
```

## Pièges connus

- `wikiaction.org/beta/` ne sert plus rien de distinct depuis la migration CF Pages.
- **CF Pages n'applique pas les proxys 200 avec splat** (`/projets/*  /index.html  200`) :
  seules les règles exactes fonctionnent. Un vrai statut 404 demanderait un `_worker.js`.
- **Ne jamais livrer de `404.html`** : cela casse le fallback SPA automatique.
  Le soft-404 est traité côté client (`seoSetNoindex` dans `src/index.html`).
- Les blocs `<script>` non-`src` font partie du mono-fichier : vérifier la syntaxe
  (`wk-check-inline-js.py`) avant chaque déploiement.
- Le CSS suit une cascade où la **dernière règle gagne** à spécificité égale : les
  overrides (thème sombre, langue) doivent rester en fin de `<style>`.

## Licence

Logiciel libre sous **GNU AGPL v3** (ou toute version ultérieure) — voir `LICENSE`.
Copyright (C) 2026 André Michelet-Figueroa.

Pourquoi l'AGPL et pas une licence permissive : Wikiaction doit rester un commun.
Une version modifiée proposée comme service en ligne doit publier son code source,
donc aucune amélioration ne peut être confisquée. En même temps, n'importe qui —
personne, coopérative, municipalité, université — peut reprendre ce travail,
l'héberger et le modifier sans demander la permission de qui que ce soit, y compris
après la disparition du fondateur.

Les contributions sont acceptées sous la même licence. Aucun accord de cession
n'est demandé : en proposant une modification, vous acceptez qu'elle soit publiée
sous AGPL v3.

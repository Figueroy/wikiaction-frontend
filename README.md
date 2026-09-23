# Wikiaction Frontend

SPA vanilla HTML/CSS/JS pour la plateforme Wikiaction.
Frontend = Cloudflare Pages, source de vérité = ce dépôt GitHub. Le backend est sur Railway.

## Structure

- `prod/` — Version production (wikiaction.org)
- `staging/` — Version staging (staging.wikiaction.pages.dev)
- `maintenance/` — Page hors ligne (`tools/wk-maintenance.py offline`)
- `tools/` — Scripts de patch, de contrôle et de déploiement

## Déploiement

```bash
python3 tools/wk-deploy.py staging    # invariants -> deploy -> 17 vérifications live
python3 tools/wk-deploy.py prod
```

`wk-deploy.py` refuse de déployer si un invariant est cassé, puis vérifie le site en
ligne (fichiers techniques, en-têtes, marqueurs fonctionnels) en réessayant jusqu'à
2 min : après un `wrangler pages deploy`, la vérification immédiate peut encore lire
l'ANCIENNE version (propagation CDN). Un échec immédiat n'est pas un échec.

## ⛔ Règle d'or : ne JAMAIS `cp staging/ → prod/`

`prod/` et `staging/` ont divergé (features présentes d'un côté seulement). Copier
l'un sur l'autre écrase du travail. **Appliquer le même correctif aux deux fichiers,
séparément** — d'où les scripts de patch idempotents (`tools/wk-*.py`) qui
s'appliquent aux deux dossiers et vérifient leurs ancres.

Ordre obligatoire : `git fetch` → patch → contrôles → commit → push → deploy staging →
vérifier → deploy prod. Ne jamais déployer depuis un clone en retard sur `origin/main` :
on écraserait le live avec une version qui ignore les commits des autres.

## Contrôles avant tout déploiement

```bash
python3 tools/wk-check-inline-js.py           # syntaxe des blocs JS inline
cd tools && python3 -c "from wk_invariants import check_folder, report; [report(*check_folder(f), f) for f in ('../prod','../staging')]"
```

Les deux tournent aussi en CI (`.github/workflows/invariants.yml`).

## Fichiers techniques (générés, ne pas éditer à la main)

`robots.txt`, `sitemap.xml` (projets tirés de l'API), `manifest.json`, `_headers`,
`_redirects`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` :

```bash
python3 tools/wk-phase0-assets.py
```

## Pièges connus

- `wikiaction.org/beta/` ne sert plus rien de distinct depuis la migration CF Pages.
- **CF Pages n'applique pas les proxys 200 avec splat** (`/projets/*  /index.html  200`) :
  seules les règles exactes fonctionnent. Un vrai statut 404 demanderait un `_worker.js`.
- **Ne jamais livrer de `404.html`** : cela casse le fallback SPA automatique.
  Le soft-404 est traité côté client (`seoSetNoindex` dans `index.html`).
- Les blocs `<script>` non-`src` font partie du mono-fichier : vérifier la syntaxe
  (`wk-check-inline-js.py`) avant chaque déploiement.

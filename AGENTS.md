# Wikiaction Frontend — Rules for AI Agents

⛔ **RÈGLE ABSOLUE : on édite `src/`, jamais `prod/` ni `staging/`**

`prod/` et `staging/` sont des **artefacts générés** par `tools/wk-build.py` depuis
`src/`. Les éditer à la main crée une dérive que la CI refuse
(`python3 tools/wk-build.py --check`) et que **le build lui-même refuse d'écraser** :
il s'arrête avec un message (un artefact édité à la main n'est ni `src/` ni le dernier
build enregistré dans `tools/.build-manifest.json`), pour ne pas effacer le travail en
silence. Si ça t'arrive : porte la modification dans `src/index.html` puis relance le
build — ne force pas avec `--force` sauf si tu acceptes de perdre le changement.

Après **TOUTE** modification de `src/`, tu DOIS exécuter ces 3 étapes **dans cet ordre** :

### Étape 1 : Reconstruire les artefacts — AVANT de committer

```bash
python3 tools/wk-build.py          # écrit prod/ et staging/ depuis src/
python3 tools/wk-build.py --check  # contrôle seul, sans rien écrire
```

⛔ **Ne jamais committer une modification de `src/` sans avoir relancé le build.**
Les artefacts committés resteraient sur l'ancienne version : c'est une **dérive**,
que la CI refuse (`Aucune dérive de prod/ ou staging/ par rapport a src/`) — et le
dépôt reste incohérent jusqu'au commit suivant.
**C'est arrivé le 2026-09-24** : un commit touchant `src/verifier-courriel.html` a été
poussé avec `prod/` et `staging/` restés sur la page précédente ; la CI est passée au
rouge en 15 s. Le réflexe correct est de **construire d'abord, committer ensuite**.

### Étape 2 : Commit + Push

```bash
git add -A
git reset -q -- '*/.wrangler/*'   # suivis par git : ne doivent pas partir dans le commit
git commit -m "description du changement"
git push origin main
```

### Étape 3 : Déployer sur Cloudflare Pages

```bash
python3 tools/wk-deploy.py staging   # rebuild + invariants + JS + deploy + vérifications live
python3 tools/wk-deploy.py prod
```

`wk-deploy.py` **refait** le build lui-même : si tu as déployé d'abord, il faut quand
même committer les artefacts qu'il vient de régénérer (étape 2), sinon la même dérive
revient au commit suivant.

Le script remplace les commandes `wrangler` manuelles : il refuse de déployer si un
invariant est cassé, et il vérifie le site après coup (en réessayant jusqu'à 2 min,
car la propagation CDN fait parfois lire l'ancienne version immédiatement après).

**Sans l'étape de déploiement, les changements sont sur GitHub mais PAS en ligne.** C'est la cause #1 des "je vois aucun changement".

## Architecture

| Composant | Détails |
|---|---|
| **Frontend** | Cloudflare Pages (static HTML/JS/CSS) |
| **URL prod** | https://wikiaction.org → CNAME wikiaction.pages.dev |
| **URL staging** | https://staging.wikiaction.pages.dev |
| **Backend** | Railway (auto-deploy from GitHub) |
| **Repo** | Figueroy/wikiaction-frontend — `src/` (source unique) + `prod/` et `staging/` (artefacts générés) |

## ⛔ Pièges à éviter

1. **NE JAMAIS modifier des fichiers sur Gaia** (/var/www/html/wikiaction-site/, /tmp/wikiaction-frontend/) — ces fichiers ne sont servis par rien. Tout passe par ce repo GitHub + wrangler. Gaia ne fait plus partie de l'architecture Wikiaction.

2. **NE JAMAIS déployer uniquement index.html** — il faut déployer TOUT le dossier (index.html + logo-w.png + og-banner.png + autres assets).

3. **Toujours vérifier que wrangler est installé** : `npm install -g wrangler`.

4. **Cache navigateur** : Après déploiement, l'utilisateur doit faire Ctrl+Shift+R (hard refresh).

5. **Staging = dossier staging/**. URL de vérification = https://staging.wikiaction.pages.dev (PAS wikiaction.org/beta/ qui sert le même contenu que la prod depuis la migration CF Pages).

6. **Workflow staging-first** : éditer `src/` → `wk-deploy.py staging` (build + contrôles + deploy + vérifications) → si vert, `wk-deploy.py prod`. ⛔ Ne jamais éditer `prod/` ou `staging/` : ce sont des artefacts du build.
7. **Contrôles avant déploiement** : `python3 tools/wk-check-inline-js.py` (syntaxe des blocs JS inline) et les invariants (`tools/wk_invariants.py`). `wk-deploy.py` les exécute automatiquement et refuse de déployer si l'un casse. La CI les rejoue sur chaque push.

## Frontend API routing — ⛔ NE PAS TOUCHER

Le index.html contient une détection de hostname pour router les appels API :
- Sur wikiaction.org → appelle le backend Railway
- Sinon → utilise window.location.origin

**Ne jamais supprimer ou modifier cette détection.**

## Workflow complet (checklist)

```
[ ] Modifier les fichiers dans prod/ ou staging/
[ ] git add -A && git commit -m "feat: description"
[ ] git push origin main
[ ] wrangler pages deploy . --project-name=wikiaction (depuis le bon dossier)
[ ] Vérifier que le deploy a réussi
[ ] Informer l'utilisateur de rafraîchir avec Ctrl+Shift+R
```

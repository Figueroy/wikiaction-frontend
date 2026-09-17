# Wikiaction Frontend — Rules for AI Agents

## ⛔ RÈGLE ABSOLUE : DÉPLOIEMENT OBLIGATOIRE

Après **TOUTE** modification de `prod/` ou `staging/`, tu DOIS exécuter ces 2 étapes dans l'ordre :

### Étape 1 : Commit + Push
```bash
git add -A
git commit -m "description du changement"
git push origin main
```

### Étape 2 : Déployer sur Cloudflare Pages
```bash
# Production
cd prod && CLOUDFLARE_API_TOKEN=$(cat ~/.hermes/secrets/cf_token.txt) CLOUDFLARE_ACCOUNT_ID=467c2cb1fd6c9debee232698d0f8e434 wrangler pages deploy . --project-name=wikiaction

# Staging
cd staging && CLOUDFLARE_API_TOKEN=$(cat ~/.hermes/secrets/cf_token.txt) CLOUDFLARE_ACCOUNT_ID=467c2cb1fd6c9debee232698d0f8e434 wrangler pages deploy . --project-name=wikiaction --branch=staging
```

**Sans l'étape 2, les changements sont sur GitHub mais PAS en ligne.** C'est la cause #1 des "je vois aucun changement".

## Architecture

| Composant | Détails |
|---|---|
| **Frontend** | Cloudflare Pages (static HTML/JS/CSS) |
| **URL prod** | https://wikiaction.org → CNAME wikiaction.pages.dev |
| **URL staging** | https://staging.wikiaction.pages.dev |
| **Backend** | Railway (auto-deploy from GitHub) |
| **Repo** | Figueroy/wikiaction-frontend — dossiers prod/ et staging/ |

## ⛔ Pièges à éviter

1. **NE JAMAIS modifier des fichiers sur Gaia** (/var/www/html/wikiaction-site/, /tmp/wikiaction-frontend/) — ces fichiers ne sont servis par rien. Tout passe par ce repo GitHub + wrangler. Gaia ne fait plus partie de l'architecture Wikiaction.

2. **NE JAMAIS déployer uniquement index.html** — il faut déployer TOUT le dossier (index.html + logo-w.png + og-banner.png + autres assets).

3. **Toujours vérifier que wrangler est installé** : `npm install -g wrangler`.

4. **Cache navigateur** : Après déploiement, l'utilisateur doit faire Ctrl+Shift+R (hard refresh).

5. **Staging = dossier staging/**. URL de vérification = https://staging.wikiaction.pages.dev (PAS wikiaction.org/beta/ qui sert le même contenu que la prod depuis la migration CF Pages).

6. **Workflow staging-first** : toujours tester en staging → vérifier sur staging.wikiaction.pages.dev → si OK, copier vers prod → déployer prod.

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

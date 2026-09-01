# Wikiaction Frontend

SPA vanilla HTML/CSS/JS pour la plateforme Wikiaction.

## Structure

- `prod/` — Version production (wikiaction.org)
- `staging/` — Version staging (wikiaction.org/beta/)
- `Caddyfile` — Configuration reverse proxy

## Déploiement

Le déploiement se fait via le script `deploy_staging_to_prod.py` qui copie staging → prod.

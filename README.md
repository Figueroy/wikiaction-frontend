# Wikiaction Frontend

SPA vanilla HTML/CSS/JS pour la plateforme Wikiaction.

## Structure

- `prod/` — Version production (wikiaction.org)
- `staging/` — Version staging (staging.wikiaction.pages.dev)

## Déploiement

**Staging** : patcher `staging/index.html` → `wrangler pages deploy staging/ --project-name=wikiaction --branch=staging` → vérifier sur https://staging.wikiaction.pages.dev

**Production** : si staging OK, copier `staging/` → `prod/` (ou patcher `prod/` aussi) → `wrangler pages deploy prod/ --project-name=wikiaction` → vérifier sur https://wikiaction.org

⚠️ `wikiaction.org/beta/` ne sert plus rien de distinct depuis la migration CF Pages. Ne pas l'utiliser pour vérifier le staging.

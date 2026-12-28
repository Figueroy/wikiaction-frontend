# Wikiaction — installation autonome

Faire tourner une copie complète de Wikiaction sur votre machine ou votre serveur,
sans compte chez Railway, Cloudflare ou aucun autre fournisseur.

**Pourquoi ce dépôt existe.** Tant qu'installer Wikiaction demandait de connaître
l'infrastructure de son fondateur, le projet ne pouvait pas survivre à sa
disparition, même publié sous licence libre. Une licence donne le droit de
reprendre ; ce dépôt donne le moyen de le faire.

## Ce que vous obtenez

| Composant | Rôle |
|---|---|
| `web` | Le site (nginx), qui sert aussi de relais vers l'API |
| `backend` | L'API (Node.js + Express + Sequelize) |
| `db` | PostgreSQL 16 |
| `mailpit` | Attrape-courriel : tous les courriels sont lisibles sur `http://localhost:8025`, rien ne part à l'extérieur |
| `migrate` | Applique le schéma de base de données (lancé à la main) |
| `demo` | Jeu de démonstration : projets et engagements **marqués simulés** (facultatif) |

## Installation

```sh
cp .env.example .env       # remplissez DB_PASSWORD et JWTKEY
./fetch-sources.sh         # récupère le site et l'API à côté
docker compose up -d
docker compose run --rm migrate   # crée les tables
```

Avec un fork, une copie locale ou une révision figée, `fetch-sources.sh` accepte
des adresses de remplacement — rien n'est codé en dur :

```sh
FRONTEND_URL=https://github.com/mon-compte/mon-fork.git \
BACKEND_URL=https://github.com/mon-compte/mon-fork-api.git ./fetch-sources.sh
```

Ouvrez `http://localhost:8080`. Pour avoir un catalogue à regarder :

```sh
docker compose --profile demo run --rm demo
```

Connexion avec un compte de démonstration : `porteur-demo-1@wikiaction.org`,
mot de passe `demonstration`. Les courriels reçus se lisent sur
`http://localhost:8025`.

## Sauvegarder et restaurer

Une installation qui n'est jamais sauvegardée est une installation qu'une panne
efface. Et une sauvegarde jamais restaurée n'est pas une sauvegarde — c'est une
hypothèse.

```sh
./sauvegarde.sh                 # écrit un dump horodaté + empreinte dans ./sauvegardes/
./restaurer.sh sauvegardes/<fichier>.dump    # restaure dans une base d'ESSAI, sans toucher au site
```

`restaurer.sh` refuse de toucher aux données vivantes sans le drapeau explicite
`--dans-la-base`, qui demande de taper « remplacer ». Une empreinte SHA-256
accompagne chaque dump et est vérifiée avant restauration : c'est ce qui permet de
savoir si un fichier de sauvegarde est encore intact avant d'en dépendre.

Pour sauvegarder chaque nuit (crontab de la machine hôte — pas dans un conteneur,
sinon un volume perdu emporte les sauvegardes avec lui) :

```
17 3 * * *  cd /chemin/vers/wikiaction-selfhosted && ./sauvegarde.sh >/dev/null 2>&1
```

⛔ Sauvegarder **en dehors** de la machine : une sauvegarde qui vit sur le même
disque que la base ne protège ni d'une panne matérielle, ni d'un rançongiciel, ni
d'un incendie. Copiez `./sauvegardes/` ailleurs (NAS, disque externe, stockage
distant chiffré).

## Questions fréquentes

**Les chiffres affichés sont faux / le catalogue est vide.** Les données de
démonstration sont marquées « simulé » et n'entrent pas dans les compteurs publics
d'une instance réelle. Pour les voir : `AFFICHER_SIMULES=true` dans `.env`, ou
`?demo=1` avec la clé d'administration.

**Puis-je envoyer de vrais courriels ?** Oui : remplacez `SMTP_*` par votre serveur
(ou `EMAIL_PROVIDER=brevo` avec `BREVO_API_KEY`). Tant que `SMTP_HOST=mailpit`,
aucun courriel ne quitte la machine.

**Est-ce que je peux mettre ça derrière mon domaine ?** Oui. Mettez `SITE_URL`
sur votre adresse réelle, et placez un reverse-proxy avec certificat devant le
service `web`. Le reste ne change pas.

**Mettre à jour.** `git pull` dans les deux dépôts, puis `docker compose build`,
`docker compose up -d`, et `docker compose run --rm migrate` si le schéma a changé.

**Est-ce que je peux reprendre les données de wikiaction.org ?** Non : elles
appartiennent à leurs auteurs, et les engagements sont des données personnelles.
Ce que vous obtenez ici, c'est le logiciel et le mécanisme — pas la communauté.

## Ce qui n'est pas encore couvert

Dire les limites vaut mieux que de les laisser découvrir :

- **Le pré-rendu pour les moteurs de recherche** (les métadonnées par projet étaient
  injectées par une fonction Cloudflare Pages) n'est pas repris ici : les robots
  voient la coquille SPA. Le site fonctionne pour les visiteurs, pas encore pour
  l'indexation.
- **La planification des sauvegardes n'est pas fournie** : `sauvegarde.sh` fait le travail, mais
  c'est la crontab de la machine hôte qui doit l'appeler (voir plus haut). Et rien ne copie
  automatiquement les dumps hors de la machine — à faire, sinon ils ne protègent de rien.
- **Pas de file d'attente externe** : les envois groupés partent du processus.
- **Pas de limitation de débit partagée** entre plusieurs instances.

## Licence

GNU AGPL v3 (ou ultérieure) — voir `LICENSE`. Le site et l'API sont dans deux
dépôts distincts, sous la même licence.

#!/bin/sh
# Récupère le site et l'API à côté de ce fichier, si ce n'est pas déjà fait.
#
# Pourquoi un script plutôt que des sous-modules git : un sous-module fige une
# révision, et il faut savoir le mettre à jour. Ici, deux dépôts côte à côte
# suffisent, et on peut très bien pointer des copies locales ou des forks.
#
# Les adresses par défaut sont PUBLIQUES : une installation autonome ne doit
# jamais dépendre d'un accès privé, ni de l'autorisation de quiconque. Pour
# utiliser un fork, une copie locale ou une révision figée :
#   FRONTEND_URL=<adresse> BACKEND_URL=<adresse> ./fetch-sources.sh
set -eu

ici=$(cd "$(dirname "$0")" && pwd)
parent=$(dirname "$ici")

FRONTEND_URL=${FRONTEND_URL:-https://github.com/Wikiaction/wikiaction-frontend.git}
BACKEND_URL=${BACKEND_URL:-https://github.com/Wikiaction/wikiaction-backend.git}

recuperer() {
    nom="$1"
    url="$2"
    if [ -d "$parent/$nom/.git" ]; then
        echo "déjà présent : $nom (rien à faire ; « git pull » pour mettre à jour)"
        return 0
    fi
    echo "clonage de $nom ..."
    if ! git clone --depth 1 "$url" "$parent/$nom"; then
        echo "ÉCHEC du clonage de $nom depuis $url" >&2
        echo "Si les dépôts ont été renommés ou déplacés, relancez avec :" >&2
        echo "  FRONTEND_URL=<adresse> BACKEND_URL=<adresse> $0" >&2
        return 1
    fi
}

recuperer wikiaction-backend  "$BACKEND_URL"
recuperer wikiaction-frontend "$FRONTEND_URL"

echo
echo "Terminé. Étapes suivantes :"
echo "  cp .env.example .env       # remplissez DB_PASSWORD et JWTKEY"
echo "  docker compose up -d"
echo "  docker compose run --rm migrate"
echo "  docker compose --profile demo run --rm demo   # jeu de démonstration (facultatif)"

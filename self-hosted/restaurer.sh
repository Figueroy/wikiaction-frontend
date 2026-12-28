#!/bin/sh
# Restauration d'une sauvegarde Wikiaction — et exercice de reprise.
#
# Par défaut, la restauration se fait dans une base d'ESSAI (« <base>_restaure »)
# et ne touche pas au site en marche : c'est ainsi qu'on vérifie une sauvegarde
# sans risquer les données vivantes. Pour remplacer réellement les données, il
# faut le demander explicitement (--dans-la-base).
#
# Usage :
#   ./restaurer.sh sauvegardes/wikiaction-20261228-031700.dump
#   ./restaurer.sh <fichier> --dans-la-base
set -eu

ici=$(cd "$(dirname "$0")" && pwd)
cd "$ici"

if [ $# -lt 1 ]; then
    sed -n '2,12p' "$0"
    exit 2
fi
fichier=$1
shift
CIBLE_ESSAI=1
while [ $# -gt 0 ]; do
    case "$1" in
        --dans-la-base) CIBLE_ESSAI=0; shift ;;
        *) echo "Option inconnue : $1" >&2; exit 2 ;;
    esac
done

[ -f "$fichier" ] || { echo "Fichier absent : $fichier" >&2; exit 1; }

# Vérification de l'empreinte, si elle accompagne le fichier.
if [ -f "$fichier.sha256" ] && command -v sha256sum >/dev/null 2>&1; then
    if (cd "$(dirname "$fichier")" && sha256sum -c "$(basename "$fichier").sha256" >/dev/null 2>&1); then
        echo "Empreinte vérifiée."
    else
        echo "⛔ L'empreinte ne correspond pas : fichier abîmé ou modifié. Arrêt." >&2
        exit 1
    fi
fi

# shellcheck disable=SC1091
. ./.env 2>/dev/null || true
DB_USER=${DB_USER:-wikiaction}
DB_NAME=${DB_NAME:-wikiaction}

if [ "$CIBLE_ESSAI" = "1" ]; then
    cible="${DB_NAME}_restaure"
    echo "Restauration dans la base d'essai « $cible » (le site n'est pas touché)."
    # On repart d'une base vierge pour que le résultat soit celui de la sauvegarde,
    # pas un mélange avec des données d'essais précédents.
    docker compose exec -T db psql -U "$DB_USER" -d postgres -q -c "DROP DATABASE IF EXISTS \"$cible\";" >/dev/null
    docker compose exec -T db psql -U "$DB_USER" -d postgres -q -c "CREATE DATABASE \"$cible\";" >/dev/null
else
    cible="$DB_NAME"
    echo
    echo "⛔ Vous allez REMPLACER les données de « $cible » par le contenu de :"
    echo "   $fichier"
    printf "Tapez « remplacer » pour confirmer : "
    read -r reponse
    [ "$reponse" = "remplacer" ] || { echo "Annulé."; exit 1; }
fi

echo "Restauration ..."
# --clean --if-exists : la base cible est remise dans l'état de la sauvegarde.
docker compose exec -T db pg_restore -U "$DB_USER" -d "$cible" --clean --if-exists --no-owner < "$fichier" 2>&1 | \
    grep -v -E "does not exist, skipping|already exists" || true

echo
echo "Contenu restauré ($cible) :"
docker compose exec -T db psql -U "$DB_USER" -d "$cible" -tAc \
    "select 'comptes : ' || count(*) from \"Users\";
     select 'projets : ' || count(*) from \"Projects\";
     select 'actions : ' || count(*) from \"Actions\";
     select 'engagements : ' || count(*) from \"UserActions\";" 2>/dev/null | sed 's/^/  /' ||
    echo "  (lecture impossible : la sauvegarde ne contient peut-être pas de schéma)"

echo
if [ "$CIBLE_ESSAI" = "1" ]; then
    echo "Base d'essai « $cible » disponible pour inspection. Pour la supprimer :"
    echo "  docker compose exec db psql -U $DB_USER -d postgres -c 'DROP DATABASE \"$cible\";'"
fi

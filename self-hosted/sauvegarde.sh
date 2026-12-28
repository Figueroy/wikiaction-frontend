#!/bin/sh
# Sauvegarde de la base d'une installation autonome de Wikiaction.
#
# Pourquoi ce script existe : le README annonçait « pas de sauvegarde
# automatique ». Pour un projet dont on veut qu'il survive à son fondateur,
# c'est la différence entre une panne et une perte définitive. Une sauvegarde
# qu'on n'a jamais restaurée ne compte pas : voir restaurer.sh, et faire
# l'essai au moins une fois.
#
# Usage :
#   ./sauvegarde.sh                       # écrit dans ./sauvegardes/
#   ./sauvegarde.sh --sortie /mnt/archives --garder 30
#
# À mettre dans la crontab de la machine hôte (la sauvegarde sort du volume
# Docker : un volume perdu ne doit pas emporter les sauvegardes avec lui) :
#   17 3 * * *  cd /chemin/vers/wikiaction-selfhosted && ./sauvegarde.sh >/dev/null 2>&1
set -eu

ici=$(cd "$(dirname "$0")" && pwd)
cd "$ici"

SORTIE="$ici/sauvegardes"
GARDER=14
while [ $# -gt 0 ]; do
    case "$1" in
        --sortie)  SORTIE=$2; shift 2 ;;
        --garder)  GARDER=$2; shift 2 ;;
        -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
        *) echo "Option inconnue : $1" >&2; exit 2 ;;
    esac
done

# shellcheck disable=SC1091
. ./.env 2>/dev/null || true
DB_USER=${DB_USER:-wikiaction}
DB_NAME=${DB_NAME:-wikiaction}

horodatage=$(date -u +%Y%m%d-%H%M%S)
fichier="$SORTIE/$DB_NAME-$horodatage.dump"
mkdir -p "$SORTIE"

echo "Sauvegarde de $DB_NAME vers $fichier ..."
# Format « custom » : compressé, et restaurable table par table avec pg_restore.
# L'authentification locale dans le conteneur ne demande pas de mot de passe
# (socket Unix), donc aucun secret ne transite ici.
docker compose exec -T db pg_dump -U "$DB_USER" -d "$DB_NAME" --format=custom > "$fichier"

if [ ! -s "$fichier" ]; then
    echo "⛔ Sauvegarde vide : rien n'a été écrit. Base absente ou conteneur arrêté ?" >&2
    rm -f "$fichier"
    exit 1
fi

# Empreinte : permet de vérifier plus tard qu'un fichier n'a pas été tronqué
# (transfert, disque abîmé) avant de s'en servir comme filet de sécurité.
if command -v sha256sum >/dev/null 2>&1; then
    (cd "$SORTIE" && sha256sum "$(basename "$fichier")" > "$(basename "$fichier").sha256")
fi

taille=$(du -h "$fichier" | cut -f1)
echo "Fait : $taille"

# Rotation : on ne garde que les N plus récentes dumps.
ls -1t "$SORTIE"/*.dump 2>/dev/null | tail -n "+$((GARDER + 1))" | while read -r vieux; do
    rm -f "$vieux" "$vieux.sha256"
    echo "Ancienne sauvegarde supprimée : $(basename "$vieux")"
done

echo
echo "Rappel : une sauvegarde jamais restaurée n'est pas une sauvegarde."
echo "  ./restaurer.sh $SORTIE/$(basename "$fichier")                 # base d'essai, sans toucher au site"
echo "  ./restaurer.sh $SORTIE/$(basename "$fichier") --dans-la-base   # remplace les données du site vivant"

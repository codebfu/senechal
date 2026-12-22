#!/usr/bin/env bash
# Daily backup of Sénéchal: SQLite database (online copy, checked), config.toml, uploaded assets and installed mods.
# Run by senechal-sauvegarde.timer; can also be run by hand as root. See deploy/README.md.
# Keeps the 7 latest daily archives and the 4 latest weekly ones (made on Sundays).
set -euo pipefail

DONNEES="${SENECHAL_DONNEES:-/var/lib/senechal}"
CIBLE="${SENECHAL_SAUVEGARDES:-/var/backups/senechal}"
CONTENEUR="${SENECHAL_CONTENEUR:-senechal}"
PYTHON=/planarally/.venv/bin/python
QUOTIDIENNES="${SENECHAL_QUOTIDIENNES:-7}"
HEBDOMADAIRES="${SENECHAL_HEBDOMADAIRES:-4}"

echec() { printf 'ÉCHEC : %s\n' "$*" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || echec "à lancer en root"

install -d -m 700 "$CIBLE" "$CIBLE/quotidiennes" "$CIBLE/hebdomadaires"
travail="$(mktemp -d "$CIBLE/.en-cours.XXXXXX")"
trap 'rm -rf "$travail"; docker exec -u 0 "$CONTENEUR" rm -f /planarally/data/.sauvegarde.sqlite 2>/dev/null || true' EXIT

# Online copy through the SQLite backup API: consistent even while players are connected.
docker exec "$CONTENEUR" "$PYTHON" -c "
import sqlite3
source = sqlite3.connect('/planarally/data/planar.sqlite')
copy = sqlite3.connect('/planarally/data/.sauvegarde.sqlite')
source.backup(copy)
result = copy.execute('PRAGMA integrity_check').fetchone()[0]
copy.close()
assert result == 'ok', result
"
install -d -m 700 "$travail/data"
mv "$DONNEES/data/.sauvegarde.sqlite" "$travail/data/planar.sqlite"
cp -p "$DONNEES/data/config.toml" "$travail/data/config.toml"

horodatage="$(date +%Y-%m-%d_%H%M%S)"
archive="$CIBLE/quotidiennes/senechal-$horodatage.tar.zst"
tar --zstd -cf "$archive.part" -C "$travail" data -C "$DONNEES" assets mods
tar --zstd -tf "$archive.part" data/planar.sqlite > /dev/null || echec "archive illisible"
chmod 600 "$archive.part"
mv "$archive.part" "$archive"

if [ "$(date +%u)" = 7 ]; then
    ln -f "$archive" "$CIBLE/hebdomadaires/$(basename "$archive")"
fi

garder() {
    local dossier="$1" nombre="$2"
    find "$dossier" -maxdepth 1 -name 'senechal-*.tar.zst' -printf '%f\n' | sort -r | tail -n +"$((nombre + 1))" |
        while read -r ancien; do rm -f "$dossier/$ancien"; done
}
garder "$CIBLE/quotidiennes" "$QUOTIDIENNES"
garder "$CIBLE/hebdomadaires" "$HEBDOMADAIRES"

echo "sauvegarde : $archive ($(du -h "$archive" | cut -f1))"

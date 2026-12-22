#!/usr/bin/env bash
# Restores a Sénéchal backup made by sauvegarde.sh. Usage, as root: deploy/restaurer.sh <archive.tar.zst>
# The current data is saved first (avant-restauration-*.tar.zst next to the backups), then replaced;
# the container is stopped during the restore (a few seconds).
set -euo pipefail

DEPOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DONNEES="${SENECHAL_DONNEES:-/var/lib/senechal}"
CIBLE="${SENECHAL_SAUVEGARDES:-/var/backups/senechal}"
PORT="${SENECHAL_PORT:-8100}"
export SENECHAL_DONNEES SENECHAL_PORT="$PORT"
SENECHAL_COMMIT="$(git -C "$DEPOT" rev-parse --short HEAD)"
export SENECHAL_COMMIT

echec() { printf 'ÉCHEC : %s\n' "$*" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || echec "à lancer en root"
[ $# -eq 1 ] && [ -f "$1" ] || echec "usage : $0 <archive.tar.zst>"
archive="$(realpath "$1")"

# Not in /tmp: the caller may have a private /tmp that the Docker daemon doesn't see.
install -d -m 700 "$CIBLE"
travail="$(mktemp -d "$CIBLE/.restauration.XXXXXX")"
trap 'rm -rf "$travail"' EXIT
tar --zstd -xf "$archive" -C "$travail"
for element in data/planar.sqlite data/config.toml assets mods; do
    [ -e "$travail/$element" ] || echec "$element absent de l'archive"
done
# Checks the database with the Python of the image before touching anything (as root: the extracted files are root's).
docker run --rm --network none --user 0 -v "$travail/data:/verif:ro" --entrypoint /planarally/.venv/bin/python senechal:latest \
    -c "import sqlite3; r = sqlite3.connect('file:/verif/planar.sqlite?immutable=1', uri=True).execute('PRAGMA integrity_check').fetchone()[0]; assert r == 'ok', r"

securite="$CIBLE/avant-restauration-$(date +%Y-%m-%d_%H%M%S).tar.zst"
docker compose -f "$DEPOT/deploy/compose.yaml" stop
tar --zstd -cf "$securite" -C "$DONNEES" data assets mods
chmod 600 "$securite"
echo "données actuelles gardées dans $securite"

for element in data assets mods; do
    rm -rf "${DONNEES:?}/$element"
    cp -a "$travail/$element" "$DONNEES/$element"
    chown -R 9000:9000 "$DONNEES/$element"
    chmod 750 "$DONNEES/$element"
done

docker compose -f "$DEPOT/deploy/compose.yaml" up -d
for _ in $(seq 60); do
    if curl -fsS "http://127.0.0.1:$PORT/api/version" > /dev/null 2>&1; then
        echo "restauration terminée, le serveur répond"
        exit 0
    fi
    sleep 2
done
echec "le serveur ne répond pas après la restauration (docker logs senechal) ; données d'avant : $securite"

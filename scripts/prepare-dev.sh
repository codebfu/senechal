#!/usr/bin/env bash
# Prépare un poste (ou la CI) pour lancer Sénéchal en local :
# installe les dépendances, construit l'API de mods, les mods et le client,
# puis installe la configuration de développement du serveur si elle est absente.
#
# Usage : bash scripts/prepare-dev.sh
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/env.sh"
cd "$SENECHAL_ROOT"

echo "== API de mods"
(cd mod-api && npm ci --no-audit --no-fund && npm run build)

echo "== Mods"
(cd mods && npm ci --no-audit --no-fund && npm run build)

echo "== Client"
(cd client && npm ci --no-audit --no-fund && npm run build)

echo "== Serveur"
(cd server && uv sync --python 3.15)

mkdir -p server/data
if [ ! -f server/data/config.toml ]; then
    cp scripts/config.dev.toml server/data/config.toml
    echo "Configuration de développement installée dans server/data/config.toml"
fi

echo "Prêt. Lancer le serveur : (cd server && uv run planarally.py)"

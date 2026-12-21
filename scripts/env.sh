# Variables d'environnement de développement Sénéchal.
# À charger dans le shell courant : source scripts/env.sh
#
# - Les caches npm, uv et Playwright restent dans le dépôt (.cache/, ignoré par git),
#   pour ne rien laisser grossir sur le disque système.
# - Sous Windows, npm lance ses scripts avec cmd.exe ; ceux de PlanarAlly exigent bash.

SENECHAL_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export SENECHAL_ROOT

# En CI, les caches sont gérés par les actions GitHub (setup-node, setup-uv) : on n'y touche pas.
if [ -z "${CI:-}" ]; then
    export npm_config_cache="$SENECHAL_ROOT/.cache/npm"
    export UV_CACHE_DIR="$SENECHAL_ROOT/.cache/uv"
    export PLAYWRIGHT_BROWSERS_PATH="$SENECHAL_ROOT/.cache/ms-playwright"
fi

if [ "${OS:-}" = "Windows_NT" ] && command -v cygpath >/dev/null 2>&1; then
    npm_config_script_shell="$(cygpath -w "$(command -v bash)")"
    export npm_config_script_shell
fi

#!/bin/sh
# Lanceur de Codex pour Bureau. Le SDK appelle « codex exec … » : on ajoute, juste après
# « exec », ce qui isole chaque tour de la configuration personnelle et de l'historique de Codex.
set -eu
first="$1"
shift
exec "$BUREAU_CODEX_BIN" "$first" --ignore-user-config --ignore-rules --ephemeral "$@"

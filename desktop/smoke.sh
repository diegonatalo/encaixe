#!/usr/bin/env bash
# Abre o app com um perfil descartável e confere que ele continua aberto depois de 15 segundos.
set -euo pipefail

ENCAIXE_USER_DATA_DIR="$(mktemp -d)" "$1" &
app=$!
sleep 15
if ! kill -0 "$app" 2>/dev/null; then
  wait "$app" || echo "O app fechou sozinho: código $?"
  exit 1
fi
kill "$app"
echo "O app abriu e continuou aberto."

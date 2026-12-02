#!/usr/bin/env bash
# Construit l'installateur Windows .exe avec makensis (version Linux fournie par electron-builder).
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./package.json').version")
NSIS_DIR=$(ls -d "$HOME"/.cache/electron-builder/nsis-3.*/*/ 2>/dev/null | head -1 || true)
RES_DIR=$(ls -d "$HOME"/.cache/electron-builder/nsis-resources-*/*/ 2>/dev/null | head -1 || true)
if [ -n "${NSIS_DIR}" ] && [ -x "${NSIS_DIR}linux/makensis" ]; then
  MAKENSIS="${NSIS_DIR}linux/makensis"
  export NSISDIR="${NSIS_DIR%/}"
elif command -v makensis >/dev/null; then
  MAKENSIS=makensis
else
  echo "makensis introuvable (installez NSIS)"; exit 1
fi
PLUGINS=()
if [ -n "${RES_DIR}" ]; then PLUGINS=(-X"!addplugindir /x86-unicode ${RES_DIR}plugins/x86-unicode"); fi
cd installer
"$MAKENSIS" -V2 -DVERSION="$VERSION" "${PLUGINS[@]}" calldesk.nsi
ls -la "../release/CALLDESK-PRO-Setup-$VERSION.exe"

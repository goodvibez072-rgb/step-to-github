#!/usr/bin/env bash
# =============================================================================
# AmourScans — Create VPS Upload Package
# Run this on Replit, then download the resulting zip via the Files panel.
# =============================================================================
set -euo pipefail

PACKAGE_NAME="amourscans-app"
OUT_DIR="/tmp/${PACKAGE_NAME}"
ZIP_FILE="${PACKAGE_NAME}.tar.gz"
WORK_DIR="$(pwd)"

echo "→ Building frontend (production)..."
npm run build

echo "→ Creating clean package at ${OUT_DIR}..."
rm -rf "${OUT_DIR}"
mkdir -p "${OUT_DIR}"

# ── Copy everything except things we explicitly skip ─────────────────────────
echo "→ Copying project files..."

# Use find + cp to replicate rsync --exclude behaviour
find . -maxdepth 1 \
  ! -name '.' \
  ! -name '.git' \
  ! -name 'node_modules' \
  ! -name 'data' \
  ! -name '.env' \
  ! -name '*.zip' \
  ! -name '*.tar.gz' \
  ! -name 'attached_assets' \
  ! -name '.local' \
  ! -name '.agents' \
  ! -name '.upm' \
  ! -name '.cache' \
  ! -name '*.log' \
  -print0 | while IFS= read -r -d '' item; do
    name="$(basename "$item")"
    if [ -d "$item" ]; then
      cp -r "$item" "${OUT_DIR}/${name}"
    else
      cp "$item" "${OUT_DIR}/${name}"
    fi
  done

# ── Ensure dist is included (pre-built, VPS doesn't need to rebuild) ─────────
echo "→ Copying dist (pre-built)..."
cp -r dist/ "${OUT_DIR}/dist/"

# ── Empty data directory so the app can create its DB on first run ────────────
mkdir -p "${OUT_DIR}/data"

# ── Pack it up ────────────────────────────────────────────────────────────────
echo "→ Creating archive..."
rm -f "${WORK_DIR}/${ZIP_FILE}"
cd /tmp
tar -czf "${ZIP_FILE}" "${PACKAGE_NAME}/"
mv "/tmp/${ZIP_FILE}" "${WORK_DIR}/"
cd "${WORK_DIR}"

# ── Cleanup ───────────────────────────────────────────────────────────────────
rm -rf "${OUT_DIR}"

FILESIZE=$(du -sh "${ZIP_FILE}" | cut -f1)
echo ""
echo "✅ Done! File: ${ZIP_FILE} (${FILESIZE})"
echo ""
echo "────────────────────────────────────────────────────────────"
echo " HOW TO UPLOAD:"
echo ""
echo " 1. In Replit Files panel — right-click '${ZIP_FILE}' → Download"
echo ""
echo " 2. In FileZilla, upload it to: /home/amourscans/"
echo ""
echo " 3. SSH into VPS and run:"
echo "      cd /home/amourscans"
echo "      tar -xzf ${ZIP_FILE}"
echo "      mv ${PACKAGE_NAME} app   # (first time only)"
echo "      cat app/START-HERE.md"
echo "────────────────────────────────────────────────────────────"

#!/usr/bin/env bash
# =============================================================================
# AmourScans — VPS Deployment Script
# Tested on: Ubuntu 22.04 / Debian 12 (Flokinet Romania)
# Run as root or a user with sudo privileges.
# Usage:
#   First deploy:  sudo bash deploy.sh
#   Re-deploy:     sudo bash deploy.sh --update
# =============================================================================
set -euo pipefail

# ── Config ────────────────────────────────────────────────────────────────────
APP_NAME="amourscans"
APP_DIR="/opt/${APP_NAME}"
APP_USER="${APP_NAME}"
NODE_VERSION="20"           # Node.js LTS major version
SERVICE_FILE="/etc/systemd/system/${APP_NAME}.service"
NGINX_CONF="/etc/nginx/sites-available/${APP_NAME}"
ENV_FILE="${APP_DIR}/.env"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'
ok()   { echo -e "${GREEN}✅  $*${NC}"; }
warn() { echo -e "${YELLOW}⚠️   $*${NC}"; }
die()  { echo -e "${RED}❌  $*${NC}"; exit 1; }

UPDATE_MODE=false
[[ "${1:-}" == "--update" ]] && UPDATE_MODE=true

# ── Root check ────────────────────────────────────────────────────────────────
[[ $EUID -ne 0 ]] && die "Run this script as root: sudo bash deploy.sh"

echo ""
echo "╔══════════════════════════════════════════════╗"
echo "║       AmourScans VPS Deployment Script       ║"
if $UPDATE_MODE; then
echo "║                 UPDATE MODE                  ║"
else
echo "║                 FRESH INSTALL                ║"
fi
echo "╚══════════════════════════════════════════════╝"
echo ""

# ── 1. System packages ────────────────────────────────────────────────────────
echo "→ Updating system packages..."
apt-get update -qq
apt-get install -y -qq \
  curl wget git build-essential python3 pkg-config \
  nginx certbot python3-certbot-nginx \
  sqlite3 unzip > /dev/null
ok "System packages installed"

# ── 2. Node.js ────────────────────────────────────────────────────────────────
if ! command -v node &>/dev/null || [[ "$(node --version | cut -d. -f1 | tr -d v)" -lt "$NODE_VERSION" ]]; then
  echo "→ Installing Node.js ${NODE_VERSION}..."
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_VERSION}.x" | bash - > /dev/null
  apt-get install -y -qq nodejs > /dev/null
  ok "Node.js $(node --version) installed"
else
  ok "Node.js $(node --version) already present"
fi

# ── 3. App user ───────────────────────────────────────────────────────────────
if ! id "${APP_USER}" &>/dev/null; then
  useradd --system --shell /bin/false --home "${APP_DIR}" "${APP_USER}"
  ok "Created system user: ${APP_USER}"
fi

# ── 4. App directory ──────────────────────────────────────────────────────────
mkdir -p "${APP_DIR}"
mkdir -p "${APP_DIR}/data"
mkdir -p "${APP_DIR}/uploads"
mkdir -p "${APP_DIR}/public"

# Copy project files (run from the repo root)
if ! $UPDATE_MODE; then
  echo "→ Copying project files to ${APP_DIR}..."
  rsync -a --exclude='.git' --exclude='node_modules' --exclude='data/*.db' \
        --exclude='.env' . "${APP_DIR}/"
  ok "Project files copied"
else
  echo "→ Syncing updated files to ${APP_DIR}..."
  rsync -a --exclude='.git' --exclude='node_modules' --exclude='data/*.db' \
        --exclude='.env' . "${APP_DIR}/"
  ok "Files synced"
fi

# ── 5. Environment file ───────────────────────────────────────────────────────
if [[ ! -f "${ENV_FILE}" ]]; then
  if [[ -f "${APP_DIR}/.env.example" ]]; then
    cp "${APP_DIR}/.env.example" "${ENV_FILE}"
    warn ".env created from .env.example — EDIT IT NOW: nano ${ENV_FILE}"
    warn "Set SESSION_SECRET, CSRF_SECRET, and your domain before proceeding."
    echo ""
    echo "Press Enter once you have edited ${ENV_FILE}, or Ctrl+C to abort..."
    read -r
  else
    die ".env.example not found. Cannot create .env. Add it to the project first."
  fi
else
  ok ".env already exists — skipping (not overwritten)"
fi

# ── 6. Install npm dependencies + build ───────────────────────────────────────
echo "→ Installing Node dependencies (this takes 1-3 minutes)..."
cd "${APP_DIR}"
npm install --omit=dev 2>&1 | tail -5
# Rebuild native addons against this Node version
npm rebuild better-sqlite3 2>&1 | tail -5
ok "npm install complete"

echo "→ Building frontend..."
npm run build 2>&1 | tail -10
ok "Frontend build complete"

# ── 7. Database initialization ────────────────────────────────────────────────
if [[ ! -f "${APP_DIR}/data/database.db" ]]; then
  echo "→ Initializing database..."
  NODE_ENV=production node -e "
    import('./dist/index.js').catch(e => { console.error(e); process.exit(1); })
  " &
  SERVER_PID=$!
  sleep 8
  kill $SERVER_PID 2>/dev/null || true
  ok "Database initialized"
else
  ok "Database already exists — skipping init"
fi

# ── 8. File permissions ───────────────────────────────────────────────────────
chown -R "${APP_USER}:${APP_USER}" "${APP_DIR}"
chmod 750 "${APP_DIR}"
chmod 700 "${APP_DIR}/data"
chmod 640 "${ENV_FILE}"
ok "Permissions set"

# ── 9. systemd service ────────────────────────────────────────────────────────
cp "${APP_DIR}/amourscans.service" "${SERVICE_FILE}"
# Patch the app dir path in case it was changed
sed -i "s|/opt/amourscans|${APP_DIR}|g" "${SERVICE_FILE}"
systemctl daemon-reload
systemctl enable "${APP_NAME}"
ok "systemd service installed and enabled"

# ── 10. Nginx ─────────────────────────────────────────────────────────────────
if [[ ! -f "${NGINX_CONF}" ]] || $UPDATE_MODE; then
  if [[ -f "${APP_DIR}/nginx.conf" ]]; then
    cp "${APP_DIR}/nginx.conf" "${NGINX_CONF}"
    ln -sf "${NGINX_CONF}" "/etc/nginx/sites-enabled/${APP_NAME}" 2>/dev/null || true
    rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true
    nginx -t && systemctl reload nginx
    ok "Nginx configured"
  else
    warn "nginx.conf not found in ${APP_DIR} — skipping Nginx setup"
  fi
fi

# ── 11. Start / restart service ───────────────────────────────────────────────
if $UPDATE_MODE; then
  systemctl restart "${APP_NAME}"
  ok "Service restarted"
else
  systemctl start "${APP_NAME}"
  ok "Service started"
fi

sleep 3
if systemctl is-active --quiet "${APP_NAME}"; then
  ok "Service is RUNNING"
else
  die "Service failed to start. Check logs: journalctl -u ${APP_NAME} -n 50"
fi

# ── 12. SSL (optional) ────────────────────────────────────────────────────────
echo ""
echo "─────────────────────────────────────────────────────────────"
echo "  To enable HTTPS, run:"
echo "    certbot --nginx -d yourdomain.com -d www.yourdomain.com"
echo "─────────────────────────────────────────────────────────────"
echo ""
ok "Deployment complete!"
echo ""
echo "  App directory : ${APP_DIR}"
echo "  Service logs  : journalctl -u ${APP_NAME} -f"
echo "  Service status: systemctl status ${APP_NAME}"
echo "  Restart app   : systemctl restart ${APP_NAME}"
echo "  Update deploy : sudo bash deploy.sh --update"
echo ""

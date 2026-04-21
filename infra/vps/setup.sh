#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SERVICE_NAME="${SERVICE_NAME:-blipout-backend}"
SERVICE_USER="${SUDO_USER:-$USER}"
SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}.service"
CADDY_TARGET="/etc/caddy/Caddyfile"
API_DOMAIN="${API_DOMAIN:-}"

log() {
  printf '[blipout-setup] %s\n' "$1"
}

require_file() {
  local path="$1"
  if [[ ! -f "$path" ]]; then
    printf 'Missing required file: %s\n' "$path" >&2
    exit 1
  fi
}

install_nodesource() {
  if command -v node >/dev/null 2>&1 && [[ "$(node -v)" == v22.* ]]; then
    return
  fi

  log "Installing Node.js 22.x"
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
}

install_packages() {
  log "Installing OS packages"
  sudo apt-get update
  sudo apt-get install -y curl git ca-certificates gnupg redis-server caddy
  install_nodesource
}

install_backend_deps() {
  log "Installing npm dependencies"
  cd "$REPO_DIR"
  npm ci --omit=dev
}

run_migrations() {
  log "Running backend migrations"
  cd "$REPO_DIR"
  npm run server:migrate
}

install_service() {
  log "Installing systemd service"
  local rendered
  rendered="$(mktemp)"
  sed \
    -e "s|__SERVICE_USER__|${SERVICE_USER}|g" \
    -e "s|__WORKDIR__|${REPO_DIR}|g" \
    "$REPO_DIR/infra/vps/blipout-backend.service.tpl" > "$rendered"

  sudo cp "$rendered" "$SERVICE_FILE"
  rm -f "$rendered"
  sudo systemctl daemon-reload
  sudo systemctl enable redis-server
  sudo systemctl enable "$SERVICE_NAME"
}

install_caddy() {
  if [[ -z "$API_DOMAIN" ]]; then
    log "Skipping Caddy config because API_DOMAIN is not set"
    return
  fi

  log "Installing Caddy config for ${API_DOMAIN}"
  local rendered
  rendered="$(mktemp)"
  sed "s|__API_DOMAIN__|${API_DOMAIN}|g" \
    "$REPO_DIR/infra/vps/Caddyfile.tpl" > "$rendered"
  sudo cp "$rendered" "$CADDY_TARGET"
  rm -f "$rendered"
  sudo systemctl enable caddy
  sudo systemctl restart caddy
}

start_services() {
  log "Starting Redis and backend"
  sudo systemctl restart redis-server
  sudo systemctl restart "$SERVICE_NAME"
}

health_check() {
  log "Running local readiness check"
  sleep 3
  curl --fail --silent http://127.0.0.1:4000/api/readiness >/dev/null
  log "Backend is healthy"
}

main() {
  require_file "$REPO_DIR/server/.env"
  require_file "$REPO_DIR/infra/vps/blipout-backend.service.tpl"

  install_packages
  install_backend_deps
  run_migrations
  install_service
  install_caddy
  start_services
  health_check

  log "Setup complete"
  log "View logs with: sudo journalctl -u ${SERVICE_NAME} -f"
}

main "$@"

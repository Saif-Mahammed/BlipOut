#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SERVICE_NAME="${SERVICE_NAME:-blipout-backend}"
SERVICE_USER="blipout"
SERVICE_GROUP="blipout"

if [[ "$REPO_DIR" != "/var/www/BlipOut" ]]; then
  printf 'Checkout must be at /var/www/BlipOut (found %s)\n' "$REPO_DIR" >&2
  exit 1
fi
if [[ ! -f "$REPO_DIR/server/.env" ]]; then
  printf 'Missing %s/server/.env\n' "$REPO_DIR" >&2
  exit 1
fi
sudo chown root:"$SERVICE_GROUP" "$REPO_DIR/server/.env"
sudo chmod 0640 "$REPO_DIR/server/.env"
sudo chown -R "$SERVICE_USER:$SERVICE_GROUP" "$REPO_DIR/server/uploads"

printf '[blipout-update] Installing dependencies\n'
cd "$REPO_DIR"
sudo -u "$SERVICE_USER" npm ci --omit=dev

printf '[blipout-update] Running migrations\n'
sudo -u "$SERVICE_USER" npm run server:migrate

printf '[blipout-update] Restarting backend\n'
sudo systemctl restart "$SERVICE_NAME"

printf '[blipout-update] Verifying readiness\n'
sleep 2
curl --fail --silent http://127.0.0.1:4000/api/readiness >/dev/null

printf '[blipout-update] Done\n'

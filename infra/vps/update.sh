#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SERVICE_NAME="${SERVICE_NAME:-blipout-backend}"

printf '[blipout-update] Installing dependencies\n'
cd "$REPO_DIR"
npm ci --omit=dev

printf '[blipout-update] Running migrations\n'
npm run server:migrate

printf '[blipout-update] Restarting backend\n'
sudo systemctl restart "$SERVICE_NAME"

printf '[blipout-update] Verifying readiness\n'
sleep 2
curl --fail --silent http://127.0.0.1:4000/api/readiness >/dev/null

printf '[blipout-update] Done\n'

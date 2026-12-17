#!/usr/bin/env bash
set -euo pipefail

ENV_FILE="${1:-/var/www/BlipOut/server/.env}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Error: $ENV_FILE not found."
  echo "Usage: sudo bash $0 [/path/to/server/.env]"
  exit 1
fi

echo "=========================================="
echo " BlipOut VPS API Key Updater"
echo " Target: $ENV_FILE"
echo " Press ENTER to keep the existing value."
echo "=========================================="

KEYS=(
  "OPENAI_API_KEY"
  "OPENAI_MODEL"
  "GEMINI_API_KEY"
  "GEMINI_MODEL"
  "GROQ_API_KEY"
  "UNSPLASH_ACCESS_KEY"
  "GOOGLE_TRANSLATE_API_KEY"
  "GOOGLE_MAPS_API_KEY"
  "RAZORPAY_KEY_ID"
  "RAZORPAY_KEY_SECRET"
  "RAZORPAY_WEBHOOK_SECRET"
  "TELEGRAM_BOT_TOKEN"
  "TELEGRAM_ADMIN_CHAT_ID"
  "TELEGRAM_SUPPORT_CHAT_IDS"
  "TELEGRAM_WEBHOOK_SECRET"
  "MSG91_AUTHKEY"
  "MSG91_WIDGET_ID"
  "MSG91_TOKEN_AUTH"
  "LOCAL_AUTH_JWT_SECRET"
  "DELIVERY_OTP_ENCRYPTION_KEY"
  "SELLER_KYC_ENCRYPTION_KEY"
)

cp "$ENV_FILE" "${ENV_FILE}.bak.$(date +%Y%m%d%H%M%S)"

upsert_key() {
  local key="$1"
  local val="$2"
  if grep -q "^${key}=" "$ENV_FILE"; then
    python3 -c '
import sys
path, key, val = sys.argv[1], sys.argv[2], sys.argv[3]
lines = open(path, "r", encoding="utf-8").read().splitlines()
out = [f"{key}={val}" if l.startswith(f"{key}=") else l for l in lines]
open(path, "w", encoding="utf-8").write("\n".join(out) + "\n")
' "$ENV_FILE" "$key" "$val"
  else
    printf "%s=%s\n" "$key" "$val" >> "$ENV_FILE"
  fi
}

for key in "${KEYS[@]}"; do
  current="$(grep "^${key}=" "$ENV_FILE" | head -n1 | cut -d'=' -f2- || true)"
  if [[ -n "$current" ]]; then
    masked="${current:0:4}****${current: -4}"
  else
    masked="(not set)"
  fi
  read -r -p "$key [$masked]: " new_val
  if [[ -n "$new_val" ]]; then
    upsert_key "$key" "$new_val"
    echo "  -> Updated $key"
  else
    echo "  -> Kept existing $key"
  fi
done

echo ""
if command -v systemctl >/dev/null 2>&1; then
  read -r -p "Restart blipout-backend now? [Y/n]: " restart_ans
  if [[ "${restart_ans:-Y}" =~ ^[Yy]$ ]]; then
    systemctl restart blipout-backend
    systemctl status blipout-backend --no-pager -l | head -n 15
  fi
fi

echo "Done."

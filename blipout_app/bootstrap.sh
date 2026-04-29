#!/usr/bin/env bash
# Run this ONCE before building to download the Gradle wrapper jar.
set -euo pipefail

cd "$(dirname "$0")"

JAR="gradle/wrapper/gradle-wrapper.jar"

if [[ -f "$JAR" ]]; then
  echo "[bootstrap] gradle-wrapper.jar already present. Skipping."
  exit 0
fi

echo "[bootstrap] Downloading gradle-wrapper.jar..."
URL="https://github.com/gradle/gradle/raw/v8.6.0/gradle/wrapper/gradle-wrapper.jar"

if command -v curl >/dev/null 2>&1; then
  curl -fsSL "$URL" -o "$JAR"
elif command -v wget >/dev/null 2>&1; then
  wget -qO "$JAR" "$URL"
else
  echo "ERROR: install curl or wget then re-run."
  exit 1
fi

chmod +x gradlew
echo "[bootstrap] Done. Now run: ./gradlew assembleDebug"

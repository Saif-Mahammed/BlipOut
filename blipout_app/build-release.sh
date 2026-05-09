#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

export JAVA_HOME="$PWD/toolchain/jdk/Contents/Home"
export ANDROID_HOME="$PWD/toolchain/android-sdk"

if [[ ! -f release/signing.env ]]; then
  echo "Missing release/signing.env. Keep this file safe; it contains the upload-key passwords."
  exit 1
fi

set -a
source release/signing.env
set +a

./gradlew bundleRelease --no-daemon \
  -Pandroid.injected.signing.store.file="$PWD/release/blipout-upload-key.jks" \
  -Pandroid.injected.signing.store.password="$BLIPOUT_KEYSTORE_PASSWORD" \
  -Pandroid.injected.signing.key.alias="$BLIPOUT_KEY_ALIAS" \
  -Pandroid.injected.signing.key.password="$BLIPOUT_KEY_PASSWORD"

cp app/build/outputs/bundle/release/app-release.aab release/BlipOut-v1.0.4-production-FCM-com.blipout.com-vc8.aab
shasum -a 256 release/BlipOut-v1.0.4-production-FCM-com.blipout.com-vc8.aab > release/BlipOut-v1.0.4-production-FCM-com.blipout.com-vc8.aab.sha256

echo "Built release/BlipOut-v1.0.4-production-FCM-com.blipout.com-vc8.aab"

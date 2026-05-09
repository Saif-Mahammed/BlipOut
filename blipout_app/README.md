# BlipOut Android App

Native Android shell wrapping https://www.blipout.com in a polished WebView. Updating the website automatically updates the app, so no new APK is needed for feature or UI changes.

## First-time setup

```bash
bash bootstrap.sh
```

This downloads `gradle-wrapper.jar`, which is required by `./gradlew`.

## Build debug APK

Prerequisites: Java 17+, Android SDK with API 35 platform installed, and `ANDROID_HOME` set.

```bash
./gradlew assembleDebug
```

APK: `app/build/outputs/apk/debug/app-debug.apk`

Debug and release builds both use package `com.blipout.com` so the checked-in Firebase configuration can resolve the app client correctly.

## Build release bundle for Google Play

Generate a keystore:

```bash
keytool -genkey -v -keystore blipout.keystore -alias blipout \
  -keyalg RSA -keysize 2048 -validity 10000
```

Build a signed release Android App Bundle:

```bash
./gradlew bundleRelease \
  -Pandroid.injected.signing.store.file=blipout.keystore \
  -Pandroid.injected.signing.store.password=YOUR_STORE_PASS \
  -Pandroid.injected.signing.key.alias=blipout \
  -Pandroid.injected.signing.key.password=YOUR_KEY_PASS
```

AAB: `app/build/outputs/bundle/release/app-release.aab`

The helper script writes the current Play upload candidate to `release/BlipOut-v1.0.3-production-FCM-com.blipout.com-vc7.aab` and creates a matching SHA-256 file.

For direct device installs or manual APK distribution:

```bash
./gradlew assembleRelease \
  -Pandroid.injected.signing.store.file=blipout.keystore \
  -Pandroid.injected.signing.store.password=YOUR_STORE_PASS \
  -Pandroid.injected.signing.key.alias=blipout \
  -Pandroid.injected.signing.key.password=YOUR_KEY_PASS
```

APK: `app/build/outputs/apk/release/app-release.apk`

## Push Notifications

This release uses Firebase Cloud Messaging only for native Android push notifications.

The app exposes the current FCM token to the website:

```js
window.BlipOutNative?.getFcmToken?.()
```

The app also dispatches an event when the token refreshes:

```js
window.addEventListener("blipout:fcm-token", (event) => {
  console.log(event.detail.token)
})
```

The BlipOut backend should store that token for the logged-in user and send order, delivery, wallet, and account notifications through Firebase Cloud Messaging.

Firebase is not used for auth, database, analytics, ads, payments, orders, or wallet state in this Android wrapper.

## App polish included

- Target SDK 35 for current Play Store submission requirements.
- Camera, image upload, geolocation, and notification permissions.
- Native file downloads through Android Download Manager.
- External handling for phone, email, SMS, maps, UPI, market, payment, and browser links.
- App links for `https://www.blipout.com` and `https://blipout.com`.
- Branded offline retry page.
- Back button navigation that feels like a normal Android app.

## Verified app links

The Android manifest is ready for `https://www.blipout.com` and `https://blipout.com` app links. For Android to verify those links automatically, host an asset links file on the website:

```text
https://www.blipout.com/.well-known/assetlinks.json
https://blipout.com/.well-known/assetlinks.json
```

Get the release certificate fingerprint:

```bash
keytool -list -v -keystore blipout.keystore -alias blipout | grep SHA256
```

Use that SHA-256 fingerprint in the standard Android asset links JSON for package `com.blipout.com`.

## Verify and Install

```bash
bash bootstrap.sh
./gradlew assembleDebug
adb install app/build/outputs/apk/debug/app-debug.apk
```

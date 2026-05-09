# BlipOut Android App AI Handoff

This file explains the current BlipOut Android app wrapper and the exact Firebase scope. Use this as the source of truth when another AI assistant, Gemini, Firebase assistant, or developer helps finish notification setup.

## App Identity

- App name: BlipOut
- Google Play package name: `com.blipout.com`
- Kotlin namespace: `com.blipout.app`
- Live website loaded by the app: `https://www.blipout.com`
- App type: native Android WebView shell for the BlipOut PWA
- Minimum SDK: 24
- Target SDK: 35
- Compile SDK: 35
- Language: Kotlin

The package name for Firebase and Google Play must be:

```text
com.blipout.com
```

Do not create Firebase using `com.blipout.app`. That is only the Kotlin source namespace.

## Current Android App Features

The Android app is a production WebView wrapper around the live BlipOut website. The user receives app updates automatically when the website changes, without requiring a new APK or AAB for normal product/UI updates.

Included native app behavior:

- Loads `https://www.blipout.com`
- JavaScript enabled
- DOM storage enabled
- WebView database storage enabled
- Cookies enabled
- Third-party cookies enabled for the WebView
- Media playback allowed without requiring a user gesture
- Mixed content blocked
- Wide viewport/mobile page scaling enabled
- Custom user agent suffix: `BlipOutApp/1.0`
- Android back button goes back in WebView history before closing the app
- Branded offline/no-connection retry page
- Top progress bar while pages load
- App links for:
  - `https://www.blipout.com`
  - `https://blipout.com`
- Native file/image upload support
- Camera capture support through Android `FileProvider`
- Gallery image picker support
- Location permission support
- Notification permission request support for Android 13+
- Native Android downloads through `DownloadManager`
- External app handling for:
  - `tel:`
  - `mailto:`
  - `sms:`
  - `geo:`
  - `upi:`
  - `market:`
  - regular external `http`/`https` links
  - custom intent/deep links when possible
- Android app icon generated from `public/favicon.jpg`
- Splash background with BlipOut primary color

## Important Existing Files

- `app/build.gradle`
  - Android SDK settings
  - Package name/application ID
  - Android dependencies
- `app/src/main/AndroidManifest.xml`
  - App permissions
  - App links
  - Main activity
  - FileProvider
- `app/src/main/java/com/blipout/app/MainActivity.kt`
  - WebView setup
  - file upload/camera handling
  - location and permission prompts
  - external link handling
  - download handling
  - offline page
  - JavaScript bridge
- `app/src/main/res/xml/file_paths.xml`
  - FileProvider cache path for camera uploads
- `app/src/main/res/xml/network_security_config.xml`
  - HTTPS-only networking for BlipOut domains
- `release/BlipOut-v1.0.3-production-FCM-com.blipout.com-vc7.aab`
  - Current Firebase Cloud Messaging production candidate bundle
- `release/blipout-upload-key.jks`
  - Upload signing key for future updates
- `release/signing.env`
  - Signing passwords for future release builds

## Firebase Scope

Firebase must be used only for native Android push notifications.

Firebase should not be used for:

- replacing BlipOut auth
- replacing the existing backend
- replacing Supabase/Postgres
- replacing payment logic
- replacing order logic
- replacing wallet logic
- replacing app pages or UI
- storing primary app business data
- analytics or ads unless explicitly requested later

Firebase should be used for:

- Firebase Cloud Messaging only
- receiving native Android push notifications
- giving the app an FCM device token
- allowing BlipOut backend to send notifications to users

## Firebase Project Setup

Create or use a Firebase project for BlipOut.

Register an Android app with:

```text
Android package name: com.blipout.com
App nickname: BlipOut
```

Then download:

```text
google-services.json
```

Place it at:

```text
blipout_app/app/google-services.json
```

Do not place it in the repo root.

Do not rename it.

## Required Firebase Android Changes

When Firebase is being enabled, add Firebase Cloud Messaging to the Android app only.

Expected Gradle additions:

- Add Google Services Gradle plugin
- Apply Google Services plugin only for the Android app
- Add Firebase Messaging dependency
- Keep all existing WebView behavior intact

Expected Android additions:

- Add a `FirebaseMessagingService`
- Save the current FCM token locally
- Expose the FCM token to the website through the existing native JavaScript bridge
- Request notification permission on Android 13+
- Create a notification channel
- Show native notifications when FCM messages arrive while app is foregrounded
- Open BlipOut when the user taps a notification
- If a notification includes a `url` data field, open that URL inside the WebView when tapped

Suggested notification data payload:

```json
{
  "title": "Order update",
  "body": "Your order is out for delivery.",
  "url": "https://www.blipout.com/orders"
}
```

## Website Bridge Expected After Firebase

The website should be able to call:

```js
window.BlipOutNative?.getPlatform?.()
window.BlipOutNative?.getAppVersion?.()
window.BlipOutNative?.requestNotificationPermission?.()
window.BlipOutNative?.getFcmToken?.()
```

The Android app should return:

- platform: `android`
- app version: current Android app version
- FCM token: device token string, or empty string until Firebase returns one

## Backend Work Needed For Real Push

Native Android push is not complete just because the app receives an FCM token. The backend must also support notification delivery.

The backend should:

1. Accept the FCM token from the logged-in user.
2. Store the token against that user/profile/role/device.
3. Refresh the token when it changes.
4. Delete or disable tokens that FCM reports as invalid.
5. Send push notifications through Firebase Cloud Messaging for important BlipOut events.

Suggested events:

- customer order placed
- store owner receives a new order
- order accepted/rejected
- order packed/ready
- delivery partner assigned
- order picked up
- order delivered
- dispute update
- wallet/payment update

## Privacy And Play Console Notes

The app requests permissions including:

- Internet
- Camera
- Fine location
- Coarse location
- Post notifications
- Read media images
- Network state

Because camera/location/notification permissions are requested, Google Play requires accurate declarations and a privacy policy.

Use the BlipOut privacy policy URL in Play Console:

```text
https://www.blipout.com/privacy-policy
```

Advertising ID:

- If BlipOut does not use ads or advertising ID, answer No in Play Console.
- Do not add `com.google.android.gms.permission.AD_ID` unless ads/advertising ID are intentionally introduced.

## Do Not Break These Constraints

- Keep package name as `com.blipout.com`.
- Keep website URL as `https://www.blipout.com`.
- Keep WebView app behavior smooth and native-feeling.
- Do not remove camera upload support.
- Do not remove location support.
- Do not remove payment/deep-link external handling.
- Do not remove download handling.
- Do not use Firebase for anything except push notifications unless the owner explicitly asks later.
- Do not commit or expose private signing passwords publicly.
- Do not commit `google-services.json` to a public repository unless the owner intentionally allows it.

## Current Build Command

After Firebase is added and `google-services.json` is placed correctly, rebuild the Play bundle with:

```bash
cd blipout_app
bash build-release.sh
```

The upload file will be generated in:

```text
blipout_app/release/
```

Upload the `.aab` file to Google Play Console.

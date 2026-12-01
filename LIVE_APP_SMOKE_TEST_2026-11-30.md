# BlipOut Live App Smoke Test — 2026-11-30

## Summary

The current public BlipOut site and API respond. The latest phone has the expected local TWA release (`1.0.7`, code 11); its App Link verifies and Shop/Community/sign-in routes load without Chrome's address bar. Stores and products are empty as the user expects. Notification/location permissions are denied, so those flows are not fully verified. The new launcher artwork has been applied to the TWA source and versioned for an update; the Gradle bundle builds, but its AAB is unsigned and not ready to upload.

This report distinguishes checks against the current live website from checks against the local source tree. It does not claim that the app is issue-free.

## Retest update — latest live build, 2026-11-30

This section records the latest live-site result; the current TWA follow-up below is newer where applicable.

- The live homepage loaded with title “BlipOut — Your neighbourhood, in stock” and served the updated frontend bundle `/static/js/main.9799511d.js` (the earlier pass saw `main.a3d8ea1b.js`).
- A fresh browser session displayed a mandatory “Please review our terms” screen requiring acceptance of the Terms and Conditions and Privacy Policy before using BlipOut. The documents were not accepted, so the app was not entered and sign-in, location, and notification permission flows were not repeated. Accepting a legal agreement on the user's behalf would be inappropriate.
- At this initial retest stage no Android phone appeared in the available device inventory and `adb` was unavailable. Later phone checks below supersede this limitation.
- Live API health and readiness both returned HTTP 200 with `success: true`. Readiness reported database and Redis ready, local auth configured, and dev auth bypass disabled. It also reported `whatsapp.configured: false`, `senderConfigured: false`, and `otpTemplateConfigured: false`; the current TWA sign-in form identifies SMS/MSG91, so these WhatsApp fields do not establish whether SMS login works.
- Public service areas returned one area (Guntakal, Andhra Pradesh). Public stores and products still returned empty arrays (total `0`).
- The public VAPID-key endpoint returned HTTP 200 with a key. The key is intentionally omitted.
- The manifest, Android association file, and push worker each returned HTTP 200. The manifest is valid JSON and uses `display: standalone`; the association file names `com.blipout.com` with two certificate fingerprints; the worker handles push events and notification clicks.
- A scan of the **current** live bundle found `serviceWorker.register`, `navigator.serviceWorker`, `PushManager`, `pushManager.subscribe`, and `vapid-key` markers. This corrects the earlier bundle scan finding, which applied to the previous live bundle hash. These markers establish that subscription-related code is present in the new bundle, but do not prove permission, subscription persistence, backend delivery, background delivery, or notification-tap routing work end to end.

**Initial retest outcome:** production infrastructure and static app assets respond, and the new bundle contains push-subscription wiring. The API catalog was empty (expected by the user). WhatsApp sender/template configuration is reported incomplete; SMS login was not tested at that stage. User-facing flows were unverified behind the legal gate; the later phone checks below add current results.

## Current TWA phone retest and icon update — 2026-11-30

- The connected Redmi 10 runs Android 13 and now has `com.blipout.com` versionName `1.0.7`, versionCode `11`, target SDK `36`. This matches the local TWA source.
- Android now reports `blipout.com` App Links as `verified`. Opening `/shop` by app link shows the TWA without Chrome's address bar. This supersedes the `1024` verifier error previously observed on the older version 1.0.5 WebView package.
- The Shop route renders, but the mobile header still truncates the location text to “Se…” under “WITHIN 10 KM”. The page offers “Set location”. Store/product data is empty as the user expects.
- The Community route renders its empty location state (“Set your location to join”). Orders and Account open the sign-in sheet. The sign-in sheet now renders the phone/OTP form without the earlier “Secure sign-in is not configured” message; no phone number was entered and no OTP was sent. The form identifies SMS/MSG91, while API readiness reports WhatsApp sender/template as unconfigured. Since no number was submitted, SMS delivery is unverified; the WhatsApp readiness fields may be unrelated to this flow.
- A direct `/cart` URL returned to the homepage; the site's Cart control is a button/sheet rather than a route, so its interactive flow was not tested.
- The current TWA package requests `POST_NOTIFICATIONS` and coarse/fine location. All three permissions are currently denied. No permission was granted and no actual notification or GPS lookup was performed.
- ADB still rejects simulated touch input with `INJECT_EVENTS` SecurityException, so controls that require a tap could not be exercised. App-link navigation and route loading were tested via Android intents.
- The launcher icon source is `public/blipout-twa-512.png`, a square 512px image with the current pink/orange BlipOut mark. All five TWA `ic_launcher.png` density resources and `blipout_app/twa/store_icon.png` now use that artwork. TWA version metadata is bumped to `1.0.8` / code `12`.
- `npm run android:verify-apps` passed. `:app:bundleRelease` passed using the repository-bundled Android SDK and JDK 17. Gradle emitted a manifest `package` deprecation warning and Gradle 9 compatibility warning. The generated [`app-release.aab`](/Users/saifm/Developer/active/BlipOut/blipout_app/twa/app/build/outputs/bundle/release/app-release.aab) is **unsigned** (`jarsigner -verify` reports “jar is unsigned”), so it must be signed with the existing upload key before Play upload. The existing signed `app-release-bundle.aab` was left untouched.

The local frontend source does not contain the live Shop header's rendered copy (“WITHIN 10 KM” / “Set location”), and the live site serves a different bundle type than the local Vite source. The header defect is therefore recorded but not changed in an unrelated local component; fixing the production header requires the source project that produced the currently served frontend.

## Previous connected Android phone follow-up — old wrapper (superseded)

- ADB detected a Xiaomi Redmi 10 running Android 13. The installed package is `com.blipout.com`, versionName `1.0.5`, versionCode `9`, target SDK 35. Launching it by its app icon displays the current live BlipOut homepage without a Chrome address bar.
- **This installed package is the older `blipout_app/app` WebView module, not the local TWA module.** The local TWA source declares versionName `1.0.7`, versionCode `11`, a `LauncherActivity`, notification permission, and a notification delegation service. This phone therefore cannot validate the current TWA release or its delegated notification behavior. No APK was installed or changed during this test.
- The installed package's requested permissions include coarse/fine location and camera, but do not include `POST_NOTIFICATIONS`. Location and camera are currently denied. These are read-only permission-state observations; no permissions were granted. The installed package's missing notification permission may block its native notification path; the separate TWA module has the notification declaration and delegation service.
- Android reports `blipout.com` App Links domain verification state `1024` and the user's selection state as disabled. Opening `https://blipout.com/shop` through an Android VIEW intent opened Chrome instead of the app and showed the first-run Terms and Privacy gate. Android documents codes `1024` and above as device-specific verifier errors; the site association file being served does not prove this phone verified the association. See [Android's App Links verification guide](https://developer.android.com/training/app-links/verify-applinks).
- Android rejected `adb shell input tap` with `SecurityException: Injecting input events requires ... INJECT_EVENTS`. I did not change developer/security settings to bypass this. As a result, I could inspect screens and permissions, but could not tap through Shop, sign-in, location, or notification controls on the phone.

**Historical outcome:** this earlier phone package was the WebView module and did not validate the current TWA release. The current TWA findings above supersede it. The ADB touch-injection limitation remains.

## First-pass target and scope

- **Website:** `https://blipout.com`, using the latest version the user said had just been published.
- **API:** `https://api.blipout.tech` (the API hostname supplied by the user).
- **Device:** USB-connected Android phone, viewed through Chrome with ADB authorization available.
- **Website flows exercised:** homepage load, homepage-to-Shop navigation, neighborhood chooser, location button, and sign-in sheet.
- **Not exercised in the first pass:** authenticated account flows, OTP delivery, order placement, Razorpay payment, actual push delivery, or the current Android package/TWA. The later phone follow-up above covers only the routes and states listed there.

The site was opened in Chrome. Chrome's address/navigation controls were visible as browser UI; this run does not establish whether the current Android app opens in verified full-screen TWA mode.

## Confirmed passes

| Check | Result | Evidence |
|---|---|---|
| Live homepage | Pass | `https://blipout.com` returned HTTP 200 and rendered the new homepage. |
| Homepage to Shop | Pass | “Explore nearby stores” navigated to `/shop`. |
| Neighborhood chooser | Pass | Chooser opened with GPS, neighborhood/pincode search, radius, and confirm controls. |
| API health | Pass | `https://api.blipout.tech/api/health` returned HTTP 200 with `success: true`. |
| API readiness | Pass | `https://api.blipout.tech/api/readiness` returned HTTP 200 with `success: true`. |
| Public push-key endpoint | Pass | `/api/v1/public/push/vapid-key` returned HTTP 200 with a VAPID public key. The key itself is intentionally omitted. |
| Public service areas | Pass | `/api/v1/public/service-areas` returned HTTP 200 and one service area. |
| Web app manifest | Pass | `/manifest.json` returned HTTP 200, valid JSON, app name “BlipOut,” and `display: standalone`. |
| Android association file | Pass | `/.well-known/assetlinks.json` returned HTTP 200 and valid JSON for package `com.blipout.com`, with two signing fingerprints. This confirms the file is served; it does not by itself verify TWA behavior on the phone. |
| Push worker file | Pass (file served) | `/push-sw.js` returned HTTP 200 with JavaScript MIME type and a `push` event handler. Serving the file does not confirm that the current site registers it or that push delivery works. |

## First-pass findings (newer results above supersede where noted)

### 1. First-pass sign-in configuration message (not reproduced on current TWA)

Opening the sign-in sheet displayed:

> Secure sign-in is not configured. Please contact support.

The phone field was blank and the button showed “Sending code…”/disabled. No phone number was entered and no OTP was requested. On the current TWA, the sign-in sheet now renders its SMS/MSG91 form without that configuration message. OTP delivery remains unverified because no test number was submitted.

### 2. Public store and product catalogs are empty (expected at present)

- `/api/v1/public/stores` returned HTTP 200 with an empty data array.
- `/api/v1/public/products` returned HTTP 200 with an empty data array.
- The Shop page showed “Connecting to BlipOut stores…” followed by “No stores are listed around this location yet,” with a Retry action.

The user confirmed that no stores are expected right now. This prevents product browsing, cart, ordering, and checkout from being exercised; it is not reported as a defect.

### 3. Push notification delivery is unverified (subscription code now present)

The first live bundle exposed a “Turn on phone alerts” action and a permission request, but did not contain visible subscription markers. **The retest found subscription-related code in the newer live bundle** (`serviceWorker.register`, `PushManager`, subscription, and VAPID-key markers). The public push worker and VAPID-key endpoint are also available. No end-to-end permission, subscription, backend registration, or notification delivery was tested.

**Assessment:** the latest bundle appears to include the client subscription path, but bundle markers and a served worker are not evidence that a device has subscribed or receives notifications. Verify subscription creation/storage and backend registration, then test foreground/background delivery and tap routing on the current Android app.

### 4. Location result was inconclusive

Tapping “Use Current GPS Location” changed the control to “Finding you…” and then returned it to its normal state. No clear resolved address/neighborhood was shown, and the nearby store list remained empty. No operating-system location permission prompt appeared during this run, so first-use permission handling and successful location resolution remain unverified.

### 5. Mobile Shop header has layout defects

On the phone, the location label was truncated (shown as “Current lo…”) and “Sign up” wrapped onto two lines. The header needs a narrow-screen layout pass.

## Not verified

- Current Play-installed Android app version, package contents, and permissions.
- Current TWA app-link verification and whether Chrome controls disappear in the installed app.
- First-run notification and location permission prompts in the current package.
- Successful location lookup and stores returned for a real location.
- Sign-in, OTP delivery, account session, and authenticated dashboard.
- Order creation, delivery tracking, Razorpay checkout, and payment verification.
- Foreground and background push delivery, tap behavior, and notification routing.
- Denied, revoked, or permanently denied permission recovery.
- Network-loss/retry behavior beyond the Shop page's visible Retry control.

## Local source checks — not checks of the live bundle

The local repository was checked separately. These results are useful for local code quality, but must not be read as proof that the current production site contains or uses those changes:

- `npm run lint` — passed.
- `npm test -- --runInBand` — passed: 12 suites, 35 tests.
- `npm run android:verify-apps` — passed.
- `npm run build` — passed; the local build used `https://api.blipout.tech`.
- The local build included a manifest link, standalone manifest, push worker file, Android association file with two signing fingerprints, and a backend VAPID-key lookup.

The live site served JavaScript bundles at `/static/js/main.a3d8ea1b.js` during the first pass and `/static/js/main.9799511d.js` during the retest, while the local workspaces use Vite and produce `/assets/...` bundles. The current live frontend therefore did not match either local Vite source tree at the time of inspection. Local checks cannot establish whether the currently published frontend has those implementations. No production deployment was performed as part of these checks.

## Excluded earlier check: stale installed wrapper

An earlier inspection opened an installed `com.blipout.com` Android wrapper that the user identified as an older app version. It reported versionCode 11 / versionName 1.0.7 and denied notification/location permissions. **Those observations are excluded from the current live-app results and must not be used to describe the latest app.** After the user corrected the target, the current public `blipout.com` site was tested in Chrome instead. The current installed package still needs to be identified and tested separately.

## Suggested fix and retest order

1. Verify SMS/MSG91 OTP delivery with an authorized test account and number.
2. Keep the intentional empty-catalog state clear; retest cart, order, and payment when stores/products are available.
3. Verify the production frontend's push subscription path end to end: permission, worker registration, VAPID subscription, backend registration, delivery while foreground/background, and notification tap routing.
4. Verify GPS permission and location resolution on the current Android app, including first-use and denied-permission cases.
5. Fix the mobile Shop header truncation and wrapped sign-up control.
6. Install the signed `1.0.8` Android update and retest its launcher icon, TWA/app links, permissions, navigation, notifications, and available flows in the actual app.
7. Reconcile the live frontend source/build with the local repository so future fixes can be traced to the production artifact.

## Evidence and privacy notes

Results above are limited to the live endpoint responses and UI observations made during this smoke test. No phone number, OTP, account credential, signing fingerprint, or VAPID key is reproduced in this report.

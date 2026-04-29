# BlipOut Google Play Production Launch Checklist

## Current Status

- Internal testing release is live.
- Package name is `com.blipout.com`.
- Firebase Cloud Messaging is included for Android push notifications.
- Current internal testing bundle is:

```text
blipout_app/release/BlipOut-v1.0-internal-testing-FCM-review-light-com.blipout.com.aab
```

The current internal build is a review-light testing build. It keeps push notifications, WebView, downloads, external/payment links, and gallery uploads, but temporarily removes camera and native location permissions to avoid the privacy-policy blocker while the live privacy URL is fixed.

## Immediate Production Blockers

1. Public privacy policy URL must work.
   - Add/deploy the website changes that expose:

```text
https://www.blipout.com/privacy/
https://www.blipout.com/privacy-policy/
```

2. Complete Play Console app content forms.
   - Privacy policy
   - Data safety
   - Content rating
   - Target audience
   - Ads declaration
   - App access instructions

3. Production access may require closed testing.
   - For newer personal Google Play developer accounts, Google may require at least 12 testers opted in for 14 continuous days before production access.
   - Official reference: https://support.google.com/googleplay/android-developer/answer/14151465

4. Restore full production permissions after privacy policy is live.
   - Camera permission
   - Fine/coarse location permissions
   - Full camera capture flow

## Recommended ASAP Path

1. Keep internal testing running.
2. Add at least 12 real testers if Play Console says production access is locked.
3. Deploy the website privacy pages.
4. Fill Play Console app content forms.
5. Upload a full production candidate build with camera/location restored.
6. Run one smoke test from the Play install link.
7. Submit production release.

## Play Console Privacy Policy URL

Use:

```text
https://www.blipout.com/privacy/
```

If Google rejects that path, use:

```text
https://www.blipout.com/privacy-policy/
```

## Advertising ID Declaration

Choose:

```text
No, this app does not use advertising ID.
```

Do not add `com.google.android.gms.permission.AD_ID` unless ad tracking is intentionally added later.

## App Access Instructions

If the reviewer needs login details, provide a test account. Suggested text:

```text
BlipOut supports email/password login. Please use the provided reviewer account to access customer flows. The app loads the production BlipOut website in a native Android WebView shell and supports order browsing, account flows, and notification permissions.
```

Add actual reviewer credentials in Play Console only, not in the repository.

## Smoke Test Before Production

Install from the internal testing link and verify:

- App opens without white screen.
- Login/signup page loads.
- Back button navigates inside the app.
- External payment/UPI links open outside the WebView.
- Product/store pages load.
- Gallery upload opens file picker where applicable.
- Push notification permission prompt can be requested.
- `window.BlipOutNative.getFcmToken()` returns a token after the app has initialized.
- Offline/no-network state shows branded retry page.

## Production Release Notes

```text
BlipOut for Android is here.

Shop local essentials from BlipOut's live marketplace in a native Android app experience with account access, order flows, payment/deep-link support, downloads, and Android push notification support.
```

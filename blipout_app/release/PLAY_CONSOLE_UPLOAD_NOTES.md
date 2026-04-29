# BlipOut Play Console Upload Notes

Upload this file in the App bundles box:

```text
release/BlipOut-v1.0.2-production-FCM-com.blipout.com.aab
```

Suggested release name:

```text
BlipOut 1.0 internal testing
```

Suggested internal testing release notes:

```text
Initial BlipOut Android internal testing release.

Includes the production BlipOut WebView app shell, camera/gallery image upload support, location support, Android back navigation, app links, external payment/link handling, native downloads, offline retry screen, and Firebase Cloud Messaging support for native Android push notifications.
```

Keep these files safe:

```text
release/blipout-upload-key.jks
release/signing.env
```

They are required for future app updates signed with the same upload key.

Play Console package name:

```text
com.blipout.com
```

Push status:

Firebase Cloud Messaging is enabled only for native Android push notifications. Firebase is not used for auth, database, analytics, ads, payments, orders, or wallet state in this Android wrapper.

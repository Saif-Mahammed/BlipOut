# BlipOut Production Readiness Summary

Last updated: 2026-04-29

## Current Production State

- Frontend remains the React/Vite/Tailwind production app for `https://blipout.com`.
- Backend remains the Express/Node service for `https://api.blipout.com`.
- Admin remains the main backend control center at `/blipout-admin`.
- Customer Care is a separate backend-only service desk at `/customer-care`.
- Developer Portal is a separate backend-only operations workspace at `/developer-portal`.
- VPS backend service is `blipout-backend`; Caddy proxies `/api`, `/uploads`, `/blipout-admin`, `/customer-care`, and `/developer-portal`.

## Completed Work

- Customer dashboard was simplified around search, nearby stores, location, map, cart, orders, wallet, notifications, and assistant access without removing the existing core flows.
- Razorpay checkout is lazy-loaded from payment flows instead of being loaded globally on first page load.
- Helmet CSP was updated for Google Maps and Razorpay API/script/frame needs.
- Root production env examples and server env examples were updated.
- Push subscription routing was moved into a dedicated backend route module.
- Dark Tailwind classes were removed from `src/`.
- Demo names, hardcoded local store IDs, and fixed demo coordinates were removed from customer/store-owner dashboard paths.
- Admin panel now shows operational priority lanes and guarded database table browsing/editing.
- Customer Care panel now supports tickets, customer lookup, linked dispute/order/store context, status, priority, internal notes, and the support phone `7989228853`.
- Customer disputes now create linked high-priority customer-care tickets for support follow-up.
- Developer Portal now supports health/readiness context, daily developer updates, incident tracking, and backend error visibility.
- Express 500-level errors are recorded in `app_error_events` for lightweight backend monitoring.
- VPS Caddy config and repo template now proxy admin, customer care, and developer portal routes.
- Helmet CSP allows the self-contained backend panel button handlers while keeping the panel scripts hashed and the customer frontend unchanged.
- Backend panel login forms now have real POST fallbacks and session auto-detection, so admin, customer care, and developer login still work if a browser blocks the JavaScript submit handler.
- Production dependencies were hardened; `npm audit` now reports zero vulnerabilities.
- Obsolete Markdown files were removed: `CODEX.md` and `CODEX_PROMPT.md`.

## Verification Completed

- `npm run lint` passes.
- `npm run build` passes.
- `npm audit` reports zero vulnerabilities.
- Server app imports successfully.
- Admin, customer-care, and developer portal inline scripts pass `node --check`.
- `src/` has zero `dark:` Tailwind classes.
- Demo residue scans for old hardcoded names, linked store IDs, and fixed coordinates return clean.
- `dist/` contains `index.html`, `manifest.json`, `.htaccess`, `assets/`, and `sw.js`.
- VPS `/api/health` returns OK.
- VPS `/api/readiness` returns ready.
- VPS admin login works.
- VPS customer-care login works.
- VPS developer-portal login works.
- Android release AAB and SHA-256 sidecar match for the Play Console upload artifact.

## Android App Notes

- `blipout_app/` contains the Android WebView wrapper and release artifacts.
- Recommended Play upload file: `blipout_app/release/BlipOut-v1.0-internal-testing-FCM-review-light-com.blipout.com.aab`.
- Package name is `com.blipout.com`.
- Firebase config package name matches `com.blipout.com`.
- This local machine does not currently have a Java runtime, so Gradle cannot be rebuilt here until Java 17+ is installed. Existing release artifact integrity was verified by SHA-256.

## Credentials Status

- Admin, customer-care, and developer-portal password hashes are configured on the VPS.
- Temporary credentials were created during hardening and should be rotated before giving access to staff or external developers.

## Remaining Operational Notes

- Do not remove dev auth bypass; it remains intentionally available for local development only.
- Do not force major dependency upgrades without a focused compatibility pass, especially for uploads, payments, auth, and Android.
- Tata Tele Services phone integration is not wired yet; the current customer-care system is ready for a future provider layer.

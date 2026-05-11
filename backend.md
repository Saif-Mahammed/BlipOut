# Backend

## Stack

- Express API in `/Users/saifm/Developer/BlipOut/server`
- VPS PostgreSQL schema migrations in `/Users/saifm/Developer/BlipOut/db/migrations`
- layered structure: routes -> controllers -> services -> database

## Active Backend Surface

- profile
- stores
- product sessions
- orders
- wallet
- disputes
- engagement
- AI chat

## Current Backend Behavior

- `GET /api/v1/profile/me` returns the normalized session profile
- `GET /api/v1/profile/bootstrap` now returns real session bootstrap data such as wallet, addresses, owned stores, and rider profile data when relevant
- `PATCH /api/v1/profile/me` updates core profile fields
- `PATCH /api/v1/stores/:storeId` updates store-owner-facing store details
- `GET /api/v1/product sessions?storeId=...` supports owner inventory fetch
- `PATCH /api/v1/product sessions/:productId` supports owner edits and restocks
- wallet-backed order placement remains transactional
- order comments, disputes, and proof upload routes are available and used by the dashboards
- AI chat is backend-driven through Gemini primary and Groq fallback
- store-owner status updates to `ready_for_pickup` now auto-assign the nearest available rider in the local development operations flow

## Roles Supported

- customer
- store_owner
- local_mobility_provider
- thela_vendor (frontend/local-dev only — no dedicated backend routes yet; state is localStorage-based)

The backend now supports a delivery-partner workflow:

- local delivery-partner auth in dev mode
- delivery-partner profile upsert
- order listing scopes:
  - `available`
  - `assigned`
  - `completed`
- delivery-partner status transitions

## Cart / Order Model

- The frontend now allows grouped multi-store cart behavior
- The backend still treats each order as belonging to one store
- Checkout therefore creates one order per store group
- This is the intended model right now

## Local Development

- dev auth bypass remains active for local testing through `x-dev-*` headers
- local startup can seed local development identities, wallet balance, store data, product sessions, and delivery-partner data
- the frontend no longer relies on a local fallback bridge for customer/store-owner continuity
- latest local cleanup keeps customer/store-owner wallet, order, dispute, and profile behavior backend-first so the API stays the primary source of truth

## Production Notes

- frontend talks to `https://api.blipout.com`
- backend CORS should allow:
  - `https://blipout.com`
  - `https://www.blipout.com`
- frontend should not send `x-dev-*` headers or `devRole` to the live API
- backend requires:
  - a VPS PostgreSQL `DATABASE_URL`
  - AI provider keys if chat is expected to work
- production backend is currently reachable, but live wallet/order behavior still needs more debugging and verification

## Backend Control Plane

- backend auth now resolves through a provider abstraction:
  - dev bypass provider for local development
  - local JWT provider for the shipped runtime
  - future self-hosted OIDC can still plug into the same middleware boundary
- Redis now supports:
  - short-TTL public catalog caching
  - request rate limiting
  - queue primitives for future async work
- ops endpoints now include:
  - `GET /api/health`
  - `GET /api/readiness`
- request handling now includes:
  - request IDs
  - structured request/error logging
  - graceful shutdown for VPS/container restarts

## Payments / Wallet Hardening

- direct wallet top-ups are now local-dev-only behind `ENABLE_DEV_AUTH_BYPASS`
- Razorpay verification is now idempotent on gateway transaction id
- payment-credit duplication is protected by backend checks and a DB unique index migration
- local auth now includes:
  - password-hash-backed accounts
  - backend-issued JWT sessions
  - one email account mapped to one role only

## AI Notes

- Gemini model default: `gemini-2.0-flash`
- Groq model default: `llama-3.1-8b-instant`
- Groq acts as fallback when Gemini is unavailable or empty

## Verification

- `npm run build` passes in the repo root
- `npm run lint` passes
- production API root and health routes are now expected to respond cleanly

## Latest Backend-First Cleanup

- order payloads now include delivery-partner identity fields so customer/store-owner/rider surfaces can reflect the same assignment story
- customer payment-critical flows are being tightened toward backend-only behavior; silent local fallback success is being removed from wallet top-up and checkout paths
- store-owner order progress actions are also being moved toward backend-only behavior so non-backed orders no longer create false local reflection
- customer/store-owner dashboard startup state is also being moved toward backend-only defaults instead of local-dev-seeded values

## Documentation Addendum `2026-04-21`

Latest backend-aligned clarification:

- frontend production behavior no longer depends on the old local fallback bridge
- backend dev auth bypass and local seeding still remain intentionally available for local development
- backend remains the source of truth for wallet balance, order placement, disputes, comments, proofs, profile bootstrap, and rider assignment
- latest local verification:
  - `npm run lint` passes
  - `npm run build` passes

## VPS Deployment Addendum `2026-04-21`

- container-oriented deployment assets now live under `infra/`
- direct VPS bootstrap assets now live under `infra/vps/`
- direct VPS path includes:
  - `requirements.txt`
  - `run.txt`
  - `setup.sh`
  - `update.sh`
  - systemd service template
  - Caddy reverse-proxy template
- intended production process after pushing code is:
  - `git pull`
  - `bash infra/vps/update.sh`

## Historical Notes Preserved

- older project phases treated frontend local-dev sync as a resilience layer while backend-first behavior was still being introduced
- thela_vendor was previously documented as a frontend/legacy local-dev role with localStorage-backed state
## Backend Addendum `2026-04-28`

- Local auth supports WhatsApp phone OTP through `/api/v1/public/auth/otp/phone/send`, phone login/signup, and `/api/v1/public/auth/tnc/accept`. Email/password remains only as a secondary fallback; email OTP is not an active channel.
- `/blipout-admin` serves the self-contained production admin panel; `/blipout-admin/api/*` is cookie-session protected and returns 503 when `ADMIN_PANEL_PASSWORD_HASH` is not configured.
- Small vendor APIs live under `/api/v1/thela`: broadcast start/stop, followers, stop requests, and subscription renewal.
- Razorpay onboarding APIs now support `POST /api/v1/payments/razorpay/create-order` with `{ type: "store" | "thela" }` and `POST /api/v1/payments/razorpay/verify-onboarding`.
- Delivery proof APIs now support `POST /api/v1/orders/:orderId/pickup-photo` and `/dropoff-photo` with image-only uploads.
- Rate limits are hardened for auth, OTP, and payment routes. Helmet and MIME/max-size upload protections remain active.
- Local startup seeding now uses generic BlipOut local development identities through `server/src/services/local-seed-service.js`.
- The local reset endpoint is now `/api/v1/dev/reset-local-seed-data`.

## Backend Addendum `2026-04-29`

- `/blipout-admin/api/stats` now includes operational counts for:
  - pending store approvals
  - active orders
  - delivery partners
- `/blipout-admin/api/database/tables`, `/database/:table`, and `/database/:table/:id` provide authenticated admin database browsing and guarded row editing for approved production tables.
- The admin panel labels the Small vendor payment records as access records in the UI while preserving the existing backend route and data model.
- Admin database editing protects immutable/sensitive fields such as IDs, timestamps, password hashes, and gateway transaction IDs.
- Payment logic is unchanged. Customer and onboarding Razorpay flows continue through existing payment routes and lazy checkout loading.
- `/customer-care` now serves a separate backend-only customer care desk, with `/customer-care/api/*` protected by `CUSTOMER_CARE_USERNAME` and `CUSTOMER_CARE_PASSWORD_HASH`.
- Customer care tickets live in `support_tickets` and `support_ticket_messages`; tickets can be linked to customers, stores, orders, and disputes.
- Creating a customer dispute now also opens a high-priority customer-care ticket so the care team owns the operational follow-up while the existing dispute APIs remain intact.
- `CUSTOMER_CARE_PHONE` defaults to `7989228853`. Tata Tele Services or another call provider should be added behind a provider/service layer later, without changing ticket ownership or dispute workflows.
- `/developer-portal` now serves a separate backend-only developer workspace, with `/developer-portal/api/*` protected by `DEVELOPER_PORTAL_USERNAME` and `DEVELOPER_PORTAL_PASSWORD_HASH`.
- Developer portal data lives in `developer_updates`, `developer_incidents`, and `app_error_events`. The Express error handler records 500-level backend failures to `app_error_events` for lightweight production error monitoring.
- The admin panel remains the control center and links to both the customer-care and developer portals through operational lanes while keeping their credentials separate.

## Backend Addendum `2026-05-03`

- Local auth JWTs now default to 14 days, and `/api/v1/auth/refresh` issues a fresh backend JWT for an authenticated local session.
- Dev auth bypass now defaults off in example env files and logs a startup warning whenever intentionally enabled.
- Razorpay wallet verification now ignores client-provided amounts and credits from the fetched paid Razorpay order amount.
- Razorpay webhooks are mounted at `/webhooks/razorpay` for signed payment reconciliation.
- WhatsApp OTP and order notification scaffolding now lives in `server/src/services/whatsapp-service.js`, backed by MSG91 template environment variables.
- Phone OTP persistence now uses the `phone_otps` table and public auth endpoints under `/api/v1/public/auth/otp/phone/*`.
- Public store discovery now rejects radius values over 10km and applies the server-side radius to distance-filtered store reads.
- Proof and vendor photo uploads remain VPS-local under `server/uploads`; external database storage buckets are not part of the current deployment path.

## Backend Addendum `2026-05-07`

- WhatsApp OTP creation now stores new OTPs with a fast keyed HMAC hash instead of bcrypt while still accepting older bcrypt OTP rows during rollout.
- MSG91 WhatsApp sends now use a bounded timeout and one retry by default so auth requests fail quickly instead of hanging.
- Phone OTP send/verify rate limiting is keyed by phone number instead of sharing the stricter email-login IP limiter, reducing false lockouts for users on the same network.
- Public delivery-partner self-registration is disabled in backend email and phone registration paths. Delivery partner accounts are created by BlipOut operations/admin and riders only sign in with issued credentials.
- Production startup now requires MSG91 provider credentials for the active WhatsApp OTP flow but does not block the whole backend on empty SMTP credentials, since email password reset is secondary.
- The admin audit-log migration is compatible with the deployed UUID-profile schema by storing actor ids as text.

## Backend Addendum `2026-05-09`

- Delivery proof photo endpoints now require the delivery-partner role instead of accepting any authenticated account.
- Delivery proof-of-provision uploads now fail clearly when the order is not assigned to the signed-in delivery partner.
- Razorpay verification is centralized and checks signature, paid order status, account ownership, expected purpose, and expected amount where applicable.
- Store onboarding and small-vendor renewal payment callbacks are idempotent so duplicate callbacks do not create duplicate stores or repeatedly extend access.
- Razorpay webhooks only credit wallets for payments explicitly marked as `wallet_topup`; onboarding and renewal payments no longer fall through as wallet credits.
- Customer Razorpay checkout and wallet top-up now receive the public checkout key from the backend create-order response, so the frontend no longer depends on a separate `VITE_RAZORPAY_KEY_ID`.
- Razorpay webhook acceptance relies on signed payload verification instead of a brittle static IP allowlist.
- Store onboarding and small-vendor access payment records now persist the configured gross amount and derived inclusive GST instead of hard-coded legacy amounts.
- Razorpay webhooks are mounted with raw JSON body parsing before the global JSON parser so provider signatures are checked against the exact delivered payload.
- Backend CSP now explicitly allows the admin Chart.js CDN, Razorpay checkout surfaces, and configured external product/map image hosts required by the shipped UI.
- The browser payment permissions policy now allows Razorpay checkout frame origins instead of restricting payment APIs to same-origin frames only.

## Backend Addendum `2026-05-09` — Route Payouts

- Customer product/cart Razorpay checkout now has a separate seller-payment path from wallet top-up:
  - wallet top-up remains `wallet_topup`
  - store order checkout uses Razorpay Route `transfers` with `purpose=store_order`
- Store owners and Small vendors now have backend payout setup fields for Razorpay Route linked account ids plus masked bank/IFSC metadata.
- Store order placement verifies the Razorpay signature again inside `placeOrder()` before recording a gateway-paid order, so the order API cannot be marked paid with arbitrary gateway ids.
- Product reservations now exist in `product_reservations`; customers can reserve low-stock/sold-out items and vendors can view those reservation requests.

## Backend Addendum `2026-05-11` — Critical Security Pass

- Local auth now sets an HttpOnly SameSite session cookie on login, registration, and refresh while preserving bearer-token fallback for older clients and dev tooling.
- Frontend local auth no longer persists newly issued JWTs in `localStorage`; stored legacy tokens are cleared on app load while the profile snapshot remains for a graceful session handoff.
- Email/password login now has Redis-backed per-email lockout after 5 failed attempts for 15 minutes, separate from IP rate limiting.
- Public email auth and password reset endpoints have Cloudflare Turnstile verification plumbing behind `CAPTCHA_ENABLED=false` by default.
- Admin routes and the admin HTML entrypoint now check a Redis-backed `admin:ip_allowlist`, failing open only when the list is empty.
- JSON and URL-encoded request bodies are capped at 100kb; uploads continue to use their dedicated Multer size limits and detected MIME validation.
- Upload filenames are now generated from UUIDs plus detected image extensions instead of user-controlled original filenames.
- Readiness reports Redis failures as structured check data and returns not-ready when Redis is unavailable.
- Wallet credits and debits now insert the locked-row ledger entry with opening and closing balances before updating the wallet balance in the same transaction.
- Razorpay webhooks now have a dedicated 50 req/min limiter and reject missing or invalid signatures with 401.
- Product search now supports the public `q` parameter backed by a generated search vector and GIN/trigram indexes in new migrations.

# CODEX.md

This file provides guidance to Codex when working with code in this repository.

## Commands

```bash
# Frontend (Vite dev server on http://localhost:5173)
npm run dev

# Backend (Express on http://localhost:4000)
npm run server          # production-style
npm run server:dev      # with --watch (auto-restart)

# Run database migrations
npm run server:migrate

# Build frontend for production
npm run build

# Lint
npm run lint
```

There are no automated tests. There is no test runner configured.

---

## Architecture Overview

BlipOut is a **monorepo** with a React SPA (`/src/`) and an Express API (`/server/src/`), sharing a single `package.json`. The database is PostgreSQL via Supabase.

### Frontend

**Three large dashboard files are the bulk of the UI:**
- `src/pages/UserDashboard.jsx` — Customer: grouped cart, wallet, nearby stores, checkout, order tracking, profile, assistant chat
- `src/pages/StoreOwnerDashboard.jsx` — Owner: orders, inventory, wallet visibility, store settings, comments/proofs/disputes, assistant chat
- `src/pages/DeliveryPartnerDashboard.jsx` — Delivery partner: available pickups, assigned deliveries, completion flow

**Routing** is in `main.jsx`. `ProtectedRoute` enforces auth + role. Role is read from `localStorage` via `app-config.js` (`STORAGE_KEYS.USER_ROLE`). `normalizeRole()` handles naming variations (e.g. `"user"` → `CUSTOMER`).

**Auth** (`src/lib/auth.jsx`) now uses backend local email/password auth with a persisted auth snapshot + bearer token. The app also supports a local backend dev-auth bypass path.

**API client** (`src/lib/api.js`) sends bearer tokens for local-auth sessions and auto-injects `x-dev-*` headers only when the dev bypass path is intentionally active on localhost.

**Historical note:** older product guidance referenced `local fallback bridge` as an active sync bridge. Treat that as historical context rather than the active shipped runtime. BlipOut Local Market can still exist as the linked local-dev story, but customer/store-owner critical state should now be treated as backend-first.

### Backend

Layered architecture: **Routes → Controllers → Services → DB**

- `server/src/middleware/auth.js` — provider-based auth resolution. The shipped runtime now uses the local JWT provider, while the middleware keeps the dev bypass path intact.
- `server/src/middleware/require-role.js` — Checks `req.auth.profile.default_role`
- All async route handlers use `asyncHandler()` from `utils/async-handler.js` to forward errors
- Redis-backed runtime utilities now exist for cache, rate limiting, and queue primitives
- `/api/health` and `/api/readiness` are now part of the expected backend ops surface

**Order placement** (`server/src/services/order-service.js: placeOrder()`) runs inside a single DB transaction (`withTransaction`):
1. Validates store visibility + product stock
2. Calculates subtotal, GST (per `gst_rate`/`gst_mode` on each product), delivery fee, platform fee
3. Inserts `orders`, `order_items`, `wallet_transactions` (debit), `payments`
4. Returns complete order object

**Local development seeding** (`server/src/services/local-dev-service.js: ensureLocal developmentSeedData()`) runs on every server startup when dev bypass is enabled. It is idempotent — uses `ON CONFLICT DO NOTHING`. Seeds roles, local customer, local store owner, local delivery partner, BlipOut Local Market store, local product sessions, addresses, and wallet state.

**Fee/Tax logic** lives in dedicated services:
- `fee-service.js` — delivery fee (base + distance × multiplier), platform fee, partner payout split
- `tax-service.js` — GST modes: `no_gst`, `gst_included`, `gst_extra`

### Database

Migrations are in `supabase/migrations/` and run via `npm run server:migrate`. The schema is a single large migration (`20260407_01_business_foundation.sql`). Key table groups:
- **Identity**: `profiles`, `roles`, `user_roles`
- **Commerce**: `stores`, `product sessions`, `orders`, `order_items`, `order_status_history`
- **Payments**: `wallets`, `wallet_transactions`, `payments`
- **Config**: `feature_flags`, `app_settings`, `fee_configurations`, `tax_configurations`

### Environment Variables

Frontend (`.env`): `VITE_API_URL`, `VITE_ENABLE_DEV_AUTH_BYPASS`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`

Backend (`server/.env`): `DATABASE_URL`, `PORT`, `HOST`, `CORS_ORIGINS`, `AUTH_PROVIDER`, `LOCAL_AUTH_JWT_SECRET`, `LOCAL_AUTH_JWT_EXPIRES_IN`, `ENABLE_DEV_AUTH_BYPASS`, `REDIS_URL`, `REDIS_PREFIX`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`

---

## Critical Constraints

- **Do not break the local fallback bridge.** The `local fallback event` event and `localStorage` state in `local fallback storage` are load-bearing for the product. Changes to BlipOut Local Market flow (customer ↔ owner) must preserve this mechanism.
- **Do not remove dev auth bypass.** The entire local dev flow depends on `ENABLE_DEV_AUTH_BYPASS`. The backend seeds local seed data, both dashboards use dev headers — removing it breaks the dev environment entirely.
- **Maps use the Google Maps wrapper.** Keep map surfaces low-motion and production-safe during dashboard transitions.
- **Order placement is transactional.** Never split `placeOrder()` into non-atomic steps — wallet debit and order creation must succeed or fail together.
- **Grouped cart is frontend-only grouping, not a cross-store backend order.** Checkout creates one order per store group. Preserve that distinction unless the backend model changes.
- **AI chat must stay backend-driven.** Gemini is primary and Groq is fallback. Do not reintroduce the old browser-side scripted AI as the live assistant path.
- **Emoji fallback images** are intentional for local-dev stability. Products without `image_url` render an SVG-wrapped emoji. Do not replace with broken `<img>` tags.
- The `AGENT.md`, `context.md`, `functionality.md`, `features.md`, `ui.md`, and `backend.md` files in the repo root are living design docs. Read them before making architectural changes.

## Documentation Addendum `2026-04-21`

Use this as the newest interpretation without deleting the historical guidance above.

- the shipped frontend has moved further away from legacy local-dev runtime behavior
- Small vendor frontend routes/pages are not part of the active app surface anymore
- customer/store-owner critical state should be treated as backend-first
- local dev auth bypass and backend seed/bootstrap behavior are still intentionally preserved for local work
- latest validation on `2026-04-21`:
  - `npm run lint` passes
  - `npm run build` passes

## Platform Addendum `2026-04-21`

- container deployment assets now live in `infra/`
- direct VPS bootstrap/service-management assets now live in `infra/vps/`
- the shipped auth model is now local auth with backend-issued JWT sessions
- direct/manual wallet top-up should now be treated as local-dev-only behavior
- production wallet crediting should happen through verified backend payment flows

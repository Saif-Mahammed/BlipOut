# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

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

**Auth** (`src/lib/auth.jsx`) wraps Kinde SPA SDK. An auth snapshot is persisted to `localStorage` as a fallback. The app also supports a local backend dev-auth bypass path.

**API client** (`src/lib/api.js`) auto-injects `x-dev-*` headers when `VITE_ENABLE_DEV_AUTH_BYPASS=true`, enabling local dev without a real Kinde token. The backend reads these headers to create a dev session.

**Demo sync layer** (`src/lib/demo-state.js`) is how the dashboards share state during an investor demo. Key mechanism:
1. Any mutation calls `emitDemoSync()` which fires `window.dispatchEvent(new Event('blipout-demo-sync'))`
2. Both dashboards listen on that event and refresh from `localStorage` (`blipout_demo_*` keys)
3. This simulates real-time cross-dashboard sync without WebSockets

Fresh Basket Market is the **intentionally linked demo store** — owner settings/inventory changes flow to the customer view via this mechanism, with backend-backed routes preferred where available.

### Backend

Layered architecture: **Routes → Controllers → Services → DB**

- `server/src/middleware/auth.js` — JWT verification (Kinde JWKS). When dev bypass is enabled, reads `x-dev-user-id`, `x-dev-email`, `x-dev-name`, `x-dev-role` headers (or `devRole` query param) and constructs a synthetic session. Falls back to seeded demo identities if no headers present.
- `server/src/middleware/require-role.js` — Checks `req.auth.profile.default_role`
- All async route handlers use `asyncHandler()` from `utils/async-handler.js` to forward errors

**Order placement** (`server/src/services/order-service.js: placeOrder()`) runs inside a single DB transaction (`withTransaction`):
1. Validates store visibility + product stock
2. Calculates subtotal, GST (per `gst_rate`/`gst_mode` on each product), delivery fee, platform fee
3. Inserts `orders`, `order_items`, `wallet_transactions` (debit), `payments`
4. Returns complete order object

**Demo seeding** (`server/src/services/demo-service.js: ensureDemoSeedData()`) runs on every server startup when dev bypass is enabled. It is idempotent — uses `ON CONFLICT DO NOTHING`. Seeds roles, demo customer, demo store owner, demo delivery partner, Fresh Basket store, demo products, addresses, and wallet state.

**Fee/Tax logic** lives in dedicated services:
- `fee-service.js` — delivery fee (base + distance × multiplier), platform fee, partner payout split
- `tax-service.js` — GST modes: `no_gst`, `gst_included`, `gst_extra`

### Database

Migrations are in `supabase/migrations/` and run via `npm run server:migrate`. The schema is a single large migration (`20260407_01_business_foundation.sql`). Key table groups:
- **Identity**: `profiles`, `roles`, `user_roles`
- **Commerce**: `stores`, `products`, `orders`, `order_items`, `order_status_history`
- **Payments**: `wallets`, `wallet_transactions`, `payments`
- **Config**: `feature_flags`, `app_settings`, `fee_configurations`, `tax_configurations`

### Environment Variables

Frontend (`.env`): `VITE_KINDE_DOMAIN`, `VITE_KINDE_CLIENT_ID`, `VITE_KINDE_REDIRECT_URI`, `VITE_KINDE_LOGOUT_URI`, `VITE_API_URL`, `VITE_ENABLE_DEV_AUTH_BYPASS`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`

Backend (`server/.env`): `DATABASE_URL`, `PORT`, `KINDE_ISSUER_URL`, `KINDE_API_AUDIENCE`, `ENABLE_DEV_AUTH_BYPASS`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`

---

## Critical Constraints

- **Do not break the demo sync bridge.** The `blipout-demo-sync` event and `localStorage` state in `demo-state.js` are load-bearing for the investor demo. Changes to Fresh Basket Market flow (customer ↔ owner) must preserve this mechanism.
- **Do not remove dev auth bypass.** The entire local dev flow depends on `ENABLE_DEV_AUTH_BYPASS`. The backend seeds demo data, both dashboards use dev headers — removing it breaks the dev environment entirely.
- **Leaflet maps must stay in static mode.** Zoom/pan animations crash during demo transitions. The `MapView.jsx` wrapper intentionally disables these.
- **Order placement is transactional.** Never split `placeOrder()` into non-atomic steps — wallet debit and order creation must succeed or fail together.
- **Grouped cart is frontend-only grouping, not a cross-store backend order.** Checkout creates one order per store group. Preserve that distinction unless the backend model changes.
- **AI chat must stay backend-driven.** Gemini is primary and Groq is fallback. Do not reintroduce the old browser-side scripted AI as the live assistant path.
- **Emoji fallback images** are intentional for demo stability. Products without `image_url` render an SVG-wrapped emoji. Do not replace with broken `<img>` tags.
- The `AGENT.md`, `context.md`, `functionality.md`, `features.md`, `ui.md`, and `backend.md` files in the repo root are living design docs. Read them before making architectural changes.

## Documentation Addendum `2026-04-21`

Use this as the newest interpretation without deleting the historical guidance above.

- the shipped frontend has moved further away from demo-only runtime behavior
- Thela frontend routes/pages are not part of the active app surface anymore
- customer/store-owner critical state should be treated as backend-first
- local dev auth bypass and backend seed/bootstrap behavior are still intentionally preserved for local work
- latest validation on `2026-04-21`:
  - `npm run lint` passes
  - `npm run build` passes

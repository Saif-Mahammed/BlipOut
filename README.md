# BlipOut

BlipOut is a hyperlocal commerce platform and product product built around three connected roles:

- customer
- store owner
- delivery partner

The app combines nearby-store discovery, grouped cart checkout, wallet flows, local order coordination, owner operations, and a delivery-partner workflow in one React + Express monorepo.

Latest active upgrade:
- shared branding is moving onto the official BlipOut purple-first palette
- the store-owner add-product flow is being upgraded into a guided composer with AI assist, voice input, camera/photo capture, and optional local-language naming
- shared UI primitives and shell pages now use the new palette too:
  - cards
  - badges
  - selects
  - auth flows
  - callback/route loader
  - delivery-partner dashboard
- customer-side helper surfaces and several high-visibility feature modules are now joining that same palette conversion so the app feels like one product instead of a local-dev mix

## Workspace Truth

- Real working project: `/Users/saifm/Developer/BlipOut`
- Old folders such as `MayaBazzar` or `MayaBazzar copy` are not the source of truth

## Stack

- Frontend: React, Vite, Tailwind CSS, shadcn/ui, Framer Motion, Google Maps
- Backend: Express
- Database: PostgreSQL (Render for the current testing deployment)
- Auth: local email/password auth on the frontend + backend, with dev auth bypass still available locally when intentionally enabled
- Deployment:
  - frontend on the Hostinger VPS at `https://blipout.com`
  - backend on the Hostinger VPS at `https://api.blipout.tech`

## Current Product Surface

### Customer

- nearby store discovery
- grouped multi-store cart
- wallet balance, top-up, and activity history
- order lists and order-detail dialog
- stepped order status timeline
- comments, disputes, and proof visibility
- backend-powered assistant chat
- support handoff through customer-care tickets for disputes and order issues
- product discovery modules like `BazaarPulse`, `ParachuteDrops`, `ShaamKiChai`, `DukaanDiary`, `WishItGetIt`, and `SmallVendorTracker`

### Store Owner

- dashboard overview
- incoming and active order operations
- inventory management
- guided add-product composer with AI/voice/camera support
- low-stock alerts
- store settings editor
- comments, proof uploads, and dispute handling
- assistant chat
- `StoreOwnerFlashTools` for product deal/drop creation

### Delivery Partner

- dedicated delivery-partner login
- delivery dashboard
- ready-pickup queue
- assigned deliveries view
- delivered-history view
- claim / start / deliver actions wired to backend status flow

## Local Development Behavior

- `BlipOut Local Market` remains the linked product store
- customer and store-owner flows still have a local fallback bridge in `local fallback bridge`, but the main wallet/order/store-owner dashboard path is being moved away from it
- backend-backed flows are preferred where available
- local-dev state still exists as a resilience layer for local validation

## Local Commands

```bash
cd /Users/saifm/Developer/BlipOut
npm install

# frontend
npm run dev

# backend
npm run server

# migrations
npm run server:migrate

# production build
npm run build

# lint
npm run lint
```

## Local Database Quickstart

BlipOut now supports a local-first Postgres dev path out of the box.

If you have Docker:

```bash
cd /Users/saifm/Developer/BlipOut
cp server/.env.example server/.env
npm run localdb:start
npm run server:migrate
npm run server:dev
```

The backend now defaults to:

```bash
postgresql://postgres:postgres@127.0.0.1:5432/blipout_local
```

in development when `DATABASE_URL` is not explicitly set.

If you already have Postgres installed locally, create a database named
`blipout_local` and either:

- leave the default local URL in place, or
- set `LOCAL_DATABASE_URL` / `DATABASE_URL` in `server/.env`

## Local URLs

- frontend: `http://localhost:5173`
- backend health: `http://localhost:4000/api/health`

## Environment

Frontend `.env` uses values such as:

- `VITE_API_URL`

Backend `server/.env` uses values such as:

- `DATABASE_URL`
- `PORT`
- `AUTH_PROVIDER`
- `LOCAL_AUTH_JWT_SECRET`
- `LOCAL_AUTH_JWT_EXPIRES_IN`
- `ENABLE_DEV_AUTH_BYPASS`
- `GEMINI_API_KEY`
- `GROQ_API_KEY`

## Deployment Notes

- Caddy on the Hostinger VPS serves the frontend build from `dist` as a static site.
- The Hostinger VPS runs the Express backend.
- Production frontend API origin is `https://api.blipout.tech`; set `VITE_API_URL` to that origin for production builds.
- Keep production secrets in the VPS environment and local build environment files, not in committed files.

## Backend Operations Update `2026-04-21`

- backend auth is now routed through a provider abstraction and the shipped runtime is now local auth
- Redis is now part of the backend runtime for:
  - short-TTL public catalog caching
  - request rate limiting
  - queue/job primitives
- backend operational endpoints now include:
  - `GET /api/health`
  - `GET /api/readiness`
- wallet/payment hardening now includes:
  - local-dev-only direct wallet top-up path
  - idempotent Razorpay verification on gateway transaction id
  - DB uniqueness protection for gateway payment ids

## VPS Quick Path `2026-04-21`

- direct VPS bootstrap files now live under `/Users/saifm/Developer/BlipOut/infra/vps`
- first-time VPS setup:
  - `cp server/.env.example server/.env`
  - fill production values
  - `bash infra/vps/setup.sh`
- post-deploy update after `git pull`:
  - `bash infra/vps/update.sh`
- operator-facing docs:
  - [/Users/saifm/Developer/BlipOut/infra/vps/requirements.txt](/Users/saifm/Developer/BlipOut/infra/vps/requirements.txt)
  - [/Users/saifm/Developer/BlipOut/infra/vps/run.txt](/Users/saifm/Developer/BlipOut/infra/vps/run.txt)

## Current Verification

- `npm run build` passes
- `npm run lint` passes with warnings only

## Current Live Status

As of `2026-04-13 11:52 IST`:

- frontend has been deployed
- backend has been deployed
- API health and AI chat route are reachable in production
- production still needs more stabilization around wallet/order behavior and some user-dashboard runtime polish
- the delivery-partner dashboard in code is now ahead of the previously thinner rider surface and includes proof / notes / detail workflow improvements
- the frontend is also further along on the production-feel pass with stronger typography and a cleaner customer dashboard opening experience
- frontend cleanup has also continued around smoother customer sync behavior, rider assistant entry points, and less placeholder placeholder treatment
- newer customer home-module cleanup has also moved several visible surfaces away from emoji-driven UI toward branded glyph/icon treatments and a more consistent purple-first palette
- deeper frontend cleanup is also continuing in the customer store-detail surface and store-owner operations utilities so the app no longer feels polished only at the top layer
- backend cleanup is also moving core bootstrap/wallet/order behavior away from local-dev assumptions and toward real backend state
- latest local UI/reliability cleanup also:
  - fixed the owner-side Radix select crash
  - fixed the owner inventory/settings tab bounce-back issue
  - moved the visible brand mark and favicon onto the uploaded BlipOut logo asset
  - simplified the old `DukaanDiary` surface into a more readable status-first module
  - lazy-loads the heavier customer home feature modules and reduces visible home-screen clutter

This means the codebase is ahead of the currently deployed experience in a few places, and production should still be treated as an active stabilization target rather than a fully signed-off release.

## Project Docs

- [/Users/saifm/Developer/BlipOut/AGENT.md](/Users/saifm/Developer/BlipOut/AGENT.md)
- [/Users/saifm/Developer/BlipOut/backend.md](/Users/saifm/Developer/BlipOut/backend.md)
- [/Users/saifm/Developer/BlipOut/context.md](/Users/saifm/Developer/BlipOut/context.md)
- [/Users/saifm/Developer/BlipOut/functionality.md](/Users/saifm/Developer/BlipOut/functionality.md)
- [/Users/saifm/Developer/BlipOut/features.md](/Users/saifm/Developer/BlipOut/features.md)
- [/Users/saifm/Developer/BlipOut/ui.md](/Users/saifm/Developer/BlipOut/ui.md)
- [/Users/saifm/Developer/BlipOut/CODEX_HANDOFF.md](/Users/saifm/Developer/BlipOut/CODEX_HANDOFF.md)

Latest backend-first cleanup:

- wallet top-up and checkout are being pushed harder toward backend-only behavior
- non-backed store-owner order actions no longer pretend local-only updates are acceptable
- rider identity is now flowing through backend order payloads for clearer cross-dashboard reflection
- customer/store-owner dashboards now start from cleaner backend-first defaults rather than seeding their main working state from local fallback state

## Documentation Addendum `2026-04-21`

This section is additive and does not replace the earlier product/project-history notes above.

- current shipped frontend focus:
  - customer
  - store owner
  - delivery partner
- current launch hardening direction:
  - backend-first wallet state
  - backend-first order state
  - backend-first dispute/comment/proof state
  - backend-first store-owner order progression
- removed from the active shipped frontend surface:
  - Small vendor role routes/pages
  - customer/store-owner backend-first continuity runtime bridge
  - legacy local-dev dashboard modules
- still intentionally preserved for local development:
  - `ENABLE_DEV_AUTH_BYPASS`
  - backend local-dev seed/bootstrap helpers
  - linked local-dev `BlipOut Local Market` story
- latest local verification on `2026-04-21`:
  - `npm run lint` passes
  - `npm run build` passes
- remaining launch risk:
  - `src/pages/StoreOwnerDashboard.jsx` is still the heaviest bundle chunk and needs another code-splitting pass

## Latest Platform Validation `2026-04-21`

- backend control-plane hardening landed without breaking build/lint
- lint passes
- build passes
- repo now contains both:
  - compose/reverse-proxy deployment assets in `infra/`
  - direct VPS bootstrap/service assets in `infra/vps/`

## Local Auth Addendum `2026-04-21`

- Kinde is no longer part of the shipped frontend runtime
- login/signup now go directly to backend local auth endpoints
- backend issues local JWT sessions
- one email account maps to one role only:
  - customer
  - store owner
  - delivery partner

## Production Polish Addendum `2026-04-29`

- Customer dashboard is now lighter and more intent-focused:
  - primary search on the first screen
  - nearby-store map on the home surface
  - compact essentials for cart, orders, wallet, saved places, notifications, and assistant
- Razorpay checkout remains available through the existing payment flows, but it is lazy-loaded on demand instead of being loaded globally on every page view.
- Admin panel now exposes clearer priority lanes, extra stats for pending stores/active orders/disputes/delivery partners, and guarded database table browsing/editing.
- Customer care now has a backend-only service desk at `/customer-care`, protected by separate care credentials. It includes ticket queues, customer lookup, internal/public notes, dispute/order linking, and the configured support phone `7989228853`.
- Developer operations now has a backend-only portal at `/developer-portal`, protected by separate developer credentials. It includes daily updates, incident tracking, health/readiness context, and backend error visibility.
- `/blipout-admin` remains the control center and exposes operational lanes into customer care and developer operations without linking those tools from the customer frontend.
- The cleanup keeps functionality in place while reducing first-screen clutter and unnecessary eager work.

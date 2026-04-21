# Backend

## Stack

- Express API in `/Users/saifm/Developer/BlipOut/server`
- Supabase Postgres schema and migrations in `/Users/saifm/Developer/BlipOut/supabase`
- layered structure: routes -> controllers -> services -> database

## Active Backend Surface

- profile
- stores
- products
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
- `GET /api/v1/products?storeId=...` supports owner inventory fetch
- `PATCH /api/v1/products/:productId` supports owner edits and restocks
- wallet-backed order placement remains transactional
- order comments, disputes, and proof upload routes are available and used by the dashboards
- AI chat is backend-driven through Gemini primary and Groq fallback
- store-owner status updates to `ready_for_pickup` now auto-assign the nearest available rider in the demo operations flow

## Roles Supported

- customer
- store_owner
- local_mobility_provider
- thela_vendor (frontend/demo only — no dedicated backend routes yet; state is localStorage-based)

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

## Demo / Local Development

- dev auth bypass remains active for local testing through `x-dev-*` headers
- local startup can seed demo identities, wallet balance, store data, products, and delivery-partner data
- the frontend no longer relies on a demo sync bridge for customer/store-owner continuity
- latest local cleanup keeps customer/store-owner wallet, order, dispute, and profile behavior backend-first so the API stays the primary source of truth

## Production Notes

- frontend talks to `https://api.blipout.com`
- backend CORS should allow:
  - `https://blipout.com`
  - `https://www.blipout.com`
- frontend should not send `x-dev-*` headers or `devRole` to the live API
- backend requires:
  - `SUPABASE_SERVICE_ROLE_KEY`
  - AI provider keys if chat is expected to work
- production backend is currently reachable, but live wallet/order behavior still needs more debugging and verification

## Backend Control Plane

- backend auth now resolves through a provider abstraction:
  - dev bypass provider for local development
  - JWT/JWKS-backed provider for Kinde today
  - future self-hosted OIDC can plug into the same middleware boundary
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
- customer/store-owner dashboard startup state is also being moved toward backend-only defaults instead of demo-seeded values

## Documentation Addendum `2026-04-21`

Latest backend-aligned clarification:

- frontend production behavior no longer depends on the old demo sync bridge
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

- older project phases treated frontend demo sync as a resilience layer while backend-first behavior was still being introduced
- thela_vendor was previously documented as a frontend/demo-only role with localStorage-backed state

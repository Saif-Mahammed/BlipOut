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
- demo sync state still exists in the frontend, but current work is actively moving production-critical wallet/order/bootstrap behavior away from it
- latest local cleanup also moves customer/store-owner dashboard startup behavior away from demo-seeded state so the backend can stay the primary source of truth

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

## AI Notes

- Gemini model default: `gemini-2.0-flash`
- Groq model default: `llama-3.1-8b-instant`
- Groq acts as fallback when Gemini is unavailable or empty

## Verification

- `npm run build` passes in the repo root
- `npm run lint` passes with warnings only
- production API root and health routes are now expected to respond cleanly

## Latest Backend-First Cleanup

- order payloads now include delivery-partner identity fields so customer/store-owner/rider surfaces can reflect the same assignment story
- customer payment-critical flows are being tightened toward backend-only behavior; silent local fallback success is being removed from wallet top-up and checkout paths
- store-owner order progress actions are also being moved toward backend-only behavior so non-backed orders no longer create false local reflection
- customer/store-owner dashboard startup state is also being moved toward backend-only defaults instead of demo-seeded values

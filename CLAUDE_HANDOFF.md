# Claude Handoff: BlipOut

Use this file as the current-state handoff for any follow-up work on this repository.

## Source of Truth

- project: `BlipOut`
- real folder: `/Users/saifm/Developer/BlipOut`
- do not continue work in old folders like `MayaBazzar` or `MayaBazzar copy`

## Deployment Shape

- frontend: GoDaddy shared hosting
- backend: Utho VPS
- production domains:
  - `https://blipout.com`
  - `https://api.blipout.com`

## Stack

- React
- Vite
- Tailwind CSS
- shadcn/ui
- Framer Motion
- Leaflet
- Express
- Supabase Postgres

## Current Build State

- `npm run build` passes
- `npm run lint` passes with warnings only

## Current Live Status

As of `2026-04-13 11:52 IST`:

- frontend is deployed
- backend is deployed
- `api.blipout.com/api/health` is reachable
- AI chat route is reachable
- wallet/order behavior on the live site is not fully signed off yet and still needs debugging/stabilization

## Current Roles

- customer
- store owner
- delivery partner

## Current Working Product

### Customer

- nearby store browsing
- grouped multi-store cart
- wallet top-up and wallet activity
- order lists and order-detail dialog
- comments, disputes, proof visibility
- favorites and reviews
- backend assistant chat

### Store Owner

- orders workflow
- inventory management
- low-stock alerts
- store settings
- comments, proofs, disputes
- assistant chat
- `StoreOwnerFlashTools`

### Delivery Partner

- dedicated login
- dashboard for available, assigned, and completed delivery work
- claim / start / deliver flow

## Important Product Truths

- `Fresh Basket Market` is still the linked demo store
- demo sync remains important for cross-dashboard continuity
- backend-backed behavior is preferred whenever the route already exists
- cart is now grouped across stores on the frontend, but checkout still creates one order per store because the backend order model is store-scoped
- AI chat is backend-driven:
  - Gemini primary
  - Groq fallback
- the app is currently light-mode-first

## Important Files

- `/Users/saifm/Developer/BlipOut/src/pages/UserDashboard.jsx`
- `/Users/saifm/Developer/BlipOut/src/pages/StoreOwnerDashboard.jsx`
- `/Users/saifm/Developer/BlipOut/src/pages/DeliveryPartnerDashboard.jsx`
- `/Users/saifm/Developer/BlipOut/src/lib/api.js`
- `/Users/saifm/Developer/BlipOut/src/lib/demo-state.js`
- `/Users/saifm/Developer/BlipOut/src/lib/app-config.js`
- `/Users/saifm/Developer/BlipOut/server/src/services/order-service.js`
- `/Users/saifm/Developer/BlipOut/server/src/services/ai-service.js`
- `/Users/saifm/Developer/BlipOut/server/src/middleware/auth.js`

## Investor Demo Modules Present In Code

- BazaarPulse
- ParachuteDrops
- ShaamKiChai
- DukaanDiary
- WishItGetIt
- ThelaTracker
- StoreOwnerFlashTools

## Guardrails

- do not reintroduce the old browser-side scripted AI
- do not break the `blipout-demo-sync` bridge
- do not assume dark mode is the primary UX direction
- keep production API calls free of local `x-dev-*` headers
- keep mobile behavior stable when adding UI
- do not claim the live wallet/order flow is fully done until production is verified again after fixes

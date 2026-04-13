# BlipOut

BlipOut is a hyperlocal commerce platform and investor-demo product built around three connected roles:

- customer
- store owner
- delivery partner

The app combines nearby-store discovery, grouped cart checkout, wallet flows, local order coordination, owner operations, and a delivery-partner workflow in one React + Express monorepo.

## Workspace Truth

- Real working project: `/Users/saifm/Developer/BlipOut`
- Old folders such as `MayaBazzar` or `MayaBazzar copy` are not the source of truth

## Stack

- Frontend: React, Vite, Tailwind CSS, shadcn/ui, Framer Motion, Leaflet
- Backend: Express
- Database: Supabase Postgres
- Auth: Kinde on the frontend, dev auth bypass locally for backend-backed demos
- Deployment:
  - frontend on GoDaddy shared hosting
  - backend on Utho VPS at `api.blipout.com`

## Current Product Surface

### Customer

- nearby store discovery
- grouped multi-store cart
- wallet balance, top-up, and activity history
- order lists and order-detail dialog
- stepped order status timeline
- comments, disputes, and proof visibility
- backend-powered assistant chat
- investor-demo discovery modules like `BazaarPulse`, `ParachuteDrops`, `ShaamKiChai`, `DukaanDiary`, `WishItGetIt`, and `ThelaTracker`

### Store Owner

- dashboard overview
- incoming and active order operations
- inventory management
- low-stock alerts
- store settings editor
- comments, proof uploads, and dispute handling
- assistant chat
- `StoreOwnerFlashTools` for investor-demo deal/drop creation

### Delivery Partner

- dedicated delivery-partner login
- delivery dashboard
- ready-pickup queue
- assigned deliveries view
- delivered-history view
- claim / start / deliver actions wired to backend status flow

## Demo / Sync Behavior

- `Fresh Basket Market` remains the linked investor-demo store
- customer and store-owner flows stay visually aligned through the demo sync bridge in `src/lib/demo-state.js`
- backend-backed flows are preferred where available
- demo state still exists as a resilience layer for investor walkthroughs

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

## Local URLs

- frontend: `http://localhost:5173`
- backend health: `http://localhost:4000/api/health`

## Environment

Frontend `.env` uses values such as:

- `VITE_API_URL`
- `VITE_KINDE_DOMAIN`
- `VITE_KINDE_CLIENT_ID`
- `VITE_KINDE_REDIRECT_URI`
- `VITE_KINDE_LOGOUT_URI`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Backend `server/.env` uses values such as:

- `DATABASE_URL`
- `PORT`
- `KINDE_ISSUER_URL`
- `KINDE_API_AUDIENCE`
- `ENABLE_DEV_AUTH_BYPASS`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GEMINI_API_KEY`
- `GROQ_API_KEY`

## Deployment Notes

- Upload the contents of `/Users/saifm/Developer/BlipOut/dist` into GoDaddy `public_html`
- Keep `.htaccess` in `public_html` for SPA routing
- Run the backend separately on Utho VPS and proxy it through `api.blipout.com`
- Production frontend must point to `https://api.blipout.com`

## Current Verification

- `npm run build` passes
- `npm run lint` passes with warnings only

## Current Live Status

As of `2026-04-13 11:52 IST`:

- frontend has been deployed
- backend has been deployed
- API health and AI chat route are reachable in production
- production still needs more stabilization around wallet/order behavior and some user-dashboard runtime polish

This means the codebase is ahead of the currently deployed experience in a few places, and production should still be treated as an active stabilization target rather than a fully signed-off release.

## Project Docs

- [/Users/saifm/Developer/BlipOut/AGENT.md](/Users/saifm/Developer/BlipOut/AGENT.md)
- [/Users/saifm/Developer/BlipOut/backend.md](/Users/saifm/Developer/BlipOut/backend.md)
- [/Users/saifm/Developer/BlipOut/context.md](/Users/saifm/Developer/BlipOut/context.md)
- [/Users/saifm/Developer/BlipOut/functionality.md](/Users/saifm/Developer/BlipOut/functionality.md)
- [/Users/saifm/Developer/BlipOut/features.md](/Users/saifm/Developer/BlipOut/features.md)
- [/Users/saifm/Developer/BlipOut/ui.md](/Users/saifm/Developer/BlipOut/ui.md)
- [/Users/saifm/Developer/BlipOut/CLAUDE_HANDOFF.md](/Users/saifm/Developer/BlipOut/CLAUDE_HANDOFF.md)

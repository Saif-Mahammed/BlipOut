# BlipOut

BlipOut is a hyperlocal commerce demo and product foundation for nearby-store discovery, wallet-assisted checkout, order coordination, store-owner operations, and investor-ready local logistics walkthroughs.

## Current Stack

- Frontend: React, Vite, Tailwind CSS, shadcn/ui, Framer Motion
- Backend: Express
- Database: Postgres / Supabase-backed schema and services
- Auth: Kinde on the frontend, local dev auth bypass for local backend demos
- Maps: Leaflet / OpenStreetMap

## Current Demo Behavior

- Customer dashboard and store-owner dashboard are both active
- Demo wallet starts at `₹1000`
- `Fresh Basket Market` is the linked investor demo store
- Wallet orders placed at `Fresh Basket Market` are visible on the store-owner side
- Store-owner settings and inventory are mirrored into the customer-facing Fresh Basket view through shared demo sync state
- Owner-added products support either:
  - real image URLs
  - emoji fallbacks

## Local Run

Install dependencies:

```bash
npm install
```

Run frontend:

```bash
npm run dev
```

Run backend:

```bash
npm run server
```

Run backend migrations:

```bash
npm run server:migrate
```

## Important Local URLs

- Frontend: `http://localhost:5173`
- Backend health: `http://localhost:4000/api/health`

## Environment

Frontend uses:

- `VITE_KINDE_DOMAIN`
- `VITE_KINDE_CLIENT_ID`
- `VITE_KINDE_REDIRECT_URI`
- `VITE_KINDE_LOGOUT_URI`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_API_URL`

Backend uses:

- `DATABASE_URL`
- `PORT`
- local dev auth settings for demo mode

See:

- [/Users/saifm/Developer/MayaBazzar/.env.example](/Users/saifm/Developer/MayaBazzar/.env.example)
- [/Users/saifm/Developer/MayaBazzar/server/.env](/Users/saifm/Developer/MayaBazzar/server/.env)

## Deployment Notes

- The static frontend can be uploaded from [/Users/saifm/Developer/MayaBazzar/dist](/Users/saifm/Developer/MayaBazzar/dist)
- The build includes Apache SPA rewrite support through [.htaccess](/Users/saifm/Developer/MayaBazzar/public/.htaccess)
- If deploying to GoDaddy shared hosting, upload the **contents** of `dist` into `public_html`
- The Express backend needs a real Node-capable host if you want live backend APIs in production

## Project Docs

- [/Users/saifm/Developer/MayaBazzar/AGENT.md](/Users/saifm/Developer/MayaBazzar/AGENT.md)
- [/Users/saifm/Developer/MayaBazzar/context.md](/Users/saifm/Developer/MayaBazzar/context.md)
- [/Users/saifm/Developer/MayaBazzar/ui.md](/Users/saifm/Developer/MayaBazzar/ui.md)
- [/Users/saifm/Developer/MayaBazzar/backend.md](/Users/saifm/Developer/MayaBazzar/backend.md)
- [/Users/saifm/Developer/MayaBazzar/functionality.md](/Users/saifm/Developer/MayaBazzar/functionality.md)
- [/Users/saifm/Developer/MayaBazzar/features.md](/Users/saifm/Developer/MayaBazzar/features.md)

## Current Truth

This repo is now closer to an investor-demo-ready product foundation than a pure prototype, but some flows still use a demo sync bridge while full backend CRUD is being completed. The critical linked-store wallet/order flow and the owner-to-customer Fresh Basket sync are the main supported demo paths right now.

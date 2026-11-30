# BlipOut

BlipOut is a production hyperlocal commerce app for customers, store owners, and delivery partners. This repository contains the React frontend, Express API, PostgreSQL migrations, and Android apps.

## Stack and production endpoints

- Frontend: React, Vite, Tailwind CSS, shadcn/ui, and Framer Motion
- API: Express and Node.js
- Database: self-hosted PostgreSQL; migrations live in `db/migrations/`
- Cache and jobs: Redis
- Payments: Razorpay
- Frontend: <https://blipout.com>
- API: <https://api.blipout.tech>

Production serves the frontend with Caddy and runs the API as the `blipout-backend` systemd service on the current VPS. Connect using the operator machine's configured SSH target. Keep host addresses and credentials out of the repository.

## Repository layout

- `src/`: React app, routes, shared components, and API clients
- `server/src/`: Express routes, controllers, services, and database access
- `db/migrations/`: numbered PostgreSQL migrations
- `blipout_app/`: Android applications
- `infra/vps/`: VPS setup and service configuration
- `AGENTS.md`: canonical project rules for coding agents
- `VPS.md`: production operations runbook

## Local development

```bash
npm ci
cp server/.env.example server/.env
npm run localdb:start
npm run server:migrate
npm run server:dev
```

In another terminal, run the frontend:

```bash
npm run dev
```

The frontend is available at `http://localhost:5173`; the API health endpoint is `http://localhost:4000/api/health`. Set local secrets in ignored `.env` files. Never send development auth bypass headers to production.

## Useful commands

```bash
npm run lint
npm test
npm run build
npm run server:migrate
npm run android:verify-apps
```

Review migration SQL before applying it to production. Do not run destructive migrations without inspecting their effects and obtaining explicit confirmation.

## Architecture rules

- Backend state is authoritative. Production flows must surface backend errors instead of reporting local fallback success.
- Cart checkout groups items by store and creates one backend order per store.
- Store order totals use integer paise. Wallet credits come only from verified backend payment flows.
- Rider assignment follows the backend `ready_for_pickup` transition.
- AI requests go through backend routes.
- Razorpay loads only when a payment starts; the service worker must not intercept checkout.
- Keep the UI light-mode-first, purple-first, and mobile-safe.

Read `AGENTS.md` before making code changes and `VPS.md` before production operations.

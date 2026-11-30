# BlipOut — Claude Instructions

## Golden Rules (read every turn, non-negotiable)

1. **Discuss before implementing.** Always explain the approach and get a nod before writing code. No unilateral decisions.
2. **Never remove code unless explicitly told to.** Add or modify only. Deletions require a direct instruction.
3. **Backend-first everywhere.** No silent local fallbacks. If the backend fails, surface an error.
4. **Production is live.** Security issues and demo residue are critical blockers, not deferred cleanup.
5. **Light-mode, purple-first brand.** Dark-mode experiments are not the main direction.
6. **For any UI/frontend work, trigger the `/frontend-design` skill** before writing components.

---

## Stack Cheatsheet (no file-reading needed)

| Layer | Tech |
|---|---|
| Frontend | React + Vite + Tailwind + shadcn/ui + Framer Motion + Google Maps |
| Backend | Express · Node.js · `/server/src/` |
| DB | VPS PostgreSQL — migrations in `/db/migrations/` |
| Cache / Queue | Redis (`redis://127.0.0.1:6379`, prefix `blipout`) |
| Auth | Local JWT (`server/.env → LOCAL_AUTH_JWT_SECRET`) · dev bypass via `x-dev-*` headers (local only) |
| Payments | Razorpay live keys in the Hostinger VPS `server/.env` |
| AI | Gemini primary · Groq fallback (backend routes only) |
| Frontend host | Hostinger VPS (Caddy static site with SPA fallback) |
| Backend host | Hostinger VPS · systemd service `blipout-backend` |
| Android | `/blipout_app/` — Gradle multi-module (app, driver_app, merchant_app, vendor_app) |

**Key URLs (production)**
- Frontend: `https://blipout.com`
- API: `https://api.blipout.tech`
- Admin: `https://blipout.com/blipout-admin`

**VPS access:** Hostinger VPS. Use its currently configured hostname and SSH credentials; do not assume the former Utho address.

---

## File Map (go straight here, don't explore)

```
src/
  pages/          # Route-level page components
  components/     # Shared UI components
  hooks/          # Custom React hooks
  lib/            # Utilities and API clients
server/
  src/
    routes/       # Express route definitions
    controllers/  # Request handlers
    services/     # Business logic
    db/           # Query helpers
  scripts/        # Migration runner, local DB helpers
db/migrations/    # SQL migration files (numbered)
infra/
  vps/            # setup.sh, update.sh, run.txt
blipout_app/      # Android multi-module (see blipout_app/CLAUDE.md)
public/           # Static assets
```

---

## Commands (memorise these, don't guess)

```bash
# Dev
npm run dev              # Vite frontend
npm run server:dev       # Express backend with --watch
npm run server:migrate   # Run DB migrations

# Local DB helpers
npm run localdb:start
npm run localdb:stop
npm run localdb:reset

# Production build
npm run build

# Lint (zero warnings allowed)
npm run lint

# Tests
npm test

# Android
npm run android:verify-apps

# VPS
systemctl restart blipout-backend
journalctl -u blipout-backend -f
curl -fsS https://api.blipout.tech/api/health
curl -fsS https://api.blipout.tech/api/readiness
```

---

## Roles & Pages

| Role | Login route | Dashboard |
|---|---|---|
| Customer | `/login` | `UserDashboard.jsx` |
| Store owner | `/login` | `StoreOwnerDashboard.jsx` |
| Delivery partner | `/delivery-partner` | `DeliveryPartnerDashboard.jsx` |
| Admin | `/blipout-admin` | `AdminDashboard.jsx` |

Removed from frontend (do not reintroduce): Small vendor login/dashboard, legacy local-dev dashboard modules, frontend backend-first continuity runtime.

---

## Razorpay Checkout Rules

- **Seller orders:** `placeCartOrderWithRazorpay` → Razorpay Route order → modal → verify signature → backend order
- **Single product:** `placeProductOrderWithRazorpay`
- **Wallet top-up:** separate flow; quick tiles ₹100 / ₹200 / ₹500
- CartSheet primary CTA: "Pay ₹X with Razorpay"; wallet pay is secondary
- Never eager-load Razorpay globally; init only when payment is requested
- Service worker must NOT intercept Razorpay checkout (already disabled)

---

## Brand & UI Rules

- **Primary colour:** BlipOut purple — not green, not beige, not brown
- Light-mode-first; warm and friendly, not experimental
- Fonts: display/body pairing (see `index.css`); lighter global body weight
- Images: branded text-based placeholders, not emoji fallbacks
- Google Maps: keep interactions conservative / static; avoid motion conflicts with overlays
- Use shadcn/ui primitives; do not reinvent form/dialog/toast
- Mobile-first; every change must be mobile-safe

---

## Architecture Rules

- **Cart model:** grouped multi-store on frontend; one order per store on backend
- **Order amounts:** paise-backed totals
- **Wallet credits:** only through verified backend payment flows; no direct manual top-up in production
- **Dev auth bypass:** `x-dev-*` headers — local only, never sent to live API
- **Rider assignment:** auto-assigned when store marks order `ready_for_pickup`
- **Chat / AI:** backend route only; do not restore browser-side scripted assistant

---

## Guardrails (hard stops)

- Do not expose dev reset controls or fallback-success UI on production surfaces
- Do not commit `.env` files
- Do not use Supabase Storage, Supabase hosted DB, or Supabase JS client — everything is self-hosted
- Do not break `/local fallback event` or `local fallback storage` contracts in local-dev paths
- Do not skip the lint step (`--max-warnings 0`)
- Do not add dark-mode as a primary UX direction
- Keep Google Maps interactions conservative

---

## VPS Operations Quick Reference

```bash
# After pulling main
cd /var/www/BlipOut   # actual path may vary — check on VPS
git pull --ff-only origin main
npm ci
npm run server:migrate
npm run build
systemctl restart blipout-backend

# Upload dirs (must exist and be writable)
server/uploads/order-proofs
server/uploads/vendor-photos
server/uploads/proofs-of-provision
server/uploads/review-photos
server/uploads/products
server/uploads/stores

# Health check
curl -fsS https://api.blipout.tech/api/health
```

**Env vars needed on VPS** (`server/.env`):
`NODE_ENV=production · PORT=4000 · HOST=0.0.0.0 · CORS_ORIGINS · AUTH_PROVIDER=local · DATABASE_URL · LOCAL_AUTH_JWT_SECRET · LOCAL_AUTH_JWT_EXPIRES_IN=7d · ENABLE_DEV_AUTH_BYPASS=false · REDIS_URL · REDIS_PREFIX=blipout · RAZORPAY_KEY_ID · RAZORPAY_KEY_SECRET · GEMINI_API_KEY · GROQ_API_KEY`

---

## Token Efficiency Rules (for Claude)

- Read only what you need. If the file map above covers it, don't open the file.
- Prefer `grep` over broad `find` + `cat` loops.
- Do targeted edits with Edit tool; do not rewrite whole files unless asked.
- Never produce exploratory summaries mid-task; just do the work.
- If you need VPS state, SSH once and extract everything in one command chain.
- Run parallel tool calls whenever operations are independent.

---

## Skills Available for This Project

| Skill | When to use |
|---|---|
| `/frontend-design` | Before writing any UI component or page |
| `/blipout-deploy` | VPS deploy, systemd restart, migration runs |
| `/blipout-db` | Schema changes, migration authoring, query debugging |
| `/security-review` | Before any auth / payment / admin change goes to prod |
| `/simplify` | After a feature lands — trim, don't expand |

Skills live at `.claude/skills/blipout-deploy/` and `.claude/skills/blipout-db/`.

## Design System

Full design tokens, colour palette, component patterns, motion rules, and role-specific UI guidance are in [`.claude/design-system.md`](.claude/design-system.md). **Read this before writing any frontend code.** It is the single source of truth for BlipOut's visual language.

---

## Current Status (2026-05-16)

- Palette conversion: **in progress** — purple-first, replacing legacy green/beige accents
- Wallet / order flows: live but need continued stabilisation
- Android apps: `blipout_app/` — Gradle multi-module, versionCode 9, versionName 1.0.5
- Next safe moves: UI simplification + palette completion, not feature expansion

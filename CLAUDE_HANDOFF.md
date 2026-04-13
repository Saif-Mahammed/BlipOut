# Claude Handoff: BlipOut

Use this file as the source of truth when continuing work on this project in Claude.

## Project Identity

- Real project name: `BlipOut`
- Real working folder: `/Users/saifm/Developer/BlipOut`
- Old folders like `MayaBazzar`, `MayaBazzar copy`, `BlipOut copy` are not the source of truth
- Git remote:
  - `https://github.com/Saif-Mahammed/BlipOut.git`

## What Is Live Right Now

- Frontend:
  - `blipout.com` is deployed from the built Vite frontend
  - static hosting is on GoDaddy
- Backend:
  - `api.blipout.com` is deployed on Utho VPS
  - backend health endpoint works
- Database:
  - Supabase Postgres
- Auth:
  - Kinde SPA app for frontend auth

## Core Stack

- Frontend:
  - React
  - Vite
  - Tailwind
  - shadcn/ui
  - Framer Motion
  - Leaflet
- Backend:
  - Express
  - Supabase Postgres
  - service/controller/route architecture

## Commands

```bash
# Frontend dev
cd /Users/saifm/Developer/BlipOut
npm run dev

# Backend dev
cd /Users/saifm/Developer/BlipOut
npm run server

# Build
cd /Users/saifm/Developer/BlipOut
npm run build

# Lint
cd /Users/saifm/Developer/BlipOut
npm run lint
```

## Current Build Status

As of the latest local pass:

- `npm run build` passes
- `npm run lint` passes with warnings only
- warnings are the older React fast-refresh warnings, not shipping blockers

## What Has Already Been Built

### Public/Auth

- Warm premium homepage and auth flow
- GoDaddy SPA deployment works with `.htaccess`
- Kinde-based login/signup flow
- Backend is separated from frontend and intended to live at `api.blipout.com`

### Customer Dashboard

- Nearby stores list
- Store details modal
- Product modal
- Wallet balance UI
- Order lists
- Profile panel/editor
- Notifications panel
- Map surfaces

### Store Owner Dashboard

- Dashboard overview
- Orders area
- Inventory area
- Settings area
- Profile/store info editing
- Backend-backed store settings update path
- Backend-backed inventory fetch/update path

### Wallet / Orders / Sync

- Customer wallet demo starts at `₹1000`
- Linked investor demo store is `Fresh Basket Market`
- Customer wallet order path prefers backend first
- Store-owner dashboard shows wallet captured/settled payouts
- Captured vs settled payout logic fixed:
  - captured = `Pending + Accepted`
  - settled = `Completed`
  - uses `store_payout_amount` / `storePayoutAmount`
- Fresh Basket settings and inventory can reflect across customer/store-owner sides through the existing sync bridge

### AI / Chat

- Backend Gemini chat route: `POST /api/v1/ai/chat`
- Gemini primary (`gemini-2.0-flash`) + Groq fallback (`llama-3.1-8b-instant`) — both live
- Frontend customer chat uses the backend path
- The old giant browser-side scripted AI must **not** be re-introduced

### Investor Demo Features (all live as of 2026-04-12)

- `BazaarPulse` — trending items strip
- `ShaamKiChai` — time-locked deals with countdown + wallet deduction
- `ParachuteDrops` — flash drops with stock bar
- `DukaanDiary` — store story rings (Instagram-style)
- `WishItGetIt` — neighbourhood want-ads
- `ThelaTracker` — live map of street vendors (react-leaflet, animated dots)
- `StoreOwnerFlashTools` — owner deal/drop creation modals

### Customer Dashboard Additions (2026-04-12)

- Wallet top-up quick tiles: +₹100 / +₹250 / +₹500 / +₹1000 buttons inline on wallet card
- Stepped order status timeline (`OrderStatusBar`) on all order cards
- ETA chip (~N min) on store cards derived from distance

### Store Owner Dashboard Additions (2026-04-12)

- Low-stock alert banners: auto-appears for stock ≤ 5 (⚠️) and stock = 0 (🚫)

### Dark Mode

- Theme provider and theme toggle are already in place
- Dark mode foundation exists in:
  - `src/main.jsx`
  - `src/index.css`
  - `src/components/ThemeFloatingToggle.jsx`
- Dark mode is not fully polished everywhere yet

### Cart Foundation

This was started and is now partially in place on the customer dashboard:

- Store-scoped cart state in local storage
- Add-to-cart button on product cards
- Add-to-cart button in product modal
- Cart badge in header
- Mobile floating cart button
- Cart sheet/drawer
- Cart subtotal calculation
- Wallet shortfall guard in cart
- Cart checkout uses the existing backend order shape where possible

Important:
- Cart is intentionally limited to **one store at a time** right now, because the current backend order model is still one-store-per-order

## What Still Needs To Be Built / Finished

These are the major unfinished items the user explicitly asked for:

## Claude — Session Work Log (2026-04-12)

### AI / Chat Backend
- Fixed broken Gemini integration: wrong model name (`gemini-3-flash-preview` → `gemini-2.0-flash`), missing API key in `server/.env`
- Added Groq as fallback provider (OpenAI-compatible API, `llama-3.1-8b-instant`)
- Rewrote `server/src/services/ai-service.js`: tries Gemini first, falls back to Groq automatically
- Both keys are now in `server/.env`: `GEMINI_API_KEY`, `GROQ_API_KEY`

### Investor Demo Feature Components — All Created & Wired

All 6 components live in `src/components/features/`:

| Component | File | What it does |
|---|---|---|
| BazaarPulse | `BazaarPulse.jsx` | Trending items strip with animated pulse bars |
| ShaamKiChai | `ShaamKiChai.jsx` | Time-locked deals with live countdown + wallet deduction |
| ParachuteDrops | `ParachuteDrops.jsx` | Dark flash drops with stock bar, urgent mode <3min |
| DukaanDiary | `DukaanDiary.jsx` | Instagram-style store story rings with full-screen overlay |
| WishItGetIt | `WishItGetIt.jsx` | Neighbourhood want-ads with voting + post form |
| StoreOwnerFlashTools | `StoreOwnerFlashTools.jsx` | Owner "Create Deal" + "Launch Flash Drop" modals |
| ThelaTracker | `ThelaTracker.jsx` | Live map of street vendors with animated dots + bell alerts |

All components:
- Are self-contained (own localStorage state)
- Listen to `DEMO_SYNC_EVENT` for cross-dashboard sync
- Write to `blipout_demo_*` keys in localStorage
- Integrated into `UserDashboard.jsx` home tab in two-column grid layout
- `StoreOwnerFlashTools` integrated into owner inventory tab

### Customer Dashboard Improvements
- **Wallet top-up tiles**: Quick +₹100 / +₹250 / +₹500 / +₹1000 buttons on the wallet balance card — updates demo balance instantly and emits sync
- **Stepped order status timeline**: Visual step-by-step `OrderStatusBar` (Pending → Confirmed → Preparing → Out for Delivery → Delivered) added to both recent orders and scheduled orders cards
- **ETA chip on store cards**: Green ~N min estimate badge next to distance on every store card (calculated from distance)

### Store Owner Dashboard Improvements
- **Low-stock alert banners**: Auto-shows ⚠️ banner for products with stock ≤ 5 and 🚫 banner for out-of-stock products, above the inventory grid

### Backend Status
- All routes fully wired in `server/src/routes/index.js`: wallet, orders, AI chat, stores, products, disputes, engagement, profile
- Backend is NOT a persistent process — must be started with `npm run server:dev` each session
- Production backend lives at `https://api.blipout.com` on Utho VPS

## Rate-Limit Recovery Snapshot

All investor-demo features are fully created and integrated as of 2026-04-12. No recovery needed — pick up from "What Still Needs To Be Built / Finished → Highest Priority Product Work" items 2–26.

### Recommended next order for these investor-demo features

1. Integrate `ParachuteDrops` into the customer home tab under the summary cards
2. Integrate `ShaamKiChai` nearby so time-boxed deals feel like part of discovery, not a separate product
3. Integrate `DukaanDiary` lower in the customer home flow as a softer story/discovery section
4. Integrate `WishItGetIt` below store browsing so demand signals feel connected to commerce
5. Integrate `StoreOwnerFlashTools` into the store-owner dashboard overview area
6. Build `Thela Tracker` last, because it needs new map-layer state and is the riskiest of the five

### Guardrails for continuing this slice

- Do not touch old folders like `MayaBazzar`, `MayaBazzar copy`, or `BlipOut copy`
- Keep all work in `/Users/saifm/Developer/BlipOut`
- Do not reintroduce the old browser-side scripted AI as the live assistant path
- Keep Gemini as the primary live chat path and Groq as backend fallback only
- Avoid visual overkill: if a feature feels too loud, simplify it instead of stacking more UI
- Keep mobile layout stable: no overflow, no stacked modals, no double reload behavior
- Run `npm run build` and `npm run lint` after each integration batch

### Highest Priority Product Work

1. Multi-item cart polish and completion
   - make sure all cart paths are stable
   - confirm backend-backed checkout path is solid
   - add better empty/disabled states

2. Stepped order status timeline
   - render full multi-step order state instead of a single badge

3. Live animated rider map
   - demo animation for `out_for_delivery`

4. Disputes UI
   - customer dispute raise flow
   - owner dispute review flow

5. Delivery proof UI
   - owner proof upload
   - customer proof gallery

6. Contextual empty states
   - orders
   - search
   - favorites
   - inventory

7. Skeleton loaders consistency
   - use shadcn skeletons more consistently

8. Wallet top-up polished UI
   - quick amount tiles
   - custom amount
   - CTA

9. Wallet transaction history
   - needs backend endpoint + customer UI

10. Insufficient funds checkout guard polish
   - currently started in cart flow but not fully polished everywhere

11. Low-stock alerts for owners

12. Reviews to backend
   - current review UX is not fully backend-persisted everywhere

13. Favorites to backend
   - current favorite UX still leans on local demo sync

14. Optimistic order placement UI

15. Order comments / communication thread

16. ETA chip on order cards

17. Distance badge / minute badge on store cards

18. Category pill filters for store discovery

19. “Near You” shelf

20. Status-change haptic/sound polish

21. Real analytics for owners
   - replace mock chart data with backend reporting

22. Full owner order status flow
   - preparing
   - ready_for_pickup
   - complete

23. BlipPoints loyalty

24. Referral card

25. PWA support

26. Delivery partner dashboard

### UI / UX Cleanup Still Needed

- Full dark-mode polish across:
  - homepage
  - auth
  - customer dashboard
  - store-owner dashboard
- Full mobile-first responsive sweep across the app
- Remove leftover inconsistent backgrounds / spacing / overflow issues
- Keep customer/store-owner mobile navs visually aligned

## Things That Must Not Be Broken

These are important:

1. Do not switch back to old folders
   - only work inside `/Users/saifm/Developer/BlipOut`

2. Do not remove demo data
   - demo data must remain available

3. Do not break the linked investor demo flow
   - `Fresh Basket Market` is the linked demo store
   - customer order there should reflect to store-owner side

4. Do not bring back the giant local scripted AI
   - Gemini-backed chat should be the live path

5. Do not remove backend demo/dev auth behavior lightly
   - local dev depends on it

6. Do not break GoDaddy frontend deployment structure
   - upload contents of `dist` into `public_html`
   - not the `dist` folder itself

7. Do not break the current payout logic
   - captured: pending + accepted wallet orders
   - settled: completed wallet orders
   - always use payout amount, not derived display price

8. Do not over-engineer mixed-store checkout
   - current safe model is store-scoped cart / one-store-per-order

## Known Real Constraints

- The customer and store-owner dashboards are extremely large files
  - `src/pages/UserDashboard.jsx`
  - `src/pages/StoreOwnerDashboard.jsx`
- The app builds, but the bundle is still large
- Some sync still uses shared demo state as a bridge
- Not everything is fully pure-backend persisted yet
- Production behavior only reflects code changes after:
  - frontend rebuild + GoDaddy upload
  - backend redeploy/restart on Utho

## Important Files

### Frontend

- `/Users/saifm/Developer/BlipOut/src/pages/UserDashboard.jsx`
- `/Users/saifm/Developer/BlipOut/src/pages/StoreOwnerDashboard.jsx`
- `/Users/saifm/Developer/BlipOut/src/lib/api.js`
- `/Users/saifm/Developer/BlipOut/src/lib/app-config.js`
- `/Users/saifm/Developer/BlipOut/src/lib/demo-state.js`
- `/Users/saifm/Developer/BlipOut/src/main.jsx`
- `/Users/saifm/Developer/BlipOut/src/index.css`
- `/Users/saifm/Developer/BlipOut/src/components/ThemeFloatingToggle.jsx`

### Backend

- `/Users/saifm/Developer/BlipOut/server/src/app.js`
- `/Users/saifm/Developer/BlipOut/server/src/routes/index.js`
- `/Users/saifm/Developer/BlipOut/server/src/controllers/store-controller.js`
- `/Users/saifm/Developer/BlipOut/server/src/services/store-service.js`
- `/Users/saifm/Developer/BlipOut/server/src/controllers/product-controller.js`
- `/Users/saifm/Developer/BlipOut/server/src/services/product-service.js`
- `/Users/saifm/Developer/BlipOut/server/src/controllers/ai-controller.js`
- `/Users/saifm/Developer/BlipOut/server/src/services/ai-service.js`
- `/Users/saifm/Developer/BlipOut/server/src/routes/ai-routes.js`

## Recommended Next Order Of Work

If continuing in Claude, do it in this order:

1. Finish the Gemini-only chat cleanup fully
   - keep the chat UI simple
   - remove dead old suggestion/proactive AI behavior if still lingering

2. Finish cart + wallet flow
   - cart quantity UX
   - wallet guard
   - stable checkout
   - top-up sheet
   - transaction history

3. Build stepped order timeline

4. Build disputes + proofs UI

5. Finish owner-to-customer reflection for store settings and inventory

6. Then do dark mode + mobile polish sweep

7. Then redeploy frontend and backend

## Deployment Notes

### Frontend

- GoDaddy hosts the frontend
- Upload:
  - contents of `/Users/saifm/Developer/BlipOut/dist`
  - into `public_html`

### Backend

- Backend lives on Utho VPS
- Public URL:
  - `https://api.blipout.com`

### Important

- After frontend code changes:
  - rebuild in `BlipOut`
  - upload new `dist`
- After backend code changes:
  - redeploy/restart backend on Utho

## Short Prompt To Give Claude

Use this if you want a direct copy-paste prompt:

> Work only in `/Users/saifm/Developer/BlipOut`. This is the real source of truth. Do not use old MayaBazzar folders. Keep demo data. Do not break the linked investor demo flow for `Fresh Basket Market`. The old giant browser-side AI must stay removed as the live path; Gemini backend chat is the intended assistant path. The app already has live frontend on GoDaddy and backend on Utho. Build on top of the current state: cart foundation is partially implemented, payout aggregation bug is fixed, backend store settings/product update routes exist, dark mode foundation exists, and customer/store-owner sync still relies partly on demo-state bridging. Prioritize finishing cart/wallet/order flow, then stepped timeline, disputes/proofs, sync stability, and only after that do full dark-mode/mobile polish. Keep one-store-per-order logic for now. Build and lint should stay passing.

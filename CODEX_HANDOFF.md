# Codex Handoff: BlipOut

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
- Google Maps
- Express
- Supabase Postgres

## Current Build State

- `npm run build` passes
- `npm run lint` passes
- latest validated slice includes:
  - shared palette refresh in `src/index.css`
  - broad hardcoded accent remapping in `src/index.css` for legacy green/beige utility classes
  - new logo-inspired wordmark in `src/components/brand/BlipOutWordmark.jsx`
  - updated landing-page hero/store-owner accent card in `src/App.jsx`
  - updated ambient brand background in `src/components/brand/AmbientBackdrop.jsx`
  - shared UI primitives recolored:
    - `src/components/ui/card.jsx`
    - `src/components/ui/badge.jsx`
    - `src/components/ui/select.jsx`
  - auth/shell recolor:
    - `src/components/brand/AuthShell.jsx`
    - `src/main.jsx`
    - `src/pages/AuthCallback.jsx`
    - `src/pages/Login.jsx`
    - `src/pages/Signup.jsx`
    - `src/pages/DeliveryPartnerDashboard.jsx`
  - store-owner product composer upgrades in `src/pages/StoreOwnerDashboard.jsx`
- product image validator support for `data:image/...` in `server/src/validators/product.js`
  - customer, store-owner, and delivery-partner headers are now much closer to one shared brand system
  - customer-side inline helper palette in `src/pages/UserDashboard.jsx` has been moved much closer to the final purple-first system
  - `BazaarPulse`, `DukaanDiary`, and `SmallVendorTracker` were visually cleaned toward the final product palette
  - customer dashboard still contains many hardcoded legacy beige/green colors
- several feature modules still contain legacy beige/green colors

## Latest Platform / Backend State

- backend auth is now provider-based and the shipped runtime is local auth rather than Kinde-wired middleware
- Redis is now wired for:
  - public catalog caching
  - rate limiting
  - queue primitives
- health and readiness endpoints are now part of the backend control plane
- Razorpay verification is now idempotent on gateway transaction id
- direct wallet top-up is now local-dev-only, not production behavior
- direct VPS bootstrap/update assets now live in `infra/vps/`

## Current Live Status

As of `2026-04-13 11:52 IST`:

- frontend is deployed
- backend is deployed
- `api.blipout.com/api/health` is reachable
- AI chat route is reachable
- wallet/order behavior on the live site is not fully signed off yet and still needs debugging/stabilization
- the latest local dashboard code is further backend-first than the currently deployed site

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
- guided add-product flow with AI draft help, optional local-language naming, voice input, and camera/photo capture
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

- `BlipOut Local Market` is still the linked local-dev store
- older backend-first continuity guidance should be treated as historical context; the main wallet/order/store-owner dashboard path should no longer be treated as backend-first continuity-driven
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
- `/Users/saifm/Developer/BlipOut/src/lib/app-config.js`
- `/Users/saifm/Developer/BlipOut/server/src/services/order-service.js`
- `/Users/saifm/Developer/BlipOut/server/src/services/ai-service.js`
- `/Users/saifm/Developer/BlipOut/server/src/middleware/auth.js`
- `/Users/saifm/Developer/BlipOut/server/src/lib/redis.js`
- `/Users/saifm/Developer/BlipOut/server/src/services/health-service.js`
- `/Users/saifm/Developer/BlipOut/infra/vps/setup.sh`
- `/Users/saifm/Developer/BlipOut/infra/vps/update.sh`

## Product Modules Present In Code

- BazaarPulse
- ParachuteDrops
- ShaamKiChai
- DukaanDiary
- WishItGetIt
- SmallVendorTracker
- StoreOwnerFlashTools

## Guardrails

- do not reintroduce the old browser-side scripted AI
- do not assume dark mode is the primary UX direction
- keep production API calls free of local `x-dev-*` headers
- keep mobile behavior stable when adding UI
- do not claim the live wallet/order flow is fully done until production is verified again after fixes
- do not remove dev auth bypass from local development
- do not reopen production fallback-success payment paths

## Immediate UX Problems Still Visible

- user dashboard still feels slower and less polished than it should
- wallet/customer-owner reflection is not yet production-signed-off
- production behavior should move toward backend-first, not heavier local fallback state reliance
- customer/store-owner headers still leak older branding in places
- shortcut/category cards on customer home still need a more polished production treatment
- `SmallVendorTracker` still looks too local-dev-ish and should be cleaned visually
- old storefront-style icons/emoji treatments are still visible in some areas and should be replaced with cleaner branded iconography
- deeper customer store-detail sections and longer owner operational sections still need a systematic color cleanup

## Palette / Branding Work Still Remaining

- finish the full purple-first palette migration in:
  - `/Users/saifm/Developer/BlipOut/src/pages/UserDashboard.jsx`
  - `/Users/saifm/Developer/BlipOut/src/pages/StoreOwnerDashboard.jsx`
  - `/Users/saifm/Developer/BlipOut/src/components/features/BazaarPulse.jsx`
  - `/Users/saifm/Developer/BlipOut/src/components/features/ParachuteDrops.jsx`
  - `/Users/saifm/Developer/BlipOut/src/components/features/ShaamKiChai.jsx`
  - `/Users/saifm/Developer/BlipOut/src/components/features/DukaanDiary.jsx`
  - `/Users/saifm/Developer/BlipOut/src/components/features/WishItGetIt.jsx`
  - `/Users/saifm/Developer/BlipOut/src/components/features/SmallVendorTracker.jsx`
  - `/Users/saifm/Developer/BlipOut/src/components/features/StoreOwnerFlashTools.jsx`
- replace remaining old brand styling:
  - old green/dark hexes like `#2b3939`, `#1f2b27`, `#243430`
  - old beige/orange hexes like `#efe0d2`, `#f4e7da`, `#a5633f`, `#8f553b`
- use the official jewel palette consistently:
  - base: `#1E1633`
  - support: `#2A2147`
  - primary accent: `#6C5CE7`
  - surface: `#F5F6FA`
  - muted: `#A0A4B8`
  - jewel accents: `#E74C3C`, `#F39C12`, `#2ECC71`, `#3498DB`, `#9B59B6`
- use the real BlipOut wordmark/logo in both customer and store-owner dashboard headers
- keep the delivery-partner dashboard visually aligned with those same customer/store-owner surfaces

## Latest Delivery-Partner Progress

- `src/pages/DeliveryPartnerDashboard.jsx` is now a fuller backend-backed rider console instead of a thin list page
- the delivery partner flow now uses the existing backend order scopes:
  - `available`
  - `assigned`
  - `completed`
- the rider can now:
  - open delivery details
  - review order items
  - upload proof images
  - leave rider notes through order comments
  - move a delivery through the next backend status directly from the dashboard
- no new backend route was required for this pass because existing order detail / status / comment / proof routes were sufficient
- build still passes
- lint still passes with the same warning-only baseline

## Latest Frontend Polish Progress

- `src/index.css` now has a cleaner typography and shell foundation:
  - lighter overall app background treatment
  - stronger display/body font pairing
  - updated shared helper classes for hero/stat surfaces
- `src/components/ui/input.jsx` now uses the purple focus system instead of the older coral/orange accent
- `src/pages/UserDashboard.jsx` now has a more product-like opening:
  - guided hero card
  - simpler quick actions
  - cleaner stat cards
  - cleaner wallet activity surface
- `src/pages/DeliveryPartnerDashboard.jsx` now makes the rider flow more obvious in plain language:
  - claim pickup
  - open details
  - upload proof
  - add note
  - complete delivery

## Latest Frontend Stability / Cleanup Progress

- `src/pages/UserDashboard.jsx`
- customer hero is more compact, with clearer top actions, visible backend status, manual refresh, and easier chat access
- customer dashboard now starts from cleaner backend-first defaults for main wallet/order/profile state
- customer favorites/reviews still keep local browser persistence, but no longer trigger the local fallback bridge event
- fallback local-dev sync now only activates when the app is truly in local fallback mode
- deeper customer long-form sections still need more cleanup
- `src/pages/StoreOwnerDashboard.jsx`
- owner dashboard now shows visible backend status plus a manual refresh action
- owner dashboard now starts from cleaner backend-first defaults for main wallet/order/inventory/settings state
- owner dashboard no longer keeps its main live state wired to a local-dev sync listener
- store settings now surface a real backend failure instead of implying a local save path
- deeper owner operational sections still need more palette cleanup and simplification
- latest reliability/UI pass also fixed:
  - Radix `Select.Item` empty-string runtime crash in owner filters
  - owner inventory/settings “bounce back to dashboard” issue caused by sync forcing `activeTab` to `orders`
  - shared wordmark/favicon now use the uploaded BlipOut logo mark asset
  - `DukaanDiary` was reworked into a cleaner status-first module
- latest frontend polish also:
  - lazy-loads the heavier customer home modules for a lighter first paint
  - reduces customer-home dead space by splitting large stacked feature blocks into smaller cards
  - moves the customer shell and the owner’s first-screen stat surfaces deeper into the purple-first palette
  - customer fallback product imagery now uses branded text-based placeholders instead of emoji-style placeholders in the backend-fed product path
  - hero shortcuts now include a clearer quick-help entry into chat
  - background sync is now more defensive while large overlays are open, which should help reduce reload/jitter feel
- `src/pages/StoreOwnerDashboard.jsx`
  - owner sync now has a stronger in-function guard against overlapping backend sync calls
  - category fallback glyphs are moving away from emoji-like labels toward compact text glyphs
- `src/pages/DeliveryPartnerDashboard.jsx`
  - rider assistant chat entry is now present
  - the dashboard can now guide pickup/proof/note/route questions through backend AI chat

## VPS Handoff Addendum `2026-04-21`

- first-time backend setup on a VPS:
  - `cp server/.env.example server/.env`
  - fill env values
  - `bash infra/vps/setup.sh`
- deployment update after `git pull`:
  - `bash infra/vps/update.sh`
- operator reference files:
  - `/Users/saifm/Developer/BlipOut/infra/vps/requirements.txt`
  - `/Users/saifm/Developer/BlipOut/infra/vps/run.txt`

## Latest Feature-Module Cleanup Progress

- `src/components/features/ParachuteDrops.jsx`
  - CTA wording is calmer and more product-like
  - icon treatment now fits the shared brand language better
- `src/components/features/ShaamKiChai.jsx`
  - deal chips and countdown accent colors are more aligned with the purple palette
- `src/components/features/SmallVendorTracker.jsx`
  - vendor cards are more readable and verification context is clearer
- `src/components/features/WishItGetIt.jsx`
  - the posting surface now uses the purple system instead of older beige/green local-dev styling
  - voting is now cleaner and less gimmicky
- `src/components/features/DukaanDiary.jsx`
  - continues using branded glyphs rather than decorative emoji-style treatments

## Latest Deeper Surface Cleanup Progress

- `src/components/features/StoreOwnerFlashTools.jsx`
  - converted further from the old beige/brown palette into the shared purple system
  - modal icon treatments now use proper UI icons instead of emoji-style headers
- `src/pages/StoreOwnerDashboard.jsx`
  - header notification accents are closer to the shared palette
  - owner inventory placeholder generation is now glyph-based rather than emoji-based
  - product creation category fallback glyphs continue the no-emoji direction
- `src/pages/UserDashboard.jsx`
  - the store-detail tabs, select controls, and empty states now align more closely with the shared product palette instead of the older brown accent system

## Latest Backend-First Progress

- `server/src/controllers/profile-controller.js`
  - session bootstrap no longer points at the local-dev bootstrap helper
- `server/src/services/profile-service.js`
  - now builds session bootstrap data from real addresses, wallet summary, owned stores, and rider profile records
- `server/src/services/order-service.js`
  - now assigns the nearest available rider in the local development operations flow when a store-owner moves an order to `ready_for_pickup`
- `src/pages/UserDashboard.jsx`
  - local local-dev sync listeners are now gated to local mode
  - production order/cart flows no longer silently fall back to local fallback success when backend checkout fails
- `src/pages/StoreOwnerDashboard.jsx`
  - owner dashboard now starts cleaner in non-local mode instead of booting with starter orders
  - owner wallet is moving closer to the real backend wallet path
  - local local-dev sync listeners are now gated to local mode

## Immediate Next Step

- continue removing the remaining visible emoji/local-dev remnants from the customer/store-owner surfaces
- then continue the backend reflection pass:
  - customer / owner / rider sync sanity
  - verify nearest delivery-partner assignment reflection across all three dashboards
  - reduce the remaining local fallback state touchpoints still present in long-form dashboard flows

## Exact Product Direction For The Next Agent

- prioritize UI clarity and user-friendliness over adding more features
- make navigation obvious for low-literacy / first-time users
- prefer fewer clearer actions over decorative complexity
- keep the app feeling more production-ready and less like an production
- update docs after each meaningful slice so another agent can resume safely

## Next-Agent Prompt

Paste this into the next agent:

```md
Continue in `/Users/saifm/Developer/BlipOut`. Do not use old folders like `MayaBazzar`.

Read these first:
- `/Users/saifm/Developer/BlipOut/CODEX_HANDOFF.md`
- `/Users/saifm/Developer/BlipOut/context.md`
- `/Users/saifm/Developer/BlipOut/ui.md`
- `/Users/saifm/Developer/BlipOut/functionality.md`

Current goal:
1. finish the full BlipOut palette migration
2. replace old branding in both dashboards with the real BlipOut wordmark/logo
3. make the customer and store-owner dashboards simpler and more production-ready
4. do not add more flashy local-dev complexity until UX is calmer
5. keep updating the markdown docs after each meaningful step

Important constraints:
- keep light mode as the primary UX
- do not reintroduce the old browser-side AI
- do not break working backend routes
- do not break build/lint
- be careful with local fallback state removal: move toward backend-first core flows, but do not rip out all local fallback state in one unsafe pass

Highest-priority files:
- `/Users/saifm/Developer/BlipOut/src/pages/UserDashboard.jsx`
- `/Users/saifm/Developer/BlipOut/src/pages/StoreOwnerDashboard.jsx`
- `/Users/saifm/Developer/BlipOut/src/components/features/SmallVendorTracker.jsx`
- `/Users/saifm/Developer/BlipOut/src/components/features/BazaarPulse.jsx`
- `/Users/saifm/Developer/BlipOut/src/components/features/ParachuteDrops.jsx`
- `/Users/saifm/Developer/BlipOut/src/components/features/ShaamKiChai.jsx`
- `/Users/saifm/Developer/BlipOut/src/components/features/DukaanDiary.jsx`
- `/Users/saifm/Developer/BlipOut/src/components/features/WishItGetIt.jsx`
- `/Users/saifm/Developer/BlipOut/src/components/features/StoreOwnerFlashTools.jsx`

Specific things the user still wants:
- all remaining old colors replaced with the new palette
- header/logo consistency in customer and store-owner dashboards
- ugly old emoji/storefront icon treatments replaced with cleaner branded iconography
- `SmallVendorTracker` cleaned visually so it feels production-ready
- much higher user-friendliness and easier navigation
- keep the app fast and avoid churn/reload feel

Use this palette:
- `#1E1633`
- `#2A2147`
- `#6C5CE7`
- `#F5F6FA`
- `#A0A4B8`
- `#E74C3C`
- `#F39C12`
- `#2ECC71`
- `#3498DB`
- `#9B59B6`

After each slice:
- run `npm run build`
- run `npm run lint`
- update docs
```

Latest slice completed:
- customer dashboard hero was compacted and made more action-oriented
- customer home grids now explicitly use `items-start` to avoid reintroducing stretched blank space in compact modules like `Street Status` and `Wish It, Get It`
- customer chat now has a primary CTA plus a floating persistent chat button
- customer dashboard now shows clearer live/offline backend status and a manual refresh action
- store-owner dashboard header now shows clearer live/offline backend status and a manual refresh action
- build still passes
- lint still passes with the same old fast-refresh warnings only
- customer wallet top-up and checkout now fail loudly when the backend cannot complete them instead of silently creating local-only success
- store-owner order progress actions now reject non-backend orders instead of mutating local-only state
- backend order payloads now include rider identity and the customer order view now surfaces the assigned rider more clearly
- admin remains the backend control center; customer care and developer operations are separate backend-only panels linked from admin lanes, not from the customer frontend
- customer disputes now create linked customer-care support tickets for operational follow-up
- developer operations now has daily updates, incident tracking, readiness/health context, and recent backend error visibility

## Documentation Addendum `2026-04-21`

Latest handoff note, additive to the older handoff context:

- active shipped frontend roles are customer, store owner, and delivery partner
- Small vendor frontend pages/routes are no longer part of the current shipped app path
- the old frontend backend-first continuity bridge should not be treated as the source of truth for live wallet/order behavior
- customer dispute creation now expects a real backend order
- owner dashboard no longer exposes dev reset controls as part of the normal live UI
- latest local checks on `2026-04-21`:
  - `npm run lint` passes
  - `npm run build` passes

## Production Build Addendum `2026-04-28`

Implemented CODEX_PROMPT.md Parts 1-24 in one pass and kept lint/build green:

- Added OTP/email env config, admin panel env config, Google Maps key config, and Thela/store onboarding amount config.
- Added migration `20260428_01_otp_and_thela.sql` for OTPs, Thela subscriptions/followers/stop requests, notification logging, T&C acceptances, delivery proof photo columns, and `orders.convenience_fee`.
- Added backend OTP services, email service, notification service, authenticated Thela routes, public nearby Thela lookup, delivery pickup/dropoff photo endpoints, Razorpay onboarding order/verify flow, and cookie-backed `/blipout-admin` panel.
- Updated order fees so the customer pays product totals plus the Rs 9.44 convenience fee, while delivery fee is calculated by distance and deducted from store payout.
- Added Small vendor role routing/config, Small Vendor dashboard, T&C and privacy pages, Google Maps wrapper, PWA manifest, `.htaccess`, Inter font, Razorpay checkout script, and no remaining `dark:` Tailwind classes.
- Delivery partner status actions now require camera/file photo proof before pickup/dropoff status advancement.
- Store owner onboarding now uses Google Maps and includes the Rs 499 activation payment step.
- Homepage replaced with the production landing page requested in the prompt.

Validation on `2026-04-28`:

- `npm install` completed; it warned because local shell is Node v25.9.0 while package engines require `>=20 <25`.
- `npm run lint` passes with zero errors and zero warnings.
- `npm run build` passes. `dist/` contains `index.html`, `sw.js`, `manifest.json`, `.htaccess`, and `assets/`.

Follow-up closure on `2026-04-28`:

- Removed the remaining old map package usage from customer, owner, and rider dashboards.
- Deleted the legacy map wrapper file.
- Added `src/components/MapPrimitives.jsx` so large dashboard map surfaces now render through the Google Maps wrapper without old package imports.
- Removed old map packages from `package.json` and `package-lock.json`.
- Replaced old linked-store/local-seed names with generic BlipOut local development identities.
- Renamed backend startup seeding to `server/src/services/local-seed-service.js`.
- Split toast context/hook exports out of the toast component file so Fast Refresh linting is clean.
- Added conservative Vite manual chunks for vendor, maps, charts, motion, and UI dependencies so production build no longer emits large-chunk warnings.
- Verified the codebase and root handoff docs are clear of the old map package names, old linked-store naming, old hardcoded Tirupati fallback coordinates, old product-pitch wording, and old browser-sync terms.
- `npm run lint` passes with zero errors and zero warnings.
- `npm run build` passes with zero errors and zero warnings.

## Production Polish Addendum `2026-04-29`

- Customer dashboard home is now search/location/store-discovery first, including a visible nearby-store map when location is available.
- Cart, orders, wallet, saved places, notifications, and assistant remain available as compact essentials; functionality was simplified visually, not removed.
- Razorpay checkout is no longer eagerly loaded from `index.html`; existing lazy checkout loaders remain in the payment flows.
- Assistant chat opens in a constrained responsive panel to reduce overlap on mobile and desktop.
- Backend admin stats now include pending store approvals, active orders, and delivery partners, and the panel shows priority lanes for faster operations triage.
- Backend admin now has a Database tab for approved-table browsing and guarded row editing behind the existing admin session.

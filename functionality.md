# Functionality

## Core Working Flows

### Customer

- browse nearby stores and product sessions
- search and filter store discovery
- use grouped multi-store cart
- place wallet-backed orders
- top up wallet through the backend when online
- view wallet activity/history
- view scheduled and completed orders
- open detailed order dialogs
- read status timelines
- comment on orders
- raise disputes
- view delivery proofs when available
- save favorites
- submit store reviews
- use backend-powered assistant chat

### Store Owner

- view dashboard overview
- view incoming, active, and past orders
- move orders through staged status flow
- manage inventory
- add product sessions through a guided composer with AI draft help, voice input, and camera/photo support
- see low-stock alerts
- edit store settings
- reply in order threads
- upload pickup/package/handover proofs
- act on disputes
- use assistant chat

### Delivery Partner

- log in through a dedicated delivery-partner path
- view available pickups
- claim deliveries
- start trips
- mark deliveries as delivered
- view completed delivery history
- open delivery details
- upload pickup / handover proofs
- add rider notes through order comments
- work from backend-driven available / assigned / completed scopes
- follow a clearer in-app 5-step workflow:
  - claim pickup
  - open details
  - upload proof
  - add note
  - complete delivery

## Cross-Role Behavior

- `BlipOut Local Market` remains the linked local-dev store
- owner-side store settings and inventory should reflect through backend-backed data
- customer wallet orders should only appear on the owner side when they exist on the backend
- the main wallet/order/store-owner dashboard flow is backend-first rather than silent local success

## Customer Experience Additions

- grouped cart sheet with per-store grouping and subtotal visibility
- wallet top-up quick tiles
- wallet activity panel
- stepped order status UI
- near-you shelf in discovery
- ETA chips on store cards
- category pill filters
- contextual empty states in key tabs
- haptic/audio feedback for status changes where supported

## Backend-Connected Surfaces

- wallet summary
- wallet top-up
- order placement
- order listing
- profile fetch/update
- store settings updates
- product fetch/update
- favorites
- reviews
- order comments
- disputes
- proof uploads
- AI chat
- product images now accept either standard URLs or `data:image/...` payloads through validation, which helps camera-capture-based listing flows

## Backend Control Plane Functionality

- request IDs and structured logs for API requests
- liveness endpoint at `/api/health`
- readiness endpoint at `/api/readiness`
- Redis-backed public catalog caching
- Redis-backed request rate limiting for API, AI, wallet, and payment-sensitive routes
- graceful restart-safe backend shutdown behavior for VPS/systemd/container use
- direct VPS bootstrap scripts for installing and running the backend as a persistent system service

## Current Verification

- `npm run build` passes (as of 2026-04-19)
- `npm run lint` passes with zero errors
- latest UI continuity pass kept build/lint clean while updating customer helper palette, delivery-partner shell branding, and multiple customer home feature modules
- latest delivery-partner pass kept build/lint clean while turning the rider dashboard into a stronger backend-backed operations board
- latest frontend polish pass also kept build/lint clean while improving typography, customer dashboard hero clarity, quick actions, and rider workflow readability
- latest cleanup pass also:
  - added a rider assistant chat entry
  - reduced customer background sync while major overlays are open
  - moved key customer placeholder visuals away from emoji-based fallback treatment
- latest feature-module cleanup pass also:
  - replaced several customer-facing emoji treatments with branded text glyphs and icon chips
  - tightened live-deal CTA wording and palette consistency in `ParachuteDrops` and `ShaamKiChai`
  - improved `SmallVendorTracker` card verification/readability
  - cleaned `WishItGetIt` into a more product-like request surface
- latest deeper dashboard cleanup pass also:
  - upgraded `StoreOwnerFlashTools` to the production palette and removed more emoji-like affordances
  - moved more owner inventory placeholder logic to glyph-based fallback treatment
  - updated customer store-detail tabs, filters, and product-empty states to the shared purple palette
- latest backend-first stabilization pass also:
  - switched session bootstrap away from the local-dev bootstrap helper and onto real backend session data
  - moved owner wallet visibility closer to the real backend wallet
  - stopped customer production order/cart flows from silently pretending local checkout succeeded after backend failure
  - added backend-side nearest available rider assignment when orders move to `ready_for_pickup`
  - added clearer live sync visibility on the main customer/store-owner dashboard surfaces
  - added explicit manual refresh actions so users can request a fresh backend sync instead of relying only on silent polling
- latest dashboard reliability pass also:
  - fixed the Radix `Select.Item` runtime crash caused by empty string values in store-owner filters
  - stopped owner sync from forcing `activeTab` into a non-rendered `orders` state, which was making inventory/settings bounce back to dashboard
  - switched the shared wordmark/favicons onto the uploaded real BlipOut logo asset
  - simplified `DukaanDiary` into a clearer status-oriented customer surface
- latest frontend performance/polish pass also:
  - lazy-loaded the heavier customer home feature modules
  - reduced visual dead space in the customer home layout without removing those modules
  - moved the customer shell/navigation away from the old beige/orange palette
  - moved the owner dashboard’s first-screen stat surfaces away from the older beige-heavy treatment
- latest home-layout cleanup also:
  - stopped key customer home grids from stretching modules into unnecessary equal-height whitespace
  - compacted `Street Status` and `Wish It, Get It` without removing their functionality

## Known Live Gaps

As of `2026-04-13 11:52 IST`:

- deployed wallet behavior still needs debugging
- deployed order behavior still needs another stabilization pass
- the docs should be treated as codebase truth first, and live production truth second until the next fix/deploy cycle is complete

## What Not To Do Next

- do not add more new local-dev modules before the UI and core production feel are cleaned up
- do not let local-development helpers drift back into the live product flow
- do not claim the live wallet reflection flow is fully fixed until production testing confirms it

## Latest Backend-First Cleanup

- customer wallet top-up now depends on the backend instead of silently crediting a local fallback balance
- customer wallet/cart checkout now fails loudly when the backend cannot complete the order instead of creating local-only success
- store-owner accept/reject/progress/complete actions now reject non-backend orders instead of mutating local-only state
- assigned rider identity is now included in backend order payloads and surfaced more clearly in the customer order view
- customer dashboard now starts from cleaner backend-first defaults for its main wallet/order/profile state
- store-owner dashboard now starts from cleaner backend-first defaults for its main wallet/order/inventory/settings state
- owner settings save messaging is now backend-truthful instead of implying a local save path

## Functionality Addendum `2026-04-29`

- Customer dashboard home keeps all existing customer functions but prioritizes the likely first intent: search nearby products/stores and view nearby stores on a map.
- Location-unavailable states now clearly ask the customer to enable location instead of silently showing empty local-store results.
- Notifications remain reachable from the compact essentials rail and the existing notifications panel continues to own message state.
- Razorpay flows still call their existing lazy checkout loaders; global eager checkout loading was removed to keep first paint lighter and avoid pre-payment console noise.
- Admin stats now include pending store approvals, active orders, and delivery-partner counts so operations can triage the live platform faster.
- Admin database control can browse approved live tables and submit guarded row-field edits without exposing raw SQL execution.
- Customer-care agents now get a backend-only service desk for support tickets, customer lookup, linked dispute/order context, notes, priority, and status management.
- Customer disputes automatically open support tickets so care agents own follow-up while customer and store-owner dashboards keep their dispute visibility.
- Trusted developers now get a backend-only portal for daily updates, incident tracking, health/readiness, and recent backend error monitoring. It is intentionally not linked from the customer frontend.

## Functionality Addendum `2026-05-03`

- Customer chat initialization and timer cleanup were tightened to avoid assistant-panel reload or transition loops.
- Phone-based WhatsApp OTP login/signup endpoints are now available alongside existing email/password auth.
- Payment-sensitive wallet crediting now uses Razorpay as the amount source of truth.
- Nearby store reads now enforce the 10km launch radius on the backend.
- Customer onboarding now performs auto GPS lookup on entry while preserving manual locality search as the fallback.
- Signup now records explicit Terms and Privacy acceptance after account creation.

## Documentation Addendum `2026-04-21`

Latest live-surface behavior clarification:

- customer disputes now require a real backend-backed order
- customer wallet messaging has been cleaned to reflect live wallet behavior rather than local-dev wording
- owner-side dev/reset utilities should be treated as local-only helpers, not production UI
- the functional contract for launch is now:
  - backend-first checkout
  - backend-first wallet state
  - backend-first order state
  - backend-first dispute/comment/proof state

## Deployment Addendum `2026-04-21`

- the repo now includes a VPS-oriented backend bootstrap path in `infra/vps/`
- `infra/vps/setup.sh` is the one-shot install path for:
  - Node.js
  - Redis
  - Caddy
  - npm dependencies
  - migrations
  - systemd backend service installation
- `infra/vps/update.sh` is the post-`git pull` update path for production VPS deployments

## Functionality Addendum `2026-05-07`

- Homepage content is now factual and workflow-oriented: no invented store names, ratings, testimonials, delivery-time promises, order counts, or dated community posts.
- Delivery partners no longer have a public signup workflow. Rider cards and footer links point to delivery-partner login, and the signup page explains that credentials are issued by BlipOut operations.
- WhatsApp OTP login/signup uses the backend provider path with fast OTP hashing, per-phone rate limiting, provider timeout/retry handling, and clear failure responses.
- VPS backend deployment was verified through migrations, backend restart, public readiness, public admin response, invalid-phone validation, and delivery-partner self-signup rejection.

## Functionality Addendum `2026-05-09`

- Rider pickup, dropoff, and Proof of Provision uploads are now delivery-partner-only backend actions.
- Small-vendor renewal checkout now sends the full Razorpay success payload and the backend verifies signature, paid order status, owner account, expected purpose, and configured amount before extending access.
- Store onboarding and small-vendor renewal callbacks are idempotent, matching wallet top-up duplicate protection.
- Razorpay webhook wallet crediting is limited to explicit wallet top-up payments, keeping onboarding and renewal payments out of customer/vendor wallet balances.
- Customer checkout and wallet top-up use the backend-returned Razorpay public key, preserving the existing flows without requiring an extra frontend Razorpay env variable.
- Seller checkout now requires store/vendor Razorpay Route payout setup. Direct customer order payments create Route transfers to the seller linked account instead of first crediting the customer wallet.
- Store owners and Small vendors can save payout setup details and see product reservation requests.
- Customers can reserve low-stock products so vendors can keep items aside before sell-out.

## Historical Notes Preserved

- store-owner workflows previously included local-dev-facing flash deals and drops through `StoreOwnerFlashTools`
- earlier docs described a `Sync / Local development Behavior` phase where:
  - `BlipOut Local Market` remained the linked local-dev store
  - owner-side settings/inventory could reflect on the customer side
  - customer wallet orders for linked local-dev flows could appear on the owner side
  - local-dev sync existed as a resilience layer even when backend endpoints were available

### Earlier Product Modules

- `BazaarPulse`
- `ParachuteDrops`
- `ShaamKiChai`
- `DukaanDiary`
- `WishItGetIt`
- `SmallVendorTracker`
- `StoreOwnerFlashTools`

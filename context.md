# Project Context

BlipOut is a hyperlocal commerce and logistics app moving toward production-ready, backend-first commerce and logistics flows.

## Product Shape

The app currently ships three connected roles:

- customer
- store owner
- delivery partner

The intended story is:

1. customer discovers nearby stores, adds items, and checks out through Razorpay → wallet
2. store owner receives, prepares, and fulfills the order
3. delivery partner claims and completes the delivery

## Important Current Truths

- `BlipOut Local Market` is still the linked local-dev store used across customer and store-owner workflows
- backend truth is preferred for wallet, orders, comments, disputes, proofs, favorites, reviews, and chat when available
- grouped multi-store cart is now supported on the frontend
- backend order creation still happens one store at a time
- the app is light-mode-first and should stay friendly, warm, and stable rather than experimental
- the live deployed environment is up, but wallet/order behavior is not yet considered fully stable

## Chat / AI

- the old browser-side scripted assistant is not the live chat engine anymore
- live assistant behavior now goes through the backend AI route
- Gemini is the primary provider
- Groq is fallback

## Stability Priorities

- avoid reload loops
- avoid aggressive polling churn
- avoid broken image states
- keep overlays and maps from fighting each other
- keep customer/store-owner sync readable and predictable

## Razorpay Checkout

- Razorpay is the primary payment method for all customer checkout flows
- Live key: `rzp_live_SdRjy0jo5EjH7R`
- Flow for seller orders: create Razorpay Route order with seller linked-account transfer → open modal → verify signature/order → place backend order as gateway-paid
- Flow for wallet funding: create Razorpay wallet top-up order → open modal → verify/webhook → credit customer wallet
- `placeCartOrderWithRazorpay` handles full cart checkout
- `placeProductOrderWithRazorpay` handles single-product quick-buy
- CartSheet primary CTA is "Pay ₹X with Razorpay"; wallet pay is secondary
- Wallet top-up also available with quick-tile amounts

## Current Direction

This phase has prioritized:

- smoother cross-role order flow
- stronger wallet/order visibility
- practical mobile responsiveness
- deployable production behavior
- documentation that matches the actual codebase
- the official BlipOut purple-first brand system
- a more guided store-owner product composer with AI, voice, camera input, and optional local-language naming
- shared legacy green/beige accents are actively being replaced across App, StoreOwnerDashboard, and common UI surfaces so both customer and owner experiences read as one brand
- auth, callback/loading, delivery-partner, and shared UI primitives are now part of that same palette conversion rather than being left behind on the previous color system
- customer inline helper components, the rider dashboard shell, and several high-visibility feature modules are now being moved into that same palette too
- the delivery-partner dashboard now goes beyond simple list rendering and uses backend-connected order scopes, detail loading, proof uploads, and rider notes as part of one cleaner operational flow
- the global frontend typography and shell foundation now lean more product-like:
  - lighter global body treatment
  - new display/body font pairing
  - cleaner hero/stat treatment on the customer dashboard
  - clearer rider playbook steps for the pickup-to-delivery workflow
- customer dashboard sync is now guarded more aggressively while major overlays are open, which should help reduce the constant reload / jitter feeling
- customer fallback product imagery now uses branded text-based placeholders instead of emoji-style placeholders
- delivery-partner now has an assistant entry point for route/proof/help questions
- customer-facing home modules are being converted away from raw emoji treatments toward branded glyph/icon tiles
- the feature-module palette is now much closer to the core purple-first system, which reduces the stitched-together local-dev feel on the home surface
- the store-owner header shell, notification accents, inventory placeholder treatment, and flash-tool modal styling are also being brought into that same palette
- deeper customer store-detail browsing surfaces are now being converted from the older brown/beige treatment into the new purple-first system
- `/api/v1/profile/bootstrap` is now moving toward a real backend session bootstrap instead of acting like a local-dev proxy
- backend order progression now includes nearest available rider assignment when an order is marked `ready_for_pickup`
- production customer checkout paths are being tightened so a backend failure no longer silently turns into local fallback success

## Current Reality Check

- the palette conversion is in progress, not fully complete
- customer dashboard still has many old hardcoded colors and older brand treatments
- store-owner dashboard is partly migrated but still has visible legacy accents
- feature modules still need a more complete production-level visual pass
- the top-level product shell is much more consistent now, but deeper detail sections still need one systematic pass
- the next safest move is UI simplification and palette completion, not feature expansion

## Latest Backend-First Cleanup

- customer wallet top-up and checkout are being tightened so backend failure no longer turns into local fallback success
- store-owner order actions are being tightened so non-backed orders do not silently mutate local-only state
- rider identity now flows through backend order payloads so customer/store-owner/rider reflection can show who is assigned
- customer dashboards now start from cleaner backend-first defaults for wallet, order, and profile state
- store-owner dashboards now start from cleaner backend-first defaults for order, inventory, and settings state

## Documentation Addendum `2026-04-21`

Latest launch-oriented context, kept additive to the earlier product story:

- current active shipped roles:
  - customer
  - store owner
  - delivery partner
- removed from the active shipped frontend:
  - Small vendor login/dashboard routes
  - frontend backend-first continuity runtime
  - legacy local-dev dashboard modules
- still intentionally retained for local development:
  - backend dev auth bypass
  - backend local seed/bootstrap behavior
  - linked local-dev store story around `BlipOut Local Market`

## Historical Notes Preserved

- earlier product framing described BlipOut as product-ready while real backend behavior was being layered in
- earlier notes also treated local-dev sync as important for cross-dashboard continuity
- older customer checkout wording focused on wallet-first flow before the current Razorpay-to-wallet path became primary

## Platform Hardening Addendum `2026-04-21`

- backend control-plane work now includes:
  - provider-based auth decoupling
  - Redis-backed cache / rate-limit / queue primitives
  - health and readiness probes
  - graceful restart behavior for VPS hosting
- production wallet crediting is now expected to happen only through verified backend payment flows, not direct manual top-up calls
- repo-level VPS operational path now exists:
  - `infra/vps/setup.sh` for first install
  - `infra/vps/update.sh` for post-pull updates
  - `infra/vps/run.txt` and `requirements.txt` for operator handoff

## Production Polish Addendum `2026-04-29`

- current customer UX direction is search/location/store discovery first, with cart, orders, wallet, saved places, notifications, and assistant kept close but visually quieter
- Razorpay checkout should be initialized only when payment is requested; eager global loading is intentionally avoided for a lighter first load
- local stores shown to customers should come from backend public store/product reads and should update when store-owner onboarding/approval makes a store public
- backend admin is now treated as a lightweight production control plane with priority lanes for approvals, active orders, disputes, delivery-partner access, and guarded database row editing
- `/blipout-admin` remains the control center. It now has operational lanes into `/customer-care` and `/developer-portal`, but those tools stay backend-only and use separate credentials.
- Customer disputes now open linked customer-care tickets so support owns operational follow-up without removing the existing customer/store-owner dispute visibility.
- Developer operations now has a backend-only portal for daily updates, incident tracking, health/readiness context, and lightweight backend error monitoring.

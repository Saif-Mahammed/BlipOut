# Features

## Shipped Product Features

### Shared Platform

- homepage and auth shell
- GoDaddy-friendly SPA build output with `.htaccess`
- backend API on Express
- VPS PostgreSQL-backed schema and services
- local email/password auth plus local dev bypass for backend-backedlocal-devs when intentionally enabled
- provider-abstracted backend auth boundary for future OIDC/auth-provider swaps
- Redis-backed cache / rate-limit / queue primitives
- health, readiness, and restart-safe backend operations support
- VPS bootstrap assets with systemd/Caddy/Redis setup scripts

### Customer Features

- nearby store discovery
- grouped multi-store cart
- wallet balance and top-up
- wallet activity history
- order tracking and order details
- comments, disputes, and proof visibility
- favorites and reviews
- backend assistant chat
- category filters, ETA chips, and near-you shelf

### Store Owner Features

- operational dashboard
- order progression workflow
- inventory editing and restocking
- guided add-product composer with AI drafting, voice input, camera capture, and optional local-language naming
- low-stock alerts
- store settings editor
- proof upload, comments, and dispute actions
- assistant chat
- flash tools for local-dev deals/drops

### Delivery Partner Features

- dedicated partner login route
- delivery dashboard
- available pickup queue
- active delivery workflow
- completed history

### Customer Checkout (Razorpay)

- Razorpay is the primary payment method (live key)
- direct seller checkout: opens Razorpay Route order → transfers to the seller linked account → places backend order
- wallet top-up remains available as a separate customer wallet funding flow
- wallet top-up with quick tiles (₹100, ₹200, ₹500) and custom amount

## Still Worth Future Work

- deeper analytics/reporting polish
- more code-splitting for the giant dashboard files
- broader device-by-device responsive QA
- more production-grade observability and automated testing
- final wallet/order stabilization on the live production deployment

## Documentation Addendum `2026-04-21`

Latest feature-surface clarification:

- active shipped roles:
  - customer
  - store owner
  - delivery partner
- active production-critical flows:
  - Razorpay funding
  - wallet-backed checkout
  - grouped multi-store cart with one backend order per store
  - owner operations for real backend orders
  - rider pickup-to-delivery workflow
- removed from the active shipped frontend:
  - Small vendor role pages
  - legacy local-dev home modules
  - backend-first continuity-based cross-dashboard behavior

## Platform Feature Addendum `2026-04-21`

- active backend platform features now include:
  - request tracing via request IDs
  - structured operational logs
  - idempotent Razorpay wallet-credit verification
  - Redis-backed rate limiting on sensitive routes
  - direct VPS deployment helpers under `infra/vps/`

## Historical Notes Preserved

### Earlier Product Modules

- BazaarPulse
- ParachuteDrops
- ShaamKiChai
- DukaanDiary
- WishItGetIt
- SmallVendorTracker
- StoreOwnerFlashTools
## Feature Addendum `2026-04-28`

- Small vendor is an active role again with login route, protected dashboard route, live broadcast controls, stop request polling, subscription renewal, simple inventory, and earnings view.
- Signup routes users to role-specific Terms & Conditions before dashboard entry.
- Delivery partners must upload pickup/dropoff photo proof from camera/file input before advancing order status.
- Store owners get a final activation payment step with Rs 499 fee breakdown.
- Public homepage now focuses on customer, store owner, Small vendor, and delivery partner access paths.

## Feature Addendum `2026-04-29`

- Customer home now emphasizes local discovery first:
  - primary product/store search
  - nearby-store map
  - nearby store previews
  - location permission recovery
- Existing customer capabilities remain available through compact essentials:
  - grouped cart
  - order tracking
  - wallet
  - saved places
  - notifications
  - backend assistant
- Razorpay remains the payment path, but the checkout script is lazy-loaded only when a payment flow starts.
- Backend admin dashboard now surfaces extra operational counts for pending stores, active orders, and delivery partners.
- Backend admin now includes a database control tab for browsing approved tables and carefully editing row fields behind the admin session.
- Backend customer care now has a dedicated service desk at `/customer-care` for support agents. It provides ticket queue filters, customer search, linked order/store/dispute context, notes, status/priority assignment, and the configured support phone.
- Customer disputes automatically create support tickets, making customer care the operational owner for dispute follow-up while preserving the existing customer and store-owner dispute views.
- Backend developer portal now lives at `/developer-portal` for trusted developers only. It provides health/readiness context, daily developer updates, incident tracking, and recent backend error visibility without linking into the customer frontend.

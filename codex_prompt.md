# BlipOut — Complete Implementation Brief for Codex

---

## VPS AUDIT — Live State as of 2026-05-11 (Read This First)

Server: `api.blipout.com` (Utho VPS, Ubuntu 22.04, 16GB RAM, 193GB disk)  
Everything runs natively via systemd — no Docker on prod.

| Service | Status |
|---|---|
| `blipout-backend.service` | Running (Node 22, 48MB RAM, 0 errors) |
| `caddy.service` | Running (TLS, gzip+zstd, reverse proxy) |
| `postgresql@16-main` | Running (DB: `blipout_prod`, 61 tables) |
| `redis-server` | Running (local only, port 6379) |

**Disk:** 7.8GB used / 193GB total. **Backups:** 4 automatic backups in `/root/` from last 2 days.

### DB Tables That ALREADY EXIST (do not recreate):
`product_images`, `categories`, `favorites` (has product_id FK), `financial_ledger`, `settlements`, `store_memberships`, `store_documents`, `thela_followers`, `thela_stop_requests`, `thela_subscriptions`, `vendor_scan_log`, `tnc_acceptances`, `audit_logs`, `config_audit_logs`, `approved_locations`, `fee_configurations`, `tax_configurations`, `product_boosts`, `product_reservations`, `push_subscriptions`, `support_ticket_messages`, `developer_incidents`, `developer_updates`, `portal_staff`, `store_onboarding_payments`, `vendor_photos`

### Columns That ALREADY EXIST (use exact names):
- `products.stock_qty` (not `stock_quantity`) — already present, default 0
- `products.image_url` — already present (also a separate `product_images` table)
- `products.category_id` — already present (FK to `categories`)
- `products.compare_price` — already present (use for flash deal original price)
- `products.sku`, `products.unit`, `products.slug` — already present
- `stores.rating_avg`, `stores.rating_count` — already present
- `stores.self_delivery_enabled` — already present
- `stores.razorpay_route_account_id`, `stores.payout_setup_status` — already present

### Existing Indexes on `orders` (do not duplicate):
`idx_orders_user`, `idx_orders_store`, `idx_orders_gateway_order`, `idx_orders_gateway_payment`

### Tables That DO NOT Exist Yet (safe to create):
`wishlists`, `loyalty_points`, `user_carts`, `partner_ratings`, `notify_me_requests`, `referral_events`, `group_buy_campaigns`, `store_events`, `community_donations`, `partner_safety_checkins`, `csp_violations`, `cookie_consents`, `platform_announcements`, `user_sessions`, `flash_deals`

### Columns That DO NOT Exist Yet (safe to add):
- `stores.logo_url`, `stores.banner_url`, `stores.store_hours JSONB`, `stores.verification_badges TEXT[]`
- `orders.tip_amount_paise BIGINT`, `orders.fulfillment_type TEXT`, `orders.scheduled_for TIMESTAMPTZ`
- `products.barcode TEXT`, `products.flash_ends_at TIMESTAMPTZ`, `products.flash_price_paise BIGINT`, `products.age_restricted BOOLEAN`
- `profiles.referral_code TEXT`, `profiles.referred_by_user_id UUID`, `profiles.whatsapp_notifications_enabled BOOLEAN`, `profiles.dpdp_notice_accepted_at TIMESTAMPTZ`
- `community_posts.moderation_status TEXT`

### IMPORTANT — CODEX_HANDOFF.md is Outdated:
The file at `/root/BlipOut/CODEX_HANDOFF.md` incorrectly says "Supabase Postgres". The database is **self-hosted PostgreSQL 16** on the VPS. Ignore any Supabase references. Do not add the Supabase client or any Supabase SDK.

### Confirmed Issues from Live Logs:
- `POST /api/v1/public/auth/login` returning 401 (user tested wrong password — not a bug)
- `POST /api/v1/public/auth/register` returning 409 twice (duplicate registration attempt — not a bug)
- No actual errors in the last hour — service is clean

### Color System Issue (Confirmed from CODEX_HANDOFF):
The UserDashboard still contains many hardcoded legacy beige/green colors from a previous theme. The target palette is purple-first (`#6c5ce7`). The dark mode is also incomplete in the customer dashboard. This is a visual polish task — Part 2 of this brief covers it.

---

> **READ THIS ENTIRE FILE BEFORE TOUCHING ANY CODE.**
>
> **ABSOLUTE RULES — violating any of these means stop and ask:**
> 1. Net line count and net function count must stay the same or increase. Never decrease.
> 2. Do NOT remove any existing route, endpoint, middleware, UI page, DB table, or service.
> 3. Do NOT break any existing feature. Every existing flow must work identically after your changes.
> 4. Every new feature must be gated behind a feature flag that defaults to `false`.
> 5. New DB migrations are numbered sequentially (027, 028, ...). Never modify existing migrations.
> 6. All DB column additions use `ADD COLUMN IF NOT EXISTS`. All indexes use `CREATE INDEX IF NOT EXISTS`.
> 7. No hardcoded secrets. No `console.log` with sensitive data (passwords, tokens, card numbers).
> 8. Follow existing architecture strictly: `routes -> controllers -> services -> DB pool`.
> 9. Money is always stored in paise (integer). Rs.10 = 1000 paise. Never use floats for money.
> 10. All new DB columns on existing tables must have DEFAULT values (never bare NOT NULL without default).
> 11. All implementations must be free — no new paid third-party services unless already in the stack.
> 12. Mobile-first for every UI change. Test every UI on a 375px viewport before marking complete.

---

## Platform Summary

BlipOut is a hyperlocal commerce platform connecting customers, store owners, delivery partners, and street vendors (thela vendors). It is a live production application.

**Stack:**
- Frontend: React 19 + Vite + Tailwind CSS 4.1 + shadcn/ui + Framer Motion + React Router 7
- Backend: Node.js ES modules + Express 4.21
- Database: PostgreSQL 16 (self-hosted VPS, parameterized queries only — no ORM)
- Cache: Redis 7.4 (ioredis)
- Auth: Local JWT (14-day expiry) + Redis denylist for revocation
- Payments: Razorpay (orders, wallet topup, Route payouts)
- AI: Gemini 2.0 Flash (primary), Groq LLaMA 3.1 (fallback)
- Push: web-push (VAPID)
- SMS/WhatsApp: MSG91
- Maps: Leaflet (via MapPrimitives component) + optional Google Maps

---

## PART 1 — Critical Issues & Bugs (Fix First, Before Any Feature Work)

### BUG-01 · JWT Stored in localStorage (XSS Vulnerability)
**Location:** `src/lib/auth.jsx`, `server/src/middleware/auth.js`  
**Issue:** Storing JWT in localStorage means any XSS on the page can steal the token and impersonate the user.  
**Fix:** Migrate to `HttpOnly; Secure; SameSite=Strict` cookies. Update `requireAuth` middleware to read cookies first, then fall back to `Authorization` header for backward compatibility. Update login/logout flows. Add a one-time migration path that clears localStorage tokens gracefully on next load.

### BUG-02 · No Brute-Force Protection on Login
**Location:** `server/src/middleware/rate-limit.js`, `server/src/services/local-auth-service.js`  
**Issue:** Rate limiting is IP-based only. An attacker can enumerate passwords for a specific account from many IPs.  
**Fix:** After 5 consecutive failed login attempts for a given email, lock that account for 15 minutes. Store the lockout in Redis (`lockout:email:{email}`). Return a 429 with `retry_after_seconds` in the body. Reset the counter on successful login.

### BUG-03 · No CAPTCHA on Public Auth Endpoints
**Location:** `server/src/routes/auth-routes.js`  
**Issue:** Registration, login, and password reset can be automated freely.  
**Fix:** Integrate Cloudflare Turnstile (free tier). Server-side verify the turnstile token on `POST /auth/register`, `POST /auth/login`, and `POST /auth/password/send-reset`. Feature flag: `CAPTCHA_ENABLED`. Client renders the invisible widget from the CDN.

### BUG-04 · File Upload Filenames Are User-Controlled
**Location:** All Multer upload routes (order proofs, etc.)  
**Issue:** If multer uses the original filename, path traversal and extension spoofing are possible.  
**Fix:** Replace all original filename usage with `crypto.randomUUID() + '.' + detectedExtension`. Use the `file-type` package to detect actual MIME type from file bytes. Reject files where detected type does not match the allowed list.

### BUG-05 · Admin Panel Has No IP Allowlist
**Location:** `server/src/admin/index.js`  
**Issue:** The admin panel is publicly reachable from any IP. TOTP plus password is not enough for a root-level admin panel.  
**Fix:** Add middleware on all admin panel routes that checks request IP against a Redis-stored allowlist (`admin:ip_allowlist`). If the list is empty, allow all (fail-open for initial setup). Admin can manage the allowlist from within the panel after authenticating.

### BUG-06 · Missing Request Size Limits on JSON Routes
**Location:** `server/src/index.js` (Express setup)  
**Issue:** No explicit body size limit means a large request body can stall the server.  
**Fix:** Set `express.json({ limit: '100kb' })` and `express.urlencoded({ limit: '100kb', extended: true })`. Ensure Multer file size limits are applied to ALL upload routes, not just some.

### BUG-07 · No Database Query Timeout
**Location:** `server/src/db/pool.js`  
**Issue:** A slow or malformed query can hold a connection indefinitely, exhausting the pool.  
**Fix:** Set `statement_timeout: 30000` (30 seconds) and `idle_in_transaction_session_timeout: 60000` on the pg Pool config.

### BUG-08 · Redis Not Checked in Health Endpoint
**Location:** Health check route  
**Issue:** If Redis goes down, the app degrades silently but health checks still return 200.  
**Fix:** In the readiness endpoint, run `redis.ping()` and `pool.query('SELECT 1')`. If either fails, return HTTP 503 with a JSON body describing which component failed.

### BUG-09 · Wallet Transactions Missing Atomic Balance Recording
**Location:** `server/src/services/wallet-service.js`  
**Issue:** If `opening_balance` and `closing_balance` are not written atomically, the ledger is unauditable.  
**Fix:** Wrap every wallet credit/debit in a single DB transaction: `SELECT balance FOR UPDATE`, compute new balance, insert `wallet_transactions` row with opening/closing balance, then `UPDATE wallets SET current_balance`. No queries outside this transaction block.

### BUG-10 · Webhook Signature Verification Must Cover All Razorpay Webhooks
**Location:** Payment webhook handlers  
**Issue:** Some webhook paths may skip the HMAC-SHA256 signature check.  
**Fix:** Every Razorpay webhook handler must use `crypto.timingSafeEqual` to compare the computed signature against `X-Razorpay-Signature`. Add a dedicated webhook rate limiter (50 req/min). Reject any webhook missing the header with 401.

### BUG-11 · Add Missing Performance Indexes
**Migration:** `db/migrations/027_performance_indexes.sql`  
Note: `idx_orders_user`, `idx_orders_store`, `idx_orders_gateway_order`, `idx_orders_gateway_payment` already exist — do NOT duplicate them. Add only these missing ones:
```sql
-- Add covering created_at to existing user/store indexes (check if needed first)
CREATE INDEX IF NOT EXISTS idx_orders_partner_status ON orders(delivery_partner_id, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_products_store_active ON products(store_id, is_active, visibility_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_wallet_txns_wallet_created ON wallet_transactions(wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_phone_otps_phone_expires ON phone_otps(phone, expires_at);
CREATE INDEX IF NOT EXISTS idx_stores_locality_active ON stores(locality_name, is_active) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_reviews_store ON reviews(store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at DESC) WHERE deleted_at IS NULL;
```

### BUG-12 · No Product Search Functionality
**Location:** `server/src/services/product-service.js`  
**Issue:** Customers cannot search for products by name — they can only browse.  
**Fix:** Add `pg_trgm` extension (new migration). Add `search_vector tsvector` generated column on `products(name, description)` with GIN index. Add optional `q` param to the product listing endpoint. Existing params and response shape unchanged.

### BUG-13 · Mobile UI — No Bottom Navigation Bar
**Location:** All four dashboard pages  
**Issue:** On mobile, tabs and navigation are hidden behind hamburgers or scroll out of view. Every major app (Blinkit, Swiggy, Zomato) uses a persistent bottom nav on mobile.  
**Fix:** Add a sticky `position: fixed; bottom: 0` bottom navigation bar shown only on `sm:hidden`. Per dashboard:
- UserDashboard: Home, Search, Orders, Wallet, Account  
- StoreOwnerDashboard: Orders, Products, Analytics, Settings  
- DeliveryPartnerDashboard: Available, Active, Earnings  
Add `pb-20` to body/main on mobile so content is not hidden behind it. Include `env(safe-area-inset-bottom)` for iPhone notch support.

### BUG-14 · Touch Targets Too Small
**Location:** All dashboard pages  
**Issue:** Many interactive elements are smaller than 44x44px — the iOS/Android minimum.  
**Fix:** Add `min-h-[44px] min-w-[44px]` to all interactive elements that have no explicit size. Add `touch-manipulation` Tailwind class to all buttons. Audit every clickable element in all 4 dashboards.

### BUG-15 · Cart Lost on Page Refresh
**Issue:** The cart is local state only — refreshing the page loses it.  
**Fix (immediate):** Save cart to `localStorage` as a fallback before adding DB persistence in FEAT-20. Key: `blipout_cart_{userId}`. Load on mount, clear on order placed or logout.

### BUG-16 · Images Have No Lazy Loading
**Location:** All dashboards and product cards  
**Fix:** Add `loading="lazy"` to every `<img>` tag. For images in scrollable lists, use IntersectionObserver to swap a blurred placeholder for the real image only when it enters the viewport.

### BUG-17 · No Response Compression
**Location:** `server/src/index.js`  
**Fix:** Add `compression` npm package as Express middleware before all routes. Cuts response sizes 60-80% with zero behavior change.

### BUG-18 · Dark Mode Inconsistency
**Location:** All dashboard pages  
**Issue:** Many components use hardcoded light-mode colors (`bg-white`, `text-gray-900`) that ignore the theme.  
**Fix:** Audit all four dashboard files. Replace hardcoded light-mode colors with Tailwind dark-mode variants (`dark:bg-gray-900`, `dark:text-white`). Every card, modal, sheet, and input must be dark-mode aware.

### BUG-19 · No Loading Skeletons — Layout Shift
**Location:** `src/pages/UserDashboard.jsx`, `src/pages/StoreOwnerDashboard.jsx`  
**Fix:** Add `animate-pulse` Tailwind skeleton components for: store cards, product cards, order list rows, wallet balance. Show skeletons on mount, replace with data when loaded.

### BUG-20 · Thela Map Markers Have No Visual Identity
**Location:** Thela vendor map in both ThelaDashboard and UserDashboard  
**Issue:** Vendors are plain map markers — no visual personality.  
**Fix:** Create custom SVG push-cart markers using CSS `@keyframes bounce` for live vendors. Different category = different cart color (food=orange, snacks=yellow, chai=brown). Clicking opens a mini product card. Pure SVG + CSS — zero cost, works everywhere.

---

## PART 2 — Mobile UI Overhaul (Phone Experience is Primary)

### MOB-01 · App-Like Navigation Shell
Build a shared `AppShell` component used by all dashboards:
- Top bar: BlipOut logo (left), notification bell + avatar (right). Hides on scroll down, shows on scroll up (IntersectionObserver-based).
- Bottom bar (mobile only, `sm:hidden`): role-specific tabs with icon + label. Active tab has a colored indicator pill underneath.
- No hamburger menus — everything one tap away.

### MOB-02 · Swipe Gestures for Order Cards
Order cards should be swipeable left (touch events + CSS transitions — no library) to reveal quick actions (Cancel, Track, Reorder). Swipe right to dismiss.

### MOB-03 · Floating Cart Button
Replace the sheet-based cart trigger with a floating button (bottom right, above bottom nav). Shows item count badge. Tapping slides up a bottom sheet on mobile. Desktop keeps existing sidebar behavior.

### MOB-04 · Category Chips — Horizontally Scrollable
Category filters as horizontally scrollable chips pinned below the top bar. No scrollbar visible. Uses `-webkit-overflow-scrolling: touch` and `scroll-snap-type: x mandatory`.

### MOB-05 · Product Cards — Compact Mobile Layout
On mobile (<640px): horizontal list layout (image 64px left, name + price, Add button right). On desktop: existing grid card. Shows 2x more products per scroll on mobile.

### MOB-06 · Order Tracking — Full-Screen Mobile View
Active order tracking should use the full screen: status timeline top, map 60% of screen, rider info card at bottom as a bottom sheet.

### MOB-07 · Haptic Feedback
On add-to-cart, order placed, and payment success: call `navigator.vibrate([10])`. Silently ignored on iOS, works on Android. Free and native.

### MOB-08 · iOS Safe Area
Add `env(safe-area-inset-bottom)` to the bottom navigation bar so it renders correctly on iPhone X+ (notch and home indicator area).

### MOB-09 · Optimistic UI for Add to Cart
Update cart count immediately on tap without waiting for server. Roll back with a toast if anything fails.

### MOB-10 · Mobile-Optimized Form Inputs
All input fields must have appropriate `inputmode` attributes:
- Phone: `inputmode="numeric" type="tel"`
- Price: `inputmode="decimal"`
- PIN code: `inputmode="numeric" pattern="[0-9]{6}"`
- Search: `inputmode="search"`

---

## PART 3 — Features from Blinkit / BigBasket / Amazon / Flipkart

All free to implement. All additive. All feature-flagged (default: `false`).

### FEAT-01 · Live Delivery ETA Countdown (Blinkit-Style)
When order is `out_for_delivery`, calculate ETA using Haversine distance / 18 km/h average rider speed. Show a live countdown timer using `setInterval`. When it hits zero, show "Arriving any moment". Feature flag: `DELIVERY_ETA_ENABLED`.

### FEAT-02 · One-Tap Reorder (Amazon Buy Again)
"Order Again" horizontal scroll section at top of UserDashboard showing last 5 completed orders. One tap recreates the order with current prices.  
**Backend:** `POST /api/v1/orders/:orderId/reorder` — validates items still exist, returns pre-filled preview.  
Feature flag: `REORDER_ENABLED`.

### FEAT-03 · Smart Search Bar (Blinkit-Style Instant Search)
Full-width search bar in UserDashboard header. Debounced 300ms. Queries `GET /api/v1/public/search?q=` returning stores and products. Results in dropdown overlay. Uses BUG-12 full-text search.  
Feature flag: `SMART_SEARCH_ENABLED`.

### FEAT-04 · Wishlist / Saved Items (Flipkart-Style)
Heart icon on every product card. Saved items in a "Saved" tab.  
**Backend:** `POST/DELETE /api/v1/wishlist/:productId`, `GET /api/v1/wishlist`.  
**DB:** `wishlists(id, user_id, product_id, store_id, added_at)`.  
Feature flag: `WISHLIST_ENABLED`.

### FEAT-05 · Delivery Partner Tip at Checkout (Swiggy-Style)
Tip options at checkout: Rs.5 / Rs.10 / Rs.20 / Skip. Stored as `tip_amount_paise` on order. After delivery, 100% of tip goes to partner's wallet.  
Feature flag: `DELIVERY_TIP_ENABLED`.

### FEAT-06 · Loyalty Coins — "BlipCoins" (BigBasket BB Star)
Earn 1 BlipCoin per Rs.10 spent. 100 BlipCoins = Rs.10 wallet credit. Balance shown in UserDashboard header alongside wallet.  
**DB:** `loyalty_points(id, user_id, points, lifetime_earned, last_updated)`.  
Feature flag: `LOYALTY_COINS_ENABLED`.

### FEAT-07 · Store Operating Hours (BigBasket Slot-Style)
Store owners configure open/close times per day. Before order placement, check if store is open. If closed, show "Opens at HH:MM" with a "Notify Me" option.  
**DB:** `ADD COLUMN store_hours JSONB DEFAULT '{}' TO stores`.  
Feature flag: `STORE_HOURS_ENABLED`.

### FEAT-08 · "Notify Me" — Back in Stock and Store Open Alerts (Amazon-Style)
Customer taps "Notify Me" on a closed store or out-of-stock product. Push notification sent when it opens or restocks.  
**DB:** `notify_me_requests(id, user_id, store_id, product_id, type, created_at, notified_at)`.  
Feature flag: `NOTIFY_ME_ENABLED`.

### FEAT-09 · Order Scheduling — "Choose Delivery Time" (BigBasket-Style)
Toggle at checkout: ASAP (default) or Schedule (pick slot: 7-9am, 10am-12pm, 2-4pm, 5-7pm, 7-9pm). Store receives the order 30 minutes before the slot.  
**DB:** `ADD COLUMN scheduled_for TIMESTAMPTZ DEFAULT NULL TO orders`.  
Feature flag: `ORDER_SCHEDULING_ENABLED`.

### FEAT-10 · Flash Deals Section (Flipkart Big Billion)
Stores mark products as flash deals with discounted price and end time. "Flash Deals" section in UserDashboard with live countdown. Reverts automatically at server level on order creation.  
**DB:** `ADD COLUMNS flash_price_paise BIGINT, flash_ends_at TIMESTAMPTZ TO products`.  
Feature flag: `FLASH_DEALS_ENABLED`.

### FEAT-11 · Refer a Friend — Wallet Cashback
Unique referral code per user. When referred user completes first order, both get Rs.30 wallet credit.  
**DB:** `ADD COLUMNS referral_code TEXT UNIQUE, referred_by_user_id UUID TO profiles`. `referral_events(id, referrer_id, referee_id, status, credited_at)`.  
Feature flag: `REFERRAL_ENABLED`.

### FEAT-12 · Store Verification Badges (Amazon Choice-Style)
Admin grants badges: `FSSAI_LICENSED`, `GST_VERIFIED`, `BLIPOUT_CERTIFIED`, `TOP_RATED`. Shown as colored badges on store cards.  
**DB:** `ADD COLUMN verification_badges TEXT[] DEFAULT '{}' TO stores`.  
Feature flag: `STORE_BADGES_ENABLED`.

### FEAT-13 · Customer Spending Analytics (Paytm Insights-Style)
In UserDashboard account tab: total spent this month, this year, order count, favourite store.  
**Backend:** `GET /api/v1/profile/spending-summary`.  
Feature flag: `SPENDING_ANALYTICS_ENABLED`.

### FEAT-14 · Store Analytics Dashboard (Amazon Seller Central-Style)
New "Analytics" tab in StoreOwnerDashboard. Revenue chart (7d/30d), top 5 products, busiest hour, avg order value. Uses existing Recharts dependency.  
**Backend:** `GET /api/v1/stores/:storeId/analytics?period=7d|30d`.  
Feature flag: `STORE_ANALYTICS_ENABLED`.

### FEAT-15 · Product Images (Schema Exists — Wire the UI)
**DB:** ALREADY EXISTS — `product_images` table (product_id, image_url, sort_order) AND `products.image_url` column. No migration needed.  
**Backend (check first):** Verify `POST /api/v1/products/:productId/image` exists. If not, add it — Multer, max 2MB, UUID filename, JPEG/PNG/WebP only. Store in `server/uploads/products/`, write to `product_images` table and update `products.image_url`.  
**Frontend (main gap):** Product cards in UserDashboard currently show no images. Add `<img loading="lazy" src={product.image_url} />` to every product card. Add upload button in StoreOwnerDashboard product edit form. Show existing images with delete option. No feature flag — this is core.

### FEAT-16 · Store Logo and Banner (DB Columns Missing — Add Them)
**DB:** `ALTER TABLE stores ADD COLUMN IF NOT EXISTS logo_url TEXT DEFAULT NULL, ADD COLUMN IF NOT EXISTS banner_url TEXT DEFAULT NULL;`  
**Backend:** `POST /api/v1/stores/:storeId/logo`, `POST /api/v1/stores/:storeId/banner` — Multer, max 2MB, UUID filename. Store in `server/uploads/stores/`.  
**Frontend:** Show logo in store cards (circular avatar, fallback to initials). Show banner as full-width hero at top of store product listing.  
No feature flag — this is core.

### FEAT-17 · Inventory and Stock Tracking (Column Exists — Wire the Logic)
**DB:** ALREADY EXISTS — `products.stock_qty INTEGER DEFAULT 0`. No migration needed.  
**Backend (check first):** In order creation service, when a product's `stock_qty > 0`, decrement atomically inside the order transaction: `UPDATE products SET stock_qty = stock_qty - $qty WHERE id = $id AND stock_qty >= $qty`. If any item has insufficient stock, rollback with a clear 422 error. Send WhatsApp alert when `stock_qty <= 3` after decrement.  
**Frontend:** Show "Out of Stock" badge on product cards when `stock_qty = 0`. Hide "Add" button. In StoreOwnerDashboard, show stock count on each product with a quick-edit input.  
Feature flag: `INVENTORY_ENFORCEMENT_ENABLED` (so stores can opt in gradually).

### FEAT-18 · Product Categories (Table and FK Exist — Wire the UI)
**DB:** ALREADY EXISTS — `categories` table (id, name, slug, parent_id) and `products.category_id`. No migration needed.  
**Backend (check first):** Verify `GET /api/v1/public/categories` exists. If not, add it — returns all active categories with `id, name, slug, icon_emoji`.  
**Seed categories if empty:** Grocery, Dairy, Produce, Snacks, Beverages, Bakery, Personal Care, Household, Frozen, Ready to Cook. Run as a one-time script `server/scripts/seed-categories.js`.  
**Frontend:** Category filter chips in UserDashboard (horizontal scrollable row). Clicking a chip filters the product listing. "All" selected by default. Category dropdown in StoreOwnerDashboard product create/edit form.  
Feature flag: `PRODUCT_CATEGORIES_ENABLED`.

### FEAT-19 · Abandoned Cart Recovery via WhatsApp
If user has items in cart (after FEAT-20) and no order in 90 minutes, send one WhatsApp message. One message only — no spam.  
**DB:** `ADD COLUMN cart_reminder_sent_at TIMESTAMPTZ DEFAULT NULL TO user_carts`.  
Feature flag: `CART_RECOVERY_ENABLED`.

### FEAT-20 · Cart Persistence in Database
**DB:** `user_carts(id, user_id, store_id, items JSONB, updated_at)`.  
On add-to-cart, debounced upsert to DB (500ms). On dashboard load, restore cart from DB.  
Feature flag: `CART_PERSISTENCE_ENABLED`.

### FEAT-21 · Delivery Partner Earnings Dashboard
"Earnings" tab in DeliveryPartnerDashboard: today / week / month earnings, per-order breakdown.  
**Backend:** `GET /api/v1/partner/earnings?period=today|week|month`.  
Feature flag: `PARTNER_EARNINGS_DASHBOARD_ENABLED`.

### FEAT-22 · Customer Rates Delivery Partner (Post-Delivery)
One-tap rating modal after delivery (1-5 stars, optional comment). Rider sees average rating in their dashboard.  
**DB:** `partner_ratings(id, partner_user_id, order_id, rating_user_id, rating INTEGER, comment TEXT, created_at)`.  
Feature flag: `PARTNER_RATINGS_ENABLED`.

### FEAT-23 · Review Gating — Only After Delivered Order (No Feature Flag, Bug Fix)
Before inserting a review, verify the user has at least one `delivered` order from that store. Return 403 if not.

### FEAT-24 · Dispute Photo Attachments
**Backend:** `POST /api/v1/disputes/:disputeId/attachments` (Multer, max 5MB, UUID filename).  
**Frontend:** Photo upload button in dispute chat.  
Feature flag: `DISPUTE_ATTACHMENTS_ENABLED`.

### FEAT-25 · GST-Compliant PDF Invoice (pdfkit — Free, Pure JS)
Use `pdfkit` to generate proper GST invoice: BlipOut GSTIN, store GSTIN, itemized table with HSN codes, tax breakdown. Return as `application/pdf` from existing `/api/v1/orders/:orderId/invoice`.  
Feature flag: `PDF_INVOICE_ENABLED`.

### FEAT-26 · Store Menu QR Code (qrcode package — Already in Deps)
`GET /api/v1/stores/:storeId/menu-qr` returns PNG QR code pointing to the store's public product URL. Store owner downloads and prints it. No feature flag — pure additive endpoint.

### FEAT-27 · Platform Announcement Banner
**DB:** `platform_announcements(id, message, type, target_roles TEXT[], is_active, expires_at)`.  
Included in `GET /api/v1/public/config`. Shown as dismissible banner at top of each dashboard.  
Feature flag: `PLATFORM_ANNOUNCEMENTS_ENABLED`.

### FEAT-28 · Coupon Management UI in Admin Panel
Add "Coupons" section to `server/src/admin/panel.html`: create coupon form, active coupon list with usage count, deactivate button. Wire to existing coupon service.

### FEAT-29 · Store Self-Delivery "Mark Delivered" Button
When `self_delivery_enabled = true` and order is `ready_for_pickup`, skip rider assignment. Show "Mark as Delivered" button in StoreOwnerDashboard. Triggers payout on completion.  
Feature flag: `SELF_DELIVERY_WORKFLOW_ENABLED`.

### FEAT-30 · Bulk Product CSV Upload (Amazon Seller Central-Style)
`POST /api/v1/products/bulk-upload` accepts CSV (columns: name, description, price_inr, category, tax_rate_percent). Returns `{ success_count, failed_rows }`.  
Feature flag: `BULK_PRODUCT_UPLOAD_ENABLED`.

### FEAT-31 · Thela Subscription Expiry Reminder
On login + daily job: if subscription expires within 7 days, show dashboard banner + send WhatsApp reminder.

### FEAT-32 · Community Post Moderation
`ADD COLUMN moderation_status TEXT DEFAULT 'pending' TO community_posts`. Admin panel moderation queue. Only approved posts appear publicly.  
Feature flag: `COMMUNITY_MODERATION_ENABLED`.

### FEAT-33 · Session Management — Active Devices Page
**DB:** `user_sessions(id, user_id, token_jti, device_hint TEXT, ip_address TEXT, last_used_at, created_at)`.  
`GET /api/v1/profile/sessions`, `DELETE /api/v1/profile/sessions/:id`.  
**Frontend:** "Logged-in devices" section in UserDashboard account settings.  
Feature flag: `SESSION_MANAGEMENT_ENABLED`.

### FEAT-34 · Voice Search (Native Web Speech API — Zero Cost)
The `Mic` icon is already imported in UserDashboard. Wire `window.SpeechRecognition`. Tap mic, speak product name, result populates search bar. Supports `lang="hi-IN"` when user's language is Hindi.  
Feature flag: `VOICE_SEARCH_ENABLED`.

### FEAT-35 · Barcode Lookup via Camera (BarcodeDetector API — Zero Cost)
Use native `BarcodeDetector` API (Chrome/Android, no library). Scan barcode → `GET /api/v1/public/products?barcode=` → auto-add to cart if found.  
**DB:** `ADD COLUMN barcode TEXT DEFAULT NULL TO products`.  
Feature flag: `BARCODE_SCAN_ENABLED`.

---

## PART 4 — Unique BlipOut Features (Original — Not Copied from Anyone)

### UNIQUE-01 · Animated Push-Cart Markers for Thela Vendors
Custom SVG push-cart icons (simple side-profile of a cart, pure SVG) as Leaflet map markers. CSS `@keyframes bounce` animation on live/broadcasting vendors. Each category gets a different cart color. Vendor popup shows: name, distance, product count, "Live Now" badge. Pure SVG + CSS — zero library, zero cost.

### UNIQUE-02 · Neighborhood Activity Feed
"What's happening near you" section at top of UserDashboard. Shows: "[Store X] just went live", "8 orders from your area this hour", "[Thela Y] is 300m from you". Refreshes every 60 seconds. Aggregated, anonymized data. Makes BlipOut feel alive.

### UNIQUE-03 · BlipScore — Neighborhood Freshness Score
A gamified locality score (0-100) on the UserDashboard location header. Calculated from: active stores count, avg delivery time, active thela vendors nearby, recent order volume. Higher score = "Your area is BlipOut-hot". Recomputed daily per locality.  
**DB:** `ADD COLUMN blipscore INTEGER DEFAULT 0 TO localities`.

### UNIQUE-04 · Thela Vendor Demand Heatmap
In ThelaDashboard map, a lightweight canvas heatmap of where recent orders were delivered in the area (anonymized). Helps vendors position for maximum demand. Built with Canvas 2D API — no external library.

### UNIQUE-05 · "Order for a Cause" — Community Donation at Checkout
Optional Rs.1 / Rs.2 / Rs.5 donation to a local cause at checkout. Pooled monthly, donated. Landing page shows total community donations. Pure wallet transaction internally.  
**DB:** `community_donations(id, user_id, order_id, amount_paise, created_at)`.  
Feature flag: `COMMUNITY_DONATIONS_ENABLED`.

### UNIQUE-06 · Hyper-Local Store Events (Flash Announcements)
Store owners post timed events visible to customers within 2km: "Fresh fish just arrived", "Diwali samples today 4-6pm". Shows as a timed card in UserDashboard. Expires automatically.  
**DB:** `store_events(id, store_id, title, description, event_at, radius_km, expires_at)`.  
Feature flag: `STORE_EVENTS_ENABLED`.

### UNIQUE-07 · "I'm at the Store" — Walk-In Self-Pickup Mode
Customer taps "I'm here" on a store page. Platform skips delivery fee, creates a `pickup` order type. Store packs, customer collects using a 4-digit code.  
**DB:** `ADD COLUMN fulfillment_type TEXT DEFAULT 'delivery' TO orders`. Values: `delivery | pickup`.  
Feature flag: `STORE_PICKUP_ENABLED`.

### UNIQUE-08 · Carbon Savings Card
"By ordering locally, this month you saved approximately X grams of CO2 vs. national e-commerce delivery." Math: local avg 1.5km vs national avg 120km at 120g CO2/km. Pure frontend calculation — no external API.  
Feature flag: `CARBON_SAVINGS_ENABLED`.

### UNIQUE-09 · Group Buy — Community Bulk Discount
When 10 customers in the same locality order the same product within a time window, all get 15% off automatically. Platform batches the delivery.  
**DB:** `group_buy_campaigns(id, product_id, store_id, discount_percent, min_participants, current_count, expires_at, status)`.  
Feature flag: `GROUP_BUY_ENABLED`.

### UNIQUE-10 · Rider Safety Check-In
Every 30 minutes during an active delivery, a silent push notification asks the rider to confirm they are safe. If not confirmed in 5 minutes, alert goes to admin.  
**DB:** `partner_safety_checkins(id, partner_id, order_id, sent_at, confirmed_at)`.  
Feature flag: `RIDER_SAFETY_CHECKIN_ENABLED`.

---

## PART 5 — Legal and Compliance (India, Production)

### LEGAL-01 · Cookie Consent Banner — Verify Completeness
`CookieConsentBanner` exists. Verify: 3 categories (Necessary, Analytics, Marketing), saves to DB, does NOT set non-necessary cookies before consent, has Accept All / Reject All / Manage options.  
**DB:** `cookie_consents(id, user_id_or_session, preferences JSONB, created_at)`.

### LEGAL-02 · DPDP Act (India 2023) Data Processing Notice
A first-login modal listing what data is collected (name, phone, email, location, order history) and why, in plain language. Dismissible. Stored as `dpdp_notice_accepted_at TIMESTAMPTZ` in profiles.

### LEGAL-03 · Account Deletion — 48-Hour Cooling-Off Period
On deletion request, set `deletion_scheduled_at = NOW() + 48h`. Show countdown with "Cancel Deletion" option. Daily background job hard-deletes accounts whose period has expired. Block deletion if wallet balance > 0 without first refunding.

### LEGAL-04 · Data Export — DPDP-Compliant
`GET /api/v1/profile/data-export` already exists. Ensure it includes: profile, all orders, all wallet transactions, all reviews, all dispute messages, all notifications. Return as human-readable JSON with labelled fields (not raw DB column names). Download button in UserDashboard account settings.

### LEGAL-05 · Age Verification for Age-Restricted Products
`ADD COLUMN age_restricted BOOLEAN DEFAULT FALSE TO products`. When adding an age-restricted product to cart, show a confirmation modal: "I confirm I am 18 years or older." Store confirmation in sessionStorage.

### LEGAL-06 · Terms Acceptance With Version Tracking
Ensure acceptance stores the version number. When terms are updated (version bump in platform_config), existing users are prompted again on next login and cannot proceed until they accept.

### LEGAL-07 · Grievance Officer Display
Under Indian IT Rules, a grievance officer's name and contact must be displayed. Add a "Grievance Officer" section to the landing page footer and Privacy Policy page. Name and email configurable via `platform_config`.

### LEGAL-08 · GST Number on All Order Receipts
All order receipts in UserDashboard must display BlipOut's GSTIN and the store's GSTIN (if registered). Mandatory for B2C transactions above Rs.200.

### LEGAL-09 · Cancellation and Refund Policy Page
Add `/refund-policy` route with clear, legally accurate policy: cancellation window, refund timeline, no-refund scenarios. Link from checkout page and footer.

### LEGAL-10 · WhatsApp Notifications Opt-Out
`ADD COLUMN whatsapp_notifications_enabled BOOLEAN DEFAULT TRUE TO profiles`. Toggle in UserDashboard notification preferences. Respected by `whatsapp-service.js` before every send.

---

## PART 6 — Performance and Infrastructure

### PERF-01 · Redis Caching for Product and Store Listings
Cache `GET /api/v1/public/products` and `GET /api/v1/public/stores` with 2-minute TTL keyed by locality+pincode. Invalidate on create/update/delete.

### PERF-02 · Cursor-Based Pagination for Order History
Add optional `cursor` param (ISO timestamp of last seen order) to order listing endpoints. When present, use `WHERE created_at < $cursor` instead of OFFSET.

### PERF-03 · Static File Cache Headers
Configure Caddy (existing on VPS) to serve `/uploads/*` with `Cache-Control: public, max-age=31536000, immutable` since filenames are UUIDs. Offloads static serving from Node.

### PERF-04 · Background Job Runner (No New Dependency)
Use Node.js `setInterval` in a dedicated `server/src/jobs/` directory. Jobs: cart recovery reminders (every 30 min), thela subscription expiry checks (daily at midnight), orphaned upload cleanup (daily), notify_me fulfillment (every 5 min). Each job is self-contained and logs start/end.

### PERF-05 · AI Chat Conversation Context via Redis
Store last 5 message pairs in Redis (`ai:context:userId:sessionId`, TTL 30 min). Pass as context to Gemini/Groq. No change to the external API shape.

---

## PART 7 — Basic Website Features

### WEB-01 · Proper 404 Page
Verify `NotFound` component has: clear message, Go Home button, BlipOut logo, correct layout. Renders for all unknown routes.

### WEB-02 · SEO Meta Tags
Add `<meta name="description">`, Open Graph tags (`og:title`, `og:description`, `og:image`), and Twitter Card tags to `index.html`. Static — no SSR needed.

### WEB-03 · Sitemap and robots.txt
Add `/public/sitemap.xml` and `/public/robots.txt`. Sitemap: landing page, login pages, signup, privacy-policy, terms pages, refund-policy, community. Disallow: all dashboard paths, /api/.

### WEB-04 · PWA "Add to Home Screen" Prompt
Ensure `manifest.json` is complete: `name`, `short_name`, icons (192px + 512px PNG), `theme_color`, `background_color`, `display: standalone`, `start_url`. Show a custom "Install App" banner after the user's 3rd session.

### WEB-05 · Native Share API for Orders
On completed orders, "Share" button using `navigator.share()`. Fallback: copy to clipboard. Share text: "I just ordered from [store] on BlipOut!"

### WEB-06 · Offline Fallback Page
Service worker serves a custom offline HTML page when user is offline. Shows: BlipOut logo, "You're offline", last known cart count.

### WEB-07 · Print-Friendly Order Invoice
Add `@media print` CSS to order detail view. On print, show only invoice data, hide navigation, dark backgrounds, and UI chrome.

### WEB-08 · WhatsApp Share Button on Store Cards
A `wa.me` link (free) on every store card: "Check out [Store Name] on BlipOut! [link]". Organic growth.

### WEB-09 · Proper Empty States for All Lists
Every list that can be empty (no orders, no products, no favorites, no notifications) must show an illustration + helpful message + CTA button. No blank white boxes.

### WEB-10 · Smooth Page Transitions
Add Framer Motion `<AnimatePresence>` around the `<Routes>` block in `main.jsx` with a simple fade + slide transition between pages. Makes the app feel native. The dependency is already installed.

---

## PART 8 — Security Hardening

### SEC-01 · Enforce HTTPS Cookies for Auth
See BUG-01. Move JWT to HttpOnly Secure cookies with the SameSite=Strict attribute.

### SEC-02 · Rate Limit Headers on All Responses
Ensure `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` headers are present on all rate-limited routes. Frontend can show "please wait" without needing a 429.

### SEC-03 · Rotate JWT Secret Without Downtime
Add support for `LOCAL_AUTH_JWT_SECRET_PREVIOUS` env var. `requireAuth` tries current secret first, then previous on failure. Enables zero-downtime secret rotation.

### SEC-04 · Admin Two-Factor Recovery Codes
During TOTP setup, generate 8 single-use recovery codes. Store bcrypt-hashed codes in `admin_recovery_codes(id, code_hash, used_at)`. Accept them at TOTP prompt (consume on use). Show remaining code count in admin settings.

### SEC-05 · Sanitize and Validate All File Uploads
See BUG-04. UUID filenames, detected MIME types, size limits enforced on ALL upload routes without exception.

### SEC-06 · Content Security Policy Reporting Endpoint
Add `POST /api/v1/public/csp-report` that accepts browser CSP violation reports. Logs them and stores in `csp_violations(id, document_uri, violated_directive, blocked_uri, created_at)`. Update the CSP `report-uri` directive to point here.

### SEC-07 · Request Correlation IDs for All Logs
Extend the existing `attachRequestContext` middleware to always generate a UUID request ID and include it in every log line and in the `X-Request-Id` response header. Makes debugging production issues tractable.

### SEC-08 · Structured Request Logging
Add a logging middleware (using `pino` — free, fast) that logs: method, path, status, duration_ms, request_id. Redact `Authorization`, `password`, `token` fields. Wire after `attachRequestContext`.

---

## Execution Order for Codex

```
Phase 1 — Critical Bugs (MANDATORY FIRST, nothing else until done)
  BUG-01 through BUG-20

Phase 2 — Database Migrations
  All new migrations (027 onward) with IF NOT EXISTS guards

Phase 3 — Backend Security Hardening
  SEC-01 through SEC-08

Phase 4 — Mobile UI Overhaul
  MOB-01 through MOB-10 — tested at 375px viewport

Phase 5 — Core Feature Gaps (No Feature Flags)
  FEAT-15 (product images), FEAT-16 (store logo/banner),
  FEAT-17 (inventory), FEAT-18 (categories), FEAT-23 (review gating),
  LEGAL-01 through LEGAL-10

Phase 6 — Feature-Flagged New Features (all default false)
  FEAT-01 through FEAT-14, FEAT-19 through FEAT-35
  UNIQUE-01 through UNIQUE-10

Phase 7 — Performance and Infrastructure
  PERF-01 through PERF-05

Phase 8 — Website Basics and Polish
  WEB-01 through WEB-10
```

---

## Validation Checklist (Run After Every Phase)

```
[ ] npm run lint — zero errors
[ ] All existing API routes return identical response shapes
[ ] Admin panel loads — all sections function (config, users, stores, orders, disputes)
[ ] Customer: browse stores -> add to cart -> place order -> track order -> wallet
[ ] Store owner: view orders -> update status -> manage products
[ ] Delivery partner: claim order -> pickup -> deliver
[ ] Thela vendor: broadcast location -> manage inventory
[ ] Wallet topup and debit work end-to-end via Razorpay
[ ] All new features default to OFF (feature flags = false)
[ ] No sensitive data in console.log
[ ] No hardcoded secrets in any file
[ ] Mobile view at 375px: bottom nav visible, no horizontal scroll, no overlapping elements
[ ] Dark mode: no hardcoded light colors remaining, all cards and modals themed correctly
[ ] All new DB migrations run cleanly on a fresh DB
[ ] All new DB columns have DEFAULT values
[ ] Every new Multer upload route uses UUID filenames
[ ] Every money value is stored as paise (integer), never float
```

---

## Things Codex Must Never Do

- Modify existing DB migration files
- Remove any existing API route, middleware, or validation
- Change existing API response shapes (add fields only — never rename or remove)
- Skip auth or rate-limit middleware on any route
- Use dynamic code construction from user input in any form
- Store any monetary value as a float
- Send user input directly into an HTML response without sanitization
- Add any paid third-party service without explicit confirmation
- Commit or log any secret, API key, or credential
- Remove the `ENABLE_DEV_AUTH_BYPASS` guard even if it appears unused

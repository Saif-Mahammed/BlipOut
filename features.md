# Features

Core app features in this repo:
- Homepage with brand, auth entry, and routing shell
- Customer dashboard
- Store-owner dashboard
- Kinde-based auth handoff
- Supabase-backed business schema and API foundation
- Wallet and order demo sync layer
- Linked-store investor demo flow for `Fresh Basket Market`
- Immediate owner-side wallet receipt visibility for linked demo orders
- Shared Fresh Basket settings + inventory sync between the store-owner dashboard and the customer dashboard
- Product authoring with image URL support and emoji fallback support
- Reviews and favorites demo interactions
- Store settings and profile editing
- Map-based nearby-store UI
- GoDaddy-friendly SPA build output with `.htaccess` rewrite support

Future/next-step candidates:
- Full backend product CRUD so owner inventory changes persist directly in Postgres rather than through the demo sync bridge
- Profile/address persistence fully into backend tables
- Better code-splitting for the dashboard bundle
- Production-grade payments and payout reconciliation
- Stronger delivery proof and dispute UI wiring

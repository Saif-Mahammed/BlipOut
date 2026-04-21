# Supabase Setup

This project uses:

- `Kinde` for authentication
- `Supabase` for database, storage, and future server-side workflows

## Environment

Client-safe values go into local env:

```env
VITE_SUPABASE_URL=https://zbaxpbescbdvvqaccgzd.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your_publishable_key
```

Do not expose the Supabase secret/service-role key in the frontend.

## Migrations

Apply these files in the Supabase SQL editor in order:

1. [`20260407_01_business_foundation.sql`](/Users/saifm/Developer/MayaBazzar/supabase/migrations/20260407_01_business_foundation.sql)
2. [`20260407_02_seed_business_config.sql`](/Users/saifm/Developer/MayaBazzar/supabase/migrations/20260407_02_seed_business_config.sql)

This foundation includes:

- Kinde-linked profiles and role assignments
- localities and user addresses
- stores, memberships, and store documents
- categories, products, product images, and product boosts
- delivery partners
- orders, items, status history, comments, and proof uploads
- wallets, wallet ledger transactions, and payments
- disputes and dispute messages
- reviews and favorites
- feature flags, app settings, fee configs, and tax configs
- audit logs

## Access Model

Current security approach:

- public reads are allowed only for active public stores/products
- privileged writes should go through a server-side layer or edge functions
- service-role keys remain server-only

## Backend Runtime

The backend foundation now lives in [`server/src`](/Users/saifm/Developer/MayaBazzar/server/src).

Key modules:

- config-backed business rules
- transactional wallet and order placement logic
- proof upload and dispute handling
- admin reporting and configuration endpoints
- role-protected admin APIs

## Local Notes

- public listing routes are exposed under `/api/v1/public/*`
- authenticated routes live under `/api/v1/*`
- proof uploads are stored locally for now in `server/uploads/order-proofs`
- storage can later be swapped to Supabase Storage without rewriting domain logic

## Documentation Addendum `2026-04-21`

Current Supabase/database documentation update:

- current repo root is `/Users/saifm/Developer/BlipOut`
- current backend source is `/Users/saifm/Developer/BlipOut/server/src`
- current migrations directory is `/Users/saifm/Developer/BlipOut/supabase/migrations`
- latest migration to include in local/prod rollout:
  - `20260419_01_profile_preferences.sql`
- latest profile/storage-aligned work now includes:
  - preferred payment persistence
  - address sync into `user_addresses`
  - saved locations support
  - transactional profile updates

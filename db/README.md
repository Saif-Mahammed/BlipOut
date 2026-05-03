# BlipOut VPS Database

This directory contains PostgreSQL migrations for the VPS-backed BlipOut backend.

The shipped runtime uses:

- VPS PostgreSQL through `DATABASE_URL`
- backend local JWT auth through `AUTH_PROVIDER=local`
- VPS-local uploads under `server/uploads`

## Migrations

Run migrations with:

```bash
npm run server:migrate
```

This foundation includes:

- local-auth profiles and role assignments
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
- privileged writes go through the Express backend
- no browser database keys are used

## Backend Runtime

The backend foundation now lives in [`server/src`](/Users/saifm/Developer/BlipOut/server/src).

Key modules:

- config-backed business rules
- transactional wallet and order placement logic
- proof upload and dispute handling
- admin reporting and configuration endpoints
- role-protected admin APIs

## Local Notes

- public listing routes are exposed under `/api/v1/public/*`
- authenticated routes live under `/api/v1/*`
- proof uploads are stored on the VPS in `server/uploads/order-proofs`
- vendor photos are stored on the VPS in `server/uploads/vendor-photos`

## Documentation Addendum `2026-04-21`

Current VPS database documentation update:

- current repo root is `/Users/saifm/Developer/BlipOut`
- current backend source is `/Users/saifm/Developer/BlipOut/server/src`
- current migrations directory is `/Users/saifm/Developer/BlipOut/db/migrations`
- latest migration to include in local/prod rollout:
  - `20260419_01_profile_preferences.sql`
- latest profile/upload-aligned work now includes:
  - preferred payment persistence
  - address sync into `user_addresses`
  - saved locations support
  - transactional profile updates

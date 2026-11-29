-- Persist the store-side storefront features already configured on the VPS.
-- Created: 2026-11-30

BEGIN;

ALTER TABLE stores
  ADD COLUMN IF NOT EXISTS specials jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS specials_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS route_today jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS location_updated_at timestamptz;

COMMIT;

-- Persist store-managed specials and current storefront location.
-- Created: 2026-11-30

BEGIN;

ALTER TABLE stores
  ADD COLUMN IF NOT EXISTS specials_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS specials_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS location_updated_at timestamptz;

COMMIT;

-- Migration: add compatibility fields for the unified Emergent storefront.
-- Created: 2026-11-29

BEGIN;

ALTER TABLE stores
  ADD COLUMN IF NOT EXISTS is_open boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS delivery_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS pickup_enabled boolean NOT NULL DEFAULT true;

UPDATE feature_flags
SET is_enabled = true, updated_at = now()
WHERE key = 'store_pickup_enabled';

CREATE TABLE IF NOT EXISTS multi_store_checkout_sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  address_id uuid NOT NULL REFERENCES user_addresses(id) ON DELETE RESTRICT,
  idempotency_key text NOT NULL,
  payment_method text NOT NULL CHECK (payment_method IN ('wallet', 'gateway')),
  gateway_order_id text UNIQUE,
  gateway_payment_id text UNIQUE,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  store_ids uuid[] NOT NULL,
  groups_json jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'refunded')),
  order_ids uuid[] NOT NULL DEFAULT '{}',
  refund_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_multi_store_checkout_sessions_user
  ON multi_store_checkout_sessions (user_id, created_at DESC);

COMMIT;

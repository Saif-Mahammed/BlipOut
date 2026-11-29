-- Add marketplace-only fulfillment, product scan review state, and auditable operations workflows.
-- Created: 2026-11-30

BEGIN;

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS ai_scan_status text NOT NULL DEFAULT 'confirmed',
  ADD COLUMN IF NOT EXISTS ai_scan_metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'products_ai_scan_status_check'
      AND conrelid = 'products'::regclass
  ) THEN
    ALTER TABLE products
      ADD CONSTRAINT products_ai_scan_status_check
      CHECK (ai_scan_status IN ('draft', 'confirmed', 'rejected'));
  END IF;
END $$;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS cancellation_source text,
  ADD COLUMN IF NOT EXISTS cancellation_reason text,
  ADD COLUMN IF NOT EXISTS auto_cancelled_at timestamptz;

CREATE TABLE IF NOT EXISTS operations_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint text NOT NULL UNIQUE,
  source text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
  title text NOT NULL,
  summary text,
  details_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurrences integer NOT NULL DEFAULT 1 CHECK (occurrences > 0),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_operations_incidents_open_recent
  ON operations_incidents(status, severity, last_seen_at DESC);

CREATE TABLE IF NOT EXISTS operations_action_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id uuid REFERENCES operations_incidents(id) ON DELETE SET NULL,
  action_code text NOT NULL,
  resource_type text NOT NULL,
  resource_id text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'expired', 'executed', 'failed')),
  requested_by_chat_id text NOT NULL,
  decided_by_chat_id text,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  executed_at timestamptz,
  result_json jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_operations_action_approvals_pending
  ON operations_action_approvals(status, expires_at)
  WHERE status = 'pending';

INSERT INTO platform_config (key, category, value, value_type, description, is_critical)
VALUES
  ('auto_cancel_unaccepted_orders_enabled', 'ORDERS', 'true', 'boolean', 'Automatically cancel paid orders that stores do not accept within the configured window.', true),
  ('auto_cancel_unaccepted_order_minutes', 'ORDERS', '15', 'number', 'Minutes a paid order may wait for store acceptance before automatic cancellation and refund.', true),
  ('store_delivery_enabled', 'FULFILLMENT', 'true', 'boolean', 'Allow a store owner to opt in to handling delivery independently.', true),
  ('ai_order_cancellation_enabled', 'AI', 'true', 'boolean', 'Allow authenticated customer requests to invoke the deterministic cancellation policy.', true)
ON CONFLICT (key) DO NOTHING;

UPDATE platform_config
SET value = 'true',
    description = 'Enable stores to opt in to their own delivery arrangements. BlipOut does not assign, track, or verify deliveries.',
    updated_at = now()
WHERE key = 'self_delivery_enabled';

UPDATE feature_flags
SET is_enabled = false
WHERE key IN ('partner_earnings_enabled', 'partner_rating_enabled', 'delivery_tips_enabled');

UPDATE feature_flags
SET is_enabled = true,
    description = 'Allow customer orders to be collected from the store.'
WHERE key = 'store_pickup_enabled';

UPDATE feature_flags
SET is_enabled = true,
    description = 'Allow a store owner to opt in to arranging delivery independently.'
WHERE key = 'vendor_self_delivery_enabled';

COMMIT;

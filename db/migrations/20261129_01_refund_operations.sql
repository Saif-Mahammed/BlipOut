-- Durable idempotency records for return, dispute, and order refunds.
-- Created: 2026-11-29

BEGIN;

CREATE TABLE IF NOT EXISTS refund_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_key text NOT NULL UNIQUE,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  source_type text NOT NULL,
  source_id text NOT NULL,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing', 'completed')),
  gateway_refund_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_refund_operations_order
  ON refund_operations(order_id, created_at DESC);

COMMIT;

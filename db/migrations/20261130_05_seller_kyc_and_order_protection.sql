BEGIN;

ALTER TABLE stores
  ADD COLUMN IF NOT EXISTS kyc_status text NOT NULL DEFAULT 'PENDING_VERIFICATION',
  ADD COLUMN IF NOT EXISTS pan_number_encrypted text,
  ADD COLUMN IF NOT EXISTS bank_account_number_encrypted text,
  ADD COLUMN IF NOT EXISTS bank_ifsc text,
  ADD COLUMN IF NOT EXISTS bank_account_name text,
  ADD COLUMN IF NOT EXISTS razorpay_terms_accepted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS razorpay_terms_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS seller_default_strikes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS kyc_reviewed_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS kyc_reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS kyc_rejection_reason text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stores_kyc_status_check'
      AND conrelid = 'stores'::regclass
  ) THEN
    ALTER TABLE stores ADD CONSTRAINT stores_kyc_status_check
      CHECK (kyc_status IN ('PENDING_VERIFICATION', 'VERIFIED', 'REJECTED', 'SUSPENDED'));
  END IF;
END $$;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS protection_state text NOT NULL DEFAULT 'CREATED',
  ADD COLUMN IF NOT EXISTS seller_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS dispatched_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivery_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS settlement_release_at timestamptz,
  ADD COLUMN IF NOT EXISTS seller_defaulted_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_protection_state_check'
      AND conrelid = 'orders'::regclass
  ) THEN
    ALTER TABLE orders ADD CONSTRAINT orders_protection_state_check
      CHECK (protection_state IN (
        'CREATED', 'PAID_HELD', 'SELLER_ACCEPTED', 'OUT_FOR_DELIVERY',
        'DELIVERED', 'SETTLED', 'CANCELLED_TIMEOUT', 'SELLER_DEFAULT', 'REFUNDED'
      ));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS order_delivery_secrets (
  order_id uuid PRIMARY KEY REFERENCES orders(id) ON DELETE RESTRICT,
  otp_hash text NOT NULL,
  otp_ciphertext text NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  locked_until timestamptz,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_protection_acceptance_sla
  ON orders (created_at)
  WHERE protection_state = 'PAID_HELD';

CREATE INDEX IF NOT EXISTS idx_orders_protection_dispatch_sla
  ON orders (seller_accepted_at)
  WHERE protection_state = 'SELLER_ACCEPTED';

CREATE INDEX IF NOT EXISTS idx_orders_protection_settlement
  ON orders (settlement_release_at)
  WHERE protection_state = 'DELIVERED';

COMMIT;

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS thela_live_pass_expires_at timestamptz;

CREATE TABLE IF NOT EXISTS thela_daily_passes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thela_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  amount_paise integer NOT NULL DEFAULT 3000,
  payment_method text NOT NULL DEFAULT 'razorpay',
  gateway_order_id text,
  gateway_payment_id text,
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_thela_daily_passes_user_exp
  ON thela_daily_passes(thela_user_id, expires_at desc);

BEGIN;

ALTER TABLE stores
  ADD COLUMN IF NOT EXISTS business_type text NOT NULL DEFAULT 'proprietorship',
  ADD COLUMN IF NOT EXISTS pan_lookup_hash text,
  ADD COLUMN IF NOT EXISTS bank_account_lookup_hash text,
  ADD COLUMN IF NOT EXISTS ai_risk_level text NOT NULL DEFAULT 'MEDIUM',
  ADD COLUMN IF NOT EXISTS ai_risk_flags jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ai_review_summary text,
  ADD COLUMN IF NOT EXISTS razorpay_onboarding_status text NOT NULL DEFAULT 'missing',
  ADD COLUMN IF NOT EXISTS listing_tier text NOT NULL DEFAULT 'FREE',
  ADD COLUMN IF NOT EXISTS subscription_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS support_phone text,
  ADD COLUMN IF NOT EXISTS support_email citext,
  ADD COLUMN IF NOT EXISTS return_policy text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='stores_ai_risk_level_check' AND conrelid='stores'::regclass) THEN
    ALTER TABLE stores ADD CONSTRAINT stores_ai_risk_level_check CHECK (ai_risk_level IN ('LOW','MEDIUM','HIGH'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='stores_listing_tier_check' AND conrelid='stores'::regclass) THEN
    ALTER TABLE stores ADD CONSTRAINT stores_listing_tier_check CHECK (listing_tier IN ('FREE','PRO_DISCOVERY'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='stores_business_type_check' AND conrelid='stores'::regclass) THEN
    ALTER TABLE stores ADD CONSTRAINT stores_business_type_check CHECK (business_type IN ('individual','proprietorship','partnership','llp','private_limited','public_limited'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_stores_kyc_hash_lookup ON stores(pan_lookup_hash, bank_account_lookup_hash);
CREATE INDEX IF NOT EXISTS idx_stores_pro_discovery ON stores(listing_tier, subscription_expires_at, latitude, longitude)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS store_subscription_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  gateway_order_id text NOT NULL UNIQUE,
  gateway_payment_id text UNIQUE,
  amount_paise integer NOT NULL CHECK (amount_paise > 0),
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created','paid','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE TABLE IF NOT EXISTS store_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  question text NOT NULL,
  ai_reply text NOT NULL,
  seller_reply text,
  status text NOT NULL DEFAULT 'AI_ANSWERED',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_inquiries_status_check CHECK (status IN ('AI_ANSWERED','NEEDS_SELLER','SELLER_REPLIED'))
);

CREATE INDEX IF NOT EXISTS idx_store_inquiries_owner ON store_inquiries(store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_store_inquiries_buyer ON store_inquiries(buyer_id, created_at DESC);

ALTER TABLE support_tickets
  ADD COLUMN IF NOT EXISTS buyer_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS prior_order_status text,
  ADD COLUMN IF NOT EXISTS ai_triage_summary text,
  ADD COLUMN IF NOT EXISTS ai_recommended_action text,
  ADD COLUMN IF NOT EXISTS sla_deadline timestamptz,
  ADD COLUMN IF NOT EXISTS sla_alerted_at timestamptz,
  ADD COLUMN IF NOT EXISTS resolved_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resolution_note text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='support_tickets_ai_recommended_action_check' AND conrelid='support_tickets'::regclass) THEN
    ALTER TABLE support_tickets ADD CONSTRAINT support_tickets_ai_recommended_action_check
      CHECK (ai_recommended_action IS NULL OR ai_recommended_action IN ('REFUND_BUYER','PARTIAL_REFUND','RELEASE_TO_SELLER'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_support_tickets_sla_open ON support_tickets(sla_deadline)
  WHERE resolved_at IS NULL;

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES profiles(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS store_id uuid REFERENCES stores(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, created_at DESC)
  WHERE is_read = false;

COMMIT;

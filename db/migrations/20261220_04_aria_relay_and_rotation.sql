BEGIN;

CREATE TABLE IF NOT EXISTS ai_store_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  store_owner_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  customer_lang text NOT NULL DEFAULT 'en',
  question_text text NOT NULL,
  question_translated text,
  reply_text text,
  reply_translated text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'blocked')),
  moderation_status text NOT NULL DEFAULT 'clear' CHECK (moderation_status IN ('clear', 'warned', 'blocked')),
  moderation_note text,
  answered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_store_inquiries_store_status
  ON ai_store_inquiries (store_owner_user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_store_inquiries_customer_created
  ON ai_store_inquiries (customer_user_id, created_at DESC);

COMMIT;

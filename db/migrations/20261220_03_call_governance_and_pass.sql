BEGIN;

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS call_matrix_code text,
  ADD COLUMN IF NOT EXISTS call_number_rotated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS call_pass_expires_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_call_matrix_code
  ON profiles (call_matrix_code)
  WHERE call_matrix_code IS NOT NULL;

-- Backfill unique immutable matrix code for every existing profile
DO $$
DECLARE
  rec RECORD;
  candidate text;
  taken boolean;
BEGIN
  FOR rec IN SELECT id FROM profiles WHERE call_matrix_code IS NULL OR call_matrix_code = '' LOOP
    LOOP
      candidate := 'MX' || upper(substr(md5(random()::text || clock_timestamp()::text || rec.id::text), 1, 10));
      SELECT EXISTS (SELECT 1 FROM profiles WHERE call_matrix_code = candidate) INTO taken;
      EXIT WHEN NOT taken;
    END LOOP;
    UPDATE profiles SET call_matrix_code = candidate WHERE id = rec.id;
  END LOOP;
END $$;

-- Automatically assign a unique matrix code to every new profile
CREATE OR REPLACE FUNCTION assign_unique_call_matrix_code()
RETURNS trigger AS $$
DECLARE
  candidate text;
  taken boolean;
BEGIN
  IF NEW.call_matrix_code IS NULL OR NEW.call_matrix_code = '' THEN
    LOOP
      candidate := 'MX' || upper(substr(md5(random()::text || clock_timestamp()::text || coalesce(NEW.id::text, '')), 1, 10));
      SELECT EXISTS (SELECT 1 FROM profiles WHERE call_matrix_code = candidate) INTO taken;
      EXIT WHEN NOT taken;
    END LOOP;
    NEW.call_matrix_code := candidate;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_assign_call_matrix_code ON profiles;
CREATE TRIGGER trg_profiles_assign_call_matrix_code
  BEFORE INSERT ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION assign_unique_call_matrix_code();

-- History of rotated BlipOut call numbers (preserved permanently for audit / admin)
CREATE TABLE IF NOT EXISTS call_number_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  call_number text NOT NULL,
  matrix_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_call_number_history_user_created
  ON call_number_history (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_call_number_history_number
  ON call_number_history (call_number);

-- Governance columns on voice_calls
ALTER TABLE voice_calls
  ADD COLUMN IF NOT EXISTS order_id uuid,
  ADD COLUMN IF NOT EXISTS ai_approved boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS moderation_status text NOT NULL DEFAULT 'clear',
  ADD COLUMN IF NOT EXISTS moderation_note text;

CREATE INDEX IF NOT EXISTS idx_voice_calls_order_created
  ON voice_calls (order_id, created_at DESC)
  WHERE order_id IS NOT NULL;

-- Replay-proof ledger for ₹29 / 7-day same-role Call Pass purchases
CREATE TABLE IF NOT EXISTS call_pass_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  razorpay_order_id text NOT NULL UNIQUE,
  razorpay_payment_id text NOT NULL UNIQUE,
  amount_paise integer NOT NULL,
  days integer NOT NULL DEFAULT 7,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_call_pass_purchases_user_created
  ON call_pass_purchases (user_id, created_at DESC);

COMMIT;

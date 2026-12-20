BEGIN;

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS call_number text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_call_number
  ON profiles (call_number)
  WHERE call_number IS NOT NULL;

-- Backfill unique 8-digit call numbers (digits only, avoiding 10000000 reserved for Aria)
DO $$
DECLARE
  rec RECORD;
  candidate text;
  taken boolean;
BEGIN
  FOR rec IN SELECT id FROM profiles WHERE call_number IS NULL LOOP
    LOOP
      candidate := lpad((20000000 + floor(random() * 79999999))::bigint::text, 8, '0');
      SELECT EXISTS (SELECT 1 FROM profiles WHERE call_number = candidate) INTO taken;
      EXIT WHEN NOT taken AND candidate <> '10000000';
    END LOOP;
    UPDATE profiles SET call_number = candidate WHERE id = rec.id;
  END LOOP;
END $$;

-- Automatically assign a guaranteed-unique 8-digit call_number to EVERY new profile
CREATE OR REPLACE FUNCTION assign_unique_call_number()
RETURNS trigger AS $$
DECLARE
  candidate text;
  taken boolean;
BEGIN
  IF NEW.call_number IS NULL OR NEW.call_number = '' OR NEW.call_number = '10000000' THEN
    LOOP
      candidate := lpad((20000000 + floor(random() * 79999999))::bigint::text, 8, '0');
      SELECT EXISTS (SELECT 1 FROM profiles WHERE call_number = candidate) INTO taken;
      EXIT WHEN NOT taken AND candidate <> '10000000';
    END LOOP;
    NEW.call_number := candidate;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_assign_call_number ON profiles;
CREATE TRIGGER trg_profiles_assign_call_number
  BEFORE INSERT ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION assign_unique_call_number();

CREATE TABLE IF NOT EXISTS voice_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  caller_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  callee_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  call_type text NOT NULL DEFAULT 'audio' CHECK (call_type IN ('audio', 'video')),
  status text NOT NULL DEFAULT 'ringing' CHECK (status IN ('ringing', 'active', 'ended', 'rejected', 'missed')),
  started_at timestamptz NOT NULL DEFAULT now(),
  answered_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_voice_calls_callee_status
  ON voice_calls (callee_user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_voice_calls_caller_created
  ON voice_calls (caller_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS voice_call_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id uuid NOT NULL REFERENCES voice_calls(id) ON DELETE CASCADE,
  sender_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  signal_type text NOT NULL CHECK (signal_type IN ('offer', 'answer', 'ice', 'end', 'reject')),
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_voice_call_signals_call_created
  ON voice_call_signals (call_id, created_at ASC);

COMMIT;

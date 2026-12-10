-- Migration: Thela 100m proximity notifications, customer-thela chat & voice signaling, and thela specials
-- Created: 2026-12-10

BEGIN;

ALTER TABLE thela_followers
  ADD COLUMN IF NOT EXISTS notify_radius_meters integer NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS last_notified_at timestamptz;

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS thela_specials jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS thela_specials_updated_at timestamptz;

CREATE TABLE IF NOT EXISTS thela_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thela_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  customer_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  sender_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  sender_role text NOT NULL,
  message_type text NOT NULL DEFAULT 'text',
  message_text text,
  payload_json jsonb DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_thela_messages_thread
  ON thela_messages(thela_user_id, customer_user_id, created_at asc);

CREATE INDEX IF NOT EXISTS idx_thela_messages_unread
  ON thela_messages(thela_user_id, read_at)
  WHERE read_at IS NULL;

COMMIT;

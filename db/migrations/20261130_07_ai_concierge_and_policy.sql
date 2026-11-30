BEGIN;

CREATE TABLE IF NOT EXISTS ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('customer','store_owner')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','needs_human_admin','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_conversation_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  author_type text NOT NULL CHECK (author_type IN ('user','assistant','system')),
  content text NOT NULL CHECK (length(content) <= 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_conversations_owner_updated ON ai_conversations(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_conversation_messages_order ON ai_conversation_messages(conversation_id, created_at DESC);

ALTER TABLE support_tickets
  ADD COLUMN IF NOT EXISTS claimed_amount_paise integer,
  ADD COLUMN IF NOT EXISTS ai_resolution_action text,
  ADD COLUMN IF NOT EXISTS ai_resolved_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_support_tickets_ai_resolution
  ON support_tickets(created_at)
  WHERE resolved_at IS NULL AND order_id IS NOT NULL;

COMMIT;

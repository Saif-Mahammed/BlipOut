CREATE TABLE IF NOT EXISTS store_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  customer_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  sender_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  sender_role text NOT NULL CHECK (sender_role IN ('store_owner', 'customer')),
  message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'call_offer', 'call_answer', 'call_ice', 'call_end', 'call_reject')),
  message_text text,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_store_messages_thread
  ON store_messages(store_id, customer_user_id, created_at asc);

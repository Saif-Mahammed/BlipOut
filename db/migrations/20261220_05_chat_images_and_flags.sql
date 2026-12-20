BEGIN;

-- Allow 'image' message type on store_messages and thela_messages
ALTER TABLE store_messages DROP CONSTRAINT IF EXISTS store_messages_message_type_check;
ALTER TABLE store_messages
  ADD CONSTRAINT store_messages_message_type_check
  CHECK (message_type = ANY (ARRAY['text'::text, 'image'::text, 'call_offer'::text, 'call_answer'::text, 'call_ice'::text, 'call_end'::text, 'call_reject'::text]));

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'thela_messages'
  ) THEN
    ALTER TABLE thela_messages DROP CONSTRAINT IF EXISTS thela_messages_message_type_check;
    ALTER TABLE thela_messages
      ADD CONSTRAINT thela_messages_message_type_check
      CHECK (message_type = ANY (ARRAY['text'::text, 'image'::text, 'call_offer'::text, 'call_answer'::text, 'call_ice'::text, 'call_end'::text, 'call_reject'::text]));
  END IF;
END $$;

-- Seed Telegram-controllable live flags in platform_config
INSERT INTO platform_config (key, category, value, value_type, description, updated_at)
VALUES
  ('calls_enabled', 'calls', 'true', 'string', 'Global toggle for BlipOut voice calling (managed via Telegram)', now()),
  ('video_calls_enabled', 'calls', 'true', 'string', 'Global toggle for Thela & Delivery video calling (managed via Telegram)', now()),
  ('strict_chat_moderation', 'calls', 'true', 'string', 'Auto-block phone/WhatsApp/UPI/off-app cash leaks in chats (managed via Telegram)', now())
ON CONFLICT (key) DO NOTHING;

COMMIT;

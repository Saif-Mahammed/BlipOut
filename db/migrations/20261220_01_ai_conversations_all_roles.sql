BEGIN;

ALTER TABLE ai_conversations
  DROP CONSTRAINT IF EXISTS ai_conversations_role_check;

ALTER TABLE ai_conversations
  ADD CONSTRAINT ai_conversations_role_check
  CHECK (role IN ('customer', 'store_owner', 'thela_vendor', 'local_mobility_provider', 'admin'));

COMMIT;

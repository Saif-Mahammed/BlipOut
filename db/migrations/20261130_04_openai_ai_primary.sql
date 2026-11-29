-- Make OpenAI the primary AI provider with Gemini as a fallback.
-- Created: 2026-11-30

BEGIN;

UPDATE platform_config
SET value = 'openai', updated_at = now()
WHERE key = 'ai_scan_provider';

UPDATE platform_config
SET value = 'gemini', updated_at = now()
WHERE key = 'ai_scan_fallback_provider';

COMMIT;

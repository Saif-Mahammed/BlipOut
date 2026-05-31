insert into feature_flags (key, is_enabled, description)
values (
  'ai_context_redis_enabled',
  false,
  'Store short-lived assistant conversation context in Redis.'
)
on conflict (key) do nothing;

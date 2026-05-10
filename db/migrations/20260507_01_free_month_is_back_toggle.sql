insert into platform_config (key, category, value, value_type, description, is_critical)
values
  ('free_month_is_back_enabled','LAUNCH','true','boolean','Controls the public Free Month Is Back launch offer banner and activation messaging.',true)
on conflict (key) do update
set category=excluded.category,
    value_type=excluded.value_type,
    description=excluded.description,
    is_critical=excluded.is_critical,
    updated_at=now();

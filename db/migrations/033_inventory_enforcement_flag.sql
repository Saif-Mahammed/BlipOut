insert into feature_flags (key, description, is_enabled)
values
  ('inventory_enforcement_enabled', 'Validate and decrement product stock during order placement.', false)
on conflict (key) do update
set description = excluded.description,
    is_enabled = false,
    updated_at = now();

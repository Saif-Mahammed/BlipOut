alter table categories
  add column if not exists icon_emoji text default null,
  add column if not exists is_active boolean default true;

insert into feature_flags (key, description, is_enabled)
values
  ('product_categories_enabled', 'Enable backend-managed product categories and customer category chips.', false)
on conflict (key) do update
set description = excluded.description,
    is_enabled = false,
    updated_at = now();

create index if not exists idx_categories_active_name
  on categories(is_active, name);

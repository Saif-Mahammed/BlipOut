alter table products
  add column if not exists age_restricted boolean not null default false;

insert into feature_flags (key, is_enabled, description)
values (
  'age_verification_enabled',
  false,
  'Require an age confirmation gate before customers add age-restricted items to cart.'
)
on conflict (key) do nothing;

create index if not exists idx_products_age_restricted
  on products(age_restricted)
  where age_restricted = true;

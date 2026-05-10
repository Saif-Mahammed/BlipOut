alter table delivery_partners
  add column if not exists last_latitude numeric(10,7),
  add column if not exists last_longitude numeric(10,7),
  add column if not exists last_location_at timestamptz,
  add column if not exists rating_count integer not null default 0;

alter table stores
  add column if not exists rating_avg numeric(4,2) not null default 0,
  add column if not exists rating_count integer not null default 0;

alter table profiles
  add column if not exists rating_avg numeric(4,2) not null default 0,
  add column if not exists rating_count integer not null default 0;

create index if not exists idx_delivery_partners_live_assignment
  on delivery_partners(is_available, status, is_blocklisted, last_location_at desc);

create index if not exists idx_reviews_public_targets
  on reviews(store_id, delivery_partner_id, status, is_visible, created_at desc)
  where deleted_at is null;

alter table reviews
  add column if not exists vendor_user_id uuid references profiles(id) on delete cascade,
  add column if not exists helpful_count integer not null default 0;

create index if not exists idx_reviews_vendor_user
  on reviews(vendor_user_id, status, is_visible, created_at desc)
  where deleted_at is null;

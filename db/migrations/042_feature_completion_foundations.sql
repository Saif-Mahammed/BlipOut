insert into feature_flags (key, is_enabled, description)
values
  ('smart_search_enabled', false, 'Enable unified store and product instant search.'),
  ('wishlist_enabled', false, 'Enable customer saved product wishlists.'),
  ('store_badges_enabled', false, 'Show admin-managed store verification badges.'),
  ('session_management_enabled', false, 'Enable logged-in devices management.'),
  ('voice_search_enabled', false, 'Enable browser-native voice search.'),
  ('barcode_scan_enabled', false, 'Enable browser-native barcode scanning.'),
  ('community_donations_enabled', false, 'Enable checkout donations to local causes.'),
  ('store_events_enabled', false, 'Enable hyper-local store event cards.'),
  ('store_pickup_enabled', false, 'Enable walk-in pickup order fulfillment.'),
  ('carbon_savings_enabled', false, 'Enable local carbon savings cards.'),
  ('group_buy_enabled', false, 'Enable community group-buy campaigns.'),
  ('rider_safety_checkin_enabled', false, 'Enable rider safety check-ins.'),
  ('neighborhood_activity_enabled', false, 'Enable anonymized neighborhood activity feed.'),
  ('blipscore_enabled', false, 'Enable locality BlipScore display.'),
  ('thela_heatmap_enabled', false, 'Enable demand heatmap for thela vendors.')
on conflict (key) do nothing;

alter table orders
  add column if not exists tip_amount_paise bigint default 0,
  add column if not exists fulfillment_type text default 'delivery',
  add column if not exists scheduled_for timestamptz default null;

alter table stores
  add column if not exists store_hours jsonb default '{}'::jsonb,
  add column if not exists verification_badges text[] default '{}'::text[];

alter table products
  add column if not exists barcode text default null,
  add column if not exists flash_price_paise bigint default null,
  add column if not exists flash_ends_at timestamptz default null;

alter table profiles
  add column if not exists referral_code text default null,
  add column if not exists referred_by_user_id uuid default null references profiles(id) on delete set null;

alter table community_posts
  add column if not exists moderation_status text default 'approved';

alter table localities
  add column if not exists blipscore integer default 0;

create unique index if not exists idx_profiles_referral_code
  on profiles(upper(referral_code))
  where referral_code is not null;

create table if not exists wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  store_id uuid references stores(id) on delete cascade,
  added_at timestamptz not null default now(),
  unique(user_id, product_id)
);

create table if not exists referral_events (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references profiles(id) on delete cascade,
  referee_id uuid not null references profiles(id) on delete cascade,
  status text not null default 'pending',
  credited_at timestamptz default null,
  created_at timestamptz not null default now(),
  unique(referrer_id, referee_id)
);

create table if not exists partner_ratings (
  id uuid primary key default gen_random_uuid(),
  partner_user_id uuid not null references profiles(id) on delete cascade,
  order_id uuid references orders(id) on delete set null,
  rating_user_id uuid not null references profiles(id) on delete cascade,
  rating integer not null default 5,
  comment text default null,
  created_at timestamptz not null default now(),
  unique(order_id, rating_user_id)
);

create table if not exists store_events (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  title text not null,
  description text not null default '',
  event_at timestamptz not null default now(),
  radius_km numeric(5,2) not null default 2,
  expires_at timestamptz not null default now() + interval '24 hours',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists community_donations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete set null,
  order_id uuid references orders(id) on delete set null,
  amount_paise bigint not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists group_buy_campaigns (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  store_id uuid not null references stores(id) on delete cascade,
  discount_percent integer not null default 15,
  min_participants integer not null default 10,
  current_count integer not null default 0,
  expires_at timestamptz not null,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table if not exists partner_safety_checkins (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references delivery_partners(id) on delete cascade,
  order_id uuid references orders(id) on delete set null,
  sent_at timestamptz not null default now(),
  confirmed_at timestamptz default null,
  escalated_at timestamptz default null
);

create table if not exists user_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  token_jti text,
  device_hint text not null default 'Unknown device',
  ip_address inet,
  last_used_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_wishlists_user_added on wishlists(user_id, added_at desc);
create index if not exists idx_products_barcode on products(upper(barcode)) where barcode is not null;
create index if not exists idx_store_events_active on store_events(is_active, expires_at);
create index if not exists idx_group_buy_status_expires on group_buy_campaigns(status, expires_at);
create index if not exists idx_user_sessions_user_last_used on user_sessions(user_id, last_used_at desc);

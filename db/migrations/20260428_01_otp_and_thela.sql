create table if not exists email_otps (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  otp_hash text not null,
  purpose text not null default 'signup',
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_email_otps_email on email_otps(email);

alter table profiles
  add column if not exists email_verified boolean not null default false,
  add column if not exists phone text,
  add column if not exists subscription_status text,
  add column if not exists subscription_expires_at timestamptz,
  add column if not exists is_broadcasting boolean not null default false,
  add column if not exists broadcast_lat numeric(10,7),
  add column if not exists broadcast_lon numeric(10,7),
  add column if not exists broadcast_started_at timestamptz;

create table if not exists thela_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id),
  razorpay_payment_id text unique,
  amount_paise integer not null,
  gst_paise integer not null,
  status text not null default 'pending',
  period_start timestamptz,
  period_end timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists store_onboarding_payments (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id),
  user_id uuid not null references profiles(id),
  razorpay_payment_id text unique,
  amount_paise integer not null,
  gst_paise integer not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists thela_followers (
  id uuid primary key default gen_random_uuid(),
  thela_user_id uuid not null references profiles(id),
  follower_user_id uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  unique(thela_user_id, follower_user_id)
);

create table if not exists thela_stop_requests (
  id uuid primary key default gen_random_uuid(),
  thela_user_id uuid not null references profiles(id),
  customer_user_id uuid not null references profiles(id),
  status text not null default 'pending',
  customer_lat numeric(10,7),
  customer_lon numeric(10,7),
  created_at timestamptz not null default now()
);

create table if not exists notification_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  event_type text not null,
  title text not null,
  body text,
  data_json jsonb default '{}',
  sent_at timestamptz not null default now(),
  delivered boolean default false
);

alter table orders
  add column if not exists pickup_photo_url text,
  add column if not exists dropoff_photo_url text,
  add column if not exists pickup_photo_at timestamptz,
  add column if not exists dropoff_photo_at timestamptz,
  add column if not exists convenience_fee numeric(12,2) not null default 0;

create table if not exists tnc_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id),
  role text not null,
  version text not null default '1.0',
  accepted_at timestamptz not null default now(),
  ip_address text,
  user_agent text,
  unique(user_id, role, version)
);

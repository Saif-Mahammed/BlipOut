-- Store product tier pricing: 100 free, 101-200 Rs 200, 201-400 Rs 300, ... up to 2000 for Rs 1100
alter table stores
  add column if not exists product_tier text not null default 'free',
  add column if not exists product_limit integer not null default 100,
  add column if not exists product_tier_expires_at timestamptz;

create table if not exists store_product_tier_payments (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  owner_user_id uuid not null references profiles(id) on delete cascade,
  tier_key text not null,
  product_limit integer not null,
  amount_rupees numeric(10, 2) not null,
  amount_paise integer not null,
  razorpay_order_id text,
  razorpay_payment_id text,
  status text not null default 'created',
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists idx_store_product_tier_payments_store
  on store_product_tier_payments(store_id, created_at desc);

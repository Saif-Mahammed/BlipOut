alter table stores
  add column if not exists razorpay_route_account_id text,
  add column if not exists payout_setup_status text not null default 'missing',
  add column if not exists payout_account_name text,
  add column if not exists payout_upi_id text,
  add column if not exists payout_bank_account_last4 text,
  add column if not exists payout_ifsc_last4 text,
  add column if not exists payout_setup_updated_at timestamptz,
  add column if not exists payout_setup_completed_at timestamptz,
  add column if not exists payout_metadata_json jsonb not null default '{}'::jsonb;

alter table profiles
  add column if not exists razorpay_route_account_id text,
  add column if not exists payout_setup_status text not null default 'missing',
  add column if not exists payout_account_name text,
  add column if not exists payout_upi_id text,
  add column if not exists payout_bank_account_last4 text,
  add column if not exists payout_ifsc_last4 text,
  add column if not exists payout_setup_updated_at timestamptz,
  add column if not exists payout_setup_completed_at timestamptz,
  add column if not exists payout_metadata_json jsonb not null default '{}'::jsonb;

alter table orders
  add column if not exists payment_flow text not null default 'wallet_ledger',
  add column if not exists gateway_order_id text,
  add column if not exists gateway_payment_id text,
  add column if not exists gateway_transfer_id text,
  add column if not exists gateway_transfer_status text,
  add column if not exists gateway_verified_at timestamptz,
  add column if not exists gateway_metadata_json jsonb not null default '{}'::jsonb;

create table if not exists product_reservations (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  store_id uuid not null references stores(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  status text not null default 'pending',
  expires_at timestamptz not null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_stores_route_account on stores(razorpay_route_account_id);
create index if not exists idx_profiles_route_account on profiles(razorpay_route_account_id);
create index if not exists idx_orders_gateway_order on orders(gateway_order_id);
create index if not exists idx_orders_gateway_payment on orders(gateway_payment_id);
create index if not exists idx_product_reservations_product_status on product_reservations(product_id, status, expires_at);
create index if not exists idx_product_reservations_user on product_reservations(user_id, created_at desc);
create index if not exists idx_product_reservations_store on product_reservations(store_id, created_at desc);

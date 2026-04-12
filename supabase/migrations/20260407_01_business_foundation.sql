create extension if not exists pgcrypto;
create extension if not exists citext;

create table if not exists roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  label text not null,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  kinde_user_id text not null unique,
  email citext not null unique,
  full_name text not null,
  phone text,
  avatar_url text,
  default_role text not null default 'customer',
  wallet_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  role_id uuid not null references roles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, role_id)
);

create table if not exists localities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text not null,
  state text not null,
  pincode text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists user_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  label text,
  address_line_1 text not null,
  address_line_2 text,
  locality text not null,
  city text not null,
  state text not null,
  pincode text not null,
  latitude numeric(10, 7),
  longitude numeric(10, 7),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists stores (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references profiles(id) on delete restrict,
  business_name text not null,
  legal_name text not null,
  description text,
  phone text not null,
  email citext not null,
  locality_id uuid references localities(id) on delete set null,
  address_line_1 text not null,
  address_line_2 text,
  locality_name text not null,
  city text not null,
  state text not null,
  pincode text not null,
  latitude numeric(10, 7),
  longitude numeric(10, 7),
  gst_registered boolean not null default false,
  gstin text,
  billing_address text not null,
  is_active boolean not null default false,
  visibility_active boolean not null default false,
  visibility_start_at timestamptz,
  visibility_end_at timestamptz,
  onboarding_status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists store_memberships (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  membership_role text not null default 'owner',
  created_at timestamptz not null default now(),
  unique (store_id, user_id)
);

create table if not exists store_documents (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  type text not null,
  file_url text not null,
  verified_by uuid references profiles(id) on delete set null,
  verified_at timestamptz,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  parent_id uuid references categories(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores(id) on delete cascade,
  category_id uuid references categories(id) on delete set null,
  name text not null,
  slug text not null,
  description text,
  sku text,
  price numeric(12, 2) not null,
  compare_price numeric(12, 2),
  stock_qty integer not null default 0,
  unit text not null,
  image_url text,
  is_active boolean not null default true,
  is_featured boolean not null default false,
  gst_rate numeric(5, 2) not null default 0,
  gst_mode text not null default 'no_gst',
  listing_fee_paid boolean not null default false,
  visibility_status text not null default 'hidden',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (store_id, slug)
);

create table if not exists product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  image_url text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists product_boosts (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  payment_id uuid,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists delivery_partners (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references profiles(id) on delete cascade,
  phone text not null,
  vehicle_type text,
  id_proof_url text,
  status text not null default 'pending',
  payout_mode text not null default 'fixed',
  payout_rate numeric(12, 2) not null default 0,
  is_available boolean not null default false,
  rating_avg numeric(4, 2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid not null references profiles(id) on delete restrict,
  store_id uuid not null references stores(id) on delete restrict,
  delivery_partner_id uuid references delivery_partners(id) on delete set null,
  address_id uuid not null references user_addresses(id) on delete restrict,
  status text not null default 'pending',
  subtotal numeric(12, 2) not null default 0,
  product_tax_total numeric(12, 2) not null default 0,
  delivery_fee numeric(12, 2) not null default 0,
  platform_fee numeric(12, 2) not null default 0,
  platform_fee_tax numeric(12, 2) not null default 0,
  discount_total numeric(12, 2) not null default 0,
  grand_total numeric(12, 2) not null default 0,
  payment_status text not null default 'pending',
  payment_method text not null,
  paid_via_wallet_amount numeric(12, 2) not null default 0,
  paid_via_gateway_amount numeric(12, 2) not null default 0,
  store_payout_amount numeric(12, 2) not null default 0,
  delivery_partner_payout_amount numeric(12, 2) not null default 0,
  platform_revenue_amount numeric(12, 2) not null default 0,
  placed_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  product_name_snapshot text not null,
  unit_price numeric(12, 2) not null,
  quantity integer not null,
  gst_rate_snapshot numeric(5, 2) not null default 0,
  gst_mode_snapshot text not null default 'no_gst',
  tax_amount numeric(12, 2) not null default 0,
  total_amount numeric(12, 2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  status text not null,
  note text,
  changed_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists order_comments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  author_user_id uuid not null references profiles(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists order_proofs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  proof_type text not null,
  uploaded_by_user_id uuid not null references profiles(id) on delete cascade,
  delivery_partner_id uuid references delivery_partners(id) on delete set null,
  file_url text not null,
  mime_type text,
  captured_at timestamptz not null,
  note text,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references profiles(id) on delete cascade,
  current_balance numeric(12, 2) not null default 0,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references wallets(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  direction text not null,
  transaction_type text not null,
  reference_type text,
  reference_id uuid,
  amount numeric(12, 2) not null,
  opening_balance numeric(12, 2) not null,
  closing_balance numeric(12, 2) not null,
  status text not null default 'paid',
  note text,
  created_at timestamptz not null default now()
);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete set null,
  user_id uuid not null references profiles(id) on delete restrict,
  store_id uuid references stores(id) on delete set null,
  payment_purpose text not null,
  gateway_provider text,
  gateway_txn_id text,
  amount numeric(12, 2) not null,
  tax_amount numeric(12, 2) not null default 0,
  total_amount numeric(12, 2) not null,
  currency text not null default 'INR',
  status text not null default 'pending',
  paid_at timestamptz,
  reference_type text,
  reference_id uuid,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists disputes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  raised_by_user_id uuid not null references profiles(id) on delete cascade,
  dispute_type text not null,
  description text not null,
  status text not null default 'opened',
  refund_amount numeric(12, 2) not null default 0,
  resolution_summary text,
  admin_notes text,
  resolved_by uuid references profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists dispute_messages (
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references disputes(id) on delete cascade,
  sender_user_id uuid not null references profiles(id) on delete cascade,
  message text not null,
  attachment_url text,
  created_at timestamptz not null default now()
);

create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  order_id uuid references orders(id) on delete set null,
  store_id uuid references stores(id) on delete set null,
  product_id uuid references products(id) on delete set null,
  delivery_partner_id uuid references delivery_partners(id) on delete set null,
  rating integer not null,
  comment text,
  status text not null default 'published',
  is_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  store_id uuid references stores(id) on delete cascade,
  product_id uuid references products(id) on delete cascade,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists feature_flags (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  description text,
  is_enabled boolean not null default false,
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists app_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value text,
  value_json jsonb,
  value_type text not null default 'string',
  description text,
  is_active boolean not null default true,
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists fee_configurations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  fee_type text not null,
  amount numeric(12, 2),
  percentage numeric(8, 2),
  tax_applicable boolean not null default false,
  tax_rate numeric(5, 2) not null default 0,
  is_active boolean not null default true,
  metadata_json jsonb not null default '{}'::jsonb,
  updated_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists tax_configurations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  is_enabled boolean not null default false,
  rate numeric(5, 2) not null default 0,
  metadata_json jsonb not null default '{}'::jsonb,
  updated_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references profiles(id) on delete set null,
  entity_type text not null,
  entity_id uuid,
  action text not null,
  before_json jsonb,
  after_json jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_profiles_email on profiles(email);
create index if not exists idx_user_addresses_user_id on user_addresses(user_id);
create index if not exists idx_stores_locality on stores(locality_id);
create index if not exists idx_stores_visibility on stores(is_active, visibility_active, onboarding_status);
create index if not exists idx_products_store on products(store_id, is_active, visibility_status);
create index if not exists idx_orders_user on orders(user_id, created_at desc);
create index if not exists idx_orders_store on orders(store_id, status);
create index if not exists idx_order_proofs_order on order_proofs(order_id, proof_type);
create index if not exists idx_wallet_transactions_wallet on wallet_transactions(wallet_id, created_at desc);
create index if not exists idx_payments_purpose on payments(payment_purpose, status);
create index if not exists idx_disputes_order on disputes(order_id, status);
create index if not exists idx_reviews_store on reviews(store_id, status);
create unique index if not exists idx_favorites_unique_store
  on favorites(user_id, store_id)
  where store_id is not null and deleted_at is null;
create unique index if not exists idx_favorites_unique_product
  on favorites(user_id, product_id)
  where product_id is not null and deleted_at is null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'product_boosts_payment_id_fkey'
  ) then
    alter table product_boosts
      add constraint product_boosts_payment_id_fkey
      foreign key (payment_id)
      references payments(id)
      on delete set null;
  end if;
end $$;

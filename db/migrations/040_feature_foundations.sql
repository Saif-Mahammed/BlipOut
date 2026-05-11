insert into feature_flags (key, is_enabled, description)
values
  ('live_eta_enabled', false, 'Show live ETA countdowns on active orders.'),
  ('one_tap_reorder_enabled', false, 'Allow customers to reorder delivered orders.'),
  ('delivery_tips_enabled', false, 'Allow customer delivery partner tips in checkout.'),
  ('loyalty_coins_enabled', false, 'Enable BlipCoins accrual and redemption.'),
  ('store_hours_enabled', false, 'Use store operating hours for ordering availability.'),
  ('notify_me_enabled', false, 'Allow back-in-stock and store-open alerts.'),
  ('order_scheduling_enabled', false, 'Allow customers to choose a delivery time.'),
  ('flash_deals_enabled', false, 'Show flash deal collections.'),
  ('referrals_enabled', false, 'Enable referral wallet cashback flows.'),
  ('spending_analytics_enabled', false, 'Show customer spending analytics.'),
  ('store_analytics_enabled', false, 'Show seller analytics surfaces.'),
  ('abandoned_cart_recovery_enabled', false, 'Send one WhatsApp reminder for stale carts.'),
  ('database_cart_enabled', false, 'Persist carts in the backend database.'),
  ('partner_earnings_enabled', false, 'Show delivery partner earnings dashboard.'),
  ('partner_rating_enabled', false, 'Allow customers to rate delivery partners.'),
  ('dispute_photo_attachments_enabled', false, 'Allow dispute photo attachments.'),
  ('pdf_invoice_enabled', false, 'Generate PDF invoices with a free JS renderer.'),
  ('store_menu_qr_enabled', false, 'Generate QR codes for public store menus.'),
  ('announcement_banner_enabled', false, 'Show platform announcement banners.'),
  ('coupon_admin_ui_enabled', false, 'Enable admin coupon management UI.'),
  ('vendor_self_delivery_enabled', false, 'Allow stores to mark self-delivery orders delivered.'),
  ('bulk_product_csv_enabled', false, 'Allow sellers to bulk upload products by CSV.'),
  ('thela_expiry_reminders_enabled', false, 'Send thela subscription expiry reminders.'),
  ('community_moderation_enabled', false, 'Enable admin moderation for community posts.'),
  ('active_devices_enabled', false, 'Show active login devices.'),
  ('barcode_lookup_enabled', false, 'Enable camera barcode lookup.'),
  ('cursor_order_pagination_enabled', false, 'Use cursor pagination for order history.')
on conflict (key) do nothing;

create table if not exists user_carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  status text not null default 'active',
  last_activity_at timestamptz not null default now(),
  abandoned_reminder_sent_at timestamptz default null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, status)
);

create table if not exists user_cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references user_carts(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  store_id uuid references stores(id) on delete set null,
  quantity integer not null default 1,
  unit_price_snapshot numeric(12,2) not null default 0,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(cart_id, product_id)
);

create table if not exists loyalty_accounts (
  user_id uuid primary key references profiles(id) on delete cascade,
  coin_balance integer not null default 0,
  lifetime_earned integer not null default 0,
  lifetime_redeemed integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists referral_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  code text not null unique,
  reward_status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists back_in_stock_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  product_id uuid references products(id) on delete cascade,
  store_id uuid references stores(id) on delete cascade,
  alert_type text not null default 'back_in_stock',
  notified_at timestamptz default null,
  created_at timestamptz not null default now()
);

create table if not exists flash_deals (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  discount_percent integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists platform_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  starts_at timestamptz not null default now(),
  ends_at timestamptz default null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_carts_user_activity on user_carts(user_id, last_activity_at desc);
create index if not exists idx_back_in_stock_pending on back_in_stock_alerts(product_id, notified_at) where notified_at is null;
create index if not exists idx_flash_deals_active_window on flash_deals(is_active, starts_at, ends_at);

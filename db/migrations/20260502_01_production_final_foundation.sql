create table if not exists platform_config (
  key text primary key,
  category text not null,
  value text,
  value_json jsonb,
  value_type text not null default 'string',
  description text,
  is_critical boolean not null default false,
  previous_value text,
  previous_value_json jsonb,
  updated_by text not null default 'Saif',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists config_audit_logs (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  previous_value text,
  next_value text,
  previous_value_json jsonb,
  next_value_json jsonb,
  changed_by text not null default 'Saif',
  comment text,
  created_at timestamptz not null default now()
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid,
  title text not null,
  body text,
  type text not null default 'general',
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  push_sent boolean not null default false,
  push_sent_at timestamptz,
  data_json jsonb not null default '{}'::jsonb
);

create table if not exists vendor_scan_log (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null,
  vendor_type text not null,
  scanned_at timestamptz not null default now(),
  provider_used text not null,
  was_free boolean not null default true,
  amount_charged numeric(12,2) not null default 0,
  confidence text,
  product_name_detected text,
  success boolean not null default false
);

create table if not exists approved_locations (
  id text primary key,
  city text not null,
  state text not null,
  country text not null default 'India',
  center_lat numeric(10,7) not null,
  center_lng numeric(10,7) not null,
  radius_km numeric(8,2) not null default 15,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists location_overrides (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid not null,
  reason text not null,
  granted_by text not null default 'super_admin',
  granted_at timestamptz not null default now(),
  unique(entity_type, entity_id)
);

create table if not exists blocklist_entries (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid not null,
  reason text not null,
  internal_notes text,
  is_active boolean not null default true,
  blocklisted_by text not null default 'super_admin',
  blocklisted_at timestamptz not null default now(),
  unblocked_by text,
  unblocked_at timestamptz
);

create table if not exists vendor_photos (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references stores(id) on delete cascade,
  photo_type text not null,
  url text not null,
  status text not null default 'PENDING',
  rejection_reason text,
  uploaded_at timestamptz not null default now(),
  reviewed_by text,
  reviewed_at timestamptz
);

create table if not exists financial_ledger (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete set null,
  vendor_id uuid references stores(id) on delete set null,
  customer_id uuid references profiles(id) on delete set null,
  ledger_type text not null,
  amount numeric(12,2) not null,
  direction text not null,
  description text,
  status text not null default 'PENDING',
  created_at timestamptz not null default now()
);

create table if not exists settlements (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references stores(id) on delete cascade,
  amount numeric(12,2) not null,
  status text not null default 'PENDING',
  period_start timestamptz not null,
  period_end timestamptz not null,
  paid_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  entity_type text,
  entity_id uuid,
  before_json jsonb,
  after_json jsonb,
  actor text not null default 'Saif',
  created_at timestamptz not null default now()
);

alter table stores
  add column if not exists vendor_type text not null default 'KIRANA',
  add column if not exists status text not null default 'REGISTERED',
  add column if not exists is_blocklisted boolean not null default false,
  add column if not exists photos_approved boolean not null default false,
  add column if not exists required_photos_uploaded boolean not null default false,
  add column if not exists profile_complete boolean not null default false,
  add column if not exists self_delivery_enabled boolean not null default false,
  add column if not exists monthly_free_scans_used integer not null default 0,
  add column if not exists monthly_scan_reset_date date,
  add column if not exists ai_scan_override_json jsonb not null default '{}'::jsonb;

alter table delivery_partners
  add column if not exists area text,
  add column if not exists is_blocklisted boolean not null default false,
  add column if not exists must_change_password boolean not null default false;

alter table orders
  add column if not exists items_total numeric(12,2) not null default 0,
  add column if not exists delivery_distance_meters integer,
  add column if not exists delivery_unit_meters_snapshot integer,
  add column if not exists delivery_unit_price_snapshot numeric(12,2),
  add column if not exists delivery_fee_raw numeric(12,2),
  add column if not exists delivery_fee_final numeric(12,2),
  add column if not exists delivery_fee_cap_snapshot numeric(12,2),
  add column if not exists commission_rate_snapshot numeric(8,2) not null default 0,
  add column if not exists vendor_commission numeric(12,2) not null default 0,
  add column if not exists vendor_net_earning numeric(12,2) not null default 0,
  add column if not exists platform_earning numeric(12,2) not null default 0,
  add column if not exists vendor_type_snapshot text,
  add column if not exists pickup_proof_url text,
  add column if not exists pickup_proof_uploaded_at timestamptz,
  add column if not exists delivery_proof_url text,
  add column if not exists delivery_proof_uploaded_at timestamptz;

alter table disputes
  add column if not exists customer_id uuid references profiles(id) on delete set null,
  add column if not exists vendor_id uuid references stores(id) on delete set null,
  add column if not exists reason text,
  add column if not exists proof_url text,
  add column if not exists resolution_type text;

create index if not exists idx_platform_config_category on platform_config(category);
create index if not exists idx_notifications_entity on notifications(entity_type, entity_id, is_read, created_at desc);
create index if not exists idx_blocklist_entity on blocklist_entries(entity_type, entity_id, is_active);
create index if not exists idx_vendor_photos_vendor on vendor_photos(vendor_id, status);
create index if not exists idx_financial_ledger_order on financial_ledger(order_id);
create index if not exists idx_financial_ledger_vendor on financial_ledger(vendor_id, status);
create index if not exists idx_stores_vendor_controls on stores(vendor_type, is_blocklisted, onboarding_status, photos_approved, status);
create index if not exists idx_delivery_partners_blocklist on delivery_partners(is_blocklisted, status);

insert into approved_locations (id, city, state, country, center_lat, center_lng, radius_km, active)
values ('guntakal_01', 'Guntakal', 'Andhra Pradesh', 'India', 15.1667, 77.3667, 15, true)
on conflict (id) do nothing;

insert into platform_config (key, category, value, value_type, description, is_critical)
values
  ('platform_enabled','GENERAL','true','boolean','Master platform availability.',true),
  ('customer_app_enabled','GENERAL','true','boolean','Customer app access.',true),
  ('vendor_app_enabled','GENERAL','true','boolean','Vendor app access.',true),
  ('thela_module_enabled','GENERAL','true','boolean','Thela module access.',true),
  ('kirana_module_enabled','GENERAL','true','boolean','Kirana module access.',true),
  ('big_store_module_enabled','GENERAL','true','boolean','Big store module access.',true),
  ('android_pwa_mode_enabled','GENERAL','false','boolean','Android PWA wrapping mode.',false),
  ('admin_approval_required','GENERAL','true','boolean','Require admin approval.',true),
  ('vendor_photo_required','GENERAL','true','boolean','Require vendor photos.',true),
  ('convenience_fee_enabled','PRICING','true','boolean','Enable convenience fee.',true),
  ('convenience_fee_amount','PRICING','8','number','Flat convenience fee.',true),
  ('delivery_fee_enabled','PRICING','true','boolean','Enable delivery fee.',true),
  ('delivery_unit_meters','PRICING','150','number','Delivery billing unit in meters.',true),
  ('delivery_unit_price','PRICING','0.50','number','Delivery unit price.',true),
  ('delivery_fee_cap_enabled','PRICING','true','boolean','Enable delivery fee cap.',true),
  ('delivery_fee_cap_amount','PRICING','15','number','Delivery fee cap.',true),
  ('coverage_radius_km','PRICING','10','number','Hard coverage radius.',true),
  ('self_delivery_enabled','PRICING','false','boolean','Vendor self-delivery toggle. Must stay false.',true),
  ('thela_commission_rate','THELA','0','number','Thela commission percentage.',true),
  ('thela_subscription_price','THELA','99','number','Thela monthly subscription.',true),
  ('thela_subscription_enabled','THELA','true','boolean','Enable Thela subscription.',true),
  ('thela_first_working_month_free_enabled','THELA','true','boolean','First working month free.',true),
  ('thela_separate_dashboard_enabled','THELA','true','boolean','Use Thela dashboard.',false),
  ('kirana_commission_rate','KIRANA','2','number','Kirana commission percentage.',true),
  ('kirana_subscription_enabled','KIRANA','false','boolean','Kirana subscription enabled.',true),
  ('kirana_launch_free_enabled','KIRANA','true','boolean','Kirana launch free mode.',true),
  ('big_store_commission_rate','BIG_STORE','3','number','Big store commission percentage.',true),
  ('big_store_subscription_price','BIG_STORE','499','number','Big store subscription.',true),
  ('big_store_subscription_enabled','BIG_STORE','true','boolean','Big store subscription enabled.',true),
  ('big_store_launch_free_enabled','BIG_STORE','true','boolean','Big store launch free mode.',true),
  ('blocklisted_user_access_disabled','BLOCKLIST','true','boolean','Disable blocklisted customer actions.',true),
  ('blocklisted_vendor_visibility_disabled','BLOCKLIST','true','boolean','Hide blocklisted vendors.',true),
  ('blocklisted_vendor_ordering_disabled','BLOCKLIST','true','boolean','Disable blocklisted vendor ordering.',true),
  ('blocklisted_delivery_assignment_disabled','BLOCKLIST','true','boolean','Disable blocklisted partner assignments.',true),
  ('vendor_photos_mandatory','PHOTO','true','boolean','Vendor photos mandatory.',true),
  ('photo_admin_approval_required','PHOTO','true','boolean','Photo review required.',true),
  ('prevent_go_live_without_photos','PHOTO','true','boolean','Block go-live without photos.',true),
  ('commission_tracking_enabled','FINANCE','true','boolean','Track commission.',true),
  ('vendor_earnings_dashboard_enabled','FINANCE','true','boolean','Vendor earnings dashboard.',false),
  ('settlement_tracking_enabled','FINANCE','true','boolean','Settlement tracking.',true),
  ('delivery_subsidy_tracking_enabled','FINANCE','true','boolean','Delivery subsidy tracking.',false),
  ('ai_scan_enabled','AI_SCAN','true','boolean','Enable AI product scan.',true),
  ('ai_scan_free_scans_per_vendor_per_month','AI_SCAN','10','number','Monthly free AI scans.',true),
  ('ai_scan_paid_enabled','AI_SCAN','true','boolean','Enable paid scans.',true),
  ('ai_scan_price_per_scan','AI_SCAN','1.00','number','AI scan price.',true),
  ('ai_scan_provider','AI_SCAN','gemini','string','Primary AI scan provider.',true),
  ('ai_scan_fallback_provider','AI_SCAN','openai','string','Fallback AI scan provider.',true),
  ('ai_scan_max_scans_per_vendor_per_month','AI_SCAN','500','number','Monthly scan cap.',true),
  ('location_access_control_enabled','LOCATION','true','boolean','Enable location control.',true),
  ('default_approved_city','LOCATION','Guntakal','string','Default launch city.',false),
  ('require_location_approval','LOCATION','true','boolean','Require approved location for transactions.',true),
  ('push_notifications_enabled','NOTIFICATIONS','true','boolean','Enable web push.',true),
  ('in_app_notifications_enabled','NOTIFICATIONS','true','boolean','Enable in-app notifications.',true),
  ('vendor_status_notifications_enabled','NOTIFICATIONS','true','boolean','Vendor status notifications.',false),
  ('order_status_notifications_enabled','NOTIFICATIONS','true','boolean','Order status notifications.',false),
  ('blocklist_notification_enabled','NOTIFICATIONS','true','boolean','Blocklist notifications.',false),
  ('photo_review_notification_enabled','NOTIFICATIONS','true','boolean','Photo review notifications.',false),
  ('default_platform_language','LANGUAGE','te','string','Default platform language.',false)
on conflict (key) do nothing;

insert into platform_config (key, category, value_json, value_type, description, is_critical)
values ('enabled_languages','LANGUAGE','["en","te","hi"]'::jsonb,'json','Enabled dashboard languages.',false)
on conflict (key) do nothing;

update stores
set profile_complete = true,
    required_photos_uploaded = case when onboarding_status = 'approved' then true else required_photos_uploaded end,
    photos_approved = case when onboarding_status = 'approved' then true else photos_approved end,
    status = case
      when onboarding_status = 'approved' and visibility_active = true then 'LIVE'
      when onboarding_status = 'approved' then 'APPROVED'
      else status
    end
where deleted_at is null;

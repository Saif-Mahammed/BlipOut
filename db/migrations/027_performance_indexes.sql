create index if not exists idx_orders_partner_status
  on orders(delivery_partner_id, status)
  where deleted_at is null;

create index if not exists idx_products_store_active
  on products(store_id, is_active, visibility_status)
  where deleted_at is null;

create index if not exists idx_wallet_txns_wallet_created
  on wallet_transactions(wallet_id, created_at desc);

create index if not exists idx_notifications_user_created
  on notifications(entity_type, entity_id, created_at desc);

create index if not exists idx_phone_otps_phone_expires
  on phone_otps(phone, expires_at);

create index if not exists idx_stores_locality_active
  on stores(locality_name, is_active)
  where deleted_at is null;

create index if not exists idx_reviews_store
  on reviews(store_id, created_at desc);

create index if not exists idx_orders_status_created
  on orders(status, created_at desc)
  where deleted_at is null;

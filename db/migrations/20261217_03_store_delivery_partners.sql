-- Allow stores to create and manage their own delivery partner accounts.
alter table delivery_partners
  add column if not exists store_id uuid references stores(id) on delete cascade;

create index if not exists idx_delivery_partners_store
  on delivery_partners(store_id);

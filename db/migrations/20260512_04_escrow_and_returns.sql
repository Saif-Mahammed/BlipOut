-- 7-day escrow hold on vendor wallet credits + return requests

-- Escrow lock on wallet transactions: vendor cannot withdraw until locked_until passes
alter table wallet_transactions
  add column if not exists locked_until timestamptz;

create index if not exists idx_wallet_txn_locked
  on wallet_transactions (user_id, locked_until)
  where locked_until is not null;

-- Return requests raised by customers
create table if not exists return_requests (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references orders(id) on delete restrict,
  customer_user_id uuid not null references profiles(id) on delete restrict,
  store_id         uuid references stores(id) on delete set null,
  reason           text not null,
  details          text,
  status           text not null default 'pending',
  admin_note       text,
  refund_amount    numeric(12, 2),
  processed_by     uuid references profiles(id) on delete set null,
  processed_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint uq_return_requests_order unique (order_id)
);

create index if not exists idx_return_requests_status
  on return_requests (status, created_at desc)
  where status = 'pending';

create index if not exists idx_return_requests_customer
  on return_requests (customer_user_id);

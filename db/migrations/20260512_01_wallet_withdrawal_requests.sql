-- Wallet withdrawal requests table
create table if not exists wallet_withdrawal_requests (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references profiles(id) on delete cascade,
  amount           numeric(12,2) not null check (amount > 0),
  method           text not null default 'upi',
  account_detail   text not null,
  wallet_txn_id    uuid references wallet_transactions(id) on delete set null,
  status           text not null default 'pending' check (status in ('pending', 'processed', 'rejected')),
  processed_at     timestamptz,
  processed_by     uuid references profiles(id) on delete set null,
  admin_note       text,
  created_at       timestamptz not null default now()
);

create index if not exists idx_wallet_withdrawal_requests_user_id
  on wallet_withdrawal_requests(user_id, created_at desc);

create index if not exists idx_wallet_withdrawal_requests_status
  on wallet_withdrawal_requests(status, created_at desc);

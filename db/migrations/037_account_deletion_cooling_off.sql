alter table support_tickets
  add column if not exists scheduled_deletion_at timestamptz default null,
  add column if not exists deletion_cooling_off_until timestamptz default null,
  add column if not exists deletion_cancelled_at timestamptz default null;

create index if not exists idx_support_tickets_deletion_cooling_off
  on support_tickets(category, requester_user_id, deletion_cooling_off_until)
  where category = 'account_deletion';

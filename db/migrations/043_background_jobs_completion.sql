alter table user_carts
  add column if not exists cart_reminder_sent_at timestamptz default null;

alter table thela_subscriptions
  add column if not exists expiry_reminder_sent_at timestamptz default null;

create index if not exists idx_user_carts_abandoned_reminder
  on user_carts(last_activity_at, cart_reminder_sent_at)
  where status = 'active';

create index if not exists idx_thela_subscriptions_expiry_reminder
  on thela_subscriptions(period_end, expiry_reminder_sent_at)
  where status = 'active';

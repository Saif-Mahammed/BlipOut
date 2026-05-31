-- delivery_failed status support and 90-day data retention policy

-- track when a delivery attempt failed
alter table orders
  add column if not exists delivery_failed_at timestamptz;

-- ensure soft-deletes on orders are never applied sooner than 90 days
-- any query using deleted_at must also satisfy this guard
create or replace function fn_guard_order_retention()
  returns trigger language plpgsql as $$
begin
  if new.deleted_at is not null
    and old.created_at > now() - interval '90 days'
  then
    raise exception
      'Orders must be retained for at least 90 days (order created %). Earliest safe deletion: %',
      old.created_at,
      old.created_at + interval '90 days'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_order_retention on orders;
create trigger trg_guard_order_retention
  before update of deleted_at on orders
  for each row execute function fn_guard_order_retention();

-- index to make failed-delivery queries fast
create index if not exists idx_orders_delivery_failed_at on orders (delivery_failed_at) where delivery_failed_at is not null;

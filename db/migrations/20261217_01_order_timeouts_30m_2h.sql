-- Update store acceptance timeout to 30 minutes and ensure 2-hour delivery auto-cancel SLA.
insert into platform_config (key, category, value, value_type, description, is_critical)
values
  ('auto_cancel_unaccepted_order_minutes', 'ORDERS', '30', 'number', 'Minutes an unaccepted order may wait for store acceptance before automatic cancellation and refund.', true),
  ('auto_refund_undelivered_minutes', 'ORDERS', '120', 'number', 'Minutes before an undelivered order is automatically cancelled and refunded.', true)
on conflict (key) do update
  set value = excluded.value,
      description = excluded.description,
      updated_at = now();

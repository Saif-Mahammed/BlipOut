BEGIN;

INSERT INTO platform_config (key, category, value, value_type, description, is_critical)
VALUES
  (
    'auto_refund_undelivered_orders_enabled',
    'ORDERS',
    'true',
    'boolean',
    'Automatically cancel and refund paid delivery orders that are not delivered within the configured window.',
    true
  ),
  (
    'auto_refund_undelivered_minutes',
    'ORDERS',
    '120',
    'number',
    'Minutes from order creation before an undelivered paid delivery order is automatically cancelled and refunded.',
    true
  )
ON CONFLICT (key) DO NOTHING;

COMMIT;

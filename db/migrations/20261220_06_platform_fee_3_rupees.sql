BEGIN;

-- Set BlipOut store order platform/convenience fee to flat ₹3
INSERT INTO platform_config (key, category, value, value_type, description, updated_at)
VALUES
  ('convenience_fee_enabled', 'fees', 'true', 'boolean', 'Enable BlipOut platform convenience fee on store orders', now()),
  ('convenience_fee_amount', 'fees', '3', 'number', 'Flat BlipOut platform fee (₹3) on store orders', now()),
  ('convenience_fee_low_amount', 'fees', '3', 'number', 'Flat BlipOut platform fee (₹3) on low-subtotal orders', now())
ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value,
      description = EXCLUDED.description,
      updated_at = now();

UPDATE fee_configurations
   SET amount = 3.00,
       updated_at = now()
 WHERE code = 'platform_add_on_fee';

COMMIT;

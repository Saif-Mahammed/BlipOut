-- Restore a transparent, subtotal-based platform convenience fee.
-- ₹1–₹50 subtotal: ₹2. Above ₹50: ₹8.
BEGIN;

WITH desired(key, value, value_type, description) AS (
  VALUES
    ('convenience_fee_enabled', 'true', 'boolean', 'Enable checkout convenience fee.'),
    ('convenience_fee_amount', '8', 'number', 'Convenience fee for order subtotals above the low-fee threshold, in INR.'),
    ('convenience_fee_low_amount', '2', 'number', 'Convenience fee for order subtotals at or below the low-fee threshold, in INR.'),
    ('convenience_fee_low_threshold', '50', 'number', 'Maximum order subtotal eligible for the low convenience fee, in INR.')
), changed AS (
  INSERT INTO platform_config (key, category, value, value_type, description, is_critical)
  SELECT key, 'PRICING', value, value_type, description, false
  FROM desired
  ON CONFLICT (key) DO UPDATE
    SET previous_value = platform_config.value,
        value = EXCLUDED.value,
        value_type = EXCLUDED.value_type,
        description = EXCLUDED.description,
        updated_by = 'Saif Mahammed',
        updated_at = now()
  RETURNING key, previous_value, value
)
INSERT INTO config_audit_logs (key, previous_value, next_value, changed_by, comment)
SELECT key,
       previous_value,
       value,
       'Saif Mahammed',
       'Set tiered checkout convenience fee: ₹2 through ₹50 subtotal, ₹8 above ₹50.'
FROM changed;

COMMIT;

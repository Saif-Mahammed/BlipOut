-- Disable the flat convenience fee that inflated low-value order totals.
-- Created: 2026-11-30

BEGIN;

WITH changed AS (
  UPDATE platform_config
  SET previous_value = value,
      value = 'false',
      updated_by = 'Saif Mahammed',
      updated_at = now()
  WHERE key = 'convenience_fee_enabled'
    AND value <> 'false'
  RETURNING key, previous_value, value
)
INSERT INTO config_audit_logs (key, previous_value, next_value, changed_by, comment)
SELECT key,
       previous_value,
       value,
       'Saif Mahammed',
       'Disabled the flat convenience fee after checkout added ₹8 to a ₹1 item.'
FROM changed;

COMMIT;

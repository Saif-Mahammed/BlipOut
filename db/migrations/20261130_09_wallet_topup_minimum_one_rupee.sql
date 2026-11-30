-- Set the wallet top-up floor to Razorpay's INR minimum of ₹1.
-- Created: 2026-11-30

BEGIN;

UPDATE app_settings
SET value = '1',
    value_type = 'number',
    description = 'Minimum wallet top-up amount in INR (Razorpay minimum ₹1).',
    updated_at = now()
WHERE key = 'wallet_min_topup';

COMMIT;

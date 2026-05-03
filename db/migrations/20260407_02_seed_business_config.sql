insert into roles (key, label, description)
values
  ('customer', 'Customer', 'Customer ordering from local stores'),
  ('store_owner', 'Store Owner', 'Local store owner or store manager'),
  ('admin', 'Admin', 'BlipOut operations administrator'),
  ('local_mobility_provider', 'Local Mobility Provider', 'Future locality transport partner')
on conflict (key) do update
set label = excluded.label,
    description = excluded.description;

insert into feature_flags (key, description, is_enabled)
values
  ('wallet_enabled', 'Enable wallet top-up and wallet checkout.', true),
  ('store_onboarding_fee_enabled', 'Enable configurable onboarding fees for stores.', false),
  ('product_listing_fee_enabled', 'Require product listing fee before product visibility.', false),
  ('store_visibility_fee_enabled', 'Require visibility fee for public store listing.', false),
  ('product_boost_fee_enabled', 'Allow paid product boosting.', false),
  ('platform_add_on_fee_enabled', 'Apply platform add-on fee to orders.', true),
  ('delivery_proof_enforced', 'Require proof images before delivery completion.', true),
  ('disputes_enabled', 'Allow disputes and dispute resolution workflows.', true),
  ('reviews_enabled', 'Allow reviews and comments.', true),
  ('favorites_enabled', 'Allow favorites for stores and products.', true),
  ('gst_on_platform_fees', 'Apply GST on platform fees.', true),
  ('gst_on_delivery_service_fee', 'Apply GST on delivery services.', false),
  ('public_store_visibility', 'Expose stores publicly on listing APIs.', true),
  ('public_product_visibility', 'Expose products publicly on listing APIs.', true)
on conflict (key) do update
set description = excluded.description,
    is_enabled = excluded.is_enabled,
    updated_at = now();

insert into app_settings (key, value, value_type, description)
values
  ('store_auto_approval', 'true', 'boolean', 'Whether newly created stores are auto-approved.'),
  ('base_delivery_fee', '20', 'number', 'Base locality delivery fee.'),
  ('delivery_distance_multiplier', '2', 'number', 'Optional distance multiplier per kilometer.'),
  ('delivery_partner_payout_mode', 'fixed', 'string', 'fixed or percentage payout mode.'),
  ('delivery_partner_payout_value', '12', 'number', 'Delivery payout amount or percentage value.'),
  ('platform_add_on_fee_mode', 'fixed', 'string', 'Platform fee mode.'),
  ('platform_add_on_fee_value', '5', 'number', 'Platform fee amount or percentage.'),
  ('wallet_min_topup', '50', 'number', 'Minimum wallet top-up amount.'),
  ('wallet_max_topup', '10000', 'number', 'Maximum wallet top-up amount.'),
  ('store_visibility_duration_days', '30', 'number', 'Visibility window for store visibility entitlement.'),
  ('product_boost_duration_days', '7', 'number', 'Boost duration for products.'),
  ('dispute_retention_days', '180', 'number', 'Days to retain dispute evidence.'),
  ('require_pickup_proof', 'true', 'boolean', 'Require pickup proof photo.'),
  ('require_package_proof', 'true', 'boolean', 'Require package photo.'),
  ('require_handover_proof', 'true', 'boolean', 'Require handover proof photo.')
on conflict (key) do update
set value = excluded.value,
    value_type = excluded.value_type,
    description = excluded.description,
    updated_at = now();

insert into fee_configurations (
  code,
  name,
  fee_type,
  amount,
  percentage,
  tax_applicable,
  tax_rate,
  is_active,
  metadata_json
)
values
  ('store_onboarding_fee', 'Store Onboarding Fee', 'fixed', 0, null, false, 0, true, '{}'::jsonb),
  ('product_listing_fee', 'Product Listing Fee', 'fixed', 0, null, false, 0, true, '{}'::jsonb),
  ('store_visibility_fee', 'Store Visibility Fee', 'fixed', 0, null, false, 0, true, '{}'::jsonb),
  ('product_boost_fee', 'Product Boost Fee', 'fixed', 0, null, false, 0, true, '{}'::jsonb),
  ('platform_add_on_fee', 'Platform Add-On Fee', 'fixed', 5, null, true, 18, true, '{}'::jsonb)
on conflict (code) do update
set
  name = excluded.name,
  fee_type = excluded.fee_type,
  amount = excluded.amount,
  percentage = excluded.percentage,
  tax_applicable = excluded.tax_applicable,
  tax_rate = excluded.tax_rate,
  is_active = excluded.is_active,
  metadata_json = excluded.metadata_json,
  updated_at = now();

insert into tax_configurations (code, name, is_enabled, rate, metadata_json)
values
  ('platform_fee_gst', 'Platform Fee GST', true, 18, '{}'::jsonb),
  ('store_fee_gst', 'Store Fee GST', false, 18, '{}'::jsonb),
  ('delivery_service_gst', 'Delivery Service GST', false, 18, '{}'::jsonb)
on conflict (code) do update
set
  name = excluded.name,
  is_enabled = excluded.is_enabled,
  rate = excluded.rate,
  metadata_json = excluded.metadata_json,
  updated_at = now();

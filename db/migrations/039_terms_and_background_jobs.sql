insert into platform_config (key, category, value, value_type, description, is_critical)
values
  ('terms_current_version', 'LEGAL', '1.1-privacy-1.2', 'string', 'Current Terms and Privacy acceptance version required for signed-in users.', true),
  ('blipout_gstin', 'LEGAL', 'Not registered', 'string', 'BlipOut GSTIN displayed on customer invoices.', true)
on conflict (key) do nothing;

insert into feature_flags (key, is_enabled, description)
values (
  'account_deletion_job_enabled',
  false,
  'Run the background account deletion processor for expired 48-hour deletion requests.'
)
on conflict (key) do nothing;

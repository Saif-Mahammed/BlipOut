alter table app_error_events
  add column if not exists metadata_json jsonb not null default '{}'::jsonb;

create index if not exists idx_app_error_events_code_created
  on app_error_events(code, created_at desc);

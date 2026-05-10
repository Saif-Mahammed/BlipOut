alter table profiles
  add column if not exists is_active boolean not null default true;

create index if not exists idx_profiles_admin_status
  on profiles(is_active, deleted_at, default_role, created_at desc);

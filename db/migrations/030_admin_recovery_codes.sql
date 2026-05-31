create table if not exists admin_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null,
  used_at timestamptz default null,
  created_at timestamptz default now()
);

create index if not exists idx_admin_recovery_codes_unused
  on admin_recovery_codes(created_at desc)
  where used_at is null;

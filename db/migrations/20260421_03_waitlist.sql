create table if not exists waitlist (
  id uuid primary key default gen_random_uuid(),
  contact text not null unique,
  location_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

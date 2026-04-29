create table if not exists portal_staff (
  id uuid primary key default gen_random_uuid(),
  panel text not null check (panel in ('customer_care', 'developer')),
  username text not null unique,
  display_name text not null,
  password_hash text not null,
  is_active boolean not null default true,
  created_by text not null default 'BlipOut Admin',
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_portal_staff_panel_active
  on portal_staff(panel, is_active, created_at desc);

alter table developer_updates
  add column if not exists assigned_staff_id uuid references portal_staff(id) on delete set null,
  add column if not exists assigned_username text,
  add column if not exists due_date date,
  add column if not exists status text not null default 'open';

create index if not exists idx_developer_updates_assignment
  on developer_updates(assigned_staff_id, assigned_username, status, due_date, created_at desc);

create index if not exists idx_portal_staff_username_panel
  on portal_staff(username, panel, is_active);

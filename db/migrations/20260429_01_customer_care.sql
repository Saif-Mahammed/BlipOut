create table if not exists support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number text not null unique default ('BOC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  requester_user_id uuid references profiles(id) on delete set null,
  requester_name text,
  requester_email text,
  requester_phone text,
  dispute_id uuid references disputes(id) on delete set null,
  order_id uuid references orders(id) on delete set null,
  store_id uuid references stores(id) on delete set null,
  category text not null default 'general',
  priority text not null default 'normal',
  status text not null default 'open',
  subject text not null,
  description text not null default '',
  assigned_to text,
  resolution_note text,
  last_activity_at timestamptz not null default now(),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references support_tickets(id) on delete cascade,
  author_type text not null default 'agent',
  author_name text not null default 'Customer Care',
  message text not null,
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_support_tickets_status_priority
  on support_tickets(status, priority, last_activity_at desc);

create index if not exists idx_support_tickets_requester
  on support_tickets(requester_user_id, created_at desc);

create index if not exists idx_support_tickets_order
  on support_tickets(order_id);

create index if not exists idx_support_tickets_dispute
  on support_tickets(dispute_id);

create index if not exists idx_support_ticket_messages_ticket
  on support_ticket_messages(ticket_id, created_at asc);

create table if not exists developer_updates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  priority text not null default 'normal',
  published_by text not null default 'BlipOut Admin',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists developer_incidents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  severity text not null default 'medium',
  status text not null default 'open',
  source text not null default 'manual',
  summary text not null default '',
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists app_error_events (
  id uuid primary key default gen_random_uuid(),
  request_id text,
  method text,
  path text,
  status_code integer,
  code text,
  message text not null,
  stack text,
  created_at timestamptz not null default now()
);

create index if not exists idx_developer_updates_created
  on developer_updates(created_at desc);

create index if not exists idx_developer_incidents_status
  on developer_incidents(status, severity, created_at desc);

create index if not exists idx_app_error_events_created
  on app_error_events(created_at desc);

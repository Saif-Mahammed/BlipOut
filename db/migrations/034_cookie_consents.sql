create table if not exists cookie_consents (
  id uuid primary key default gen_random_uuid(),
  user_id_or_session text not null,
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_cookie_consents_session_created
  on cookie_consents(user_id_or_session, created_at desc);

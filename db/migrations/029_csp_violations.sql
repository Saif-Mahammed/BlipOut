create table if not exists csp_violations (
  id uuid primary key default gen_random_uuid(),
  request_id text default null,
  document_uri text default null,
  violated_directive text default null,
  effective_directive text default null,
  blocked_uri text default null,
  source_file text default null,
  line_number integer default null,
  column_number integer default null,
  user_agent text default null,
  created_at timestamptz default now()
);

create index if not exists idx_csp_violations_created
  on csp_violations(created_at desc);

create index if not exists idx_csp_violations_directive_created
  on csp_violations(violated_directive, created_at desc);

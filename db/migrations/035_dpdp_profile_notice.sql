alter table profiles
  add column if not exists dpdp_notice_accepted_at timestamptz default null;

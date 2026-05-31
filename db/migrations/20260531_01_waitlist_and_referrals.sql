-- Phase 1 Teaser Waitlist: signup table and referral tracking

create table if not exists waitlist_signups (
  id              uuid primary key default gen_random_uuid(),
  email           text not null,
  phone           text,
  name            text,
  referral_code   text not null unique,
  referred_by     text,                    -- referral_code of the referrer
  source          text default 'organic',  -- utm_source / 'organic'
  city            text,
  position        integer,                 -- assigned rank on signup
  ip_address      text,
  user_agent      text,
  metadata        jsonb default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create unique index if not exists waitlist_signups_email_idx on waitlist_signups (lower(email));
create index        if not exists waitlist_signups_referral_code_idx on waitlist_signups (referral_code);
create index        if not exists waitlist_signups_referred_by_idx   on waitlist_signups (referred_by);
create index        if not exists waitlist_signups_created_at_idx    on waitlist_signups (created_at);

-- Materialised referral stats per signup (updated on each new signup)
create table if not exists waitlist_referral_stats (
  referral_code       text primary key,
  signup_id           uuid not null references waitlist_signups(id) on delete cascade,
  total_referrals     integer not null default 0,
  updated_at          timestamptz not null default now()
);

-- Trigger: keep updated_at current on signups
create or replace function set_waitlist_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$ begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'waitlist_signups_updated_at'
  ) then
    create trigger waitlist_signups_updated_at
      before update on waitlist_signups
      for each row execute function set_waitlist_updated_at();
  end if;
end $$;

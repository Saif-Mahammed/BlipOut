create table if not exists community_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  author_name text not null default 'BlipOut Team',
  tags text[] not null default '{}'::text[],
  image_url text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_community_posts_public
  on community_posts(is_published, created_at desc);

create table if not exists coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null check (discount_type in ('percentage','fixed')),
  discount_value numeric(12,2) not null,
  min_order_amount numeric(12,2) not null default 0,
  max_uses integer,
  uses_count integer not null default 0,
  valid_from timestamptz not null default now(),
  valid_until timestamptz not null default now() + interval '30 days',
  applicable_to text not null default 'all' check (applicable_to in ('all','stores','first_order')),
  store_id uuid references stores(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_coupons_active_code
  on coupons(upper(code), is_active, valid_from, valid_until);

alter table reviews
  add column if not exists photo_url text;

create unique index if not exists idx_reviews_unique_order
  on reviews(order_id)
  where order_id is not null and deleted_at is null;

alter table profiles
  add column if not exists last_latitude numeric(10,7),
  add column if not exists last_longitude numeric(10,7),
  add column if not exists last_location_at timestamptz,
  add column if not exists broadcast_at timestamptz,
  add column if not exists preferred_language text not null default 'en';

insert into community_posts (title, body, author_name, tags, is_published)
values (
  'What''s new in your area',
  'BlipOut is rolling out WhatsApp OTP, faster local checkout, and neighbourhood seller updates for nearby customers.',
  'BlipOut Team',
  array['updates','local'],
  true
)
on conflict do nothing;

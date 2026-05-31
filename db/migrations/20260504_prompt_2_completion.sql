alter table profiles
  add column if not exists phone_verified boolean not null default false;

alter table profiles
  alter column email drop not null;

create unique index if not exists profiles_phone_unique
  on profiles(phone)
  where phone is not null;

alter table coupons
  add column if not exists max_discount_amount numeric(12,2);

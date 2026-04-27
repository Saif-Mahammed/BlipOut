alter table profiles
  add column if not exists auth_provider text not null default 'kinde',
  add column if not exists password_hash text;

update profiles
set auth_provider = 'kinde'
where auth_provider is null;

alter table profiles
  add column if not exists auth_provider text not null default 'local',
  add column if not exists password_hash text;

update profiles
set auth_provider = 'local'
where auth_provider is null or auth_provider = 'kinde';

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'kinde_user_id'
  ) and not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'auth_subject'
  ) then
    alter table profiles rename column kinde_user_id to auth_subject;
  end if;
end $$;

alter table profiles
  add column if not exists auth_subject text;

alter table profiles
  alter column auth_provider set default 'local';

update profiles
set auth_provider = 'local'
where auth_provider is null or auth_provider = 'kinde';

update profiles
set
  is_active = false,
  wallet_enabled = false,
  full_name = 'Deleted user',
  email = ('deleted+' || id::text || '@deleted.blipout.local')::citext,
  phone = null,
  avatar_url = null,
  password_hash = null,
  updated_at = now()
where deleted_at is not null
  and email not like 'deleted+%@deleted.blipout.local';

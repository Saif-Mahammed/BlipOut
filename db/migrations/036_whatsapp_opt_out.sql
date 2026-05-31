alter table profiles
  add column if not exists whatsapp_notifications_enabled boolean default true;

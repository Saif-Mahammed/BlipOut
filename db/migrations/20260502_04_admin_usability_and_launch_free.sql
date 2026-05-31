insert into platform_config (key, category, value, value_type, description, is_critical)
values
  ('admin_theme_accent_color','APPEARANCE','#38bdf8','string','Main admin action color.',false),
  ('admin_theme_success_color','APPEARANCE','#67e8f9','string','Admin success color.',false),
  ('admin_theme_warning_color','APPEARANCE','#ffbf4c','string','Admin warning color.',false),
  ('admin_theme_danger_color','APPEARANCE','#ff5d6c','string','Admin danger color.',false),
  ('store_first_working_month_free_enabled','BIG_STORE','true','boolean','Store first working month free during launch.',true)
on conflict (key) do nothing;

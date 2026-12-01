alter table user_settings
  add column if not exists theme text not null default 'light';

do $$
begin
  alter table user_settings
    add constraint user_settings_theme_check
    check (theme in ('light', 'dark'));
exception
  when duplicate_object then null;
end $$;

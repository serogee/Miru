-- Additive migration: allow 'system' in user_settings.theme and make it the
-- default for new rows. Existing rows keep their chosen theme.
-- Rollback: restore the check constraint to ('light', 'dark') and default to 'light'.

alter table user_settings
  alter column theme set default 'system';

alter table user_settings
  drop constraint if exists user_settings_theme_check;

alter table user_settings
  add constraint user_settings_theme_check
  check (theme in ('light', 'dark', 'system'));

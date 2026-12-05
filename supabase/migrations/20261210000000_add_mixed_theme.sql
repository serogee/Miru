-- Additive migration: add the 'mixed' theme and make it the default.
-- Mixed is the look that 'light' had before: forest chrome around cream
-- cards. 'light' now names a new pale theme, so rows that chose 'light'
-- move to 'mixed' and keep the look they picked.
-- Rollback:
--   update user_settings set theme = 'light' where theme = 'mixed';
--   alter table user_settings alter column theme set default 'system';
--   restore the check constraint to ('light', 'dark', 'system').

alter table user_settings
  drop constraint if exists user_settings_theme_check;

alter table user_settings
  add constraint user_settings_theme_check
  check (theme in ('light', 'mixed', 'dark', 'system'));

alter table user_settings
  alter column theme set default 'mixed';

update user_settings set theme = 'mixed' where theme = 'light';

-- Additive migration: store the Light/Dark theme preference that each account
-- chooses for the standalone info pages. Existing rows keep the light theme.
--
-- Rollout order: this runs on server startup before the API serves traffic,
-- so deploy the server before the client that sends theme.
-- Rollback: alter table user_settings drop column if exists theme;

alter table user_settings
  add column if not exists theme text not null default 'light';

alter table user_settings
  drop constraint if exists user_settings_theme_check;

alter table user_settings
  add constraint user_settings_theme_check
  check (theme in ('light', 'dark'));

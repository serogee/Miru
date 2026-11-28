-- Additive migration: store the Mimu body proportion that each account
-- chooses for the pixel doll rig. Existing rows keep the original shape.
--
-- Rollout order: this runs on server startup before the API serves traffic,
-- so deploy the server before the client that sends bodyProportion.
-- Rollback: alter table user_settings drop column if exists body_proportion;

alter table user_settings
  add column if not exists body_proportion text not null default 'original';

alter table user_settings
  drop constraint if exists user_settings_body_proportion_check;

alter table user_settings
  add constraint user_settings_body_proportion_check
  check (body_proportion in ('original', 'chibi', 'lanky', 'stubby', 'sprout'));

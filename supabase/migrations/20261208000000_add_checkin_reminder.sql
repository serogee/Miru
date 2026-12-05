-- Additive migration: one opt-in check-in reminder per person.
-- The reminder is off until the person turns it on in Settings, and the
-- time is read in the person's own time_zone.
-- Rollback: drop the reminder_enabled and reminder_time columns.

alter table user_settings
  add column if not exists reminder_enabled boolean not null default false;

alter table user_settings
  add column if not exists reminder_time time not null default '19:00';

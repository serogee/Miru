-- DESTRUCTIVE MIGRATION: Resets all existing check-in history and draft sessions.
-- Deletes all rows from weekly_checkins and checkin_sessions (no backfill of week_start).
-- Audited dependent tables: profiles and user_settings have no foreign keys to weekly_checkins
-- or checkin_sessions; no separate revisions, ai_notes, or cached_context tables exist.
-- Drops week_start/week_end, keys daily entries by entry_date with unique (user_id, entry_date),
-- and adds nullable user_settings.time_zone (NULL = not initialized yet).

delete from checkin_sessions;
delete from weekly_checkins;

alter table weekly_checkins
  drop constraint if exists weekly_checkins_user_id_week_start_key;

alter table weekly_checkins
  drop column if exists week_start,
  drop column if exists week_end;

alter table weekly_checkins
  add column if not exists entry_date date not null;

alter table weekly_checkins
  drop constraint if exists weekly_checkins_user_id_entry_date_key;

alter table weekly_checkins
  add constraint weekly_checkins_user_id_entry_date_key unique (user_id, entry_date);

drop index if exists checkin_sessions_user_week_idx;

alter table checkin_sessions
  drop column if exists week_start,
  drop column if exists week_end;

alter table checkin_sessions
  add column if not exists entry_date date not null;

create index if not exists checkin_sessions_user_entry_date_idx
  on checkin_sessions (user_id, entry_date, expires_at);

alter table user_settings
  add column if not exists time_zone text;

-- Allow users to opt out of anonymous Clearing Pulse sitewide aggregates.
alter table user_settings
  add column if not exists share_anonymous_pulse boolean not null default true;

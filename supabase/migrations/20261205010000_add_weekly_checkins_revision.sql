-- Add optimistic-concurrency revision counter to canonical weekly_checkins rows.
alter table weekly_checkins
  add column if not exists revision integer not null default 1
  check (revision >= 1);

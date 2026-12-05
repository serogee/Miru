-- Miru: per-user data stored in Supabase (fresh-install schema).
-- For existing projects created earlier, apply incremental migrations under
-- supabase/migrations/ after marking 20261115000000_baseline.sql as applied:
--   supabase migration repair --status applied 20261115000000

create table profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (user_id)
);
alter table profiles enable row level security;
create policy "own profiles" on profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table user_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  week_starts_on smallint not null default 1 check (week_starts_on between 0 and 6),
  reduced_motion boolean not null default false,
  suggestions boolean not null default false,
  auto_advance boolean not null default true,
  body_proportion text not null default 'original'
    check (body_proportion in ('original', 'chibi', 'lanky', 'stubby', 'sprout')),
  theme text not null default 'system'
    check (theme in ('light', 'dark', 'system')),
  time_zone text,
  reminder_enabled boolean not null default false,
  reminder_time time not null default '19:00',
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (user_id)
);
alter table user_settings enable row level security;
create policy "own settings" on user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table weekly_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  entry_date date not null,
  revision integer not null default 1 check (revision >= 1),
  release_version text not null,
  answers jsonb not null,
  note text not null default '',
  result jsonb not null,
  measurement_context jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (user_id, entry_date)
);
alter table weekly_checkins enable row level security;
-- Authenticated users may only read and delete their own canonical results;
-- inserts and updates are restricted to Miru's trusted server path.
create policy "own checkins select" on weekly_checkins
  for select using (auth.uid() = user_id);
create policy "own checkins delete" on weekly_checkins
  for delete using (auth.uid() = user_id);

-- Live check-in drafts and previews (created lazily on check-in start,
-- cleaned up via expires_at TTL).
create table checkin_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  entry_date date not null,
  release_id text not null,
  revision integer not null default 0,
  answers jsonb not null default '[]'::jsonb,
  note text not null default '',
  retake_id uuid,
  retake_revision integer,
  submissions jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index checkin_sessions_user_entry_date_idx
  on checkin_sessions (user_id, entry_date, expires_at);
create index checkin_sessions_expires_idx
  on checkin_sessions (expires_at);
alter table checkin_sessions enable row level security;
create policy "own checkin sessions" on checkin_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

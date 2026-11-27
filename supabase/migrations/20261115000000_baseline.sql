-- Baseline schema matching the initial supabase/schema.sql.
-- Existing projects created from supabase/schema.sql should record this
-- migration as already applied before running newer migrations:
--   supabase migration repair --status applied 20261115000000

create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (user_id)
);
alter table profiles enable row level security;
drop policy if exists "own profiles" on profiles;
create policy "own profiles" on profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists user_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  week_starts_on smallint not null default 1 check (week_starts_on between 0 and 6),
  reduced_motion boolean not null default false,
  suggestions boolean not null default false,
  auto_advance boolean not null default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (user_id)
);
alter table user_settings enable row level security;
drop policy if exists "own settings" on user_settings;
create policy "own settings" on user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists weekly_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  week_start date not null,
  week_end date not null,
  release_version text not null,
  answers jsonb not null,
  note text not null default '',
  result jsonb not null,
  measurement_context jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (user_id, week_start)
);
alter table weekly_checkins enable row level security;
drop policy if exists "own checkins" on weekly_checkins;
create policy "own checkins" on weekly_checkins
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

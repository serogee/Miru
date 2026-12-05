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
  theme text not null default 'mixed'
    check (theme in ('light', 'mixed', 'dark', 'system')),
  time_zone text,
  default_outfit jsonb,
  reminder_enabled boolean not null default false,
  reminder_time time not null default '19:00',
  share_anonymous_pulse boolean not null default true,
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
  outfit jsonb,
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

-- Retention storage: Dew ledger, unlocked Camp Pack items, and check-in badges.
-- Authenticated users may read their own rows; all writes and deletes run
-- through Miru's server using the service-role key.
create table dew_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  event_key text not null,
  amount integer not null,
  created_at timestamptz not null default now(),
  unique (user_id, event_key)
);
alter table dew_ledger enable row level security;
create policy "own dew select" on dew_ledger
  for select using (auth.uid() = user_id);

create table wardrobe_items (
  user_id uuid not null references auth.users on delete cascade,
  item_id text not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
alter table wardrobe_items enable row level security;
create policy "own wardrobe select" on wardrobe_items
  for select using (auth.uid() = user_id);

create table user_badges (
  user_id uuid not null references auth.users on delete cascade,
  badge_id text not null,
  earned_on date not null,
  awarded_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);
alter table user_badges enable row level security;
create policy "own badges select" on user_badges
  for select using (auth.uid() = user_id);

create or replace function miru_unlock_item(
  p_user_id uuid,
  p_item_id text,
  p_price integer
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance integer;
begin
  perform pg_advisory_xact_lock(hashtext('miru-dew:' || p_user_id::text));
  select coalesce(sum(amount), 0) into v_balance
    from dew_ledger where user_id = p_user_id;
  if exists (
    select 1 from wardrobe_items
    where user_id = p_user_id and item_id = p_item_id
  ) then
    return v_balance;
  end if;
  if v_balance < p_price then
    raise exception 'insufficient_dew' using errcode = 'P0001';
  end if;
  insert into dew_ledger (user_id, event_key, amount)
    values (p_user_id, 'unlock:' || p_item_id, -p_price)
    on conflict (user_id, event_key) do nothing;
  insert into wardrobe_items (user_id, item_id)
    values (p_user_id, p_item_id)
    on conflict (user_id, item_id) do nothing;
  return v_balance - p_price;
end;
$$;
revoke all on function miru_unlock_item(uuid, text, integer)
  from public, anon, authenticated;
grant execute on function miru_unlock_item(uuid, text, integer)
  to service_role;

create or replace function miru_grant_starter(
  p_user_id uuid,
  p_amount integer,
  p_items text[]
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext('miru-dew:' || p_user_id::text));
  insert into dew_ledger (user_id, event_key, amount)
    values (p_user_id, 'starter', p_amount)
    on conflict (user_id, event_key) do nothing;
  insert into wardrobe_items (user_id, item_id)
    select p_user_id, item_id
      from unnest(coalesce(p_items, array[]::text[])) as item_id
    on conflict (user_id, item_id) do nothing;
end;
$$;
revoke all on function miru_grant_starter(uuid, integer, text[])
  from public, anon, authenticated;
grant execute on function miru_grant_starter(uuid, integer, text[])
  to service_role;

-- Baseline version marker for databases bootstrapped directly from schema.sql.
-- Kept in miru_internal so PostgREST roles (anon, authenticated) cannot read it.
create schema if not exists miru_internal;
create table if not exists miru_internal.schema_baseline (
  version text primary key
);
insert into miru_internal.schema_baseline (version)
  values ('20261211000000')
  on conflict (version) do nothing;

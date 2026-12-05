-- Additive migration: Dew ledger, unlocked Camp Pack items, the default outfit
-- and an outfit snapshot on each saved check-in.
--
-- Dew is free and only earned by showing up. Every award has a unique
-- event_key per user (checkin:<entry_date>, welcome:<entry_date>,
-- recap:<week_start>, starter, unlock:<item_id>), so a retake or a repeated
-- request never earns the same award twice.
--
-- Users can read and delete their own rows. Inserts happen only through
-- Miru's server with the service-role key, and unlocking runs inside
-- miru_unlock_item so the balance check and the spend are one transaction.
--
-- Rollout order: this runs on server startup before the API serves traffic.
-- Rollback:
--   drop function if exists miru_unlock_item(uuid, text, integer);
--   drop table if exists wardrobe_items;
--   drop table if exists dew_ledger;
--   alter table user_settings drop column if exists default_outfit;
--   alter table weekly_checkins drop column if exists outfit;

create table if not exists dew_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  event_key text not null,
  amount integer not null,
  created_at timestamptz not null default now(),
  unique (user_id, event_key)
);

create table if not exists wardrobe_items (
  user_id uuid not null references auth.users on delete cascade,
  item_id text not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

alter table user_settings
  add column if not exists default_outfit jsonb;

alter table weekly_checkins
  add column if not exists outfit jsonb;

alter table dew_ledger enable row level security;
alter table wardrobe_items enable row level security;

drop policy if exists "own dew select" on dew_ledger;
drop policy if exists "own dew delete" on dew_ledger;
drop policy if exists "own wardrobe select" on wardrobe_items;
drop policy if exists "own wardrobe delete" on wardrobe_items;

create policy "own dew select" on dew_ledger
  for select using (auth.uid() = user_id);

create policy "own dew delete" on dew_ledger
  for delete using (auth.uid() = user_id);

create policy "own wardrobe select" on wardrobe_items
  for select using (auth.uid() = user_id);

create policy "own wardrobe delete" on wardrobe_items
  for delete using (auth.uid() = user_id);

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

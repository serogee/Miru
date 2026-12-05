-- Additive migration: check-in badges.
--
-- Badges count showing up, never scores, forms or streaks. Each badge is
-- stored once per user. earned_on is the entry day that first met the rule,
-- and awarded_at is when Miru's server stored it, which is later for badges
-- earned by check-ins saved before badges existed.
--
-- Users can read and delete their own rows. Inserts happen only through
-- Miru's server with the service-role key. Deleting a check-in keeps its
-- badges; deleting the account removes them.
--
-- Rollout order: this runs on server startup before the API serves traffic.
-- Rollback:
--   drop table if exists user_badges;

create table if not exists user_badges (
  user_id uuid not null references auth.users on delete cascade,
  badge_id text not null,
  earned_on date not null,
  awarded_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);

alter table user_badges enable row level security;

drop policy if exists "own badges select" on user_badges;
drop policy if exists "own badges delete" on user_badges;

create policy "own badges select" on user_badges
  for select using (auth.uid() = user_id);

create policy "own badges delete" on user_badges
  for delete using (auth.uid() = user_id);

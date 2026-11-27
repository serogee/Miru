-- Restrict weekly_checkins RLS so authenticated users can only read and
-- delete their own rows. Canonical inserts and updates happen exclusively
-- through Miru's trusted server write path.
--
-- Rollout order: deploy the server-side save endpoint and updated client
-- before applying this migration.
-- Rollback: recreate the "own checkins" FOR ALL policy if reverting.

drop policy if exists "own checkins" on weekly_checkins;
drop policy if exists "own checkins select" on weekly_checkins;
drop policy if exists "own checkins delete" on weekly_checkins;

create policy "own checkins select" on weekly_checkins
  for select using (auth.uid() = user_id);

create policy "own checkins delete" on weekly_checkins
  for delete using (auth.uid() = user_id);

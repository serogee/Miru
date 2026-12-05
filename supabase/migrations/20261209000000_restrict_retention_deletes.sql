-- Restrict retention table deletes to server-only writes and add an atomic,
-- idempotent starter grant RPC.
--
-- Authenticated callers should only read their own rows in dew_ledger,
-- wardrobe_items, and user_badges. Account clearing deletes these tables
-- through Miru's server using the service-role key with an explicit user_id
-- filter, and deleting an auth.users row cascades automatically.
--
-- Rollout order: this runs on server startup before the API serves traffic.
-- Rollback:
--   drop function if exists miru_grant_starter(uuid, integer, text[]);
--   create policy "own dew delete" on dew_ledger for delete using (auth.uid() = user_id);
--   create policy "own wardrobe delete" on wardrobe_items for delete using (auth.uid() = user_id);
--   create policy "own badges delete" on user_badges for delete using (auth.uid() = user_id);

drop policy if exists "own dew delete" on dew_ledger;
drop policy if exists "own wardrobe delete" on wardrobe_items;
drop policy if exists "own badges delete" on user_badges;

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

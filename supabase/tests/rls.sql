-- Optional RLS verification against a local Supabase instance.
--
--   supabase start
--   supabase db reset                      -- applies supabase/migrations/
--   psql "$(supabase status -o env --override-name db.url)" \
--     -f supabase/tests/rls.sql
--
-- Expected: each DO block raises a notice on success. If a policy is wrong,
-- one of the assertions will raise an exception instead.

-- Helper: create two auth users for testing. In a real project these would be
-- created through Authentication > Users.
do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  row_count int;
  insert_blocked boolean := false;
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
  values
    (user_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test', '', now(), now(), now()),
    (user_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.test', '', now(), now(), now());

  -- Seed one row for each user as privileged role (representing server write).
  insert into weekly_checkins (user_id, entry_date, release_version, answers, result)
  values
    (user_a, '2026-11-16', 'test', '[]'::jsonb, '{}'::jsonb),
    (user_b, '2026-11-17', 'test', '[]'::jsonb, '{}'::jsonb);

  -- Seed one checkin_session per user as privileged role.
  insert into checkin_sessions (id, user_id, entry_date, release_id, expires_at)
  values
    (gen_random_uuid(), user_a, '2026-11-16', 'test', now() + interval '1 day'),
    (gen_random_uuid(), user_b, '2026-11-17', 'test', now() + interval '1 day');

  -- Seed retention rows for each user as privileged role.
  insert into dew_ledger (user_id, event_key, amount)
  values
    (user_a, 'starter', 50),
    (user_b, 'starter', 50);
  insert into wardrobe_items (user_id, item_id)
  values
    (user_a, 'acorn-cap'),
    (user_b, 'acorn-cap');
  insert into user_badges (user_id, badge_id, earned_on)
  values
    (user_a, 'first-checkin', '2026-11-16'),
    (user_b, 'first-checkin', '2026-11-17');

  -- As user A, only A's weekly_checkins, checkin_sessions, and retention rows are visible.
  perform set_config('request.jwt.claim.sub', user_a::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into row_count from weekly_checkins;
  if row_count <> 1 then
    raise exception 'RLS read failed: user A sees % rows', row_count;
  end if;
  select count(*) into row_count from checkin_sessions;
  if row_count <> 1 then
    raise exception 'RLS checkin_sessions read failed: user A sees % rows', row_count;
  end if;
  select count(*) into row_count from dew_ledger;
  if row_count <> 1 then
    raise exception 'RLS dew_ledger read failed: user A sees % rows', row_count;
  end if;
  select count(*) into row_count from wardrobe_items;
  if row_count <> 1 then
    raise exception 'RLS wardrobe_items read failed: user A sees % rows', row_count;
  end if;
  select count(*) into row_count from user_badges;
  if row_count <> 1 then
    raise exception 'RLS user_badges read failed: user A sees % rows', row_count;
  end if;

  -- As user A, direct INSERT into weekly_checkins is denied even for own user_id.
  begin
    insert into weekly_checkins (user_id, entry_date, release_version, answers, result)
    values (user_a, '2026-11-23', 'forged', '[]'::jsonb, '{"code":"RPCE"}'::jsonb);
  exception when insufficient_privilege then
    insert_blocked := true;
  end;
  if not insert_blocked then
    raise exception 'RLS write restriction failed: user A inserted weekly_checkins directly';
  end if;

  -- As user A, direct UPDATE of own or other user's weekly_checkins affects nothing.
  update weekly_checkins set note = 'hacked' where user_id = user_a;
  update weekly_checkins set note = 'hacked' where user_id = user_b;
  select count(*) into row_count from weekly_checkins where note = 'hacked';
  if row_count <> 0 then
    raise exception 'RLS update restriction failed: user A modified weekly_checkins directly';
  end if;

  -- As user A, deleting user B's row affects nothing; deleting own row succeeds.
  delete from weekly_checkins where user_id = user_b;
  select count(*) into row_count from weekly_checkins;
  if row_count <> 1 then
    raise exception 'RLS delete isolation failed: user A sees % rows', row_count;
  end if;

  -- As user A, direct INSERT/UPDATE/DELETE on retention tables is denied even for own rows.
  insert_blocked := false;
  begin
    insert into dew_ledger (user_id, event_key, amount) values (user_a, 'forged', 999);
  exception when insufficient_privilege then
    insert_blocked := true;
  end;
  if not insert_blocked then
    raise exception 'RLS dew_ledger insert restriction failed';
  end if;
  update dew_ledger set amount = 999 where user_id = user_a;
  delete from dew_ledger where user_id = user_a;
  select count(*) into row_count from dew_ledger where amount = 50;
  if row_count <> 1 then
    raise exception 'RLS dew_ledger update/delete restriction failed: % rows remain', row_count;
  end if;

  insert_blocked := false;
  begin
    insert into wardrobe_items (user_id, item_id) values (user_a, 'leaf-hood');
  exception when insufficient_privilege then
    insert_blocked := true;
  end;
  if not insert_blocked then
    raise exception 'RLS wardrobe_items insert restriction failed';
  end if;
  update wardrobe_items set item_id = 'leaf-hood' where user_id = user_a;
  delete from wardrobe_items where user_id = user_a;
  select count(*) into row_count from wardrobe_items where item_id = 'acorn-cap';
  if row_count <> 1 then
    raise exception 'RLS wardrobe_items update/delete restriction failed: % rows remain', row_count;
  end if;

  insert_blocked := false;
  begin
    insert into user_badges (user_id, badge_id, earned_on) values (user_a, 'checkins-365', '2026-11-16');
  exception when insufficient_privilege then
    insert_blocked := true;
  end;
  if not insert_blocked then
    raise exception 'RLS user_badges insert restriction failed';
  end if;
  update user_badges set badge_id = 'checkins-365' where user_id = user_a;
  delete from user_badges where user_id = user_a;
  select count(*) into row_count from user_badges where badge_id = 'first-checkin';
  if row_count <> 1 then
    raise exception 'RLS user_badges update/delete restriction failed: % rows remain', row_count;
  end if;

  -- As user A, server-only retention RPCs cannot be executed directly.
  insert_blocked := false;
  begin
    perform miru_unlock_item(user_a, 'leaf-hood', 0);
  exception when insufficient_privilege then
    insert_blocked := true;
  end;
  if not insert_blocked then
    raise exception 'RPC miru_unlock_item execute restriction failed for authenticated';
  end if;

  insert_blocked := false;
  begin
    perform miru_grant_starter(user_a, 50, array['acorn-cap']);
  exception when insufficient_privilege then
    insert_blocked := true;
  end;
  if not insert_blocked then
    raise exception 'RPC miru_grant_starter execute restriction failed for authenticated';
  end if;

  -- As anonymous, no rows are visible and RPCs cannot be executed.
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('role', 'anon', true);
  select count(*) into row_count from weekly_checkins;
  if row_count <> 0 then
    raise exception 'RLS anonymous failed: anon sees % rows', row_count;
  end if;
  select count(*) into row_count from checkin_sessions;
  if row_count <> 0 then
    raise exception 'RLS checkin_sessions anonymous failed: anon sees % rows', row_count;
  end if;
  select count(*) into row_count from dew_ledger;
  if row_count <> 0 then
    raise exception 'RLS dew_ledger anonymous failed: anon sees % rows', row_count;
  end if;
  select count(*) into row_count from wardrobe_items;
  if row_count <> 0 then
    raise exception 'RLS wardrobe_items anonymous failed: anon sees % rows', row_count;
  end if;
  select count(*) into row_count from user_badges;
  if row_count <> 0 then
    raise exception 'RLS user_badges anonymous failed: anon sees % rows', row_count;
  end if;

  raise notice 'RLS checks passed: isolation, canonical write restriction, and anonymous denial verified';
end $$;

-- Clean up the test users (cascades to their rows).
do $$
begin
  delete from auth.users where email in ('a@example.test', 'b@example.test');
end $$;

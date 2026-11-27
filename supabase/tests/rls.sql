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
  insert into weekly_checkins (user_id, week_start, week_end, release_version, answers, result)
  values
    (user_a, '2026-11-16', '2026-11-22', 'test', '[]'::jsonb, '{}'::jsonb),
    (user_b, '2026-11-16', '2026-11-22', 'test', '[]'::jsonb, '{}'::jsonb);

  -- Seed one checkin_session per user as privileged role.
  insert into checkin_sessions (id, user_id, week_start, week_end, release_id, expires_at)
  values
    (gen_random_uuid(), user_a, '2026-11-16', '2026-11-22', 'test', now() + interval '1 day'),
    (gen_random_uuid(), user_b, '2026-11-16', '2026-11-22', 'test', now() + interval '1 day');

  -- As user A, only A's weekly_checkins and checkin_sessions rows are visible.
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

  -- As user A, direct INSERT into weekly_checkins is denied even for own user_id.
  begin
    insert into weekly_checkins (user_id, week_start, week_end, release_version, answers, result)
    values (user_a, '2026-11-23', '2026-11-29', 'forged', '[]'::jsonb, '{"code":"RPCE"}'::jsonb);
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

  -- As anonymous, no rows are visible in weekly_checkins or checkin_sessions.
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

  raise notice 'RLS checks passed: isolation, canonical write restriction, and anonymous denial verified';
end $$;

-- Clean up the test users (cascades to their rows).
do $$
begin
  delete from auth.users where email in ('a@example.test', 'b@example.test');
end $$;

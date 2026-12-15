-- Run in Supabase SQL Editor after applying the migrations.
-- All test accounts, placements, and role changes roll back at the end.
begin;

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000000901', '{"username":"_migration_check_regular","is_admin":true}'),
  ('00000000-0000-4000-8000-000000000902', '{"username":"_migration_check_admin"}'),
  ('00000000-0000-4000-8000-000000000903', '{"username":"_migration_check_new"}'),
  ('00000000-0000-4000-8000-000000000905', '{"username":"_migration_check_pending"}');
insert into auth.users (id, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000904', '{"username":"_migration_check_idle"}', now());

do $$ begin
  assert not (select is_admin from pixel_war_private.members
    where id = '00000000-0000-4000-8000-000000000901'), 'Signup metadata granted admin';
end $$;

update pixel_war_private.members set is_admin = true
where id = '00000000-0000-4000-8000-000000000902';
update pixel_war_private.members set next_place_at = now() + interval '1 day'
where id = '00000000-0000-4000-8000-000000000901';
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000901', true);
set local role authenticated;

do $$
declare result jsonb; next_result jsonb;
begin
  assert (public.pixel_war_identity()->>'retry_after')::integer = 0, 'Old cooldown blocked the account';
  assert (public.pixel_war_canvas()->>'cooldown_seconds')::integer = 0, 'Canvas still advertises a cooldown';
  result := public.pixel_war_place(0, 0, '#12aB34');
  assert (result->>'retry_after')::integer = 0, 'Regular account received a cooldown';
  assert result->'event'->>'color' = '#12AB34', 'Custom placement color was not normalized';
  assert public.pixel_war_snapshot()->'pixels' @> '[{"x":0,"y":0,"color":"#12AB34"}]',
    'Custom color is missing from the snapshot';
  assert public.pixel_war_history()->0->>'color' = '#12AB34', 'Custom color is missing from history';
  next_result := public.pixel_war_place(1, 0, '#000000');
  assert (next_result->'event'->>'version')::bigint = (result->'event'->>'version')::bigint + 1,
    'Regular account could not place consecutively';
  begin
    perform public.pixel_war_place(1001, 0, '#000000');
    raise exception 'Invalid coordinate was accepted';
  exception when sqlstate 'PT400' then null; end;
  begin
    perform public.pixel_war_place(0, 0, '#12345G');
    raise exception 'Invalid hex color was accepted';
  exception when sqlstate 'PT400' then null; end;
  begin
    perform public.pixel_war_rename('Unauthorized');
    raise exception 'Regular user renamed the board';
  exception when sqlstate 'PT403' then null; end;
  begin
    update public.pixel_war_canvases set cooldown_seconds = 1 where id = 1;
    raise exception 'Direct table write was allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from pixel_war_private.members;
    raise exception 'Private members were readable';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000902', true);
do $$
declare first_result jsonb; second_result jsonb;
begin
  first_result := public.pixel_war_place(0, 0, '#FFFFFF');
  second_result := public.pixel_war_place(1, 0, '#000000');
  assert (first_result->>'retry_after')::integer = 0, 'Admin cooldown was nonzero';
  assert (second_result->>'retry_after')::integer = 0, 'Admin could not place again';
  assert (second_result->'event'->>'version')::bigint =
    (first_result->'event'->>'version')::bigint + 1, 'Version did not advance';
  assert public.pixel_war_rename('Migration check')->>'title' = 'Migration check', 'Admin rename failed';
  assert jsonb_array_length(public.pixel_war_history()) <= 50, 'History limit exceeded';
  assert jsonb_array_length(public.pixel_war_leaderboard()) <= 10, 'Leaderboard limit exceeded';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000903', true);
do $$
declare first_result jsonb; second_result jsonb;
begin
  first_result := public.pixel_war_place(2, 0, '#FFFFFF');
  second_result := public.pixel_war_place(3, 0, '#000000');
  assert (second_result->'event'->>'version')::bigint = (first_result->'event'->>'version')::bigint + 1,
    'New account could not place consecutively';
  assert (select count(*) from public.pixel_war_placements
    where user_id = '00000000-0000-4000-8000-000000000903') = 2,
    'New account history did not return its own placements';
end $$;

reset role;
do $$ begin
  assert (select count(*) from public.pixel_war_placements where user_id in
    ('00000000-0000-4000-8000-000000000901', '00000000-0000-4000-8000-000000000902',
     '00000000-0000-4000-8000-000000000903')) = 6,
    'Audit entries missing';
  assert exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
    and schemaname = 'public' and tablename = 'pixel_war_placements'), 'Realtime is not enabled';
end $$;

select set_config('request.jwt.claim.sub', '', true);
set local role anon;
do $$ begin
  perform public.pixel_war_canvas();
  perform public.pixel_war_snapshot();
  perform public.pixel_war_history();
  perform public.pixel_war_leaderboard();
  assert (select count(*) from public.pixel_war_search_usernames('_MIGRATION_CHECK_I')
    where username = '_migration_check_idle') = 1, 'Confirmed user with no placements was missing';
  assert not exists (select 1 from public.pixel_war_search_usernames('_migration_check_pending')),
    'Unconfirmed signup was returned';
  assert (select count(*) from public.pixel_war_search_usernames('_migration_check_regular')) = 1,
    'Search did not return one result for a user with several placements';
  assert not exists (select 1 from public.pixel_war_search_usernames('_migration_check_regular', '_migration_check_regular')),
    'Search repeated the previous page cursor';
  assert not exists (select 1 from public.pixel_war_search_usernames('%')),
    'Search treated a literal percent as a wildcard';
  begin
    perform public.pixel_war_place(0, 0, '#000000');
    raise exception 'Anonymous placement was allowed';
  exception when insufficient_privilege then null; end;
end $$;

rollback;
select 'PASS: permissions, validation, consecutive placements, admin rename, audit, username search, and Realtime; test data rolled back.' as result;

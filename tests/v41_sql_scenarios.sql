\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
-- v41 logged-only admin stats. Prereq: stub + social..v40 + v41 applied.

create or replace function pg_temp.chk(p_name text, p_ok boolean) returns text language sql as $$
  select case when coalesce(p_ok, false) then 'PASS: ' else 'FAIL: ' end || p_name $$;

create or replace function pg_temp.as_user(p uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p::text,''), false);
  perform set_config('request.jwt.claim.role', case when p is null then 'anon' else 'authenticated' end, false);
  perform set_config('request.jwt.claims', case when p is null then '{}' else json_build_object('sub',p,'email',p_email,'role','authenticated')::text end, false);
end $$;

create or replace function pg_temp.expect_err(p_name text, p_sql text, p_code text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'FAIL: ' || p_name || ' (no error raised)';
exception when others then
  return case when sqlstate = p_code then 'PASS: ' else 'FAIL: ' end || p_name || ' [' || sqlstate || ' ' || sqlerrm || ']';
end $$;

insert into auth.users (id, email, created_at, last_sign_in_at) values
 ('00000000-0000-0000-0000-00000000000a','randw50@gmail.com', now() - interval '60 days', now() - interval '1 hour'),
 ('00000000-0000-0000-0000-00000000000b','bruce@example.com', now() - interval '20 days', now() - interval '2 days'),
 ('00000000-0000-0000-0000-00000000000c','christian@example.com', now() - interval '10 days', now() - interval '3 days'),
 ('00000000-0000-0000-0000-0000000000aa','qa-test@tallyit.fun', now() - interval '1 day', now() - interval '1 hour');
insert into public.profiles (id, display_name, email, friend_code, created_at) values
 ('00000000-0000-0000-0000-00000000000a','Rand Wilkinson','randw50@gmail.com','RAND-0001', now() - interval '60 days'),
 ('00000000-0000-0000-0000-00000000000b','Bruce','bruce@example.com','BRUC-0002', now() - interval '20 days'),
 ('00000000-0000-0000-0000-00000000000c','Christian','christian@example.com','CHRI-0003', now() - interval '10 days'),
 ('00000000-0000-0000-0000-0000000000aa','QA Test','qa-test@tallyit.fun','QATS-0004', now() - interval '1 day')
on conflict (id) do update set display_name=excluded.display_name, email=excluded.email, friend_code=excluded.friend_code;

update public.profiles set is_test_account = true where id = '00000000-0000-0000-0000-0000000000aa';

-- 3 real logged games + 1 leftover QA row (created_by null) + 1 test-only game
insert into public.games (id, client_game_id, created_by, game_type, winner, payload, created_at, ended_at) values
 ('11111111-1111-1111-1111-111111111111','g_rand_nertz','00000000-0000-0000-0000-00000000000a','nertz','Rand','{"players":[{"name":"Rand"},{"name":"Bruce"}],"meta":{"variation_key":"standard"}}', now() - interval '1 day', now() - interval '1 day'),
 ('22222222-2222-2222-2222-222222222222','g_bruce_nertz','00000000-0000-0000-0000-00000000000b','nertz','Bruce','{"players":[{"name":"Bruce"},{"name":"Rand"}],"variation_key":"teams"}', now() - interval '2 days', now() - interval '2 days'),
 ('33333333-3333-3333-3333-333333333333','g_chris_catan','00000000-0000-0000-0000-00000000000c','catan','Christian','{"players":[{"name":"Christian"},{"name":"A"},{"name":"B"},{"name":"C"}],"variationKey":"cities_knights"}', now() - interval '3 days', now() - interval '3 days'),
 ('44444444-4444-4444-4444-444444444444','g_old','00000000-0000-0000-0000-00000000000a','hearts','Rand','{"players":[{"name":"Rand"},{"name":"Bruce"},{"name":"C"},{"name":"D"}]}', now() - interval '40 days', now() - interval '40 days'),
 ('58ca09d7-35c6-4ff5-a849-94e5bc1b4ad4','g_qa_leftover',null,'nertz','QA Test','{}', now() - interval '1 hour', now() - interval '1 hour'),
 ('55555555-5555-5555-5555-555555555555','g_test_only','00000000-0000-0000-0000-0000000000aa','flip7','QA Test','{"players":[{"name":"QA Test"}]}', now() - interval '1 hour', now() - interval '1 hour');

delete from public.game_participants;
insert into public.game_participants (game_id, user_id, display_name, score, is_winner, seat_order) values
 ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-00000000000a','Rand',10,true,0),
 ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-00000000000b','Bruce',8,false,1),
 ('22222222-2222-2222-2222-222222222222','00000000-0000-0000-0000-00000000000b','Bruce',12,true,0),
 ('33333333-3333-3333-3333-333333333333','00000000-0000-0000-0000-00000000000c','Christian',10,true,0),
 ('55555555-5555-5555-5555-555555555555','00000000-0000-0000-0000-0000000000aa','QA Test',50,true,0);

-- Unlogged starts: many more than logged games. Must not affect play KPIs.
insert into public.game_play_events (game_key, variation_key, player_count, user_id, created_at)
select 'nertz', 'standard', 2, case when i % 3 = 0 then '00000000-0000-0000-0000-00000000000a'::uuid else null end, now() - (i || ' hours')::interval
from generate_series(1, 40) i;

select pg_temp.chk('anon cannot execute get_admin_stats',
  not has_function_privilege('anon', 'public.get_admin_stats()', 'execute'));
select pg_temp.chk('authenticated can execute get_admin_stats',
  has_function_privilege('authenticated', 'public.get_admin_stats()', 'execute'));
select pg_temp.chk('anon cannot execute admin_list_plays',
  not has_function_privilege('anon', 'public.admin_list_plays(text, int, int, text, text, text, text, text, date)', 'execute'));
select pg_temp.chk('helpers are not executable by authenticated',
  not has_function_privilege('authenticated', 'public._v41_is_logged_game(uuid)', 'execute')
  and not has_function_privilege('anon', 'public._v41_is_logged_game(uuid)', 'execute'));

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a','randw50@gmail.com');
set role authenticated;
select public.get_admin_stats() as stats \gset
select public.admin_list_plays() as p_all \gset
select public.admin_list_plays(p_window => '7d') as p_7d \gset
select public.admin_list_plays(p_window => '30d') as p_30d \gset
select public.admin_list_game_breakdown() as gb \gset
select public.admin_list_variation_breakdown() as vb \gset
select public.admin_list_daily_plays() as dp \gset
select public.admin_list_users() as u_all \gset
reset role;

select pg_temp.chk('total_plays counts logged games with created_by, not start events (4, not 40)',
  (:'stats'::jsonb->'totals'->>'total_plays')::int = 4
  and (select count(*) from public.game_play_events) = 40);
select pg_temp.chk('plays_7d / plays_30d ignore the 40-day-old logged game',
  (:'stats'::jsonb->'totals'->>'plays_7d')::int = 3
  and (:'stats'::jsonb->'totals'->>'plays_30d')::int = 3);
select pg_temp.chk('QA leftover and test-only games are not counted as plays',
  not exists (select 1 from jsonb_array_elements(:'p_all'::jsonb->'rows') r where r->>'id' in ('58ca09d7-35c6-4ff5-a849-94e5bc1b4ad4','55555555-5555-5555-5555-555555555555')));
select pg_temp.chk('admin_list_plays reconciles with total_plays / plays_7d / plays_30d',
  (:'p_all'::jsonb->>'total')::int = (:'stats'::jsonb->'totals'->>'total_plays')::int
  and (:'p_7d'::jsonb->>'total')::int = (:'stats'::jsonb->'totals'->>'plays_7d')::int
  and (:'p_30d'::jsonb->>'total')::int = (:'stats'::jsonb->'totals'->>'plays_30d')::int
  and (:'p_all'::jsonb->>'total')::int = 4);
select pg_temp.chk('by_game sums to total_plays and matches game breakdown',
  (select sum((r->>'play_count')::int) from jsonb_array_elements(:'stats'::jsonb->'by_game') r) = 4
  and (select sum((r->>'play_count')::int) from jsonb_array_elements(:'gb'::jsonb->'rows') r) = 4
  and (select jsonb_agg(jsonb_build_array(r->>'game_key', (r->>'play_count')::int) order by r->>'game_key') from jsonb_array_elements(:'gb'::jsonb->'rows') r)
    = (select jsonb_agg(jsonb_build_array(r->>'game_key', (r->>'play_count')::int) order by r->>'game_key') from jsonb_array_elements(:'stats'::jsonb->'by_game') r));
select pg_temp.chk('by_variation reads payload variation keys and sums to total_plays',
  (select sum((r->>'play_count')::int) from jsonb_array_elements(:'stats'::jsonb->'by_variation') r) = 4
  and exists (select 1 from jsonb_array_elements(:'stats'::jsonb->'by_variation') r where r->>'game_key' = 'nertz' and r->>'variation_key' = 'teams')
  and exists (select 1 from jsonb_array_elements(:'stats'::jsonb->'by_variation') r where r->>'game_key' = 'catan' and r->>'variation_key' = 'cities_knights')
  and (select jsonb_agg(jsonb_build_array(r->>'game_key', r->>'variation_key', (r->>'play_count')::int) order by r->>'game_key', r->>'variation_key') from jsonb_array_elements(:'vb'::jsonb->'rows') r)
    = (select jsonb_agg(jsonb_build_array(r->>'game_key', r->>'variation_key', (r->>'play_count')::int) order by r->>'game_key', r->>'variation_key') from jsonb_array_elements(:'stats'::jsonb->'by_variation') r));
select pg_temp.chk('daily plays (30 rows) matches daily_plays_30d and sums to plays_30d',
  (:'dp'::jsonb->>'total')::int = 30
  and (select jsonb_agg(jsonb_build_array(r->>'date', (r->>'play_count')::int) order by r->>'date') from jsonb_array_elements(:'dp'::jsonb->'rows') r)
    = (select jsonb_agg(jsonb_build_array(r->>'date', (r->>'play_count')::int) order by r->>'date') from jsonb_array_elements(:'stats'::jsonb->'daily_plays_30d') r)
  and (select sum((r->>'play_count')::int) from jsonb_array_elements(:'stats'::jsonb->'daily_plays_30d') r) = 3);
select pg_temp.chk('user plays count logged games created by that user, not start events',
  (select (r->>'plays')::int from jsonb_array_elements(:'u_all'::jsonb->'rows') r where r->>'email' = 'randw50@gmail.com') = 2);

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b','bruce@example.com');
set role authenticated;
select pg_temp.expect_err('non-admin cannot get_admin_stats', 'select public.get_admin_stats()', '42501');
select pg_temp.expect_err('non-admin cannot admin_list_plays', 'select public.admin_list_plays()', '42501');
reset role;

select pg_temp.as_user(null, null);
set role anon;
select pg_temp.expect_err('anon cannot get_admin_stats', 'select public.get_admin_stats()', '42501');
reset role;

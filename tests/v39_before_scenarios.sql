-- v39 BEFORE scenarios: the LIVE privilege state (main chain + tests/v39_live_seed.py), before supabase_v39_auth_lockdown.sql.
-- Shows what is open on live today. Run from the repo root: psql -f tests/v39_before_scenarios.sql
\set QUIET on
\pset tuples_only on
\pset format unaligned
set client_min_messages = warning;
\i tests/v39_common.sql
\set G1 '''40404040-0000-4000-8000-000000000001'''
\set UNA '''00000000-0000-0000-0000-0000000040a1'''
\set DOS '''00000000-0000-0000-0000-0000000040a2'''

-- 1. anon can execute the 28 functions (12 explicit grants, 16 through PUBLIC)
select pg_temp.chk('before: anon can execute 28 public functions (12 explicit, 16 through PUBLIC), as on live',
  (select count(*) = 28 from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute'))
  and (select count(*) = 16 from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
         and exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)));
select pg_temp.as_user(null, null);
set role anon;
select pg_temp.chk('before: anon calls generate_friend_code (open through PUBLIC)', public.generate_friend_code('Zz') is not null);
select pg_temp.chk('before: anon calls can_view_game / is_group_member (RLS helpers, open through PUBLIC)',
  public.can_view_game(:G1, :UNA) is not null and public.is_group_member('39393939-0000-4000-8000-0000000000a1', :UNA));
select pg_temp.chk('before: anon calls record_game_play (explicit anon grant; inserts a play event with no user)',
  (public.record_game_play('catan', 'standard', 3)->>'ok')::boolean);
select pg_temp.chk('before: anon calls submit_game_request (live body, explicit anon grant; files a request with no user)',
  (public.submit_game_request('Signed Out Game', null, null)->>'ok')::boolean);
select pg_temp.chk('before: anon reads community_variations directly (SELECT grant + anon policy)',
  (select count(*) >= 0 from public.community_variations));
reset role;

-- 2. the owner-only helpers are already closed on live: the seat hijack is NOT reachable
select pg_temp.as_user(:DOS, 'dos40@example.com');
set role authenticated;
select pg_temp.expect_err('before: stranger _v24_apply_link -> 42501 (already owner-only on live)',
  $q$select public._v24_apply_link('40404040-0000-4000-8000-000000000001'::uuid, 'Zed', '00000000-0000-0000-0000-0000000040a2'::uuid, '00000000-0000-0000-0000-0000000040a2'::uuid, 'claim')$q$, '42501', 'permission denied for function%');

-- 3. score_history "allow all": a signed-in stranger reads and overwrites another user's legacy row
select pg_temp.chk('before: stranger Dos sees Una''s score_history row ("allow all")', (select count(*) = 1 from public.score_history where user_id = :UNA));
with u as (update public.score_history set history = '[]' where user_id = :UNA returning 1)
select pg_temp.chk('before: stranger Dos overwrites Una''s score_history row ("allow all")', (select count(*) = 1 from u));
reset role;

-- 4. anon table privileges as on live (12 tables; TRUNCATE etc., SELECT on community_variations)
select pg_temp.chk('before: anon holds privileges on 12 public tables (TRUNCATE on games, SELECT on community_variations)',
  (select count(distinct c.oid) = 12 from pg_class c, aclexplode(c.relacl) a where c.relnamespace = 'public'::regnamespace and a.grantee = 'anon'::regrole)
  and has_table_privilege('anon', 'public.games', 'truncate') and has_table_privilege('anon', 'public.community_variations', 'select'));

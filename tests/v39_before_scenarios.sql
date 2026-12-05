\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
-- =============================================================================
-- v39 BEFORE the lockdown (main 2c6698e chain + Supabase default privileges, tests/supabase_default_privs_stub.sql).
-- Proves what an anonymous caller (publishable key only) can do today. Run by tests/run_v39_sql.sh. Never live.
-- =============================================================================
\i tests/v39_common.sql

-- The six audited functions: anon can call every one of them.
select pg_temp.as_user(null, null);
set role anon;
select pg_temp.chk('before: anon submit_game_request works', (public.submit_game_request('Anon game 39', 'https://example.com', 'anon39@example.com')->>'ok')::boolean);
select pg_temp.chk('before: anon record_game_play works', (public.record_game_play('catan', 'standard', 3)->>'ok')::boolean);
select pg_temp.chk('before: anon get_variation_popularity returns rows', (select count(*) >= 1 from public.get_variation_popularity('catan')));
select public.publish_custom_variation('catan', 'Anon Variation 39', 'made while signed out', '["one rule"]'::jsonb, '{}'::jsonb, 'nobody') as pub \gset
select pg_temp.chk('before: anon publish_custom_variation works (anon can publish a public variation)', (:'pub'::jsonb->>'ok')::boolean);
select pg_temp.chk('before: anon list_community_variations lists it', (select count(*) = 1 from public.list_community_variations('catan') where name = 'Anon Variation 39'));
select pg_temp.chk('before: anon preview_participant_claim shows the open claim', public.preview_participant_claim(current_setting('test.claim'))->>'status' = 'open');
select pg_temp.chk('before: anon can select community_variations', (select count(*) >= 1 from public.community_variations));
reset role;

-- Audit-missed exposures reachable by anon through the default privileges (helpers with no auth check).
select pg_temp.as_user(null, null);
set role anon;
select pg_temp.chk('before: FINDING anon _v26_favs_json(any user id) returns that user''s favorites', public._v26_favs_json('00000000-0000-0000-0000-0000000039a1') = '["catan"]'::jsonb);
select pg_temp.chk('before: FINDING anon _v26_game_json(any game, any user) returns the game', public._v26_game_json('39393939-0000-4000-8000-000000000001','00000000-0000-0000-0000-0000000039a1') is not null);
select pg_temp.chk('before: FINDING anon _v24_my_name_keys(any user id) returns name keys derived from the account email', (select count(*) >= 2 from public._v24_my_name_keys('00000000-0000-0000-0000-0000000039a1')));
reset role;

-- Matrix: how many public functions anon can execute today.
select pg_temp.chk('before: anon can execute exactly 57 public functions (6 audited + 6 granted on purpose + 45 via default privileges)',
  (select count(*) = 57 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind in ('f','p') and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') and has_function_privilege('anon', p.oid, 'execute')));
select pg_temp.chk('before: PUBLIC holds EXECUTE on 16 of them (revoke ... from public alone never closed anon)',
  (select count(*) = 16 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind in ('f','p') and has_function_privilege('anon', p.oid, 'execute') and exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0)));

-- Over-privilege that v39 does NOT change (authenticated); printed for the record, not counted.
select pg_temp.as_user('00000000-0000-0000-0000-0000000039a2','dos39@example.com');
set role authenticated;
select 'NOTE: authenticated stranger calling _v24_apply_link on someone else''s game returned ' || (public._v24_apply_link('39393939-0000-4000-8000-000000000001','zed','00000000-0000-0000-0000-0000000039a2','00000000-0000-0000-0000-0000000039a1','claim'))::text;
reset role;

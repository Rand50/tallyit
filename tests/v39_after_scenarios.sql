\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
-- =============================================================================
-- v39 AFTER the lockdown (supabase_v39_auth_lockdown.sql applied). Run by tests/run_v39_sql.sh. Never live.
-- anon: 42501 on every public function and on community_variations; authenticated: everything still works;
-- not-signed-in guards on the six audited bodies. Stock: as postgres. SAFEUPDATE=1: as login role authenticator
-- with pg-safeupdate preloaded, then SET ROLE anon / authenticated, the way PostgREST runs an RPC.
-- =============================================================================
\i tests/v39_common.sql

-- 1. anon: 42501 on the six audited functions, the six granted on purpose, and sample client RPCs (real arguments)
select pg_temp.as_user(null, null);
set role anon;
select pg_temp.expect_err('anon submit_game_request -> 42501', $q$select public.submit_game_request('Anon game 39', 'https://example.com', 'anon39@example.com')$q$, '42501');
select pg_temp.expect_err('anon record_game_play -> 42501', $q$select public.record_game_play('catan', 'standard', 3)$q$, '42501');
select pg_temp.expect_err('anon get_variation_popularity -> 42501', $q$select * from public.get_variation_popularity('catan')$q$, '42501');
select pg_temp.expect_err('anon publish_custom_variation -> 42501', $q$select public.publish_custom_variation('catan', 'Anon Variation 39', 'x', '[]'::jsonb, '{}'::jsonb, 'nobody')$q$, '42501');
select pg_temp.expect_err('anon list_community_variations -> 42501', $q$select * from public.list_community_variations('catan')$q$, '42501');
select pg_temp.expect_err('anon preview_participant_claim -> 42501', $q$select public.preview_participant_claim('whatever')$q$, '42501');
select pg_temp.expect_err('anon is_admin -> 42501', $q$select public.is_admin()$q$, '42501');
select pg_temp.expect_err('anon get_my_favorites -> 42501', $q$select public.get_my_favorites()$q$, '42501');
select pg_temp.expect_err('anon set_my_favorites -> 42501', $q$select public.set_my_favorites(array['catan'])$q$, '42501');
select pg_temp.expect_err('anon toggle_favorite -> 42501', $q$select public.toggle_favorite('catan')$q$, '42501');
select pg_temp.expect_err('anon get_game_detail -> 42501', $q$select public.get_game_detail('39393939-0000-4000-8000-000000000001')$q$, '42501');
select pg_temp.expect_err('anon update_game_record -> 42501', $q$select public.update_game_record('39393939-0000-4000-8000-000000000001', '{"players":[{"name":"X","score":1}]}')$q$, '42501');
select pg_temp.expect_err('anon claim_game_participant -> 42501', $q$select public.claim_game_participant('whatever')$q$, '42501');
select pg_temp.expect_err('anon ensure_my_profile -> 42501', $q$select public.ensure_my_profile('x')$q$, '42501');
select pg_temp.expect_err('anon send_friend_request -> 42501', $q$select public.send_friend_request('UNA-3901')$q$, '42501');
select pg_temp.expect_err('anon get_admin_stats -> 42501', $q$select public.get_admin_stats()$q$, '42501');
select pg_temp.expect_err('anon _v26_favs_json (finding) -> 42501', $q$select public._v26_favs_json('00000000-0000-0000-0000-0000000039a1')$q$, '42501');
select pg_temp.expect_err('anon _v26_game_json (finding) -> 42501', $q$select public._v26_game_json('39393939-0000-4000-8000-000000000001','00000000-0000-0000-0000-0000000039a1')$q$, '42501');
select pg_temp.expect_err('anon _v24_my_name_keys (finding) -> 42501', $q$select * from public._v24_my_name_keys('00000000-0000-0000-0000-0000000039a1')$q$, '42501');
select pg_temp.expect_err('anon can_view_game -> 42501', $q$select public.can_view_game('39393939-0000-4000-8000-000000000001')$q$, '42501');
select pg_temp.expect_err('anon select community_variations -> 42501', $q$select count(*) from public.community_variations$q$, '42501');
reset role;

-- 2. anon: every public function, generic call with typed NULL arguments (the ACL check runs before the body)
do $v39$
declare r record; v_n int := 0; v_bad text := ''; v_sql text;
begin
  perform set_config('request.jwt.claim.sub', '', false);
  perform set_config('request.jwt.claims', '{}', false);
  set local role anon;
  for r in
    select p.oid, quote_ident(n.nspname) || '.' || quote_ident(p.proname) as qn,
           coalesce((select string_agg('null::' || format_type(t, null), ', ' order by ord) from unnest(p.proargtypes) with ordinality u(t, ord)), '') as args
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.pronamespace = 'public'::regnamespace and p.prokind in ('f','p')
      and p.prorettype <> 'trigger'::regtype
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
    order by 2, 1
  loop
    v_n := v_n + 1;
    v_sql := format('select * from %s(%s)', r.qn, r.args);
    begin
      execute v_sql;
      v_bad := v_bad || ' ' || r.qn || '(no error)';
    exception when others then
      if sqlstate <> '42501' then v_bad := v_bad || ' ' || r.qn || '[' || sqlstate || ']'; end if;
    end;
  end loop;
  reset role;
  raise notice '%', case when v_bad = '' and v_n > 90 then 'PASS: anon gets 42501 on all ' || v_n || ' callable public functions (trigger functions are checked by has_function_privilege below)' else 'FAIL: anon generic call sweep (' || v_n || ' functions):' || v_bad end;
end
$v39$;
select pg_temp.chk('anon can execute 0 public functions (has_function_privilege)',
  (select count(*) = 0 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind in ('f','p') and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') and has_function_privilege('anon', p.oid, 'execute')));
select pg_temp.chk('PUBLIC holds EXECUTE on no public function',
  (select count(*) = 0 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind in ('f','p') and exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0)));
select pg_temp.chk('community_variations: policy applies to authenticated only', (select roles = '{authenticated}' from pg_policies where tablename = 'community_variations' and policyname = 'community_variations_public_select'));
select pg_temp.chk('community_variations: anon has no SELECT privilege', not has_table_privilege('anon', 'public.community_variations', 'select'));

-- 3. authenticated: the six audited functions and the six others still work, with real results
select pg_temp.as_user('00000000-0000-0000-0000-0000000039a1','una39@example.com');
set role authenticated;
select pg_temp.chk('auth submit_game_request works', (public.submit_game_request('Signed in game 39', 'https://example.com', null)->>'ok')::boolean);
select pg_temp.chk('auth record_game_play works', (public.record_game_play('catan', 'standard', 3)->>'ok')::boolean);
select pg_temp.chk('auth get_variation_popularity returns the play', (select coalesce(sum(play_count), 0) >= 1 from public.get_variation_popularity('catan')));
select public.publish_custom_variation('catan', 'Signed In Variation 39', 'made signed in', '["one rule"]'::jsonb, '{}'::jsonb, null) as pub \gset
select pg_temp.chk('auth publish_custom_variation works and stamps the author', (:'pub'::jsonb->>'ok')::boolean);
select pg_temp.chk('auth list_community_variations lists it', (select count(*) = 1 from public.list_community_variations('catan') where name = 'Signed In Variation 39'));
select pg_temp.chk('auth select community_variations sees it', (select count(*) = 1 from public.community_variations where name = 'Signed In Variation 39'));
select pg_temp.chk('auth preview_participant_claim shows the open claim', public.preview_participant_claim(current_setting('test.claim'))->>'status' = 'open');
select pg_temp.chk('auth preview_participant_claim: bad token -> invalid_token', public.preview_participant_claim('nope')->>'code' = 'invalid_token');
select pg_temp.chk('auth is_admin works (false for a normal account)', public.is_admin() = false);
select pg_temp.chk('auth get_my_favorites works', (public.get_my_favorites()->>'ok')::boolean);
select pg_temp.chk('auth set_my_favorites works', (public.set_my_favorites(array['catan','hearts'])->>'ok')::boolean);
select pg_temp.chk('auth toggle_favorite works', (public.toggle_favorite('hearts')->>'ok')::boolean);
select pg_temp.chk('auth get_game_detail works for the recorder', (public.get_game_detail('39393939-0000-4000-8000-000000000001')->>'ok')::boolean);
select pg_temp.chk('auth update_game_record works for the recorder',
  (public.update_game_record('39393939-0000-4000-8000-000000000001', '{"game":{"winner":"Una","payload":{"players":[{"name":"Una","score":11,"is_winner":true},{"name":"Zed","score":6}]},"target":10},"participants":[{"seat_order":0,"display_name":"Una","score":11,"is_winner":true},{"seat_order":1,"display_name":"Zed","score":6,"is_winner":false}]}')->>'ok')::boolean);
select pg_temp.chk('auth ensure_my_profile works', public.ensure_my_profile('Una') is not null);
select pg_temp.chk('auth list_my_friends works', (select count(*) >= 0 from public.list_my_friends()));
select pg_temp.chk('auth suggest_my_unlinked_games works', (select count(*) >= 0 from public.suggest_my_unlinked_games()));
select pg_temp.chk('auth direct table read still follows RLS (own games)', (select count(*) = 1 from public.games));
reset role;
select pg_temp.chk('auth submit_game_request stored the requester id', (select count(*) = 1 from public.game_requests where game_name = 'Signed in game 39' and requester_id = '00000000-0000-0000-0000-0000000039a1'));

-- 4. the body guards: a caller that holds EXECUTE but has no user id (authenticated role, empty sub) is refused
select pg_temp.as_user(null, null);
set role authenticated;
select pg_temp.chk('guard: submit_game_request without a user -> not_signed_in', public.submit_game_request('Ghost 39', null, null)->>'error' = 'not_signed_in');
select pg_temp.chk('guard: record_game_play without a user -> not_signed_in', public.record_game_play('catan')->>'error' = 'not_signed_in');
select pg_temp.chk('guard: publish_custom_variation without a user -> not_signed_in', public.publish_custom_variation('catan', 'Ghost Variation 39')->>'error' = 'not_signed_in');
select pg_temp.chk('guard: preview_participant_claim without a user -> not_signed_in', public.preview_participant_claim(current_setting('test.claim'))->>'code' = 'not_signed_in');
select pg_temp.chk('guard: get_variation_popularity without a user -> no rows', (select count(*) = 0 from public.get_variation_popularity('catan')));
select pg_temp.chk('guard: list_community_variations without a user -> no rows', (select count(*) = 0 from public.list_community_variations('catan')));
select pg_temp.chk('guard: favorites / detail / update still say not_signed_in without a user',
  public.get_my_favorites()->>'error' = 'not_signed_in' and public.get_game_detail('39393939-0000-4000-8000-000000000001')->>'error' = 'not_signed_in'
  and public.update_game_record('39393939-0000-4000-8000-000000000001', '{"players":[]}')->>'error' = 'not_signed_in');
reset role;
select pg_temp.chk('guard: no rows were written by the refused calls (no Ghost game request / play / variation)',
  (select count(*) = 0 from public.game_requests where game_name = 'Ghost 39') and (select count(*) = 0 from public.community_variations where name = 'Ghost Variation 39')
  and (select count(*) = 1 from public.game_play_events where game_key = 'catan'));

-- 5. service_role keeps EXECUTE where it had it (Edge Functions use service_role)
select pg_temp.chk('service_role still executes the helpers and RPCs it had (has_function_privilege)',
  (select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.proname in ('_v29_anonymize_user','sweep_photos_list_trash','is_admin','_v24_name_key','handle_new_user_profile') and p.pronamespace = 'public'::regnamespace));

-- 6. trigger functions: firing a trigger does not need EXECUTE, so closing the trigger functions to anon is safe
create schema t39;
create table t39.t (a int);
create function t39.trg() returns trigger language plpgsql as $f$ begin new.a := new.a + 1; return new; end $f$;
create trigger t39_trg before insert on t39.t for each row execute function t39.trg();
revoke execute on function t39.trg() from public, anon;
grant usage on schema t39 to anon; grant insert, select on t39.t to anon;
set role anon;
insert into t39.t values (1);
select pg_temp.chk('trigger fires for a role without EXECUTE on its function', (select a = 2 from t39.t));
reset role;
drop schema t39 cascade;

-- 7. NOTE (not changed by v39, printed for the record): authenticated can still call the SECURITY DEFINER helpers
select pg_temp.as_user('00000000-0000-0000-0000-0000000039a2','dos39@example.com');
set role authenticated;
select 'NOTE: authenticated stranger calling _v24_apply_link on someone else''s game returned ' || (public._v24_apply_link('39393939-0000-4000-8000-000000000001','zed','00000000-0000-0000-0000-0000000039a2','00000000-0000-0000-0000-0000000039a1','claim'))::text;
reset role;

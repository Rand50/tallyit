-- v39 AFTER scenarios: LIVE privilege state + supabase_v39_auth_lockdown.sql. Run from the repo root.
\set QUIET on
\pset tuples_only on
\pset format unaligned
set client_min_messages = warning;
\i tests/v39_common.sql
\set G1 '''40404040-0000-4000-8000-000000000001'''
\set G3 '''40404040-0000-4000-8000-000000000003'''
\set GRP '''39393939-0000-4000-8000-0000000000a1'''
\set UNA '''00000000-0000-0000-0000-0000000040a1'''
\set DOS '''00000000-0000-0000-0000-0000000040a2'''
\set TRES '''00000000-0000-0000-0000-0000000040a3'''
\set CUATRO '''00000000-0000-0000-0000-0000000040a4'''

-- 1. anon: 42501 on every one of the 28 (trigger functions: no EXECUTE; they cannot be called directly anyway)
set client_min_messages = notice;
do $t$
declare r record; v_bad text := ''; v_call int := 0; v_trig int := 0;
begin
  perform set_config('request.jwt.claim.sub', '', false);
  perform set_config('request.jwt.claims', '{}', false);
  for r in select p.oid, p.oid::regprocedure::text as sig, p.proname, p.prorettype = 'trigger'::regtype as is_trig,
                  (select string_agg('null::' || format_type(t, null), ', ' order by o) from unnest(p.proargtypes) with ordinality u(t, o)) as args
           from pg_proc p where p.pronamespace = 'public'::regnamespace and p.oid::regprocedure::text = any(array[
 '_v24_games_apply_links()','_v24_name_key(text)','_v24_participant_apply_link()','_v24_payload_strip_user(jsonb,uuid)','_v24_try_uuid(text)',
 '_v26_fav_key(text)','_v26_games_guard_edit_cols()','_v30_games_guard_posted()','can_view_game(uuid,uuid)','can_view_profile(uuid,uuid)',
 'derive_display_name(jsonb,text)','generate_friend_code(text)','get_game_detail(uuid)','get_my_favorites()','get_variation_popularity(text)',
 'handle_new_user_profile()','is_admin()','is_game_participant(uuid,uuid)','is_group_member(uuid,uuid)','is_group_owner(uuid,uuid)',
 'list_community_variations(text)','preview_participant_claim(text)','publish_custom_variation(text,text,text,jsonb,jsonb,text)',
 'record_game_play(text,text,integer)','set_my_favorites(text[])','submit_game_request(text,text,text)','toggle_favorite(text)',
 'update_game_record(uuid,jsonb,timestamp with time zone)']) order by 2 loop
    if r.is_trig then
      v_trig := v_trig + 1;
      if has_function_privilege('anon', r.oid, 'execute') then v_bad := v_bad || ' ' || r.sig || '(anon has EXECUTE)'; end if;
      continue;
    end if;
    v_call := v_call + 1;
    begin
      set local role anon;
      execute format('select public.%I(%s)', r.proname, coalesce(r.args, ''));
      reset role;
      v_bad := v_bad || ' ' || r.sig || '(ran)';
    exception when others then
      reset role;
      if sqlstate <> '42501' or sqlerrm not like 'permission denied for function%' then v_bad := v_bad || ' ' || r.sig || '[' || sqlstate || ' ' || sqlerrm || ']'; end if;
    end;
  end loop;
  raise notice '%', case when v_bad = '' and v_call = 23 and v_trig = 5 then 'PASS: anon -> 42501 permission denied on all 23 callable functions of the 28; the 5 trigger functions have no anon EXECUTE'
                         else 'FAIL: anon sweep (' || v_call || '+' || v_trig || '):' || v_bad end;
end
$t$;
set client_min_messages = warning;
select pg_temp.chk('anon can execute 0 public functions', (select count(*) = 0 from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')));
select pg_temp.chk('PUBLIC holds EXECUTE on 0 public functions', (select count(*) = 0 from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proacl is null or exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0))));
select pg_temp.chk('authenticated keeps EXECUTE only on the 4 policy helpers among the 16 (can_view_game, can_view_profile, is_group_member, is_group_owner)',
  (select string_agg(p.proname, ',' order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute')
     and p.proname in ('_v24_games_apply_links','_v24_name_key','_v24_participant_apply_link','_v24_payload_strip_user','_v24_try_uuid','_v26_fav_key','_v26_games_guard_edit_cols',
       '_v30_games_guard_posted','can_view_game','can_view_profile','derive_display_name','generate_friend_code','handle_new_user_profile','is_game_participant','is_group_member','is_group_owner'))
  = 'can_view_game,can_view_profile,is_group_member,is_group_owner');

-- 2. owner-only helpers stay closed (no grant added)
select pg_temp.as_user(:DOS, 'dos40@example.com');
set role authenticated;
select pg_temp.expect_err('stranger _v24_apply_link -> 42501 (owner-only, unchanged)',
  $q$select public._v24_apply_link('40404040-0000-4000-8000-000000000001'::uuid, 'Zed', '00000000-0000-0000-0000-0000000040a2'::uuid, '00000000-0000-0000-0000-0000000040a2'::uuid, 'claim')$q$, '42501', 'permission denied for function%');
select pg_temp.expect_err('stranger generate_friend_code -> 42501 (no client calls it; only SECURITY DEFINER callers)', $q$select public.generate_friend_code('x')$q$, '42501', 'permission denied for function%');
reset role;
select pg_temp.chk('the 8 owner-only helpers: no client role can execute them',
  (select count(*) = 8 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_v24_apply_link','_v24_are_friends','_v24_my_name_keys','_v24_payload_with_links',
     '_v24_resolve_participant','_v26_favs_json','_v26_game_json','_v26_sanitize_payload_users')
     and not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('service_role', p.oid, 'execute')));

-- 3. triggers fire without EXECUTE
select pg_temp.chk('sign-up role (like supabase_auth_admin) has no EXECUTE on handle_new_user_profile / generate_friend_code',
  not has_function_privilege('v39_auth_admin', 'public.handle_new_user_profile()', 'execute') and not has_function_privilege('v39_auth_admin', 'public.generate_friend_code(text)', 'execute'));
set role v39_auth_admin;
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000040a5', 'cinco39@example.com', '{"full_name":"Cinco Five"}');
reset role;
select pg_temp.chk('sign-up trigger fires: handle_new_user_profile made the profile with a friend code (generate_friend_code, derive_display_name)',
  (select count(*) = 1 from public.profiles where id = '00000000-0000-0000-0000-0000000040a5' and friend_code is not null and length(display_name) > 0));
select pg_temp.as_user(:UNA, 'una40@example.com');
set role authenticated;
insert into public.games (id, client_game_id, created_by, group_id, game_type, version, target, winner, payload) values
 ('40404040-0000-4000-8000-000000000002','v39g2',:UNA,:GRP,'catan','base',10,'Una','{"rounds":[],"players":[{"name":"Una","score":10,"is_winner":true},{"name":"Tres","score":5}],"meta":null,"version":"base","target":10}');
select pg_temp.chk('game save: Una inserts a group game (games_insert_creator -> is_group_member; games triggers fire)', (select count(*) = 1 from public.games where id = '40404040-0000-4000-8000-000000000002'));
insert into public.game_participants (game_id, user_id, display_name, score, is_winner, seat_order) values
 ('40404040-0000-4000-8000-000000000002', :UNA, 'Una', 10, true, 0), ('40404040-0000-4000-8000-000000000002', null, 'Tres', 5, false, 1);
select pg_temp.chk('game save: seats inserted (_v24_participant_apply_link trigger fires)', (select count(*) = 2 from public.game_participants where game_id = '40404040-0000-4000-8000-000000000002'));
with u as (update public.games set winner = 'Una' where id = '40404040-0000-4000-8000-000000000002' returning 1)
select pg_temp.chk('game sync: Una updates her game (_v26_games_guard_edit_cols, _v30_games_guard_posted triggers fire)', (select count(*) = 1 from u));
select pg_temp.chk('game sync: update_game_record works (uses _v24_name_key, _v24_try_uuid inside SECURITY DEFINER)',
  (public.update_game_record(:G1, '{"winner":"Una"}'::jsonb, null)->>'ok')::boolean);
select pg_temp.chk('get_game_detail works for the recorder', public.get_game_detail(:G1) is not null);

-- 4. RLS helper policies for signed-in users
select pg_temp.as_user(:TRES, 'tres40@example.com');
select pg_temp.chk('group member Tres sees the group (groups_select_member -> is_group_member)', (select count(*) = 1 from public.groups where id = :GRP));
select pg_temp.chk('group member Tres sees the group''s games (games_select_shared -> can_view_game)', (select count(*) = 2 from public.games where group_id = :GRP));
select pg_temp.chk('group member Tres sees the members (group_members_select_member -> is_group_member / is_group_owner)', (select count(*) >= 2 from public.group_members where group_id = :GRP));
select pg_temp.chk('Tres sees seats of a visible game (game_participants_select_shared -> can_view_game)', (select count(*) = 2 from public.game_participants where game_id = '40404040-0000-4000-8000-000000000002'));
select pg_temp.chk('Tres sees friend Una''s profile (profiles_select_visible -> can_view_profile)', (select count(*) = 1 from public.profiles where id = :UNA));
select pg_temp.as_user(:UNA, 'una40@example.com');
insert into public.group_members (group_id, user_id, role) values (:GRP, :CUATRO, 'member');
select pg_temp.chk('owner Una adds Cuatro to the group (group_members_insert_owner -> is_group_owner)', (select count(*) = 1 from public.group_members where group_id = :GRP and user_id = :CUATRO));
with u as (update public.groups set name = 'Grp 2' where id = :GRP returning 1)
select pg_temp.chk('owner Una renames the group (groups_update_owner -> is_group_owner)', (select count(*) = 1 from u));
select pg_temp.as_user(:DOS, 'dos40@example.com');
select pg_temp.chk('stranger Dos still cannot see the group or its games', (select count(*) = 0 from public.groups where id = :GRP) and (select count(*) = 0 from public.games where group_id = :GRP));

-- 5. friends, feed, claims, favorites
reset role;
select friend_code as una_code from public.profiles where id = :UNA \gset
set role authenticated;
select pg_temp.chk('friends: Dos looks up Una by friend code', (select count(*) = 1 from public.lookup_profile(:'una_code')));
select pg_temp.chk('friends: Dos sends Una a friend request', (public.send_friend_request(:'una_code')->>'ok')::boolean);
select pg_temp.as_user(:UNA, 'una40@example.com');
select pg_temp.chk('friends: Una accepts', (public.respond_friend_request((select friendship_id from public.list_my_friends() where other_user_id = :DOS), 'accept')->>'ok')::boolean);
select pg_temp.chk('friends: list_my_friends shows Dos accepted', (select status = 'accepted' from public.list_my_friends() where other_user_id = :DOS));
select pg_temp.chk('feed: list_feed_games works', public.list_feed_games(null, null, 20) is not null);
select pg_temp.chk('feed: list_friend_games works', public.list_friend_games(:TRES, null, null, 20) is not null);
select public.create_participant_claim(:G1, 'Zed')->>'token' as ztok \gset
select pg_temp.chk('claim: create_participant_claim for seat Zed', length(:'ztok') > 10);
select pg_temp.chk('favorites: set / toggle / get', (public.set_my_favorites(array['catan','nertz'])->>'ok') is not null and public.toggle_favorite('flip7') is not null and public.get_my_favorites() is not null);
select pg_temp.chk('record_game_play works signed in (guarded body)', (public.record_game_play('catan', 'standard', 3)->>'ok')::boolean);
select pg_temp.chk('get_variation_popularity works signed in (guarded body)', (select count(*) >= 1 from public.get_variation_popularity('catan')));
select pg_temp.chk('submit_game_request works signed in (live body + guard)', (public.submit_game_request('Signed In Game', 'example.com/game', null)->>'ok')::boolean);
select pg_temp.chk('publish_custom_variation works signed in (live body + guard)', (public.publish_custom_variation('catan', 'Una House Rules', 'tag', '[]'::jsonb, '{}'::jsonb, null)->>'ok')::boolean);
select pg_temp.chk('list_community_variations works signed in (live body + guard) and returns the published variation', (select count(*) >= 1 from public.list_community_variations('catan') where name = 'Una House Rules'));
select pg_temp.chk('community_variations: authenticated still reads (policy now authenticated only)', (select count(*) >= 0 from public.community_variations));
select pg_temp.as_user(:TRES, 'tres40@example.com');
select pg_temp.chk('claim: Tres previews the claim signed in (guarded body)', (public.preview_participant_claim(:'ztok')->>'ok')::boolean);
select pg_temp.chk('claim: Tres claims seat Zed (claim_game_participant -> owner-only _v24_apply_link as definer)', (public.claim_game_participant(:'ztok')->>'ok')::boolean);
select pg_temp.as_user(:CUATRO, 'cuatro40@example.com');
select pg_temp.chk('claim: Cuatro (Tia Cuatro) claims the suggested Tia seat',
  (public.claim_suggested_participant((select participant_id from public.suggest_my_unlinked_games() where participant_name = 'Tia' limit 1))->>'ok')::boolean);
reset role;
select pg_temp.as_user(null, null);
select pg_temp.chk('guard: a caller with EXECUTE but no signed-in user gets not_signed_in from record_game_play / preview_participant_claim',
  public.record_game_play('catan', 'standard', 2)->>'error' = 'not_signed_in' and public.preview_participant_claim('x')->>'error' = 'not_signed_in');
select pg_temp.chk('guard: no signed-in user -> submit_game_request / publish_custom_variation return not_signed_in and write nothing',
  public.submit_game_request('Nobody Game', null, null)->>'error' = 'not_signed_in'
  and public.publish_custom_variation('catan', 'Nobody Rules')->>'error' = 'not_signed_in'
  and not exists (select 1 from public.game_requests where game_name = 'Nobody Game') and not exists (select 1 from public.community_variations where name = 'Nobody Rules'));
select pg_temp.chk('guard: no signed-in user -> list_community_variations returns no rows (get_variation_popularity style)',
  (select count(*) = 0 from public.list_community_variations('catan')) and exists (select 1 from public.community_variations where name = 'Una House Rules'));
select pg_temp.as_user(null, null);
set role anon;
select pg_temp.expect_err('anon submit_game_request -> 42501', $q$select public.submit_game_request('x', null, null)$q$, '42501', 'permission denied for function%');
select pg_temp.expect_err('anon publish_custom_variation -> 42501', $q$select public.publish_custom_variation('catan', 'xx')$q$, '42501', 'permission denied for function%');
select pg_temp.expect_err('anon list_community_variations -> 42501', $q$select * from public.list_community_variations(null)$q$, '42501', 'permission denied for function%');
reset role;

-- 6. score_history: owner-only now
select pg_temp.as_user(:UNA, 'una40@example.com');
set role authenticated;
select pg_temp.chk('score_history: Una reads only her own row', (select count(*) = 1 and bool_and(user_id = :UNA) from public.score_history));
insert into public.score_history (user_id, players, history) values (:UNA, '["Una"]', '[{"g":9}]') on conflict (user_id) do update set history = excluded.history, updated_at = now();
select pg_temp.chk('score_history: Una upserts her own row (legacy sync)', (select history = '[{"g":9}]'::jsonb from public.score_history where user_id = :UNA));
select pg_temp.as_user(:DOS, 'dos40@example.com');
select pg_temp.chk('score_history: Dos cannot see Una''s row any more', (select count(*) = 0 from public.score_history where user_id = :UNA));
with u as (update public.score_history set history = '[]' where user_id = :UNA returning 1)
select pg_temp.chk('score_history: Dos cannot overwrite Una''s row (0 rows)', (select count(*) = 0 from u));
select pg_temp.expect_err('score_history: Dos cannot insert a row for Una (RLS)', $q$insert into public.score_history (user_id) values ('00000000-0000-0000-0000-0000000040a1')$q$, '42501', '%row-level security%');
reset role;
select pg_temp.chk('score_history: no policy for public/anon; owner policies for authenticated cover select/insert/update/delete',
  (select count(*) = 0 from pg_policies where schemaname = 'public' and tablename = 'score_history' and ('public' = any(roles) or 'anon' = any(roles)))
  and (select count(distinct cmd) = 4 from pg_policies where schemaname = 'public' and tablename = 'score_history' and roles = '{authenticated}'));

-- 7. anon: no table privileges at all
set client_min_messages = notice;
do $t$
declare r record; v_n int := 0; v_bad text := '';
begin
  perform set_config('request.jwt.claim.sub', '', false);
  perform set_config('request.jwt.claims', '{}', false);
  for r in select c.oid::regclass::text as t from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','m','p') order by 1 loop
    v_n := v_n + 1;
    begin
      set local role anon;
      execute format('select 1 from %s limit 1', r.t);
      reset role;
      v_bad := v_bad || ' ' || r.t || '(select ran)';
    exception when others then
      reset role;
      if sqlstate <> '42501' or sqlerrm not like 'permission denied for table%' then v_bad := v_bad || ' ' || r.t || '[' || sqlstate || ']'; end if;
    end;
  end loop;
  raise notice '%', case when v_bad = '' and v_n >= 15 then 'PASS: anon SELECT -> 42501 permission denied on all ' || v_n || ' public tables' else 'FAIL: anon table sweep (' || v_n || '):' || v_bad end;
end
$t$;
set client_min_messages = warning;
select pg_temp.as_user(null, null);
set role anon;
select pg_temp.expect_err('anon INSERT on games -> 42501 permission denied (grant, not RLS)',
  $q$insert into public.games (client_game_id, created_by, game_type) values ('x39', '00000000-0000-0000-0000-0000000040a1', 'catan')$q$, '42501', 'permission denied for table%');
select pg_temp.expect_err('anon SELECT on community_variations -> 42501', $q$select * from public.community_variations$q$, '42501', 'permission denied for table%');
select pg_temp.expect_err('anon TRUNCATE on score_history -> 42501', $q$truncate public.score_history$q$, '42501', 'permission denied for table%');
reset role;
select pg_temp.chk('anon and PUBLIC hold no privilege on any public table, view or sequence',
  (select count(*) = 0 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','m','f','p','S')
     and exists (select 1 from aclexplode(c.relacl) a where a.grantee in (0, 'anon'::regrole))));
select pg_temp.chk('storage: game_photos_* policies still apply to authenticated only',
  (select count(*) = 3 and bool_and(roles = '{authenticated}') from pg_policies where schemaname = 'storage' and policyname like 'game_photos_%'));

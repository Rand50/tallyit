-- ROLLBACK for supabase_v39_auth_lockdown.sql: restores EXACTLY the live state captured by Release & QA on Dec 5 2026
-- ~2:16 PM ET (tests/fixtures/v39_live_privilege_matrix_pre.json): the three prior bodies (md5-verified equal to live),
-- the 12 explicit anon grants, PUBLIC on the 16 functions (and no explicit authenticated grant on the four policy
-- helpers), anon's table privileges, the community_variations policy roles and score_history's "allow all" policy.
-- It RE-OPENS anon access on purpose: run only if the lockdown breaks a signed-in flow, and only with Rand's own words.
-- Note: on live the 16 functions had a NULL ACL (built-in default: PUBLIC + owner). "grant ... to public" stores the
-- same privileges explicitly (=X/postgres,postgres=X/postgres); effective access is identical.
-- anon's table privileges include MAINTAIN (PostgreSQL 17, as on live). Safe to run more than once.

create or replace function public.record_game_play(
  p_game_key text,
  p_variation_key text default 'standard',
  p_player_count int default 2
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_game text := lower(trim(coalesce(p_game_key, '')));
  v_var text := trim(coalesce(p_variation_key, ''));
  v_players int := coalesce(p_player_count, 2);
  v_row public.game_play_events%rowtype;
begin
  if length(v_game) < 1 then
    return jsonb_build_object('ok', false, 'error', 'Missing game_key.');
  end if;
  if length(v_game) > 80 then
    v_game := left(v_game, 80);
  end if;

  if length(v_var) < 1 then
    v_var := 'standard';
  elsif length(v_var) > 120 then
    v_var := left(v_var, 120);
  end if;

  if v_players < 1 then
    v_players := 1;
  elsif v_players > 50 then
    v_players := 50;
  end if;

  insert into public.game_play_events (game_key, variation_key, player_count, user_id)
  values (v_game, v_var, v_players, auth.uid())
  returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'event', jsonb_build_object(
      'id', v_row.id,
      'game_key', v_row.game_key,
      'variation_key', v_row.variation_key,
      'player_count', v_row.player_count,
      'created_at', v_row.created_at
    )
  );
end;
$$;

create or replace function public.get_variation_popularity(
  p_game_key text default null
)
returns table (
  game_key text,
  variation_key text,
  play_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    e.game_key,
    e.variation_key,
    count(*)::bigint as play_count
  from public.game_play_events e
  where (nullif(lower(trim(coalesce(p_game_key, ''))), '') is null
         or e.game_key = lower(trim(p_game_key)))
  group by e.game_key, e.variation_key
  order by play_count desc, e.game_key asc, e.variation_key asc;
$$;

create or replace function public.preview_participant_claim(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_c public.participant_claims%rowtype;
  v_g public.games%rowtype;
  v_creator_name text;
  v_status text;
begin
  select * into v_c from public.participant_claims c where c.token = trim(coalesce(p_token, ''));
  if not found then
    return jsonb_build_object('ok', false, 'code', 'invalid_token', 'error', 'This claim link is not valid.');
  end if;
  select * into v_g from public.games g where g.id = v_c.game_id;
  select p.display_name into v_creator_name from public.profiles p where p.id = v_c.created_by;

  v_status := case
    when v_c.revoked_at is not null then 'revoked'
    when v_c.claimed_at is not null then 'claimed'
    when v_c.expires_at <= now() then 'expired'
    else 'open'
  end;

  return jsonb_build_object(
    'ok', true,
    'status', v_status,
    'participant_name', v_c.participant_name,
    'game_type', v_g.game_type,
    'version', v_g.version,
    'ended_at', v_g.ended_at,
    'creator_name', v_creator_name,
    'expires_at', v_c.expires_at
  );
end;
$$;

-- 12 explicit anon grants
grant execute on function public.get_game_detail(uuid) to anon;
grant execute on function public.get_my_favorites() to anon;
grant execute on function public.get_variation_popularity(text) to anon;
grant execute on function public.is_admin() to anon;
grant execute on function public.list_community_variations(text) to anon;
grant execute on function public.preview_participant_claim(text) to anon;
grant execute on function public.publish_custom_variation(text,text,text,jsonb,jsonb,text) to anon;
grant execute on function public.record_game_play(text,text,integer) to anon;
grant execute on function public.set_my_favorites(text[]) to anon;
grant execute on function public.submit_game_request(text,text,text) to anon;
grant execute on function public.toggle_favorite(text) to anon;
grant execute on function public.update_game_record(uuid,jsonb,timestamp with time zone) to anon;
-- 16 functions open through PUBLIC on live
grant execute on function public._v24_games_apply_links() to public;
grant execute on function public._v24_name_key(text) to public;
grant execute on function public._v24_participant_apply_link() to public;
grant execute on function public._v24_payload_strip_user(jsonb,uuid) to public;
grant execute on function public._v24_try_uuid(text) to public;
grant execute on function public._v26_fav_key(text) to public;
grant execute on function public._v26_games_guard_edit_cols() to public;
grant execute on function public._v30_games_guard_posted() to public;
grant execute on function public.can_view_game(uuid,uuid) to public;
grant execute on function public.can_view_profile(uuid,uuid) to public;
grant execute on function public.derive_display_name(jsonb,text) to public;
grant execute on function public.generate_friend_code(text) to public;
grant execute on function public.handle_new_user_profile() to public;
grant execute on function public.is_game_participant(uuid,uuid) to public;
grant execute on function public.is_group_member(uuid,uuid) to public;
grant execute on function public.is_group_owner(uuid,uuid) to public;
-- the four policy helpers had no explicit authenticated grant on live (only PUBLIC)
revoke execute on function public.can_view_game(uuid,uuid) from authenticated;
revoke execute on function public.can_view_profile(uuid,uuid) from authenticated;
revoke execute on function public.is_group_member(uuid,uuid) from authenticated;
revoke execute on function public.is_group_owner(uuid,uuid) from authenticated;
-- anon table privileges exactly as live
grant select, truncate, references, trigger, maintain on table public.community_variations to anon;
grant truncate, references, trigger, maintain on table public.friendships to anon;
grant truncate, references, trigger, maintain on table public.game_participant_links to anon;
grant truncate, references, trigger, maintain on table public.game_participants to anon;
grant truncate, references, trigger, maintain on table public.game_play_events to anon;
grant truncate, references, trigger, maintain on table public.game_requests to anon;
grant truncate, references, trigger, maintain on table public.games to anon;
grant truncate, references, trigger, maintain on table public.group_members to anon;
grant truncate, references, trigger, maintain on table public.groups to anon;
grant truncate, references, trigger, maintain on table public.participant_claims to anon;
grant truncate, references, trigger, maintain on table public.profiles to anon;
grant truncate, references, trigger, maintain on table public.score_history to anon;
alter policy community_variations_public_select on public.community_variations to anon, authenticated;
-- score_history: "allow all" back, and only the owner policies v39 itself created are removed
do $v39r$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'score_history' and policyname = 'allow all') then
    create policy "allow all" on public.score_history as permissive for all to public using (true) with check (true);
  end if;
end
$v39r$;
drop policy if exists score_history_v39_select_own on public.score_history;
drop policy if exists score_history_v39_insert_own on public.score_history;
drop policy if exists score_history_v39_update_own on public.score_history;
drop policy if exists score_history_v39_delete_own on public.score_history;

-- check: anon executes exactly the 28 again and the three bodies are the live ones
do $v39r$
declare n int; v text;
begin
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e');
  if n <> 28 then raise exception 'v39 rollback: anon executes % functions, live had 28', n using errcode = 'P0001'; end if;
  select string_agg(f, ', ') into v from (values    ('public.record_game_play(text,text,integer)', 'a3238b7638d805c0d5a8d38d66d2c138'),
    ('public.get_variation_popularity(text)', '47680969c2eb850345a664e92aabf63c'),
    ('public.preview_participant_claim(text)', 'aec4e3c35bdf880f40460d3e9b6240fa')) b(f, m) where md5(pg_get_functiondef(to_regprocedure(f))) <> m;
  if v is not null then raise exception 'v39 rollback: body not restored to live: %', v using errcode = 'P0001'; end if;
end
$v39r$;

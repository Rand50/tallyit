-- TallyIt v39 (revoke-only rebuild, replaces the earlier v39/v40 drafts): auth lockdown against the LIVE privilege state.
-- Rand, 2026-12-05 1:38 PM ET: nobody uses the app unless signed in. Built from Release & QA's read-only live capture
-- (Dec 5 2026 ~2:16 PM ET; copy in tests/fixtures/v39_live_privilege_matrix_pre.json). The repo migration chain does NOT
-- reproduce live grants (live had already closed most default-privilege exposures), so live is the reference here.
--
-- RULE: this file only takes access away. It contains no GRANT except four that keep signed-in access that live
-- gives today only through PUBLIC (section 3); every other line is a REVOKE, a body guard, or a policy narrowing.
-- tests/run_v39_sql.sh diffs the after-state against the live snapshot and fails on any widening.
--
--   1. Body guards (auth.uid() is null -> not_signed_in, or no rows for list_community_variations) on the six audited
--      functions: record_game_play, get_variation_popularity, preview_participant_claim (live body = repo body) and
--      submit_game_request, publish_custom_variation, list_community_variations (built from the LIVE definitions
--      Release & QA captured read-only at 2:39 PM ET Dec 5; tests/fixtures/v39_live_functiondefs.json). Each new body is
--      the live body byte-for-byte plus only the guard lines. The precheck only lets them run when the current body is
--      exactly the live one (md5 from the snapshot) or already guarded.
--   2. The 28 functions anon can execute on live: REVOKE EXECUTE FROM PUBLIC, anon (12 had an explicit anon grant,
--      16 were open through PUBLIC). authenticated keeps its explicit grant on the 12.
--   3. Of the 16 PUBLIC ones, authenticated's only path was PUBLIC. Signed-in RLS policies call four of them, so
--      authenticated is granted EXECUTE on exactly those four (same access as live today): can_view_game,
--      can_view_profile (games/game_participants/profiles select policies), is_group_member, is_group_owner
--      (games insert, groups, group_members policies). Nothing else: the five trigger functions need no EXECUTE
--      (triggers fire regardless), and the other seven are only called from SECURITY DEFINER functions owned by
--      postgres (generate_friend_code and derive_display_name by ensure_my_profile / handle_new_user_profile; no
--      client rpc() calls any of the 16). service_role loses the PUBLIC path on these 16; it bypasses RLS and calls
--      none of them (edge functions call only sweep_photos_* and the auth admin API).
--   4. anon loses every table privilege in public (live: TRUNCATE/REFERENCES/TRIGGER/MAINTAIN on 12 tables, plus
--      SELECT on community_variations); the community_variations_public_select policy goes to authenticated only.
--   5. score_history: the live policy "allow all" (FOR ALL TO public USING true WITH CHECK true) lets any signed-in
--      user read and overwrite every row. The table is still used by the legacy sync (game_tracker.html,
--      social-auth.js, v3/engine.js: select/upsert of the caller's own row), so it is NOT dropped: "allow all" is
--      removed and owner-only policies are ensured (created as score_history_v39_*_own only where the repo's
--      score_history_*_own policy is missing). No data changes.
-- Untouched on purpose: the 8 owner-only helpers (_v24_apply_link etc.; postgres-only on live, no grants added),
-- every authenticated / service_role grant not named above, storage, postgres's default privileges, pg_net.
-- Optional, separate file (needs supabase_admin, not runnable as postgres): supabase_v39_auth_lockdown_privileged.sql.
-- Safe to re-run (REVOKE is a no-op the second time, guards are CREATE OR REPLACE of the same text, policy steps check
-- first). ROLLBACK: supabase_v39_auth_lockdown_rollback.sql restores exactly the live snapshot state.
-- Over HTTP, anon now gets 401 (SQLSTATE 42501, permission denied) from /rest/v1/rpc/<fn> and every /rest/v1/<table>.

-- ===== 0. Precheck: the objects and bodies are the ones captured on live =====
do $v39$
declare v_missing text; v_body text;
begin
  select string_agg(f, ', ') into v_missing from unnest(array['public._v24_games_apply_links()', 'public._v24_name_key(text)', 'public._v24_participant_apply_link()', 'public._v24_payload_strip_user(jsonb,uuid)', 'public._v24_try_uuid(text)', 'public._v26_fav_key(text)', 'public._v26_games_guard_edit_cols()', 'public._v30_games_guard_posted()', 'public.can_view_game(uuid,uuid)', 'public.can_view_profile(uuid,uuid)', 'public.derive_display_name(jsonb,text)', 'public.generate_friend_code(text)', 'public.get_game_detail(uuid)', 'public.get_my_favorites()', 'public.get_variation_popularity(text)', 'public.handle_new_user_profile()', 'public.is_admin()', 'public.is_game_participant(uuid,uuid)', 'public.is_group_member(uuid,uuid)', 'public.is_group_owner(uuid,uuid)', 'public.list_community_variations(text)', 'public.preview_participant_claim(text)', 'public.publish_custom_variation(text,text,text,jsonb,jsonb,text)', 'public.record_game_play(text,text,integer)', 'public.set_my_favorites(text[])', 'public.submit_game_request(text,text,text)', 'public.toggle_favorite(text)', 'public.update_game_record(uuid,jsonb,timestamp with time zone)']) f where to_regprocedure(f) is null;
  if v_missing is not null then
    raise exception 'v39: expected functions missing: %', v_missing using errcode = 'P0001';
  end if;
  select string_agg(f || ' md5 ' || m, ', ') into v_body from (
    select f, md5(pg_get_functiondef(to_regprocedure(f))) m, ok from (values      ('public.record_game_play(text,text,integer)', array['a3238b7638d805c0d5a8d38d66d2c138', 'e120b017dd2d6d33d9f97027e8d39e19']),
      ('public.get_variation_popularity(text)', array['47680969c2eb850345a664e92aabf63c', 'da523e0cdb1c5ca35a4f89087fba39ad']),
      ('public.preview_participant_claim(text)', array['aec4e3c35bdf880f40460d3e9b6240fa', 'ec232a6a63085df876b0d8866cea8256']),
      ('public.list_community_variations(text)', array['437973712dfb1d89b12647f1d9e358b3', '8abab9d81fa711a6052667e1de29d6b5']),
      ('public.publish_custom_variation(text,text,text,jsonb,jsonb,text)', array['9fd70ce990a857ad4de9fb9f5e3847eb', '0a4a06916c5759b9cf7899dffc67fcbe']),
      ('public.submit_game_request(text,text,text)', array['5fa0b73bdca774d429ac4ae2d4b79b79', '863c667d370ac9b8618c267b867e406e'])    ) v(f, ok)) s where m <> all(ok);
  if v_body is not null then
    raise exception 'v39: a body differs from the live snapshot and from the v39 guard, refusing to replace it: %', v_body using errcode = 'P0001';
  end if;
end
$v39$;

-- ===== 1. Body guards (prior bodies: record_game_play / get_variation_popularity in supabase_v20_features_migration.sql,
--          preview_participant_claim in supabase_v24_player_linking.sql, identical to live by md5; the other three
--          from the live capture) =====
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
  -- v39: signed-in only (Rand, 2026-12-05).
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
  end if;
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
  where (select auth.uid()) is not null  -- v39: signed-in only
    and (nullif(lower(trim(coalesce(p_game_key, ''))), '') is null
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
  -- v39: signed-in only (Rand, 2026-12-05).
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'code', 'not_signed_in', 'error', 'not_signed_in', 'message', 'Sign in first.');
  end if;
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

-- list_community_variations: LIVE body (tests/fixtures/v39_live_functiondefs.json) plus only the v39 guard lines
-- The live body is stored with CRLF line endings (it was saved from the dashboard). The text below is the
-- live pg_get_functiondef with LF endings; replace() turns every LF back into CRLF so the stored body is the live
-- bytes (header whitespace is not stored; pg_get_functiondef regenerates it).
do $v39c$
begin
  execute replace($def$CREATE OR REPLACE FUNCTION public.list_community_variations(p_game_key text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, game_key text, slug text, name text, tagline text, differences jsonb, scoring_overrides jsonb, author_id uuid, author_name text, is_hidden boolean, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    cv.id,
    cv.game_key,
    cv.slug,
    cv.name,
    cv.tagline,
    cv.differences,
    cv.scoring_overrides,
    cv.author_id,
    cv.author_name,
    cv.is_hidden,
    cv.created_at
  from public.community_variations cv
  where cv.is_hidden = false
    and (select auth.uid()) is not null  -- v39: signed-in only
    and (
      p_game_key is null
      or trim(p_game_key) = ''
      or cv.game_key = lower(trim(p_game_key))
    )
  order by cv.created_at desc
  limit 200;
$function$
$def$, chr(10), chr(13) || chr(10));
end
$v39c$;

-- publish_custom_variation: LIVE body (tests/fixtures/v39_live_functiondefs.json) plus only the v39 guard lines
-- The live body is stored with CRLF line endings (it was saved from the dashboard). The text below is the
-- live pg_get_functiondef with LF endings; replace() turns every LF back into CRLF so the stored body is the live
-- bytes (header whitespace is not stored; pg_get_functiondef regenerates it).
do $v39c$
begin
  execute replace($def$CREATE OR REPLACE FUNCTION public.publish_custom_variation(p_game_key text, p_name text, p_tagline text DEFAULT NULL::text, p_differences jsonb DEFAULT '[]'::jsonb, p_scoring_overrides jsonb DEFAULT '{}'::jsonb, p_author_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_game text := lower(trim(coalesce(p_game_key, '')));
  v_name text := trim(coalesce(p_name, ''));
  v_tagline text := nullif(trim(coalesce(p_tagline, '')), '');
  v_diffs jsonb := coalesce(p_differences, '[]'::jsonb);
  v_overrides jsonb := coalesce(p_scoring_overrides, '{}'::jsonb);
  v_uid uuid := auth.uid();
  v_author text := nullif(trim(coalesce(p_author_name, '')), '');
  v_base_slug text;
  v_slug text;
  v_suffix int := 1;
  v_row public.community_variations%rowtype;
begin
  -- v39: signed-in only (Rand, 2026-12-05).
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
  end if;
  if length(v_game) < 1 or length(v_game) > 60 then
    return jsonb_build_object('ok', false, 'error', 'Invalid game key.');
  end if;

  if length(v_name) < 2 then
    return jsonb_build_object('ok', false, 'error', 'Variation name must be at least 2 characters.');
  end if;

  if length(v_name) > 80 then
    return jsonb_build_object('ok', false, 'error', 'Variation name must be 80 characters or fewer.');
  end if;

  if v_tagline is not null and length(v_tagline) > 160 then
    return jsonb_build_object('ok', false, 'error', 'Tagline must be 160 characters or fewer.');
  end if;

  if jsonb_typeof(v_diffs) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'Differences must be a JSON array.');
  end if;

  if jsonb_array_length(v_diffs) > 20 then
    return jsonb_build_object('ok', false, 'error', 'Please keep rule differences to 20 items or fewer.');
  end if;

  if jsonb_typeof(v_overrides) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'Scoring overrides must be a JSON object.');
  end if;

  if v_author is null and v_uid is not null then
    select nullif(trim(p.display_name), '')
    into v_author
    from public.profiles p
    where p.id = v_uid;
  end if;

  if v_author is not null and length(v_author) > 60 then
    v_author := left(v_author, 60);
  end if;

  -- Generate URL-safe unique slug per game_key
  v_base_slug := regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g');
  v_base_slug := trim(both '-' from v_base_slug);
  if v_base_slug = '' then
    v_base_slug := 'variation';
  end if;
  v_base_slug := left(v_base_slug, 96);
  v_slug := v_base_slug;

  while exists (
    select 1 from public.community_variations cv
    where cv.game_key = v_game and cv.slug = v_slug
  ) loop
    v_suffix := v_suffix + 1;
    if v_suffix > 50 then
      v_slug := left(v_base_slug, 88) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
      exit;
    end if;
    v_slug := left(v_base_slug, 108) || '-' || v_suffix::text;
  end loop;

  insert into public.community_variations (
    game_key,
    slug,
    name,
    tagline,
    differences,
    scoring_overrides,
    author_id,
    author_name,
    is_hidden
  )
  values (
    v_game,
    v_slug,
    v_name,
    v_tagline,
    v_diffs,
    v_overrides,
    v_uid,
    v_author,
    false
  )
  returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'variation', jsonb_build_object(
      'id', v_row.id,
      'game_key', v_row.game_key,
      'slug', v_row.slug,
      'name', v_row.name,
      'tagline', v_row.tagline,
      'differences', v_row.differences,
      'scoring_overrides', v_row.scoring_overrides,
      'author_id', v_row.author_id,
      'author_name', v_row.author_name,
      'is_hidden', v_row.is_hidden,
      'created_at', v_row.created_at
    )
  );
end;
$function$
$def$, chr(10), chr(13) || chr(10));
end
$v39c$;

-- submit_game_request: LIVE body (tests/fixtures/v39_live_functiondefs.json) plus only the v39 guard lines
-- The live body is stored with CRLF line endings (it was saved from the dashboard). The text below is the
-- live pg_get_functiondef with LF endings; replace() turns every LF back into CRLF so the stored body is the live
-- bytes (header whitespace is not stored; pg_get_functiondef regenerates it).
do $v39c$
begin
  execute replace($def$CREATE OR REPLACE FUNCTION public.submit_game_request(p_game_name text, p_website_url text DEFAULT NULL::text, p_requester_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_name text := trim(coalesce(p_game_name, ''));
  v_url text := nullif(trim(coalesce(p_website_url, '')), '');
  v_uid uuid := auth.uid();
  v_jwt_email text := nullif(lower(trim(coalesce(auth.jwt()->>'email', ''))), '');
  v_supplied_email text := nullif(lower(trim(coalesce(p_requester_email, ''))), '');
  v_email text;
  v_row public.game_requests%rowtype;
begin
  -- v39: signed-in only (Rand, 2026-12-05).
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
  end if;
  if length(v_name) < 2 then
    return jsonb_build_object('ok', false, 'error', 'Please enter a game name (at least 2 characters).');
  end if;

  if length(v_name) > 120 then
    return jsonb_build_object('ok', false, 'error', 'Game name must be 120 characters or fewer.');
  end if;

  if v_url is not null then
    if length(v_url) > 500 then
      return jsonb_build_object('ok', false, 'error', 'Website link is too long (max 500 characters).');
    end if;

    if v_url !~* '^https?://' then
      if v_url ~* '^[a-z0-9.-]+\.[a-z]{2,}(/.*)?$' then
        v_url := 'https://' || v_url;
      else
        return jsonb_build_object('ok', false, 'error', 'Website link must start with http:// or https://.');
      end if;
    end if;
  end if;

  -- Signed-in users auto-capture their verified JWT email; guests may optionally supply one
  if v_jwt_email is not null then
    v_email := v_jwt_email;
  elsif v_supplied_email is not null then
    if length(v_supplied_email) > 254 or v_supplied_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then
      return jsonb_build_object('ok', false, 'error', 'Please enter a valid email address or leave it blank.');
    end if;
    v_email := v_supplied_email;
  else
    v_email := null;
  end if;

  insert into public.game_requests (game_name, website_url, requester_id, requester_email, status)
  values (v_name, v_url, v_uid, v_email, 'new')
  returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'request', jsonb_build_object(
      'id', v_row.id,
      'game_name', v_row.game_name,
      'website_url', v_row.website_url,
      'requester_email', v_row.requester_email,
      'status', v_row.status,
      'dismissed_at', v_row.dismissed_at,
      'created_at', v_row.created_at
    )
  );
end;
$function$
$def$, chr(10), chr(13) || chr(10));
end
$v39c$;

-- ===== 2. The 28 functions anon can execute on live: closed to PUBLIC and anon =====
-- 12 with an explicit anon grant (authenticated keeps its own explicit grant):
revoke execute on function public.get_game_detail(uuid) from public, anon;
revoke execute on function public.get_my_favorites() from public, anon;
revoke execute on function public.get_variation_popularity(text) from public, anon;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.list_community_variations(text) from public, anon;
revoke execute on function public.preview_participant_claim(text) from public, anon;
revoke execute on function public.publish_custom_variation(text,text,text,jsonb,jsonb,text) from public, anon;
revoke execute on function public.record_game_play(text,text,integer) from public, anon;
revoke execute on function public.set_my_favorites(text[]) from public, anon;
revoke execute on function public.submit_game_request(text,text,text) from public, anon;
revoke execute on function public.toggle_favorite(text) from public, anon;
revoke execute on function public.update_game_record(uuid,jsonb,timestamp with time zone) from public, anon;
-- 16 open through PUBLIC (trigger functions marked; they need no EXECUTE to fire):
revoke execute on function public._v24_games_apply_links() from public, anon;  -- trigger function
revoke execute on function public._v24_name_key(text) from public, anon;
revoke execute on function public._v24_participant_apply_link() from public, anon;  -- trigger function
revoke execute on function public._v24_payload_strip_user(jsonb,uuid) from public, anon;
revoke execute on function public._v24_try_uuid(text) from public, anon;
revoke execute on function public._v26_fav_key(text) from public, anon;
revoke execute on function public._v26_games_guard_edit_cols() from public, anon;  -- trigger function
revoke execute on function public._v30_games_guard_posted() from public, anon;  -- trigger function
revoke execute on function public.can_view_game(uuid,uuid) from public, anon;
revoke execute on function public.can_view_profile(uuid,uuid) from public, anon;
revoke execute on function public.derive_display_name(jsonb,text) from public, anon;
revoke execute on function public.generate_friend_code(text) from public, anon;
revoke execute on function public.handle_new_user_profile() from public, anon;  -- trigger function
revoke execute on function public.is_game_participant(uuid,uuid) from public, anon;
revoke execute on function public.is_group_member(uuid,uuid) from public, anon;
revoke execute on function public.is_group_owner(uuid,uuid) from public, anon;

-- ===== 3. Keep signed-in access that live gives only through PUBLIC: functions called inside RLS policies =====
-- (policy expressions run as the querying role, so authenticated needs EXECUTE even on SECURITY DEFINER functions)
grant execute on function public.can_view_game(uuid,uuid) to authenticated;
grant execute on function public.can_view_profile(uuid,uuid) to authenticated;
grant execute on function public.is_group_member(uuid,uuid) to authenticated;
grant execute on function public.is_group_owner(uuid,uuid) to authenticated;

-- ===== 4. anon: no table or sequence privilege in public; the one anon policy goes to authenticated =====
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter policy community_variations_public_select on public.community_variations to authenticated;

-- ===== 5. score_history: replace "allow all" with owner-only policies =====
do $v39$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'score_history' and policyname in ('score_history_select_own', 'score_history_v39_select_own')) then
    create policy score_history_v39_select_own on public.score_history for select to authenticated using (user_id = (select auth.uid()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'score_history' and policyname in ('score_history_insert_own', 'score_history_v39_insert_own')) then
    create policy score_history_v39_insert_own on public.score_history for insert to authenticated with check (user_id = (select auth.uid()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'score_history' and policyname in ('score_history_update_own', 'score_history_v39_update_own')) then
    create policy score_history_v39_update_own on public.score_history for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'score_history' and policyname in ('score_history_delete_own', 'score_history_v39_delete_own')) then
    create policy score_history_v39_delete_own on public.score_history for delete to authenticated using (user_id = (select auth.uid()));
  end if;
end
$v39$;
drop policy if exists "allow all" on public.score_history;

-- ===== 6. Assertions (read-only) =====
do $v39$
declare v text;
begin
  select string_agg(p.oid::regprocedure::text, ', ') into v from pg_proc p
  where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e');
  if v is not null then raise exception 'v39: anon can still execute: %', v using errcode = 'P0001'; end if;
  select string_agg(f, ', ') into v from unnest(array['public.can_view_game(uuid,uuid)', 'public.can_view_profile(uuid,uuid)', 'public.is_group_member(uuid,uuid)', 'public.is_group_owner(uuid,uuid)']) f
  where not has_function_privilege('authenticated', f, 'execute');
  if v is not null then raise exception 'v39: authenticated lost a policy helper: %', v using errcode = 'P0001'; end if;
  select string_agg(f, ', ') into v from unnest(array['public._v24_apply_link(uuid,text,uuid,uuid,text)', 'public._v24_are_friends(uuid,uuid)', 'public._v24_my_name_keys(uuid)', 'public._v24_payload_with_links(jsonb,uuid)', 'public._v24_resolve_participant(uuid,text)', 'public._v26_favs_json(uuid)', 'public._v26_game_json(uuid,uuid)', 'public._v26_sanitize_payload_users(jsonb,uuid[])']) f
  where to_regprocedure(f) is not null and (has_function_privilege('authenticated', f, 'execute') or has_function_privilege('service_role', f, 'execute'));
  if v is not null then raise exception 'v39: an owner-only helper is executable by a client role: %', v using errcode = 'P0001'; end if;
  select string_agg(c.relname, ', ') into v from pg_class c, aclexplode(coalesce(c.relacl, acldefault((case when c.relkind = 'S' then 's' else 'r' end)::"char", c.relowner))) a
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'f', 'p', 'S') and a.grantee in (0, 'anon'::regrole);
  if v is not null then raise exception 'v39: anon or PUBLIC still holds privileges on: %', v using errcode = 'P0001'; end if;
  select string_agg(tablename || '.' || policyname, ', ') into v from pg_policies
  where schemaname = 'public' and ('anon' = any(roles) or 'public' = any(roles));
  if v is not null then raise exception 'v39: policies still apply to anon/public: %', v using errcode = 'P0001'; end if;
end
$v39$;

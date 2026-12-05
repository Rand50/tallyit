-- ROLLBACK for supabase_v39_auth_lockdown.sql: restores EXACTLY the live state captured by Release & QA on Dec 5 2026
-- ~2:16 PM ET (tests/fixtures/v39_live_privilege_matrix_pre.json): the six prior bodies (md5-verified equal to live;
-- three from the repo, three from the live capture tests/fixtures/v39_live_functiondefs.json),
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

-- list_community_variations: LIVE body byte-for-byte (tests/fixtures/v39_live_functiondefs.json)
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

-- publish_custom_variation: LIVE body byte-for-byte (tests/fixtures/v39_live_functiondefs.json)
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

-- submit_game_request: LIVE body byte-for-byte (tests/fixtures/v39_live_functiondefs.json)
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

-- check: anon executes exactly the 28 again and the six bodies are the live ones
do $v39r$
declare n int; v text;
begin
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e');
  if n <> 28 then raise exception 'v39 rollback: anon executes % functions, live had 28', n using errcode = 'P0001'; end if;
  select string_agg(f, ', ') into v from (values    ('public.record_game_play(text,text,integer)', 'a3238b7638d805c0d5a8d38d66d2c138'),
    ('public.get_variation_popularity(text)', '47680969c2eb850345a664e92aabf63c'),
    ('public.preview_participant_claim(text)', 'aec4e3c35bdf880f40460d3e9b6240fa'),
    ('public.list_community_variations(text)', '437973712dfb1d89b12647f1d9e358b3'),
    ('public.publish_custom_variation(text,text,text,jsonb,jsonb,text)', '9fd70ce990a857ad4de9fb9f5e3847eb'),
    ('public.submit_game_request(text,text,text)', '5fa0b73bdca774d429ac4ae2d4b79b79')) b(f, m) where md5(pg_get_functiondef(to_regprocedure(f))) <> m;
  if v is not null then raise exception 'v39 rollback: body not restored to live: %', v using errcode = 'P0001'; end if;
end
$v39r$;

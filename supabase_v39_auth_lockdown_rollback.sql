-- Rollback for supabase_v39_auth_lockdown.sql. Restores the exact prior privileges, the six prior
-- function bodies (verbatim from v20/v22/v24) and the prior community_variations policy and anon SELECT.
-- Idempotent. This RE-OPENS anon access on purpose; run only with Rand's own words.
-- Prior privileges come from main 2c6698e + Supabase default privileges (anon, authenticated and
-- service_role hold EXECUTE on functions created by the migration role). Release & QA: before applying
-- v39, save the output of tests/v39_privilege_matrix.sql from live; if it differs from the matrix in
-- docs/briefs/v39-auth-lockdown.md, restore from your saved output instead of this file.
-- Not restored: nothing. No data changes.


-- ===== Prior bodies (verbatim) =====

create or replace function public.submit_game_request(
  p_game_name text,
  p_website_url text default null,
  p_requester_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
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
$$;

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

create or replace function public.publish_custom_variation(
  p_game_key text,
  p_name text,
  p_tagline text default null,
  p_differences jsonb default '[]'::jsonb,
  p_scoring_overrides jsonb default '{}'::jsonb,
  p_author_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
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
$$;

create or replace function public.list_community_variations(
  p_game_key text default null
)
returns table (
  id uuid,
  game_key text,
  slug text,
  name text,
  tagline text,
  differences jsonb,
  scoring_overrides jsonb,
  author_id uuid,
  author_name text,
  is_hidden boolean,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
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


-- ===== Prior function privileges =====
grant execute on function public.submit_game_request(text,text,text) to anon, authenticated, service_role;
grant execute on function public.record_game_play(text,text,integer) to anon, authenticated, service_role;
grant execute on function public.get_variation_popularity(text) to anon, authenticated, service_role;
grant execute on function public.publish_custom_variation(text,text,text,jsonb,jsonb,text) to anon, authenticated, service_role;
grant execute on function public.list_community_variations(text) to anon, authenticated, service_role;
grant execute on function public.preview_participant_claim(text) to anon, authenticated, service_role;
grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.get_my_favorites() to anon, authenticated, service_role;
grant execute on function public.set_my_favorites(text[]) to anon, authenticated, service_role;
grant execute on function public.toggle_favorite(text) to anon, authenticated, service_role;
grant execute on function public.get_game_detail(uuid) to anon, authenticated, service_role;
grant execute on function public.update_game_record(uuid,jsonb,timestamp with time zone) to anon, authenticated, service_role;
grant execute on function public.claim_game_participant(text) to anon, authenticated, service_role;
grant execute on function public.claim_suggested_participant(uuid) to anon, authenticated, service_role;
grant execute on function public.create_participant_claim(uuid,text) to anon, authenticated, service_role;
grant execute on function public.dismiss_built_notification(uuid) to anon, authenticated, service_role;
grant execute on function public.ensure_my_profile(text) to anon, authenticated, service_role;
grant execute on function public.get_admin_stats() to anon, authenticated, service_role;
grant execute on function public.get_my_built_notifications() to anon, authenticated, service_role;
grant execute on function public.link_game_participant(uuid,text,uuid) to anon, authenticated, service_role;
grant execute on function public.list_my_friends() to anon, authenticated, service_role;
grant execute on function public.lookup_profile(text) to anon, authenticated, service_role;
grant execute on function public.moderate_community_variation(uuid,boolean) to anon, authenticated, service_role;
grant execute on function public.remove_friend(uuid) to anon, authenticated, service_role;
grant execute on function public.respond_friend_request(uuid,text) to anon, authenticated, service_role;
grant execute on function public.send_friend_request(text) to anon, authenticated, service_role;
grant execute on function public.suggest_my_unlinked_games() to anon, authenticated, service_role;
grant execute on function public.unlink_game_participant(uuid,text) to anon, authenticated, service_role;
grant execute on function public.update_game_request_status(uuid,text) to anon, authenticated, service_role;
grant execute on function public._v24_apply_link(uuid,text,uuid,uuid,text) to anon, authenticated, service_role;
grant execute on function public._v24_are_friends(uuid,uuid) to anon, authenticated, service_role;
grant execute on function public._v24_my_name_keys(uuid) to anon, authenticated, service_role;
grant execute on function public._v24_name_key(text) to anon, authenticated, service_role;
grant execute on function public._v24_name_key(text) to public;
grant execute on function public._v24_payload_strip_user(jsonb,uuid) to anon, authenticated, service_role;
grant execute on function public._v24_payload_strip_user(jsonb,uuid) to public;
grant execute on function public._v24_payload_with_links(jsonb,uuid) to anon, authenticated, service_role;
grant execute on function public._v24_resolve_participant(uuid,text) to anon, authenticated, service_role;
grant execute on function public._v24_try_uuid(text) to anon, authenticated, service_role;
grant execute on function public._v24_try_uuid(text) to public;
grant execute on function public._v26_fav_key(text) to anon, authenticated, service_role;
grant execute on function public._v26_fav_key(text) to public;
grant execute on function public._v26_favs_json(uuid) to anon, authenticated, service_role;
grant execute on function public._v26_game_json(uuid,uuid) to anon, authenticated, service_role;
grant execute on function public._v26_sanitize_payload_users(jsonb,uuid[]) to anon, authenticated, service_role;
grant execute on function public._v30_can_view_game_note(uuid,uuid) to anon, authenticated, service_role;
grant execute on function public._v30_is_game_recorder(uuid,uuid) to anon, authenticated, service_role;
grant execute on function public._v30_path_game(text) to anon, authenticated, service_role;
grant execute on function public._v30_photo_name_ok(text) to anon, authenticated, service_role;
grant execute on function public.can_view_game(uuid,uuid) to anon, authenticated, service_role;
grant execute on function public.can_view_game(uuid,uuid) to public;
grant execute on function public.can_view_profile(uuid,uuid) to anon, authenticated, service_role;
grant execute on function public.can_view_profile(uuid,uuid) to public;
grant execute on function public.derive_display_name(jsonb,text) to anon, authenticated, service_role;
grant execute on function public.derive_display_name(jsonb,text) to public;
grant execute on function public.generate_friend_code(text) to anon, authenticated, service_role;
grant execute on function public.generate_friend_code(text) to public;
grant execute on function public.is_game_participant(uuid,uuid) to anon, authenticated, service_role;
grant execute on function public.is_game_participant(uuid,uuid) to public;
grant execute on function public.is_group_member(uuid,uuid) to anon, authenticated, service_role;
grant execute on function public.is_group_member(uuid,uuid) to public;
grant execute on function public.is_group_owner(uuid,uuid) to anon, authenticated, service_role;
grant execute on function public.is_group_owner(uuid,uuid) to public;
grant execute on function public._v24_games_apply_links() to anon, authenticated, service_role;
grant execute on function public._v24_games_apply_links() to public;
grant execute on function public._v24_participant_apply_link() to anon, authenticated, service_role;
grant execute on function public._v24_participant_apply_link() to public;
grant execute on function public._v26_games_guard_edit_cols() to anon, authenticated, service_role;
grant execute on function public._v26_games_guard_edit_cols() to public;
grant execute on function public._v30_games_guard_posted() to anon, authenticated, service_role;
grant execute on function public._v30_games_guard_posted() to public;
grant execute on function public.handle_new_user_profile() to anon, authenticated, service_role;
grant execute on function public.handle_new_user_profile() to public;

-- ===== Prior community_variations policy and anon SELECT =====
drop policy if exists community_variations_public_select on public.community_variations;
create policy community_variations_public_select on public.community_variations
  for select to anon, authenticated
  using (is_hidden = false or public.is_admin());
grant select on public.community_variations to anon;

-- =============================================================================
-- TallyIt v41 - Admin Stats count only logged games (public.games)
-- Target Supabase project: lezfdnqqfejqyxqwlcfg
-- Safe to run more than once. Run AFTER supabase_v27_test_account_exclusion.sql
-- (needs _v27_is_test_only_game) and AFTER supabase_v39_auth_lockdown.sql
-- (signed-in only: ZERO anon grants).
--
-- Rand's rule: only games logged in public.games count as games played.
-- Unlogged starts in public.game_play_events are never counted. The events
-- table is left in place (record_game_play / get_variation_popularity still
-- use it for variation popularity).
--
-- Play KPIs and drill-downs count public.games g where
--   g.created_by is not null
--   and not public._v27_is_test_only_game(g.id)
--
-- Also deletes the leftover QA row:
--   id = 58ca09d7-35c6-4ff5-a849-94e5bc1b4ad4, created_by IS NULL, winner = 'QA Test'
--
-- DRY-RUN PLAN (Release & QA only; do not apply from this branch push):
--   1. Record before: count(*) from games / game_play_events; get_admin_stats().
--   2. BEGIN; \i supabase_v41_admin_stats_logged_only.sql
--      Confirm total_plays equals logged games with created_by, drill-downs match,
--      anon has no EXECUTE, authenticated still does. ROLLBACK;
--   3. Apply in a transaction and COMMIT only if verification looks right.
--   4. Re-apply once (idempotent). Confirm the QA row is gone.
--
-- ROLLBACK: supabase_v41_admin_stats_logged_only_rollback.sql
--   Restores the v27 function bodies. The deleted QA row is not restored.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Helpers (not granted to clients)
-- -----------------------------------------------------------------------------
create or replace function public._v41_is_logged_game(p_game_id uuid)
returns boolean
language sql
stable
parallel safe
set search_path to 'public'
as $$
  select exists (
    select 1
    from public.games g
    where g.id = p_game_id
      and g.created_by is not null
      and not public._v27_is_test_only_game(g.id)
  );
$$;

create or replace function public._v41_variation_key(p_payload jsonb)
returns text
language sql
immutable
parallel safe
set search_path to 'public'
as $$
  select coalesce(
    nullif(p_payload->>'variation_key', ''),
    nullif(p_payload->>'variationKey', ''),
    nullif(p_payload->'meta'->>'variation_key', ''),
    nullif(p_payload->'meta'->>'variationKey', ''),
    'standard'
  );
$$;

create or replace function public._v41_player_count(p_game_id uuid, p_payload jsonb)
returns integer
language sql
stable
parallel safe
set search_path to 'public'
as $$
  select coalesce(
    nullif(
      case
        when jsonb_typeof(coalesce(p_payload, '{}'::jsonb)->'players') = 'array'
          then jsonb_array_length(p_payload->'players')
        else 0
      end,
      0
    ),
    (select count(*)::int from public.game_participants gp where gp.game_id = p_game_id),
    0
  );
$$;

revoke all on function public._v41_is_logged_game(uuid) from public, anon, authenticated;
revoke all on function public._v41_variation_key(jsonb) from public, anon, authenticated;
revoke all on function public._v41_player_count(uuid, jsonb) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. get_admin_stats() — same shape as v27; plays come from logged games
-- -----------------------------------------------------------------------------
create or replace function public.get_admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_totals jsonb;
  v_by_game jsonb;
  v_by_variation jsonb;
  v_daily_30d jsonb;
  v_recent_requests jsonb;
  v_community_variations jsonb;
  v_now timestamptz := now();
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'total_plays', (select count(*) from public.games g where public._v41_is_logged_game(g.id)),
    'plays_7d', (select count(*) from public.games g where public._v41_is_logged_game(g.id) and g.created_at >= v_now - interval '7 days'),
    'plays_30d', (select count(*) from public.games g where public._v41_is_logged_game(g.id) and g.created_at >= v_now - interval '30 days'),
    'shared_games_total', (select count(*) from public.games g where not public._v27_is_test_only_game(g.id)),
    'shared_games_7d', (select count(*) from public.games g where not public._v27_is_test_only_game(g.id) and g.created_at >= v_now - interval '7 days'),
    'shared_games_30d', (select count(*) from public.games g where not public._v27_is_test_only_game(g.id) and g.created_at >= v_now - interval '30 days'),
    'users_total', (select count(*) from public.profiles p where not p.is_test_account),
    'users_7d', (select count(*) from public.profiles p where not p.is_test_account and p.created_at >= v_now - interval '7 days'),
    'users_30d', (select count(*) from public.profiles p where not p.is_test_account and p.created_at >= v_now - interval '30 days'),
    'friendships_accepted', (select count(*) from public.friendships f where f.status = 'accepted' and not public._v27_is_test_user(f.requester_id) and not public._v27_is_test_user(f.addressee_id)),
    'friendships_pending', (select count(*) from public.friendships f where f.status = 'pending' and not public._v27_is_test_user(f.requester_id) and not public._v27_is_test_user(f.addressee_id)),
    'groups_total', (select count(*) from public.groups g where not public._v27_is_test_only_group(g.id)),
    'game_requests_total', (select count(*) from public.game_requests r where not public._v27_is_test_user(r.requester_id)),
    'game_requests_new', (select count(*) from public.game_requests r where r.status = 'new' and not public._v27_is_test_user(r.requester_id)),
    'community_variations_total', (select count(*) from public.community_variations cv where not public._v27_is_test_user(cv.author_id)),
    'community_variations_visible', (select count(*) from public.community_variations cv where cv.is_hidden = false and not public._v27_is_test_user(cv.author_id))
  ) into v_totals;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  into v_by_game
  from (
    select
      g.game_type as game_key,
      count(*)::bigint as play_count,
      count(*) filter (where g.created_at >= v_now - interval '7 days')::bigint as plays_7d,
      count(*) filter (where g.created_at >= v_now - interval '30 days')::bigint as plays_30d,
      round(avg(public._v41_player_count(g.id, g.payload))::numeric, 1) as avg_players
    from public.games g
    where public._v41_is_logged_game(g.id)
    group by g.game_type
    order by play_count desc, g.game_type asc
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  into v_by_variation
  from (
    select
      g.game_type as game_key,
      public._v41_variation_key(g.payload) as variation_key,
      count(*)::bigint as play_count,
      count(*) filter (where g.created_at >= v_now - interval '7 days')::bigint as plays_7d,
      count(*) filter (where g.created_at >= v_now - interval '30 days')::bigint as plays_30d
    from public.games g
    where public._v41_is_logged_game(g.id)
    group by g.game_type, public._v41_variation_key(g.payload)
    order by play_count desc, g.game_type asc, variation_key asc
  ) t;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', to_char(d.day, 'YYYY-MM-DD'),
        'play_count', coalesce(c.play_count, 0)::bigint
      )
      order by d.day asc
    ),
    '[]'::jsonb
  )
  into v_daily_30d
  from generate_series(
    (v_now at time zone 'UTC')::date - 29,
    (v_now at time zone 'UTC')::date,
    interval '1 day'
  ) as d(day)
  left join (
    select
      (g.created_at at time zone 'UTC')::date as day,
      count(*)::bigint as play_count
    from public.games g
    where public._v41_is_logged_game(g.id)
      and g.created_at >= (((v_now at time zone 'UTC')::date - 29)::timestamp at time zone 'UTC')
    group by 1
  ) c on c.day = d.day;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  into v_recent_requests
  from (
    select
      r.id,
      r.game_name,
      r.website_url,
      r.requester_id,
      r.requester_email,
      r.status,
      r.dismissed_at,
      r.created_at,
      r.updated_at
    from public.game_requests r
    where not public._v27_is_test_user(r.requester_id)
    order by r.created_at desc
    limit 50
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  into v_community_variations
  from (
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
    where not public._v27_is_test_user(cv.author_id)
    order by cv.created_at desc
    limit 50
  ) t;

  return jsonb_build_object(
    'generated_at', v_now,
    'totals', v_totals,
    'by_game', v_by_game,
    'by_variation', v_by_variation,
    'daily_plays_30d', v_daily_30d,
    'recent_game_requests', v_recent_requests,
    'community_variations', v_community_variations
  );
end;
$$;

revoke all on function public.get_admin_stats() from public, anon;
grant execute on function public.get_admin_stats() to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Drill-downs that previously counted game_play_events
-- -----------------------------------------------------------------------------
create or replace function public.admin_list_users(
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0,
  p_sort text default null,
  p_dir text default null,
  p_signup text default 'all',
  p_active text default 'all'
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $fn$
declare
  v_base text;
  v_order text;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_base := $q$
    select
      p.id,
      p.display_name,
      coalesce(p.email, au.email) as email,
      p.friend_code,
      p.created_at as signed_up_at,
      au.last_sign_in_at,
      greatest(au.last_sign_in_at, pl.last_play_at, sg.last_game_at) as last_active_at,
      coalesce(pl.plays, 0)::int as plays,
      coalesce(sg.shared_games, 0)::int as shared_games,
      greatest(coalesce(pl.plays, 0), coalesce(sg.shared_games, 0))::int as games_played,
      coalesce(fr.friend_count, 0)::int as friend_count
    from public.profiles p
    left join auth.users au on au.id = p.id
    left join lateral (
      select count(*) as plays, max(g.created_at) as last_play_at
      from public.games g
      where g.created_by = p.id
        and public._v41_is_logged_game(g.id)
    ) pl on true
    left join lateral (
      select count(*) as shared_games, max(x.created_at) as last_game_at
      from (
        select g.id, g.created_at from public.games g where g.created_by = p.id
        union
        select g.id, g.created_at from public.game_participants gp
          join public.games g on g.id = gp.game_id where gp.user_id = p.id
      ) x
    ) sg on true
    left join lateral (
      select count(*) as friend_count from public.friendships f
      where f.status = 'accepted' and (f.requester_id = p.id or f.addressee_id = p.id)
    ) fr on true
    where not coalesce(p.is_test_account, false)
      and ($1::text is null
        or p.display_name ilike $1::text or p.email ilike $1::text
        or au.email ilike $1::text or p.friend_code ilike $1::text)
  $q$
  || public._v25_since(p_signup, 'p.created_at')
  || public._v25_since(p_active, 'greatest(au.last_sign_in_at, pl.last_play_at, sg.last_game_at)');

  v_order := public._v25_order(p_sort, p_dir,
    array['display_name','email','signed_up_at','last_sign_in_at','last_active_at','games_played','plays','shared_games','friend_count'],
    'signed_up_at', 'desc', 'id asc');

  return public._v25_page(v_base, v_order, public._v25_like(p_search), p_limit, p_offset);
end;
$fn$;

create or replace function public.admin_list_plays(
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0,
  p_sort text default null,
  p_dir text default null,
  p_window text default 'all',
  p_game_key text default null,
  p_variation_key text default null,
  p_date date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $fn$
declare
  v_base text;
  v_order text;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_base := $q$
    select
      g.id,
      g.game_type as game_key,
      public._v41_variation_key(g.payload) as variation_key,
      public._v41_player_count(g.id, g.payload) as player_count,
      g.created_by as user_id,
      p.display_name as user_name,
      coalesce(p.email, au.email) as user_email,
      g.created_at
    from public.games g
    left join public.profiles p on p.id = g.created_by
    left join auth.users au on au.id = g.created_by
    where public._v41_is_logged_game(g.id)
      and ($1::text is null
        or g.game_type ilike $1::text
        or public._v41_variation_key(g.payload) ilike $1::text
        or p.display_name ilike $1::text or p.email ilike $1::text or au.email ilike $1::text)
  $q$
  || public._v25_since(p_window, 'g.created_at')
  || case when nullif(btrim(coalesce(p_game_key, '')), '') is null then ''
          else format(' and g.game_type = %L ', lower(btrim(p_game_key))) end
  || case when nullif(btrim(coalesce(p_variation_key, '')), '') is null then ''
          else format(' and public._v41_variation_key(g.payload) = %L ', btrim(p_variation_key)) end
  || case when p_date is null then ''
          else format(' and (g.created_at at time zone ''UTC'')::date = %L::date ', p_date) end;

  v_order := public._v25_order(p_sort, p_dir,
    array['created_at','game_key','variation_key','player_count','user_name','user_email'],
    'created_at', 'desc', 'id asc');

  return public._v25_page(v_base, v_order, public._v25_like(p_search), p_limit, p_offset);
end;
$fn$;

create or replace function public.admin_list_game_breakdown(
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0,
  p_sort text default null,
  p_dir text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $fn$
declare
  v_base text;
  v_order text;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_base := $q$
    select
      g.game_type as game_key,
      count(*)::bigint as play_count,
      count(*) filter (where g.created_at >= now() - interval '7 days')::bigint as plays_7d,
      count(*) filter (where g.created_at >= now() - interval '30 days')::bigint as plays_30d,
      round(avg(public._v41_player_count(g.id, g.payload))::numeric, 1) as avg_players,
      count(distinct g.created_by)::bigint as unique_players,
      min(g.created_at) as first_played_at,
      max(g.created_at) as last_played_at
    from public.games g
    where public._v41_is_logged_game(g.id)
      and ($1::text is null or g.game_type ilike $1::text)
    group by g.game_type
  $q$;

  v_order := public._v25_order(p_sort, p_dir,
    array['game_key','play_count','plays_7d','plays_30d','avg_players','unique_players','first_played_at','last_played_at'],
    'play_count', 'desc', 'game_key asc');

  return public._v25_page(v_base, v_order, public._v25_like(p_search), p_limit, p_offset);
end;
$fn$;

create or replace function public.admin_list_variation_breakdown(
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0,
  p_sort text default null,
  p_dir text default null,
  p_game_key text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $fn$
declare
  v_base text;
  v_order text;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_base := $q$
    select
      g.game_type as game_key,
      public._v41_variation_key(g.payload) as variation_key,
      count(*)::bigint as play_count,
      count(*) filter (where g.created_at >= now() - interval '7 days')::bigint as plays_7d,
      count(*) filter (where g.created_at >= now() - interval '30 days')::bigint as plays_30d,
      round(avg(public._v41_player_count(g.id, g.payload))::numeric, 1) as avg_players,
      max(g.created_at) as last_played_at
    from public.games g
    where public._v41_is_logged_game(g.id)
      and ($1::text is null
        or g.game_type ilike $1::text
        or public._v41_variation_key(g.payload) ilike $1::text)
  $q$
  || case when nullif(btrim(coalesce(p_game_key, '')), '') is null then ''
          else format(' and g.game_type = %L ', lower(btrim(p_game_key))) end
  || ' group by g.game_type, public._v41_variation_key(g.payload) ';

  v_order := public._v25_order(p_sort, p_dir,
    array['game_key','variation_key','play_count','plays_7d','plays_30d','avg_players','last_played_at'],
    'play_count', 'desc', 'game_key asc, variation_key asc');

  return public._v25_page(v_base, v_order, public._v25_like(p_search), p_limit, p_offset);
end;
$fn$;

create or replace function public.admin_list_daily_plays(
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0,
  p_sort text default null,
  p_dir text default null,
  p_days int default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $fn$
declare
  v_base text;
  v_order text;
  v_days int := least(greatest(coalesce(p_days, 30), 1), 365);
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_base := format($q$
    select
      to_char(d.day, 'YYYY-MM-DD') as "date",
      coalesce(c.play_count, 0)::bigint as play_count,
      coalesce(c.unique_players, 0)::bigint as unique_players
    from generate_series(
      (now() at time zone 'UTC')::date - %1$s,
      (now() at time zone 'UTC')::date,
      interval '1 day'
    ) as d(day)
    left join (
      select (g.created_at at time zone 'UTC')::date as day,
             count(*)::bigint as play_count,
             count(distinct g.created_by)::bigint as unique_players
      from public.games g
      where public._v41_is_logged_game(g.id)
        and g.created_at >= (((now() at time zone 'UTC')::date - %1$s)::timestamp at time zone 'UTC')
      group by 1
    ) c on c.day = d.day
    where ($1::text is null or to_char(d.day, 'YYYY-MM-DD') ilike $1::text)
  $q$, v_days - 1);

  v_order := public._v25_order(p_sort, p_dir,
    array['date','play_count','unique_players'], 'date', 'desc', '"date" asc');

  return public._v25_page(v_base, v_order, public._v25_like(p_search), p_limit, p_offset);
end;
$fn$;

revoke all on function public.admin_list_users(text, int, int, text, text, text, text) from public, anon;
revoke all on function public.admin_list_plays(text, int, int, text, text, text, text, text, date) from public, anon;
revoke all on function public.admin_list_game_breakdown(text, int, int, text, text) from public, anon;
revoke all on function public.admin_list_variation_breakdown(text, int, int, text, text, text) from public, anon;
revoke all on function public.admin_list_daily_plays(text, int, int, text, text, int) from public, anon;

grant execute on function public.admin_list_users(text, int, int, text, text, text, text) to authenticated;
grant execute on function public.admin_list_plays(text, int, int, text, text, text, text, text, date) to authenticated;
grant execute on function public.admin_list_game_breakdown(text, int, int, text, text) to authenticated;
grant execute on function public.admin_list_variation_breakdown(text, int, int, text, text, text) to authenticated;
grant execute on function public.admin_list_daily_plays(text, int, int, text, text, int) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Leftover QA row (idempotent)
-- -----------------------------------------------------------------------------
delete from public.games
 where id = '58ca09d7-35c6-4ff5-a849-94e5bc1b4ad4'
   and created_by is null
   and winner = 'QA Test';

notify pgrst, 'reload schema';

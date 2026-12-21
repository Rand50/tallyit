-- =============================================================================
-- TallyIt v41 ROLLBACK - restore v27 admin stats / drill-downs that counted
-- public.game_play_events. The leftover QA games row deleted by v41 is not restored.
-- Safe to run more than once.
-- =============================================================================

create or replace function public.get_admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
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
    'total_plays', (select count(*) from public.game_play_events e where not public._v27_is_test_user(e.user_id)),
    'plays_7d', (select count(*) from public.game_play_events e where not public._v27_is_test_user(e.user_id) and e.created_at >= v_now - interval '7 days'),
    'plays_30d', (select count(*) from public.game_play_events e where not public._v27_is_test_user(e.user_id) and e.created_at >= v_now - interval '30 days'),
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
      e.game_key,
      count(*)::bigint as play_count,
      count(*) filter (where e.created_at >= v_now - interval '7 days')::bigint as plays_7d,
      count(*) filter (where e.created_at >= v_now - interval '30 days')::bigint as plays_30d,
      round(avg(e.player_count)::numeric, 1) as avg_players
    from public.game_play_events e
    where not public._v27_is_test_user(e.user_id)
    group by e.game_key
    order by play_count desc, e.game_key asc
  ) t;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  into v_by_variation
  from (
    select
      e.game_key,
      e.variation_key,
      count(*)::bigint as play_count,
      count(*) filter (where e.created_at >= v_now - interval '7 days')::bigint as plays_7d,
      count(*) filter (where e.created_at >= v_now - interval '30 days')::bigint as plays_30d
    from public.game_play_events e
    where not public._v27_is_test_user(e.user_id)
    group by e.game_key, e.variation_key
    order by play_count desc, e.game_key asc, e.variation_key asc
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
      (created_at at time zone 'UTC')::date as day,
      count(*)::bigint as play_count
    from public.game_play_events e
    where e.created_at >= (((v_now at time zone 'UTC')::date - 29)::timestamp at time zone 'UTC')
      and not public._v27_is_test_user(e.user_id)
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

revoke all on function public.get_admin_stats() from public;
grant execute on function public.get_admin_stats() to authenticated;

-- -----------------------------------------------------------------------------
-- 4. v25 list functions with the same filters (signatures and row shapes unchanged)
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
set search_path = public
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
      select count(*) as plays, max(e.created_at) as last_play_at
      from public.game_play_events e where e.user_id = p.id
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
set search_path = public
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
      e.id,
      e.game_key,
      e.variation_key,
      e.player_count,
      e.user_id,
      p.display_name as user_name,
      coalesce(p.email, au.email) as user_email,
      e.created_at
    from public.game_play_events e
    left join public.profiles p on p.id = e.user_id
    left join auth.users au on au.id = e.user_id
    where not public._v27_is_test_user(e.user_id)
      and ($1::text is null
        or e.game_key ilike $1::text or e.variation_key ilike $1::text
        or p.display_name ilike $1::text or p.email ilike $1::text or au.email ilike $1::text)
  $q$
  || public._v25_since(p_window, 'e.created_at')
  || case when nullif(btrim(coalesce(p_game_key, '')), '') is null then ''
          else format(' and e.game_key = %L ', lower(btrim(p_game_key))) end
  || case when nullif(btrim(coalesce(p_variation_key, '')), '') is null then ''
          else format(' and e.variation_key = %L ', btrim(p_variation_key)) end
  || case when p_date is null then ''
          else format(' and (e.created_at at time zone ''UTC'')::date = %L::date ', p_date) end;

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
set search_path = public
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
      e.game_key,
      count(*)::bigint as play_count,
      count(*) filter (where e.created_at >= now() - interval '7 days')::bigint as plays_7d,
      count(*) filter (where e.created_at >= now() - interval '30 days')::bigint as plays_30d,
      round(avg(e.player_count)::numeric, 1) as avg_players,
      count(distinct e.user_id)::bigint as unique_players,
      min(e.created_at) as first_played_at,
      max(e.created_at) as last_played_at
    from public.game_play_events e
    where not public._v27_is_test_user(e.user_id)
      and ($1::text is null or e.game_key ilike $1::text)
    group by e.game_key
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
set search_path = public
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
      e.game_key,
      e.variation_key,
      count(*)::bigint as play_count,
      count(*) filter (where e.created_at >= now() - interval '7 days')::bigint as plays_7d,
      count(*) filter (where e.created_at >= now() - interval '30 days')::bigint as plays_30d,
      round(avg(e.player_count)::numeric, 1) as avg_players,
      max(e.created_at) as last_played_at
    from public.game_play_events e
    where not public._v27_is_test_user(e.user_id)
      and ($1::text is null or e.game_key ilike $1::text or e.variation_key ilike $1::text)
  $q$
  || case when nullif(btrim(coalesce(p_game_key, '')), '') is null then ''
          else format(' and e.game_key = %L ', lower(btrim(p_game_key))) end
  || ' group by e.game_key, e.variation_key ';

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
set search_path = public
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
      select (created_at at time zone 'UTC')::date as day,
             count(*)::bigint as play_count,
             count(distinct user_id)::bigint as unique_players
      from public.game_play_events e
      where e.created_at >= (((now() at time zone 'UTC')::date - %1$s)::timestamp at time zone 'UTC')
        and not public._v27_is_test_user(e.user_id)
      group by 1
    ) c on c.day = d.day
    where ($1::text is null or to_char(d.day, 'YYYY-MM-DD') ilike $1::text)
  $q$, v_days - 1);

  v_order := public._v25_order(p_sort, p_dir,
    array['date','play_count','unique_players'], 'date', 'desc', '"date" asc');

  return public._v25_page(v_base, v_order, public._v25_like(p_search), p_limit, p_offset);
end;
$fn$;

revoke all on function public.get_admin_stats() from public;
grant execute on function public.get_admin_stats() to authenticated;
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

drop function if exists public._v41_player_count(uuid, jsonb);
drop function if exists public._v41_variation_key(jsonb);
drop function if exists public._v41_is_logged_game(uuid);

notify pgrst, 'reload schema';

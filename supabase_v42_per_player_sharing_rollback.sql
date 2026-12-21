-- =============================================================================
-- TallyIt v42 ROLLBACK - restores v30.1 list_feed_games, v40 feed visibility,
-- and the v30 post audience. Drops share_with_friends (DATA: every opt-out).
-- Safe to run more than once. Never applied by this PR; Release & QA runs it
-- only if told to. The UI hides the participant toggle when the RPC is missing.
-- =============================================================================

drop function if exists public.set_participant_feed_share(uuid, boolean);

-- v30 post audience (recorder + every live seat)
create or replace function public._v30_post_audience(p_game_id uuid)
returns table (pid uuid)
language sql
stable
security definer
set search_path = public
as $$
  select pid from public._v30_game_players(p_game_id)
$$;
revoke all on function public._v30_post_audience(uuid) from public, anon, authenticated;

-- v40 visibility (no share_with_friends)
create or replace function public._v40_can_interact_feed_game(p_game_id uuid, p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_game_id is not null
     and p_uid is not null
     and exists (
       select 1 from public.games g
        where g.id = p_game_id
          and g.is_posted = true
          and (
            g.created_by = p_uid
            or public._v24_are_friends(p_uid, g.created_by)
            or exists (
              select 1 from public.game_participants gp
               where gp.game_id = g.id
                 and gp.user_id is not null
                 and gp.deleted_at is null
                 and gp.user_id <> p_uid
                 and public._v24_are_friends(p_uid, gp.user_id)
            )
          )
     );
$$;
revoke all on function public._v40_can_interact_feed_game(uuid, uuid) from public, anon, authenticated;

-- v30.1 list_feed_games (own posts + is_mine; no share_with_friends)
create or replace function public.list_feed_games(
  p_before_posted_at timestamptz default null,
  p_before_id uuid default null,
  p_limit int default 20
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_bid uuid := coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid);
  v_ids uuid[];
  v_ats timestamptz[];
  v_more boolean;
  v_games jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
  end if;
  if p_before_id is not null and p_before_posted_at is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_input', 'message', 'Cursor needs posted_at and id.');
  end if;

  with fr as (
    select case when f.requester_id = v_uid then f.addressee_id else f.requester_id end as fid
      from public.friendships f
     where f.status = 'accepted' and (f.requester_id = v_uid or f.addressee_id = v_uid)
  ), c as (
    (select g.id, g.posted_at
       from public.games g
      where g.created_by = v_uid and g.is_posted
        and (p_before_posted_at is null or (g.posted_at, g.id) < (p_before_posted_at, v_bid))
      order by g.posted_at desc, g.id desc
      limit v_limit + 1)
    union
    select x.id, x.posted_at
      from fr cross join lateral (
        select g.id, g.posted_at from public.games g
         where g.created_by = fr.fid and g.is_posted and fr.fid <> v_uid
           and (p_before_posted_at is null or (g.posted_at, g.id) < (p_before_posted_at, v_bid))
         order by g.posted_at desc, g.id desc
         limit v_limit + 1) x
    union
    select y.id, y.posted_at
      from (select distinct fid from fr where fid <> v_uid) u
      cross join lateral (
        select distinct gp.game_id as id, gp.game_posted_at as posted_at
          from public.game_participants gp
          join public.games g on g.id = gp.game_id and g.is_posted
         where gp.user_id = u.fid and gp.deleted_at is null and gp.game_posted_at is not null
           and (p_before_posted_at is null or (gp.game_posted_at, gp.game_id) < (p_before_posted_at, v_bid))
         order by gp.game_posted_at desc, gp.game_id desc
         limit v_limit + 1) y
  ), pg as (
    select id, posted_at from c order by posted_at desc, id desc limit v_limit + 1
  )
  select array_agg(id order by posted_at desc, id desc), array_agg(posted_at order by posted_at desc, id desc)
    into v_ids, v_ats from pg;

  v_more := coalesce(cardinality(v_ids), 0) > v_limit;
  if v_more then
    v_ids := v_ids[1:v_limit]; v_ats := v_ats[1:v_limit];
  end if;
  select coalesce(jsonb_agg(
           case when m.mine
                then (public._v30_feed_item(u.id, v_uid) || jsonb_build_object('via_friend_name', null::text, 'recorder_is_friend', false, 'is_mine', true))
                else (public._v30_feed_item(u.id, v_uid) || jsonb_build_object('is_mine', false)) end
           order by u.o), '[]'::jsonb)
    into v_games
    from unnest(coalesce(v_ids, '{}')) with ordinality as u(id, o)
    cross join lateral (select exists (select 1 from public.games g where g.id = u.id and g.created_by = v_uid) as mine) m;

  return jsonb_build_object('ok', true, 'games', v_games,
    'next_cursor', case when v_more then jsonb_build_object('posted_at', v_ats[v_limit], 'id', v_ids[v_limit]) end);
end;
$$;
revoke all on function public.list_feed_games(timestamptz, uuid, int) from public, anon;
grant execute on function public.list_feed_games(timestamptz, uuid, int) to authenticated;

alter table public.game_participants drop column if exists share_with_friends;

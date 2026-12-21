-- =============================================================================
-- TallyIt v42 - Per-player game sharing
-- Target Supabase project: lezfdnqqfejqyxqwlcfg
-- Safe to run more than once. Run AFTER supabase_v30_1_feed_own_posts.sql,
-- supabase_v40_feed_interactions.sql, and supabase_v39_auth_lockdown.sql
-- (signed-in only: REVOKE ALL from PUBLIC and anon).
--
-- Creator posting stays games.is_posted:
--   true  = Share with friends (Feed)
--   false = Players only (never in anyone's friends' Feed)
--
-- New column public.game_participants.share_with_friends boolean not null default true.
-- When the creator posts, a linked participant's accepted friends see the game only
-- while that participant has share_with_friends = true. The participant themselves
-- still sees the posted game. The creator's friends still see it through created_by.
--
-- Adds / replaces
--   game_participants.share_with_friends
--   public.list_feed_games(...)  friend-seat branch requires share_with_friends;
--     participant's own posted games stay visible; items gain is_participant and
--     my_share_with_friends
--   public._v40_can_interact_feed_game(uuid, uuid)  same share rule
--   public._v30_post_audience(uuid)  friend note/photo/list_friend_games audience
--     skips opted-out seats (recorder still counts)
--   public.set_participant_feed_share(p_game_id uuid, p_share boolean) -> jsonb
--
-- DRY-RUN PLAN (Release & QA only; do not apply to production from this PR):
--   0. Credentials from the environment only; never print or paste tokens.
--   1. Confirm v30.1 and v40 are live. Before counts: games, game_participants.
--   2. BEGIN; \i supabase_v42_per_player_sharing.sql; check the column exists with
--      default true; has_function_privilege('anon', 'public.set_participant_feed_share(uuid,boolean)', 'execute') = false;
--      has_function_privilege('authenticated', same) = true; ROLLBACK.
--   3. Apply in a transaction; COMMIT only if step 2 passes. Apply once more (idempotent).
--   4. Smoke as anon: rpc set_participant_feed_share -> 42501.
--
-- ROLLBACK: supabase_v42_per_player_sharing_rollback.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Column
-- -----------------------------------------------------------------------------
alter table public.game_participants
  add column if not exists share_with_friends boolean not null default true;

comment on column public.game_participants.share_with_friends is
  'v42: when false, this linked seat does not put the posted game on the player''s friends'' Feed.';

-- -----------------------------------------------------------------------------
-- 2. Post audience: recorder always; live seats only while share_with_friends
-- -----------------------------------------------------------------------------
create or replace function public._v30_post_audience(p_game_id uuid)
returns table (pid uuid)
language sql
stable
security definer
set search_path to 'public'
as $$
  select g.created_by from public.games g
   where g.id = p_game_id and g.created_by is not null
  union
  select gp.user_id from public.game_participants gp
   where gp.game_id = p_game_id
     and gp.user_id is not null
     and gp.deleted_at is null
     and gp.share_with_friends = true
$$;
revoke all on function public._v30_post_audience(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Feed list (v30.1 + per-player share)
-- -----------------------------------------------------------------------------
create or replace function public.list_feed_games(
  p_before_posted_at timestamptz default null,
  p_before_id uuid default null,
  p_limit int default 20
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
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
    -- recorded by the caller (v30.1)
    (select g.id, g.posted_at
       from public.games g
      where g.created_by = v_uid and g.is_posted
        and (p_before_posted_at is null or (g.posted_at, g.id) < (p_before_posted_at, v_bid))
      order by g.posted_at desc, g.id desc
      limit v_limit + 1)
    union
    -- the caller has a live seat: they still see the posted game after opting out
    (select g.id, g.posted_at
       from public.game_participants gp
       join public.games g on g.id = gp.game_id and g.is_posted
      where gp.user_id = v_uid and gp.deleted_at is null
        and (p_before_posted_at is null or (g.posted_at, g.id) < (p_before_posted_at, v_bid))
      order by g.posted_at desc, g.id desc
      limit v_limit + 1)
    union
    -- recorded by a friend
    select x.id, x.posted_at
      from fr cross join lateral (
        select g.id, g.posted_at from public.games g
         where g.created_by = fr.fid and g.is_posted and fr.fid <> v_uid
           and (p_before_posted_at is null or (g.posted_at, g.id) < (p_before_posted_at, v_bid))
         order by g.posted_at desc, g.id desc
         limit v_limit + 1) x
    union
    -- a friend has a live seat AND is sharing with friends
    select y.id, y.posted_at
      from (select distinct fid from fr where fid <> v_uid) u
      cross join lateral (
        select distinct gp.game_id as id, gp.game_posted_at as posted_at
          from public.game_participants gp
          join public.games g on g.id = gp.game_id and g.is_posted
         where gp.user_id = u.fid and gp.deleted_at is null and gp.game_posted_at is not null
           and gp.share_with_friends = true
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
           (case when m.mine
                 then (public._v30_feed_item(u.id, v_uid) || jsonb_build_object('via_friend_name', null::text, 'recorder_is_friend', false, 'is_mine', true))
                 else (public._v30_feed_item(u.id, v_uid) || jsonb_build_object('is_mine', false)) end)
           || jsonb_build_object(
                'is_participant', exists (
                  select 1 from public.game_participants gp
                   where gp.game_id = u.id and gp.user_id = v_uid and gp.deleted_at is null),
                'my_share_with_friends', coalesce((
                  select gp.share_with_friends from public.game_participants gp
                   where gp.game_id = u.id and gp.user_id = v_uid and gp.deleted_at is null
                   limit 1), true)
              )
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

-- -----------------------------------------------------------------------------
-- 4. v40 visibility helper: same rule as list_feed_games
-- -----------------------------------------------------------------------------
create or replace function public._v40_can_interact_feed_game(p_game_id uuid, p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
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
                 and gp.user_id = p_uid
                 and gp.deleted_at is null
            )
            or exists (
              select 1 from public.game_participants gp
               where gp.game_id = g.id
                 and gp.user_id is not null
                 and gp.deleted_at is null
                 and gp.user_id <> p_uid
                 and gp.share_with_friends = true
                 and public._v24_are_friends(p_uid, gp.user_id)
            )
          )
     );
$$;
revoke all on function public._v40_can_interact_feed_game(uuid, uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. Participant toggle
-- -----------------------------------------------------------------------------
create or replace function public.set_participant_feed_share(p_game_id uuid, p_share boolean)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_n int;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
  end if;
  if p_game_id is null or p_share is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_input', 'message', 'Pick a game.');
  end if;
  if not exists (
    select 1 from public.game_participants gp
     where gp.game_id = p_game_id and gp.user_id = v_uid and gp.deleted_at is null
  ) then
    return jsonb_build_object('ok', false, 'error', 'forbidden', 'message', 'Only a player in this game can change sharing.');
  end if;

  update public.game_participants
     set share_with_friends = p_share
   where game_id = p_game_id and user_id = v_uid and deleted_at is null;
  get diagnostics v_n = row_count;
  if v_n < 1 then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'message', 'Game not found.');
  end if;

  return jsonb_build_object('ok', true, 'game_id', p_game_id, 'share_with_friends', p_share);
end;
$$;
revoke all on function public.set_participant_feed_share(uuid, boolean) from public, anon;
grant execute on function public.set_participant_feed_share(uuid, boolean) to authenticated;

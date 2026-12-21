-- =============================================================================
-- TallyIt v40 - Feed reactions and comments on posted games
-- Target Supabase project: lezfdnqqfejqyxqwlcfg
-- Safe to run more than once. Run AFTER supabase_v30_1_feed_own_posts.sql
-- (needs games.is_posted, list_feed_games visibility) and AFTER
-- supabase_v39_auth_lockdown.sql (signed-in only: REVOKE ALL from PUBLIC and anon).
--
-- Visibility matches list_feed_games (v30.1): a posted game the viewer recorded,
-- or that an accepted friend recorded, or that an accepted friend has a live seat in
-- (game_participants.deleted_at is null). Unposted games, pending/declined friends,
-- strangers, group-only members, and deleted seats never qualify.
--
-- Adds
--   public.game_reactions (game_id, user_id, reaction) PK; reaction in
--     like / gg / trophy / fire / laugh. One row per user per reaction type so
--     each of the five can be toggled independently. Index (game_id, created_at desc).
--   public.game_comments (id, game_id, user_id, body 1..500 trimmed, created_at).
--     Index (game_id, created_at asc, id asc).
--   RLS on both tables. No anon policies. No client table grants: every read and
--     write goes through SECURITY DEFINER RPCs.
--   Helper: _v40_can_interact_feed_game(uuid, uuid)
--   RPCs (authenticated only):
--     toggle_game_reaction(p_game_id uuid, p_reaction text)
--       -> {ok, active, counts, my_reactions}
--     list_feed_interactions(p_game_ids uuid[])
--       -> {ok, items: {game_id: {counts, my_reactions, reactors, comment_count, comment_preview}}}
--     list_game_comments(p_game_id uuid, p_limit int default 50)
--       -> {ok, comments: [{id, user_id, display_name, body, created_at, is_mine, can_delete}]}
--     add_game_comment(p_game_id uuid, p_body text) -> {ok, comment}
--     delete_game_comment(p_comment_id uuid) -> {ok}
--       comment author OR games.created_by = auth.uid()
--
-- DRY-RUN PLAN (Release & QA only; do not apply to production from this PR):
--   0. Credentials from the environment only; never print or paste tokens.
--   1. Confirm v30.1 is live: to_regprocedure('public.list_feed_games(timestamptz,uuid,int)') is not null.
--      Before counts: games, game_participants, friendships.
--      Confirm game_reactions / game_comments do not exist yet.
--   2. BEGIN; \i supabase_v40_feed_interactions.sql; check tables exist with relrowsecurity;
--      has_function_privilege('anon', 'public.toggle_game_reaction(uuid,text)', 'execute') = false;
--      has_function_privilege('authenticated', same) = true;
--      has_table_privilege('anon', 'public.game_reactions', 'select') = false;
--      has_table_privilege('authenticated', 'public.game_reactions', 'select') = false;
--      zero policies on the two tables for anon; ROLLBACK.
--   3. Apply in a transaction; COMMIT only if step 2 passes. Apply once more (idempotent).
--   4. Smoke as anon: rpc toggle_game_reaction -> 42501. As a signed-in QA account on one of
--      Rand's own posted games: list_feed_interactions, toggle, add/list/delete a throwaway comment.
--
-- ROLLBACK: supabase_v40_feed_interactions_rollback.sql
--   Drops the five RPCs, the helper, and both tables. DATA LOSS: every reaction and comment.
--   Safe for the UI without SQL rollback: missing RPCs (PGRST202 / 42883) hide the controls.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------
create table if not exists public.game_reactions (
  game_id uuid not null references public.games(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null
    constraint game_reactions_reaction_chk check (reaction in ('like', 'gg', 'trophy', 'fire', 'laugh')),
  created_at timestamptz not null default now(),
  primary key (game_id, user_id, reaction)
);

create index if not exists idx_game_reactions_game_created
  on public.game_reactions (game_id, created_at desc);

create table if not exists public.game_comments (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null
    constraint game_comments_body_chk check (char_length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists idx_game_comments_game_created
  on public.game_comments (game_id, created_at asc, id asc);

-- -----------------------------------------------------------------------------
-- 2. RLS and grants (v39: nothing for PUBLIC or anon; clients use RPCs only)
-- -----------------------------------------------------------------------------
alter table public.game_reactions enable row level security;
alter table public.game_comments enable row level security;

revoke all on table public.game_reactions from public, anon, authenticated;
revoke all on table public.game_comments from public, anon, authenticated;

-- No policies: RLS denies every direct table access. SECURITY DEFINER RPCs bypass RLS
-- and re-check auth.uid() plus _v40_can_interact_feed_game.

-- -----------------------------------------------------------------------------
-- 3. Visibility helper (same rule as list_feed_games in v30.1)
-- -----------------------------------------------------------------------------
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

-- Snapshot of one game's reactions for the caller.
create or replace function public._v40_reaction_state(p_game_id uuid, p_uid uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'counts', jsonb_build_object(
      'like',   (select count(*) from public.game_reactions r where r.game_id = p_game_id and r.reaction = 'like'),
      'gg',     (select count(*) from public.game_reactions r where r.game_id = p_game_id and r.reaction = 'gg'),
      'trophy', (select count(*) from public.game_reactions r where r.game_id = p_game_id and r.reaction = 'trophy'),
      'fire',   (select count(*) from public.game_reactions r where r.game_id = p_game_id and r.reaction = 'fire'),
      'laugh',  (select count(*) from public.game_reactions r where r.game_id = p_game_id and r.reaction = 'laugh')
    ),
    'my_reactions', coalesce((
      select jsonb_agg(r.reaction order by r.reaction)
        from public.game_reactions r
       where r.game_id = p_game_id and r.user_id = p_uid
    ), '[]'::jsonb)
  );
$$;
revoke all on function public._v40_reaction_state(uuid, uuid) from public, anon, authenticated;

create or replace function public._v40_recent_reactors(p_game_id uuid, p_reaction text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', s.user_id,
           'display_name', coalesce(p.display_name, 'Player')
         ) order by s.created_at desc), '[]'::jsonb)
    from (
      select r.user_id, r.created_at
        from public.game_reactions r
       where r.game_id = p_game_id and r.reaction = p_reaction
       order by r.created_at desc
       limit 3
    ) s
    left join public.profiles p on p.id = s.user_id;
$$;
revoke all on function public._v40_recent_reactors(uuid, text) from public, anon, authenticated;

create or replace function public._v40_comment_item(p_row public.game_comments, p_uid uuid, p_recorder uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', p_row.id,
    'game_id', p_row.game_id,
    'user_id', p_row.user_id,
    'display_name', coalesce((select pr.display_name from public.profiles pr where pr.id = p_row.user_id), 'Player'),
    'body', p_row.body,
    'created_at', p_row.created_at,
    'is_mine', p_row.user_id = p_uid,
    'can_delete', p_row.user_id = p_uid or p_recorder = p_uid
  );
$$;
revoke all on function public._v40_comment_item(public.game_comments, uuid, uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. RPCs
-- -----------------------------------------------------------------------------
create or replace function public.toggle_game_reaction(p_game_id uuid, p_reaction text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_rx text := lower(btrim(coalesce(p_reaction, '')));
  v_had boolean;
  v_state jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
  end if;
  if p_game_id is null or v_rx not in ('like', 'gg', 'trophy', 'fire', 'laugh') then
    return jsonb_build_object('ok', false, 'error', 'invalid_input', 'message', 'Pick a reaction.');
  end if;
  if not public._v40_can_interact_feed_game(p_game_id, v_uid) then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'message', 'Game not found.');
  end if;

  select exists (
    select 1 from public.game_reactions r
     where r.game_id = p_game_id and r.user_id = v_uid and r.reaction = v_rx
  ) into v_had;

  if v_had then
    delete from public.game_reactions r
     where r.game_id = p_game_id and r.user_id = v_uid and r.reaction = v_rx;
  else
    insert into public.game_reactions (game_id, user_id, reaction)
    values (p_game_id, v_uid, v_rx)
    on conflict (game_id, user_id, reaction) do nothing;
  end if;

  v_state := public._v40_reaction_state(p_game_id, v_uid);
  return jsonb_build_object(
    'ok', true,
    'active', not v_had,
    'counts', v_state->'counts',
    'my_reactions', v_state->'my_reactions'
  );
end;
$$;
revoke all on function public.toggle_game_reaction(uuid, text) from public, anon;
grant execute on function public.toggle_game_reaction(uuid, text) to authenticated;

create or replace function public.list_feed_interactions(p_game_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ids uuid[];
  v_items jsonb := '{}'::jsonb;
  v_id uuid;
  v_state jsonb;
  v_preview jsonb;
  v_n int;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
  end if;
  if p_game_ids is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_input', 'message', 'Pass the games on this page.');
  end if;

  select coalesce(array_agg(x.id), '{}')
    into v_ids
    from (
      select distinct u.id
        from unnest(p_game_ids) as u(id)
       where u.id is not null
       limit 50
    ) x;

  foreach v_id in array v_ids loop
    if public._v40_can_interact_feed_game(v_id, v_uid) then
      v_state := public._v40_reaction_state(v_id, v_uid);
      select count(*) into v_n from public.game_comments c where c.game_id = v_id;
      select coalesce(jsonb_agg(public._v40_comment_item(c, v_uid, g.created_by) order by c.created_at, c.id), '[]'::jsonb)
        into v_preview
        from (
          select * from public.game_comments c0
           where c0.game_id = v_id
           order by c0.created_at desc, c0.id desc
           limit 2
        ) c
        join public.games g on g.id = v_id;
      v_items := v_items || jsonb_build_object(v_id::text, jsonb_build_object(
        'counts', v_state->'counts',
        'my_reactions', v_state->'my_reactions',
        'reactors', jsonb_build_object(
          'like', public._v40_recent_reactors(v_id, 'like'),
          'gg', public._v40_recent_reactors(v_id, 'gg'),
          'trophy', public._v40_recent_reactors(v_id, 'trophy'),
          'fire', public._v40_recent_reactors(v_id, 'fire'),
          'laugh', public._v40_recent_reactors(v_id, 'laugh')
        ),
        'comment_count', v_n,
        'comment_preview', v_preview
      ));
    end if;
  end loop;

  return jsonb_build_object('ok', true, 'items', v_items);
end;
$$;
revoke all on function public.list_feed_interactions(uuid[]) from public, anon;
grant execute on function public.list_feed_interactions(uuid[]) to authenticated;

create or replace function public.list_game_comments(p_game_id uuid, p_limit int default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_rec uuid;
  v_comments jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
  end if;
  if p_game_id is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_input', 'message', 'Pick a game.');
  end if;
  if not public._v40_can_interact_feed_game(p_game_id, v_uid) then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'message', 'Game not found.');
  end if;
  select g.created_by into v_rec from public.games g where g.id = p_game_id;
  select coalesce(jsonb_agg(public._v40_comment_item(c, v_uid, v_rec) order by c.created_at, c.id), '[]'::jsonb)
    into v_comments
    from (
      select * from public.game_comments c0
       where c0.game_id = p_game_id
       order by c0.created_at asc, c0.id asc
       limit v_limit
    ) c;
  return jsonb_build_object('ok', true, 'comments', v_comments);
end;
$$;
revoke all on function public.list_game_comments(uuid, int) from public, anon;
grant execute on function public.list_game_comments(uuid, int) to authenticated;

create or replace function public.add_game_comment(p_game_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_rec uuid;
  v_row public.game_comments%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
  end if;
  if p_game_id is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_input', 'message', 'Pick a game.');
  end if;
  if char_length(v_body) = 0 then
    return jsonb_build_object('ok', false, 'error', 'invalid_input', 'reason', 'empty', 'message', 'Write a comment first.');
  end if;
  if char_length(v_body) > 500 then
    return jsonb_build_object('ok', false, 'error', 'invalid_input', 'reason', 'too_long', 'message', 'Comments can be up to 500 characters.');
  end if;
  if not public._v40_can_interact_feed_game(p_game_id, v_uid) then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'message', 'Game not found.');
  end if;
  insert into public.game_comments (game_id, user_id, body)
  values (p_game_id, v_uid, v_body)
  returning * into v_row;
  select g.created_by into v_rec from public.games g where g.id = p_game_id;
  return jsonb_build_object('ok', true, 'comment', public._v40_comment_item(v_row, v_uid, v_rec));
end;
$$;
revoke all on function public.add_game_comment(uuid, text) from public, anon;
grant execute on function public.add_game_comment(uuid, text) to authenticated;

create or replace function public.delete_game_comment(p_comment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.game_comments%rowtype;
  v_rec uuid;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
  end if;
  if p_comment_id is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_input', 'message', 'Pick a comment.');
  end if;
  select * into v_row from public.game_comments c where c.id = p_comment_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'message', 'Comment not found.');
  end if;
  if not public._v40_can_interact_feed_game(v_row.game_id, v_uid) then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'message', 'Comment not found.');
  end if;
  select g.created_by into v_rec from public.games g where g.id = v_row.game_id;
  if v_row.user_id <> v_uid and v_rec is distinct from v_uid then
    return jsonb_build_object('ok', false, 'error', 'forbidden', 'message', 'You can delete your own comments, or comments on a game you recorded.');
  end if;
  delete from public.game_comments c where c.id = p_comment_id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.delete_game_comment(uuid) from public, anon;
grant execute on function public.delete_game_comment(uuid) to authenticated;

-- =============================================================================
-- TallyIt v38 ROLLBACK - removes per-game feedback and restores the two functions v38 replaced.
-- DATA LOSS: drops public.game_feedback, so every feedback row is deleted. Save them first if they matter:
--   copy (select * from public.game_feedback) to stdout with csv header;
-- Safe to run more than once. Needs nothing newer than v38 to depend on game_feedback.
-- Bodies below are copied verbatim: _v29_anonymize_user from supabase_v29_1_safeupdate_fix.sql lines 37-181,
-- export_my_data from supabase_v30_game_notes.sql lines 671-754 (tests/run_v38_sql.sh checks both definitions
-- are identical to a v30.1/v31-only database after this runs).
-- Order matters: restore the two functions first (they reference game_feedback in v38), then drop the rest.
-- Never run by Backend; Release & QA applies it only if told to.
-- =============================================================================

create or replace function public._v29_anonymize_user(p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid_t text := p_uid::text;
  v_g record;
  v_keys text[];
  v_new_winner text;
  v_deleted_games int := 0;
  v_anon_games int := 0;
  v_seats int := 0;
  v_transferred int := 0;
  v_deleted_groups int := 0;
  v_n int;
  v_grp record;
  v_succ uuid;
  v_prev_edit text;
begin
  if p_uid is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_input');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('v29del' || v_uid_t, 0));

  -- every game this account touches
  create temp table if not exists _v29_games (id uuid primary key, solo boolean) on commit drop;
  delete from _v29_games where true;
  insert into _v29_games (id, solo)
  select g.id,
         not (
              (g.created_by is not null and g.created_by <> p_uid)
           or exists (select 1 from public.game_participants gp
                      where gp.game_id = g.id and gp.user_id is not null and gp.user_id <> p_uid)
           or exists (select 1 from public.game_participant_links l
                      where l.game_id = g.id and l.user_id <> p_uid)
           or (g.group_id is not null and exists (select 1 from public.group_members gm
                      where gm.group_id = g.group_id and gm.user_id <> p_uid))
         )
  from public.games g
  where g.created_by = p_uid
     or g.edited_by = p_uid
     or exists (select 1 from public.game_participants gp where gp.game_id = g.id and gp.user_id = p_uid)
     or exists (select 1 from public.game_participant_links l where l.game_id = g.id and l.user_id = p_uid)
     or position(v_uid_t in g.payload::text) > 0;

  -- a) games only they are in: delete (participants, links, claims cascade)
  delete from public.games g using _v29_games t where t.id = g.id and t.solo;
  get diagnostics v_deleted_games = row_count;

  -- b) shared games: keep rows and scores, anonymize the seat
  v_prev_edit := coalesce(current_setting('tallyit.v26_edit', true), '');
  perform set_config('tallyit.v26_edit', 'on', true);   -- let edited_by be cleared past the v26 guard

  for v_g in
    select g.id, g.created_by, g.winner, g.payload
    from public.games g join _v29_games t on t.id = g.id
    where not t.solo
  loop
    select coalesce(array_agg(distinct k) filter (where k is not null), '{}')
      into v_keys
      from (
        select public._v24_name_key(gp.display_name) as k
          from public.game_participants gp where gp.game_id = v_g.id and gp.user_id = p_uid
        union all
        select l.name_key from public.game_participant_links l where l.game_id = v_g.id and l.user_id = p_uid
      ) s;

    -- links first, so the v24 payload trigger cannot put the id back
    delete from public.game_participant_links where game_id = v_g.id and user_id = p_uid;

    update public.game_participants
       set user_id = null, display_name = 'Deleted player', deleted_at = now()
     where game_id = v_g.id and user_id = p_uid;
    get diagnostics v_n = row_count;
    v_seats := v_seats + v_n;

    v_new_winner := v_g.winner;
    if v_g.winner is not null and cardinality(v_keys) > 0 then
      select string_agg(case when public._v24_name_key(part) = any(v_keys) then 'Deleted player' else btrim(part) end, ', ' order by o)
        into v_new_winner
        from unnest(string_to_array(v_g.winner, ',')) with ordinality as w(part, o);
    end if;

    update public.games
       set payload = public._v29_payload_anon(v_g.payload, v_uid_t, v_keys, v_g.created_by = p_uid),
           winner = v_new_winner,
           created_by = case when created_by = p_uid then null else created_by end,
           edited_by = case when edited_by = p_uid then null else edited_by end
     where id = v_g.id;
    v_anon_games := v_anon_games + 1;
  end loop;

  update public.games set edited_by = null where edited_by = p_uid;
  perform set_config('tallyit.v26_edit', v_prev_edit, true);

  -- claim tokens they issued; claims they redeemed lose the pointer
  delete from public.participant_claims where created_by = p_uid;
  update public.participant_claims set claimed_by = null where claimed_by = p_uid;
  delete from public.game_participant_links where user_id = p_uid;
  update public.game_participant_links set linked_by = null where linked_by = p_uid;

  -- c) groups: transfer to the longest-standing other member, else delete
  for v_grp in select id from public.groups where created_by = p_uid loop
    select gm.user_id into v_succ
      from public.group_members gm
     where gm.group_id = v_grp.id and gm.user_id <> p_uid
     order by gm.joined_at asc, gm.user_id asc
     limit 1;
    if v_succ is null then
      delete from public.groups where id = v_grp.id;
      v_deleted_groups := v_deleted_groups + 1;
    else
      update public.groups set created_by = v_succ, updated_at = now() where id = v_grp.id;
      update public.group_members set role = 'owner' where group_id = v_grp.id and user_id = v_succ;
      v_transferred := v_transferred + 1;
    end if;
  end loop;
  delete from public.group_members where user_id = p_uid;

  -- d) the rest
  delete from public.friendships where requester_id = p_uid or addressee_id = p_uid;
  delete from public.user_favorites where user_id = p_uid;
  delete from public.score_history where user_id = p_uid;
  update public.game_requests
     set requester_id = null, requester_email = null, updated_at = now()
   where requester_id = p_uid;
  update public.community_variations
     set author_id = null, author_name = 'Deleted player'
   where author_id = p_uid;
  update public.game_play_events set user_id = null where user_id = p_uid;

  return jsonb_build_object(
    'ok', true,
    'deleted_games', v_deleted_games,
    'anonymized_games', v_anon_games,
    'anonymized_seats', v_seats,
    'transferred_groups', v_transferred,
    'deleted_groups', v_deleted_groups
  );
end;
$$;
revoke all on function public._v29_anonymize_user(uuid) from public, anon, authenticated;

create or replace function public.export_my_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_t text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
  end if;
  v_t := v_uid::text;

  return jsonb_build_object(
    'ok', true,
    'format', 'tallyit-export-v1',
    'exported_at', now(),
    'profile', (
      select jsonb_build_object('id', p.id, 'display_name', p.display_name, 'email', p.email,
                                'friend_code', p.friend_code, 'created_at', p.created_at)
      from public.profiles p where p.id = v_uid),
    'favorites', coalesce((
      select jsonb_agg(f.game_key order by f.sort_order, f.created_at)
      from public.user_favorites f where f.user_id = v_uid), '[]'::jsonb),
    'friendships', coalesce((
      select jsonb_agg(jsonb_build_object(
               'friend_display_name', o.display_name,
               'status', fr.status,
               'direction', case when fr.requester_id = v_uid then 'sent' else 'received' end,
               'created_at', fr.created_at) order by fr.created_at)
      from public.friendships fr
      left join public.profiles o
        on o.id = case when fr.requester_id = v_uid then fr.addressee_id else fr.requester_id end
      where fr.requester_id = v_uid or fr.addressee_id = v_uid), '[]'::jsonb),
    'groups', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', g.id, 'name', g.name, 'role', gm.role, 'is_creator', g.created_by = v_uid,
               'joined_at', gm.joined_at, 'guest_names', g.guest_names,
               'members', (select jsonb_agg(p2.display_name order by m2.joined_at)
                           from public.group_members m2 join public.profiles p2 on p2.id = m2.user_id
                           where m2.group_id = g.id)) order by gm.joined_at)
      from public.group_members gm join public.groups g on g.id = gm.group_id
      where gm.user_id = v_uid), '[]'::jsonb),
    'games', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', g.id, 'game_type', g.game_type, 'version', g.version, 'target', g.target,
               'winner', g.winner, 'started_at', g.started_at, 'ended_at', g.ended_at,
               'created_at', g.created_at, 'edited_at', g.edited_at,
               'is_creator', g.created_by = v_uid, 'payload', g.payload, 'is_posted', g.is_posted, 'posted_at', g.posted_at,
               -- v30: the game's note (text + storage path only; no signed URLs in an export)
               'note', (select jsonb_build_object('note', n.note, 'photo_path', n.photo_path, 'thumb_path', n.thumb_path,
                                                  'updated_at', n.updated_at, 'is_author', n.author_id = v_uid)
                          from public.game_notes n where n.game_id = g.id),
               'participants', (select coalesce(jsonb_agg(jsonb_build_object(
                                  'display_name', gp.display_name, 'score', gp.score,
                                  'is_winner', gp.is_winner, 'seat_order', gp.seat_order,
                                  'is_me', gp.user_id = v_uid) order by gp.seat_order), '[]'::jsonb)
                                from public.game_participants gp where gp.game_id = g.id)
             ) order by g.ended_at desc)
      from public.games g
      where g.created_by = v_uid
         or exists (select 1 from public.game_participants gp where gp.game_id = g.id and gp.user_id = v_uid)
         or exists (select 1 from public.game_participant_links l where l.game_id = g.id and l.user_id = v_uid)),
      '[]'::jsonb),
    'game_requests', coalesce((
      select jsonb_agg(jsonb_build_object('game_name', r.game_name, 'website_url', r.website_url,
                                          'status', r.status, 'created_at', r.created_at) order by r.created_at)
      from public.game_requests r where r.requester_id = v_uid), '[]'::jsonb),
    'community_variations', coalesce((
      select jsonb_agg(jsonb_build_object('game_key', cv.game_key, 'name', cv.name, 'tagline', cv.tagline,
                                          'differences', cv.differences, 'created_at', cv.created_at) order by cv.created_at)
      from public.community_variations cv where cv.author_id = v_uid), '[]'::jsonb),
    'play_events', coalesce((
      select jsonb_agg(jsonb_build_object('game_key', e.game_key, 'variation_key', e.variation_key,
                                          'player_count', e.player_count, 'created_at', e.created_at) order by e.created_at)
      from public.game_play_events e where e.user_id = v_uid), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

drop function if exists public.submit_game_feedback(text, text, int, text, jsonb, uuid);
drop function if exists public.admin_list_feedback(text, text, int, jsonb);
drop function if exists public.admin_update_feedback(uuid, text, text);
drop function if exists public._v38_feedback_item(public.game_feedback);

drop policy if exists "game_feedback_select_own" on public.game_feedback;
drop policy if exists "game_feedback_select_admin" on public.game_feedback;
drop policy if exists "game_feedback_insert_own" on public.game_feedback;
drop trigger if exists trg_v38_feedback_before_write on public.game_feedback;
drop table if exists public.game_feedback;
drop function if exists public._v38_feedback_before_write();

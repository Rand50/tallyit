-- =============================================================================
-- TallyIt v38 - per-game feedback ("Send feedback" on a game -> admin inbox)
-- Target Supabase project: lezfdnqqfejqyxqwlcfg
-- Safe to run more than once. Run AFTER supabase_v31_photo_sweep.sql (main 2c6698e: v30, v30.1 and v31 are live).
-- Needs: is_admin() (v20/v22/v25), profiles.is_test_account (v27), _v29_anonymize_user (v29.1), export_my_data (v30).
-- Brief: Rand, 2026-12-05 1:18 PM ET, through Manager. Contract for UI: docs/briefs/v38-game-feedback.md.
--
-- WHAT THIS ADDS
--   1. public.game_feedback: one row per submission. user_id (nullable, FK auth.users ON DELETE SET NULL),
--      game_key (^[a-z0-9_]{1,40}$, not a fixed list, so a new game never needs a migration), rating 1-5
--      (optional), message 1-500 chars (trimmed), build (<= 80), device (jsonb object <= 2000 chars), game_id
--      (optional, FK games ON DELETE SET NULL), status new/read/done, admin_note (<= 1000), created_at, updated_at.
--      Indexes: (created_at desc, id desc), (game_key, status, created_at desc, id desc), (status, created_at desc, id desc),
--      (user_id, created_at desc) for the rate limit, and (game_id) for the FK.
--   2. RLS + grants. Authenticated: INSERT own rows only (column-level grant, so status and admin_note cannot be
--      set), SELECT own rows. Admin (public.is_admin(), the check every admin RPC uses): SELECT all.
--      Nobody has UPDATE or DELETE on the table; admin changes go through admin_update_feedback. anon: nothing.
--   3. A BEFORE INSERT OR UPDATE trigger (security definer): trims the message; enforces the rate limit (10 per user
--      per rolling 24 h) and the game_id rule even for a direct table insert; on UPDATE bumps updated_at and, when the
--      row is anonymized (user_id goes from a value to null) clears device and game_id. This also covers the
--      auth.users ON DELETE SET NULL path (dashboard deletion), whatever order Postgres fires the cascades in.
--   4. RPCs (SECURITY DEFINER, search_path=public, revoke from public/anon, grant to authenticated, jsonb):
--        submit_game_feedback(p_game_key, p_message, p_rating, p_build, p_device, p_game_id)
--        admin_list_feedback(p_game_key, p_status, p_limit, p_cursor)
--        admin_update_feedback(p_id, p_status, p_admin_note)
--   5. Account deletion: _v29_anonymize_user (v29.1 body, byte-for-byte except ONE added step) ANONYMIZES feedback:
--      user_id = null, device = null, game_id = null; game_key, rating, message, build, status, admin_note stay.
--      The return shape of _v29_anonymize_user is unchanged.
--   6. export_my_data (v30 body, byte-for-byte except ONE added key at the end): 'feedback' = the caller's own rows
--      (id, game_key, rating, message, build, device, game_id, created_at, status). admin_note is the operator's
--      internal triage note and is not exported. All existing keys and their shapes are unchanged.
--
-- DECISIONS BAKED IN (also in docs/DECISIONS.md)
--   * Deleting an account ANONYMIZES feedback instead of deleting it. privacy-policy.md ("Keeping and deleting your
--     data") lists what deletion removes; game requests, community variations and play counts are kept unlinked,
--     and feedback is the same kind of product input. After unlinking nothing ties the row to a person (no user_id,
--     no device, no game link). The free-text message is the only thing a user could put an identity into, so the
--     privacy policy should say so (suggested wording in the brief). If Rand prefers hard delete, swap step "v38" in
--     _v29_anonymize_user for `delete from public.game_feedback where user_id = p_uid;` (one line).
--   * game_id is IGNORED, not an error, when the caller neither recorded nor has a live seat in that game (or the
--     game does not exist): the feedback is saved with game_id null and the RPC reports game_linked:false.
--     Feedback is never lost because a local game was not synced yet.
--   * build/device are telemetry: build is trimmed and cut to 80 chars; a device value that is not a JSON object or is
--     over 2000 characters is dropped (stored null). Neither can make a submission fail.
--
-- DRY-RUN PLAN (Release & QA; Backend never applies). See docs/briefs/v38-game-feedback.md for the long form.
--   1. Before counts: select count(*) from information_schema.tables where table_name='game_feedback' (0);
--      select md5(pg_get_functiondef('public._v29_anonymize_user(uuid)'::regprocedure)),
--             md5(pg_get_functiondef('public.export_my_data()'::regprocedure));
--   2. BEGIN; \i this file; checks (table, 3 policies, trigger, 5 functions changed/added, grants, call
--      is_admin-gated RPCs as a non-admin -> forbidden); ROLLBACK; confirm the table is gone.
--   3. Through PostgREST (authenticator role, safeupdate loaded) with a throwaway user, rolled back or on throwaway
--      data: submit_game_feedback, admin_list_feedback (as admin), admin_update_feedback, export_my_data.
--      Exercise delete-account only on a throwaway account.
--   4. Apply (COMMIT), apply again (no errors, no changes).
--
-- ROLLBACK: supabase_v38_game_feedback_rollback.sql. It restores the v29.1 _v29_anonymize_user and the v30
--   export_my_data exactly, drops the three RPCs, the trigger functions, the policies and the table. DATA LOSS:
--   every feedback row is deleted. Take `select * from public.game_feedback` first if any rows matter.
--   It is not needed to roll back the UI: the UI shows feedback only when the RPC exists (see brief).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Table
-- -----------------------------------------------------------------------------
create table if not exists public.game_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  game_key text not null
    constraint game_feedback_game_key_chk check (game_key ~ '^[a-z0-9_]{1,40}$'),
  rating smallint
    constraint game_feedback_rating_chk check (rating between 1 and 5),
  message text not null
    constraint game_feedback_message_chk check (char_length(message) between 1 and 500),
  build text
    constraint game_feedback_build_chk check (char_length(build) <= 80),
  device jsonb
    constraint game_feedback_device_chk check (jsonb_typeof(device) = 'object' and char_length(device::text) <= 2000),
  game_id uuid references public.games(id) on delete set null,
  status text not null default 'new'
    constraint game_feedback_status_chk check (status in ('new', 'read', 'done')),
  admin_note text
    constraint game_feedback_admin_note_chk check (char_length(admin_note) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_game_feedback_created
  on public.game_feedback (created_at desc, id desc);
create index if not exists idx_game_feedback_game_status
  on public.game_feedback (game_key, status, created_at desc, id desc);
create index if not exists idx_game_feedback_status
  on public.game_feedback (status, created_at desc, id desc);
create index if not exists idx_game_feedback_user_created
  on public.game_feedback (user_id, created_at desc) where user_id is not null;
create index if not exists idx_game_feedback_game_id
  on public.game_feedback (game_id) where game_id is not null;

-- -----------------------------------------------------------------------------
-- 2. Trigger: normalize, rate limit, game_id rule, anonymize-on-unlink, updated_at
-- -----------------------------------------------------------------------------
create or replace function public._v38_feedback_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n int;
begin
  if tg_op = 'INSERT' then
    new.message := regexp_replace(new.message, '^\s+|\s+$', '', 'g');
    new.status := 'new';                       -- inserts always start as new (admin changes it via the RPC)
    new.updated_at := now();
    if new.user_id is not null then
      -- one writer per user at a time, so the count below cannot be raced past the limit
      perform pg_advisory_xact_lock(hashtextextended('v38fb' || new.user_id::text, 0));
      select count(*) into v_n from public.game_feedback f
       where f.user_id = new.user_id and f.created_at > now() - interval '24 hours';
      if v_n >= 10 then
        raise exception 'rate_limited' using errcode = 'P0001';
      end if;
      if new.game_id is not null and not (
           exists (select 1 from public.games g where g.id = new.game_id and g.created_by = new.user_id)
        or exists (select 1 from public.game_participants gp
                    where gp.game_id = new.game_id and gp.user_id = new.user_id and gp.deleted_at is null)) then
        new.game_id := null;                   -- not your game (or gone): keep the feedback, drop the link
      end if;
    else
      new.game_id := null;
    end if;
  else
    new.updated_at := now();
    if old.user_id is not null and new.user_id is null then
      new.device := null;                      -- anonymized (account deleted): no device, no game link
      new.game_id := null;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public._v38_feedback_before_write() from public, anon, authenticated;

drop trigger if exists trg_v38_feedback_before_write on public.game_feedback;
create trigger trg_v38_feedback_before_write
  before insert or update on public.game_feedback
  for each row execute function public._v38_feedback_before_write();

-- -----------------------------------------------------------------------------
-- 3. RLS and grants
-- -----------------------------------------------------------------------------
alter table public.game_feedback enable row level security;

revoke all on public.game_feedback from public, anon, authenticated;
grant select on public.game_feedback to authenticated;
grant insert (user_id, game_key, rating, message, build, device, game_id) on public.game_feedback to authenticated;

drop policy if exists "game_feedback_select_own" on public.game_feedback;
create policy "game_feedback_select_own" on public.game_feedback
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "game_feedback_select_admin" on public.game_feedback;
create policy "game_feedback_select_admin" on public.game_feedback
  for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "game_feedback_insert_own" on public.game_feedback;
create policy "game_feedback_insert_own" on public.game_feedback
  for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'new' and admin_note is null);

-- No UPDATE or DELETE policy and no UPDATE/DELETE grant: the table is append-only for clients.
-- Admin edits go through admin_update_feedback (security definer).

-- -----------------------------------------------------------------------------
-- 4. RPCs
-- -----------------------------------------------------------------------------
create or replace function public.submit_game_feedback(
  p_game_key text,
  p_message text,
  p_rating int default null,
  p_build text default null,
  p_device jsonb default null,
  p_game_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_key text := lower(btrim(coalesce(p_game_key, '')));
  v_msg text := regexp_replace(coalesce(p_message, ''), '^\s+|\s+$', '', 'g');
  v_build text := left(nullif(btrim(coalesce(p_build, '')), ''), 80);
  v_device jsonb := p_device;
  v_game uuid := null;
  v_n int;
  v_oldest timestamptz;
  v_row public.game_feedback%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
  end if;
  if v_key !~ '^[a-z0-9_]{1,40}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_game_key', 'message', 'Unknown game.');
  end if;
  if p_rating is not null and p_rating not between 1 and 5 then
    return jsonb_build_object('ok', false, 'error', 'invalid_rating', 'message', 'Rating must be 1 to 5.');
  end if;
  if char_length(v_msg) = 0 then
    return jsonb_build_object('ok', false, 'error', 'message_required', 'message', 'Write a message first.');
  end if;
  if char_length(v_msg) > 500 then
    return jsonb_build_object('ok', false, 'error', 'message_too_long', 'message', 'Keep it to 500 characters.');
  end if;
  if v_device is not null and (jsonb_typeof(v_device) <> 'object' or char_length(v_device::text) > 2000) then
    v_device := null;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('v38fb' || v_uid::text, 0));
  select count(*) into v_n from public.game_feedback f
   where f.user_id = v_uid and f.created_at > now() - interval '24 hours';
  if v_n >= 10 then
    select f.created_at into v_oldest from public.game_feedback f
     where f.user_id = v_uid and f.created_at > now() - interval '24 hours'
     order by f.created_at desc offset 9 limit 1;
    return jsonb_build_object('ok', false, 'error', 'rate_limited',
      'message', 'You have sent a lot of feedback today. Try again later.',
      'retry_after_seconds', greatest(1, ceil(extract(epoch from (v_oldest + interval '24 hours' - now())))::int));
  end if;

  if p_game_id is not null and (
       exists (select 1 from public.games g where g.id = p_game_id and g.created_by = v_uid)
    or exists (select 1 from public.game_participants gp
                where gp.game_id = p_game_id and gp.user_id = v_uid and gp.deleted_at is null)) then
    v_game := p_game_id;
  end if;

  insert into public.game_feedback (user_id, game_key, rating, message, build, device, game_id)
  values (v_uid, v_key, p_rating::smallint, v_msg, v_build, v_device, v_game)
  returning * into v_row;

  return jsonb_build_object('ok', true, 'id', v_row.id, 'created_at', v_row.created_at,
                            'game_linked', v_row.game_id is not null);
end;
$$;
revoke all on function public.submit_game_feedback(text, text, int, text, jsonb, uuid) from public, anon;
grant execute on function public.submit_game_feedback(text, text, int, text, jsonb, uuid) to authenticated;

create or replace function public._v38_feedback_item(r public.game_feedback)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', r.id, 'game_key', r.game_key, 'rating', r.rating, 'message', r.message,
    'build', r.build, 'device', r.device, 'game_id', r.game_id,
    'status', r.status, 'admin_note', r.admin_note,
    'created_at', r.created_at, 'updated_at', r.updated_at,
    'user_id', r.user_id,
    'display_name', (select p.display_name from public.profiles p where p.id = r.user_id),
    'is_test_account', coalesce((select p.is_test_account from public.profiles p where p.id = r.user_id), false))
$$;
revoke all on function public._v38_feedback_item(public.game_feedback) from public, anon, authenticated;

create or replace function public.admin_list_feedback(
  p_game_key text default null,
  p_status text default null,
  p_limit int default 50,
  p_cursor jsonb default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_key text := nullif(lower(btrim(coalesce(p_game_key, ''))), '');
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_cat timestamptz;
  v_cid uuid;
  v_ids uuid[];
  v_ats timestamptz[];
  v_items jsonb;
  v_more boolean;
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden', 'message', 'Admin only.');
  end if;
  if v_status = 'all' then v_status := null; end if;
  if v_status is not null and v_status not in ('new', 'read', 'done') then
    return jsonb_build_object('ok', false, 'error', 'invalid_status', 'message', 'Status must be new, read or done.');
  end if;
  if p_cursor is not null and jsonb_typeof(p_cursor) <> 'null' then
    begin
      v_cat := (p_cursor->>'created_at')::timestamptz;
      v_cid := (p_cursor->>'id')::uuid;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'invalid_cursor', 'message', 'Bad cursor.');
    end;
    if v_cat is null or v_cid is null then
      return jsonb_build_object('ok', false, 'error', 'invalid_cursor', 'message', 'Cursor needs created_at and id.');
    end if;
  end if;

  select array_agg(x.id order by x.created_at desc, x.id desc),
         array_agg(x.created_at order by x.created_at desc, x.id desc)
    into v_ids, v_ats
    from (select f.id, f.created_at from public.game_feedback f
           where (v_key is null or f.game_key = v_key)
             and (v_status is null or f.status = v_status)
             and (v_cat is null or (f.created_at, f.id) < (v_cat, v_cid))
           order by f.created_at desc, f.id desc
           limit v_limit + 1) x;
  v_more := coalesce(cardinality(v_ids), 0) > v_limit;
  select coalesce(jsonb_agg(public._v38_feedback_item(f) order by f.created_at desc, f.id desc), '[]'::jsonb)
    into v_items
    from public.game_feedback f
   where f.id = any (coalesce(v_ids[1:v_limit], '{}'::uuid[]));

  return jsonb_build_object(
    'ok', true,
    'items', v_items,
    'next_cursor', case when v_more then jsonb_build_object('created_at', v_ats[v_limit], 'id', v_ids[v_limit]) else null end,
    'counts', (select jsonb_build_object(
                 'total', count(*),
                 'new', count(*) filter (where f.status = 'new'),
                 'read', count(*) filter (where f.status = 'read'),
                 'done', count(*) filter (where f.status = 'done'))
               from public.game_feedback f where v_key is null or f.game_key = v_key),
    'by_game', coalesce((select jsonb_agg(jsonb_build_object(
                 'game_key', s.game_key, 'total', s.total, 'new', s.n_new, 'avg_rating', s.avg_rating)
                 order by s.n_new desc, s.total desc, s.game_key)
               from (select f.game_key, count(*) as total,
                            count(*) filter (where f.status = 'new') as n_new,
                            round(avg(f.rating), 2) as avg_rating
                       from public.game_feedback f group by f.game_key) s), '[]'::jsonb));
end;
$$;
revoke all on function public.admin_list_feedback(text, text, int, jsonb) from public, anon;
grant execute on function public.admin_list_feedback(text, text, int, jsonb) to authenticated;

create or replace function public.admin_update_feedback(
  p_id uuid,
  p_status text default null,
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_note text := regexp_replace(coalesce(p_admin_note, ''), '^\s+|\s+$', '', 'g');
  v_row public.game_feedback%rowtype;
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden', 'message', 'Admin only.');
  end if;
  if p_id is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_input', 'message', 'Feedback id is required.');
  end if;
  if v_status is null and p_admin_note is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_input', 'message', 'Nothing to update.');
  end if;
  if v_status is not null and v_status not in ('new', 'read', 'done') then
    return jsonb_build_object('ok', false, 'error', 'invalid_status', 'message', 'Status must be new, read or done.');
  end if;
  if char_length(v_note) > 1000 then
    return jsonb_build_object('ok', false, 'error', 'note_too_long', 'message', 'Keep the note to 1000 characters.');
  end if;

  -- p_admin_note: null = leave as is; '' (or spaces) = clear the note
  update public.game_feedback f
     set status = coalesce(v_status, f.status),
         admin_note = case when p_admin_note is null then f.admin_note else nullif(v_note, '') end
   where f.id = p_id
   returning * into v_row;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found', 'message', 'Feedback not found.');
  end if;
  return jsonb_build_object('ok', true, 'item', public._v38_feedback_item(v_row));
end;
$$;
revoke all on function public.admin_update_feedback(uuid, text, text) from public, anon;
grant execute on function public.admin_update_feedback(uuid, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Account deletion: _v29_anonymize_user = the v29.1 body (supabase_v29_1_safeupdate_fix.sql lines 37-181)
--    plus ONE step (marked "v38") that anonymizes feedback. Nothing else differs; return shape unchanged.
--    Re-apply this file (or v38 anything) after any re-apply of v29/v29.1, as with v30.
-- -----------------------------------------------------------------------------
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

  -- v38: feedback is product input, kept without the person: unlink (the trigger also clears device and game_id)
  update public.game_feedback
     set user_id = null, device = null, game_id = null
   where user_id = p_uid;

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

-- -----------------------------------------------------------------------------
-- 6. export_my_data = the v30 body (supabase_v30_game_notes.sql lines 671-754) plus ONE added key 'feedback'
--    at the end. All existing keys and shapes are unchanged.
-- -----------------------------------------------------------------------------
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
      from public.game_play_events e where e.user_id = v_uid), '[]'::jsonb),
    -- v38: the caller's own feedback (admin_note is the operator's internal note and is not exported)
    'feedback', coalesce((
      select jsonb_agg(jsonb_build_object('id', fb.id, 'game_key', fb.game_key, 'rating', fb.rating,
                                          'message', fb.message, 'build', fb.build, 'device', fb.device,
                                          'game_id', fb.game_id, 'status', fb.status,
                                          'created_at', fb.created_at) order by fb.created_at, fb.id)
      from public.game_feedback fb where fb.user_id = v_uid), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

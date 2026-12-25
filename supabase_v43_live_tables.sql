-- =============================================================================
-- TallyIt v43 - Live Table Scoreboard (Option A)
-- Target Supabase project: lezfdnqqfejqyxqwlcfg
-- Safe to run more than once. Run AFTER supabase_v42_per_player_sharing.sql
-- and supabase_v39_auth_lockdown.sql.
--
-- WHAT THIS ADDS
--   public.live_tables: one short-lived scoreboard room per host session.
--     code is 6 characters from ABCDEFGHJKLMNPQRSTUVWXYZ23456789 (no lookalikes).
--     snapshot is a sanitized scoreboard only (game title/type, round label,
--     ranked players with display name, score, place, winner flag, status,
--     updatedAt). Never user IDs, emails, notes, photos, or undo history.
--   RLS is on. There are ZERO SELECT/INSERT/UPDATE/DELETE policies for anon
--     or authenticated. All access goes through SECURITY DEFINER RPCs:
--       live_table_create(p_session_id, p_game_type, p_snapshot)  authenticated
--       live_table_publish(p_room_id, p_snapshot, p_status)       authenticated host
--       live_table_end(p_room_id, p_final_snapshot)               authenticated host
--       live_table_join(p_code)                                  anon + authenticated
--
-- DRY-RUN PLAN (Release & QA only; do not apply to production from this PR):
--   1. Confirm v42 is live.
--   2. BEGIN; \i supabase_v43_live_tables.sql; check RLS on, 0 policies,
--      anon EXECUTE only on live_table_join; ROLLBACK.
--   3. Apply, then apply again (idempotent).
--
-- ROLLBACK: supabase_v43_live_tables_rollback.sql
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Table
-- -----------------------------------------------------------------------------
create table if not exists public.live_tables (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  host_user_id uuid not null references auth.users(id) on delete cascade,
  session_id text not null,
  game_type text not null,
  snapshot jsonb not null,
  status text not null default 'open' check (status in ('open', 'ended')),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '12 hours')
);

alter table public.live_tables add column if not exists id uuid default gen_random_uuid();
alter table public.live_tables add column if not exists code text;
alter table public.live_tables add column if not exists host_user_id uuid;
alter table public.live_tables add column if not exists session_id text;
alter table public.live_tables add column if not exists game_type text;
alter table public.live_tables add column if not exists snapshot jsonb;
alter table public.live_tables add column if not exists status text default 'open';
alter table public.live_tables add column if not exists version integer default 1;
alter table public.live_tables add column if not exists created_at timestamptz default now();
alter table public.live_tables add column if not exists updated_at timestamptz default now();
alter table public.live_tables add column if not exists expires_at timestamptz default (now() + interval '12 hours');

create unique index if not exists live_tables_code_uidx on public.live_tables (code);
create index if not exists live_tables_host_session_idx on public.live_tables (host_user_id, session_id);
create index if not exists live_tables_expires_idx on public.live_tables (expires_at);

comment on table public.live_tables is
  'v43: short-lived live scoreboard rooms. Direct table access is closed; clients use live_table_* RPCs.';

alter table public.live_tables enable row level security;

-- Drop any leftover policies so the table stays RPC-only.
do $drop_pol$
declare r record;
begin
  for r in
    select policyname from pg_policies
     where schemaname = 'public' and tablename = 'live_tables'
  loop
    execute format('drop policy if exists %I on public.live_tables', r.policyname);
  end loop;
end
$drop_pol$;

revoke all on table public.live_tables from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Helpers (no client EXECUTE)
-- -----------------------------------------------------------------------------
create or replace function public._live_table_alphabet()
returns text
language sql
immutable
set search_path = public
as $$
  select 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'::text
$$;

create or replace function public._live_table_normalize_code(p_code text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v text := upper(trim(coalesce(p_code, '')));
begin
  v := regexp_replace(v, '[^A-Z0-9]', '', 'g');
  return v;
end
$$;

create or replace function public._live_table_code_ok(p_code text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_code is not null
     and length(p_code) = 6
     and p_code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'
$$;

create or replace function public._live_table_new_code()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  alphabet text := public._live_table_alphabet();
  bytes bytea;
  code text;
  i int;
  n int := 0;
begin
  loop
    n := n + 1;
    if n > 64 then
      raise exception 'live_table_code_exhausted' using errcode = 'P0001';
    end if;
    bytes := gen_random_bytes(6);
    code := '';
    for i in 0..5 loop
      code := code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.live_tables t where t.code = code);
  end loop;
  return code;
end
$$;

create or replace function public._live_table_sanitize_snapshot(p_snapshot jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  src jsonb := coalesce(p_snapshot, '{}'::jsonb);
  players jsonb := '[]'::jsonb;
  p jsonb;
  name text;
  score numeric;
  place int;
  winner boolean;
  title text;
  gtype text;
  round_label text;
  st text;
  updated text;
begin
  if jsonb_typeof(src) <> 'object' then
    src := '{}'::jsonb;
  end if;
  title := left(trim(coalesce(src->>'gameTitle', src->>'game_title', src->>'gameName', '')), 80);
  gtype := left(trim(coalesce(src->>'gameType', src->>'game_type', src->>'type', '')), 40);
  round_label := left(trim(coalesce(src->>'roundLabel', src->>'round_label', '')), 80);
  st := lower(trim(coalesce(src->>'status', 'open')));
  if st not in ('open', 'ended', 'live', 'final') then
    st := 'open';
  end if;
  updated := left(trim(coalesce(src->>'updatedAt', src->>'updated_at', '')), 40);
  if jsonb_typeof(src->'players') = 'array' then
    for p in select value from jsonb_array_elements(src->'players')
    loop
      if jsonb_typeof(p) <> 'object' then
        continue;
      end if;
      name := left(trim(coalesce(p->>'name', p->>'displayName', p->>'display_name', '')), 80);
      if name = '' then
        continue;
      end if;
      begin
        score := coalesce((p->>'score')::numeric, 0);
      exception when others then
        score := 0;
      end;
      begin
        place := coalesce((p->>'place')::int, 0);
      exception when others then
        place := 0;
      end;
      winner := coalesce((p->>'isWinner')::boolean, (p->>'winner')::boolean, false);
      players := players || jsonb_build_array(jsonb_build_object(
        'name', name,
        'score', score,
        'place', place,
        'isWinner', winner
      ));
    end loop;
  end if;
  return jsonb_build_object(
    'gameTitle', title,
    'gameType', gtype,
    'roundLabel', round_label,
    'status', st,
    'updatedAt', updated,
    'players', players
  );
end
$$;

create or replace function public._live_table_cleanup_expired()
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  delete from public.live_tables where expires_at < now();
end
$$;

create or replace function public._live_table_not_found()
returns void
language plpgsql
immutable
set search_path = public
as $$
begin
  raise exception 'not_found' using errcode = 'P0002';
end
$$;

revoke all on function public._live_table_alphabet() from public, anon, authenticated;
revoke all on function public._live_table_normalize_code(text) from public, anon, authenticated;
revoke all on function public._live_table_code_ok(text) from public, anon, authenticated;
revoke all on function public._live_table_new_code() from public, anon, authenticated;
revoke all on function public._live_table_sanitize_snapshot(jsonb) from public, anon, authenticated;
revoke all on function public._live_table_cleanup_expired() from public, anon, authenticated;
revoke all on function public._live_table_not_found() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. live_table_create
-- -----------------------------------------------------------------------------
create or replace function public.live_table_create(
  p_session_id text,
  p_game_type text,
  p_snapshot jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  sid text := trim(coalesce(p_session_id, ''));
  gtype text := trim(coalesce(p_game_type, ''));
  snap jsonb;
  rec public.live_tables%rowtype;
begin
  if uid is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  if sid = '' or length(sid) > 120 then
    raise exception 'invalid_session' using errcode = '22023';
  end if;
  if gtype = '' or length(gtype) > 40 then
    raise exception 'invalid_game_type' using errcode = '22023';
  end if;
  perform public._live_table_cleanup_expired();
  snap := public._live_table_sanitize_snapshot(p_snapshot);

  select * into rec
    from public.live_tables
   where host_user_id = uid
     and session_id = sid
     and status = 'open'
     and expires_at > now()
   order by created_at desc
   limit 1;

  if found then
    update public.live_tables
       set snapshot = snap,
           game_type = gtype,
           updated_at = now(),
           version = version + 1,
           expires_at = least(created_at + interval '24 hours', now() + interval '12 hours')
     where id = rec.id
     returning * into rec;
  else
    insert into public.live_tables (code, host_user_id, session_id, game_type, snapshot)
    values (public._live_table_new_code(), uid, sid, gtype, snap)
    returning * into rec;
  end if;

  return jsonb_build_object(
    'room_id', rec.id,
    'code', rec.code,
    'status', rec.status,
    'version', rec.version,
    'expires_at', rec.expires_at
  );
end
$$;

-- -----------------------------------------------------------------------------
-- 4. live_table_publish
-- -----------------------------------------------------------------------------
create or replace function public.live_table_publish(
  p_room_id uuid,
  p_snapshot jsonb,
  p_status text default 'open'
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  rec public.live_tables%rowtype;
  st text := lower(trim(coalesce(p_status, 'open')));
  snap jsonb;
  next_exp timestamptz;
begin
  if uid is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  if p_room_id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if st not in ('open', 'ended') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  perform public._live_table_cleanup_expired();
  snap := public._live_table_sanitize_snapshot(p_snapshot);

  select * into rec from public.live_tables where id = p_room_id;
  if not found or rec.host_user_id <> uid or rec.expires_at <= now() then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  if st = 'ended' then
    next_exp := least(rec.created_at + interval '24 hours', now() + interval '30 minutes');
  else
    next_exp := least(rec.created_at + interval '24 hours', now() + interval '12 hours');
  end if;

  update public.live_tables
     set snapshot = snap,
         status = st,
         version = version + 1,
         updated_at = now(),
         expires_at = next_exp
   where id = rec.id
     and host_user_id = uid
   returning * into rec;

  return jsonb_build_object(
    'room_id', rec.id,
    'code', rec.code,
    'status', rec.status,
    'version', rec.version,
    'expires_at', rec.expires_at
  );
end
$$;

-- -----------------------------------------------------------------------------
-- 5. live_table_end
-- -----------------------------------------------------------------------------
create or replace function public.live_table_end(
  p_room_id uuid,
  p_final_snapshot jsonb default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  rec public.live_tables%rowtype;
  snap jsonb;
begin
  if uid is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  if p_room_id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform public._live_table_cleanup_expired();

  select * into rec from public.live_tables where id = p_room_id;
  if not found or rec.host_user_id <> uid then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  if p_final_snapshot is null then
    snap := rec.snapshot;
  else
    snap := public._live_table_sanitize_snapshot(p_final_snapshot);
  end if;
  snap := snap || jsonb_build_object('status', 'ended');

  update public.live_tables
     set snapshot = snap,
         status = 'ended',
         version = version + 1,
         updated_at = now(),
         expires_at = least(created_at + interval '24 hours', now() + interval '30 minutes')
   where id = rec.id
     and host_user_id = uid
   returning * into rec;

  return jsonb_build_object(
    'room_id', rec.id,
    'code', rec.code,
    'status', rec.status,
    'version', rec.version,
    'expires_at', rec.expires_at
  );
end
$$;

-- -----------------------------------------------------------------------------
-- 6. live_table_join (anon + authenticated). Uniform not-found. No enumeration.
-- -----------------------------------------------------------------------------
create or replace function public.live_table_join(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  code text := public._live_table_normalize_code(p_code);
  rec public.live_tables%rowtype;
begin
  perform public._live_table_cleanup_expired();
  if not public._live_table_code_ok(code) then
    perform public._live_table_not_found();
  end if;
  select * into rec
    from public.live_tables
   where live_tables.code = code
     and expires_at > now();
  if not found then
    perform public._live_table_not_found();
  end if;
  return jsonb_build_object(
    'room_id', rec.id,
    'code', rec.code,
    'game_type', rec.game_type,
    'snapshot', rec.snapshot,
    'status', rec.status,
    'version', rec.version,
    'updated_at', rec.updated_at
  );
end
$$;

revoke all on function public.live_table_create(text, text, jsonb) from public, anon;
revoke all on function public.live_table_publish(uuid, jsonb, text) from public, anon;
revoke all on function public.live_table_end(uuid, jsonb) from public, anon;
revoke all on function public.live_table_join(text) from public;

grant execute on function public.live_table_create(text, text, jsonb) to authenticated;
grant execute on function public.live_table_publish(uuid, jsonb, text) to authenticated;
grant execute on function public.live_table_end(uuid, jsonb) to authenticated;
grant execute on function public.live_table_join(text) to authenticated, anon;

-- =============================================================================
-- TallyIt v44 - Live Table SQL fix
-- Target Supabase project: lezfdnqqfejqyxqwlcfg
-- Safe to run more than once. Run AFTER supabase_v43_live_tables.sql.
--
-- WHAT THIS FIXES
--   1. public._live_table_new_code() called pgcrypto without a schema.
--      Live Supabase installs pgcrypto in schema extensions, not public, and
--      this helper sets search_path = public, so room creation failed.
--      The helper now calls extensions.gen_random_bytes(6).
--   2. plpgsql.variable_conflict = error: local variable `code` collided with
--      live_tables.code in `_live_table_new_code` (`where t.code = code`) and
--      in `live_table_join` (`where live_tables.code = code`). Both locals
--      are renamed to `v_code`.
--
-- Unchanged: SECURITY DEFINER on client RPCs, set search_path = public,
-- exact function signatures, and authenticated/anon EXECUTE grants.
--
-- DRY-RUN PLAN (Release & QA only; do not apply to production from this PR):
--   1. Confirm v43 is live.
--   2. BEGIN; \i supabase_v44_live_tables_fix.sql; create a room as a signed-in
--      host and join by code as anon; ROLLBACK.
--   3. Apply, then apply again (idempotent).
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. _live_table_new_code: schema-qualified pgcrypto + v_code
-- -----------------------------------------------------------------------------
create or replace function public._live_table_new_code()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  alphabet text := public._live_table_alphabet();
  bytes bytea;
  v_code text;
  i int;
  n int := 0;
begin
  loop
    n := n + 1;
    if n > 64 then
      raise exception 'live_table_code_exhausted' using errcode = 'P0001';
    end if;
    bytes := extensions.gen_random_bytes(6);
    v_code := '';
    for i in 0..5 loop
      v_code := v_code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.live_tables t where t.code = v_code);
  end loop;
  return v_code;
end
$$;

revoke all on function public._live_table_new_code() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. live_table_join: v_code so the lookup does not collide with live_tables.code
-- -----------------------------------------------------------------------------
create or replace function public.live_table_join(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_code text := public._live_table_normalize_code(p_code);
  rec public.live_tables%rowtype;
begin
  perform public._live_table_cleanup_expired();
  if not public._live_table_code_ok(v_code) then
    perform public._live_table_not_found();
  end if;
  select * into rec
    from public.live_tables
   where live_tables.code = v_code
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

revoke all on function public.live_table_join(text) from public;
grant execute on function public.live_table_join(text) to authenticated, anon;

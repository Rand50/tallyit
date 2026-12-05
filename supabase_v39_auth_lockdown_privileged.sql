-- TallyIt v39, OPTIONAL privileged follow-up (separate go from Rand). Run only after supabase_v39_auth_lockdown.sql.
-- MUST run as supabase_admin (or a superuser). On hosted Supabase the dashboard/CLI role `postgres` is not a member of
-- supabase_admin, so "ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin" and revoking supabase_admin's pg_net grants
-- fail or do nothing as postgres; this file refuses to start unless current_user is a member of supabase_admin. If
-- that role is not available to us, skip this file: the main migration does not depend on it.
--
-- A. Default privileges. From the live capture, the ONLY public-schema default that gives anon anything on new
--    functions is supabase_admin's (anon=X on functions, anon=arwdDxtm on tables, anon=rwU on sequences). postgres's
--    public defaults are left alone as briefed (functions: postgres only; sequences: postgres only). Known limits:
--      - Applies only to objects supabase_admin creates later (our migrations run as postgres, so it is defence in depth).
--      - It cannot remove PostgreSQL's built-in EXECUTE-to-PUBLIC default for new functions (that default is global,
--        not per schema); every new function still needs "revoke execute ... from public, anon" in its migration.
--      - Not changed here: postgres's TABLE default in public still gives anon TRUNCATE/REFERENCES/TRIGGER/MAINTAIN on
--        new tables (live: anon=Dxtm/postgres). New-table migrations must revoke anon explicitly (v38 already does).
-- B. pg_net. Live: anon and authenticated can EXECUTE net.http_get / http_post (and the other net.* functions).
--    Nothing needs that: no client code, policy or function running as anon/authenticated calls net.* (repo search:
--    the only caller is the v31 nightly cron command, which pg_cron runs as postgres), and PostgREST does not expose
--    schema net (db_schema = public, graphql_public). So anon and authenticated lose EXECUTE on the three request
--    functions. Supabase grants these explicitly (extensions.grant_pg_net_access, grantor supabase_admin); if live
--    turns out to reach them only through PUBLIC, the revoke is a no-op and the final NOTICE says so. The other net.*
--    internals are left as they are (PUBLIC; not reachable over REST).
-- ROLLBACK: supabase_v39_auth_lockdown_privileged_rollback.sql (same role). Safe to run more than once.

do $v39p$
begin
  if not pg_has_role(current_user, 'supabase_admin', 'MEMBER') then
    raise exception 'v39 privileged: run as supabase_admin (current_user % is not a member); skip this optional file otherwise', current_user
      using errcode = '42501';
  end if;
end
$v39p$;

-- A. supabase_admin's public-schema defaults: anon gets nothing on future objects
alter default privileges for role supabase_admin in schema public revoke all on functions from anon;
alter default privileges for role supabase_admin in schema public revoke all on tables from anon;
alter default privileges for role supabase_admin in schema public revoke all on sequences from anon;

-- B. pg_net request functions: not for client roles
do $v39p$
declare f text;
begin
  foreach f in array array['net.http_get(text,jsonb,jsonb,integer)', 'net.http_post(text,jsonb,jsonb,jsonb,integer)',
                           'net.http_delete(text,jsonb,jsonb,integer,jsonb)'] loop
    if to_regprocedure(f) is not null then
      execute format('revoke execute on function %s from anon, authenticated', f);
    end if;
  end loop;
end
$v39p$;

-- checks
do $v39p$
declare v text;
begin
  select string_agg(defaclobjtype::text, ',') into v from pg_default_acl d, aclexplode(d.defaclacl) a
  where d.defaclrole = 'supabase_admin'::regrole and d.defaclnamespace = 'public'::regnamespace and a.grantee = 'anon'::regrole;
  if v is not null then raise exception 'v39 privileged: supabase_admin defaults still grant anon: %', v using errcode = 'P0001'; end if;
  select string_agg(p.oid::regprocedure::text, ', ') into v from pg_proc p
  where p.pronamespace = to_regnamespace('net') and p.proname in ('http_get', 'http_post', 'http_delete')
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));
  if v is not null then
    raise notice 'v39 privileged: still executable by anon/authenticated (through PUBLIC or another grantor): %', v;
  end if;
end
$v39p$;

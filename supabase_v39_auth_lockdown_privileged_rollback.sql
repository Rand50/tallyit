-- ROLLBACK for supabase_v39_auth_lockdown_privileged.sql. Run as supabase_admin (same role as the forward file).
-- Restores the live state captured Dec 5 2026 ~2:16 PM ET: supabase_admin's public-schema defaults grant anon
-- EXECUTE on functions, ALL (arwdDxtm) on tables and ALL (rwU) on sequences; anon and authenticated can EXECUTE the
-- pg_net request functions again (explicit grant by supabase_admin, as extensions.grant_pg_net_access does).
do $v39pr$
begin
  if not pg_has_role(current_user, 'supabase_admin', 'MEMBER') then
    raise exception 'v39 privileged rollback: run as supabase_admin (current_user % is not a member)', current_user using errcode = '42501';
  end if;
end
$v39pr$;
alter default privileges for role supabase_admin in schema public grant execute on functions to anon;
alter default privileges for role supabase_admin in schema public grant all on tables to anon;
alter default privileges for role supabase_admin in schema public grant all on sequences to anon;
do $v39pr$
declare f text;
begin
  foreach f in array array['net.http_get(text,jsonb,jsonb,integer)', 'net.http_post(text,jsonb,jsonb,jsonb,integer)',
                           'net.http_delete(text,jsonb,jsonb,integer,jsonb)'] loop
    if to_regprocedure(f) is not null then
      execute format('grant execute on function %s to anon, authenticated', f);
    end if;
  end loop;
end
$v39pr$;

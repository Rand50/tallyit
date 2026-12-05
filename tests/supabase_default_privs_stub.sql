-- Mirrors Supabase's default privileges so a local harness shows the grants live has.
-- On Supabase every object created by the migration role (postgres, supabase_admin) in schema public
-- is granted to anon, authenticated and service_role automatically, ON TOP of Postgres's own default
-- (EXECUTE to PUBLIC for functions). "revoke ... from public" therefore does NOT remove anon's access;
-- only an explicit "revoke ... from anon" does. Apply this BEFORE the migration chain, as postgres.
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

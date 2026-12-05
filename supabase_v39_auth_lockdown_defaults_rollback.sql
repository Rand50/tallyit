-- Rollback for supabase_v39_auth_lockdown_defaults.sql: restores Supabase's default (new functions created by
-- postgres in schema public are granted EXECUTE to anon). Existing functions are not touched. Idempotent.
alter default privileges for role postgres in schema public grant execute on functions to anon;

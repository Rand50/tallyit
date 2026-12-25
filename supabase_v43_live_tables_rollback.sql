-- Rollback for supabase_v43_live_tables.sql
-- Drops the live table RPCs and public.live_tables. Safe to run more than once.

drop function if exists public.live_table_join(text);
drop function if exists public.live_table_end(uuid, jsonb);
drop function if exists public.live_table_publish(uuid, jsonb, text);
drop function if exists public.live_table_create(text, text, jsonb);
drop function if exists public._live_table_not_found();
drop function if exists public._live_table_cleanup_expired();
drop function if exists public._live_table_sanitize_snapshot(jsonb);
drop function if exists public._live_table_new_code();
drop function if exists public._live_table_code_ok(text);
drop function if exists public._live_table_normalize_code(text);
drop function if exists public._live_table_alphabet();
drop table if exists public.live_tables;

// Live Table SQL + auth-gate contract checks. Does not connect to Supabase.
// Run: node tests/live_table_sql.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

const sql = fs.readFileSync(path.join(ROOT, 'supabase_v43_live_tables.sql'), 'utf8');
const sqlFix = fs.readFileSync(path.join(ROOT, 'supabase_v44_live_tables_fix.sql'), 'utf8');
const authGate = fs.readFileSync(path.join(ROOT, 'v3/auth_gate.js'), 'utf8');
const authHtml = fs.readFileSync(path.join(ROOT, 'auth.html'), 'utf8');
const extras = fs.readFileSync(path.join(ROOT, 'v3/extras_menu.js'), 'utf8');
const engine = fs.readFileSync(path.join(ROOT, 'v3/engine.js'), 'utf8');
const build = fs.readFileSync(path.join(ROOT, 'v3/build.py'), 'utf8');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

t('migration file is the next numbered supabase_v43 live tables file', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'supabase_v43_live_tables.sql')));
  assert.match(sql, /create table if not exists public\.live_tables/);
  assert.match(sql, /id uuid primary key default gen_random_uuid\(\)/);
  assert.match(sql, /code text unique not null/);
  assert.match(sql, /host_user_id uuid not null references auth\.users\(id\) on delete cascade/);
  assert.match(sql, /session_id text not null/);
  assert.match(sql, /game_type text not null/);
  assert.match(sql, /snapshot jsonb not null/);
  assert.match(sql, /status text not null default 'open' check \(status in \('open', 'ended'\)\)/);
  assert.match(sql, /version integer not null default 1/);
  assert.match(sql, /expires_at timestamptz not null default \(now\(\) \+ interval '12 hours'\)/);
});

t('RLS is enabled and the migration creates no table policies', () => {
  assert.match(sql, /alter table public\.live_tables enable row level security/);
  assert.doesNotMatch(sql, /create policy/i);
  assert.match(sql, /revoke all on table public\.live_tables from public, anon, authenticated/);
});

t('RPC functions are SECURITY DEFINER with search_path = public', () => {
  ['live_table_create', 'live_table_publish', 'live_table_end', 'live_table_join'].forEach((fn) => {
    assert.match(sql, new RegExp('create or replace function public\\.' + fn));
  });
  const defs = sql.split(/create or replace function public\.live_table_/);
  defs.slice(1).forEach((chunk) => {
    assert.match(chunk, /security definer/);
    assert.match(chunk, /set search_path = public/);
  });
});

t('create reuses an open room, cleans expired rows, and returns the host payload', () => {
  assert.match(sql, /_live_table_cleanup_expired/);
  assert.match(sql, /host_user_id = uid/);
  assert.match(sql, /session_id = sid/);
  assert.match(sql, /ABCDEFGHJKLMNPQRSTUVWXYZ23456789/);
  assert.match(sql, /'room_id', rec\.id/);
  assert.match(sql, /'code', rec\.code/);
});

t('publish is host-only, bumps version, and slides expiry with a 24h cap', () => {
  assert.match(sql, /rec\.host_user_id <> uid/);
  assert.match(sql, /version = version \+ 1/);
  assert.match(sql, /created_at \+ interval '24 hours'/);
  assert.match(sql, /now\(\) \+ interval '30 minutes'/);
  assert.match(sql, /now\(\) \+ interval '12 hours'/);
});

t('join is uniform not-found and granted to anon; other RPCs are authenticated only', () => {
  assert.match(sql, /_live_table_normalize_code/);
  assert.match(sql, /raise exception 'not_found'/);
  assert.match(sql, /grant execute on function public\.live_table_join\(text\) to authenticated, anon/);
  assert.match(sql, /grant execute on function public\.live_table_create\(text, text, jsonb\) to authenticated/);
  assert.match(sql, /grant execute on function public\.live_table_publish\(uuid, jsonb, text\) to authenticated/);
  assert.match(sql, /grant execute on function public\.live_table_end\(uuid, jsonb\) to authenticated/);
  assert.match(sql, /revoke all on function public\.live_table_create\(text, text, jsonb\) from public, anon/);
  assert.match(sql, /grant execute on function public\.live_table_create\(text, text, jsonb\) to authenticated;/);
  assert.doesNotMatch(sql, /grant execute on function public\.live_table_create\(text, text, jsonb\) to [^;]*anon/);
});

t('sanitize helper keeps scoreboard fields only', () => {
  assert.match(sql, /_live_table_sanitize_snapshot/);
  assert.match(sql, /'gameTitle'/);
  assert.match(sql, /'isWinner'/);
  assert.doesNotMatch(sql, /'userId'/);
  assert.doesNotMatch(sql, /'email'/);
});

t('auth gate exposes a ?join= exception and auth.html skips the sign-in card only then', () => {
  assert.match(authGate, /hasLiveJoin/);
  assert.match(authGate, /liveJoinCode/);
  assert.match(authHtml, /liveJoinActive/);
  assert.match(authHtml, /showLiveJoinGuest/);
  assert.match(authHtml, /if \(liveJoinActive\(\)\)/);
});

t('Extras menu and persistActive publish path are wired without per-game modules', () => {
  assert.match(extras, /data-ex="live-table"/);
  assert.match(extras, /Live Table/);
  assert.match(engine, /TallyItLiveTable\.onPersist/);
  assert.match(engine, /TallyItLiveTable\.onGameLogged/);
  assert.match(engine, /TallyItLiveTable\.onGameDeleted/);
});

t('v44 fix calls extensions.gen_random_bytes and renames colliding locals to v_code', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'supabase_v44_live_tables_fix.sql')));
  assert.match(sqlFix, /create or replace function public\._live_table_new_code\(\)/);
  assert.match(sqlFix, /extensions\.gen_random_bytes\(6\)/);
  assert.doesNotMatch(sqlFix, /(?<!extensions\.)gen_random_bytes\(6\)/);
  assert.match(sqlFix, /v_code text;/);
  assert.match(sqlFix, /where t\.code = v_code/);
  assert.match(sqlFix, /create or replace function public\.live_table_join\(p_code text\)/);
  assert.match(sqlFix, /v_code text := public\._live_table_normalize_code\(p_code\)/);
  assert.match(sqlFix, /where live_tables\.code = v_code/);
  assert.match(sqlFix, /security definer/);
  assert.match(sqlFix, /set search_path = public/);
  assert.match(sqlFix, /grant execute on function public\.live_table_join\(text\) to authenticated, anon/);
  assert.doesNotMatch(sqlFix, /declare[\s\S]*\n\s+code text/);
});

t('BUILD and CACHE_NAME are v105-play-menu-favorites-safearea-2026-12-25', () => {
  assert.match(build, /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
  assert.match(sw, /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
});

console.log(fail ? fail + ' FAILED' : 'ALL PASSED', '(' + pass + ' passed)');
process.exit(fail ? 1 : 0);

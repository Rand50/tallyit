#!/bin/bash
# Local PG17 harness for v39 (revoke-only auth lockdown built against the LIVE privilege state). Never touches live.
# Base for every database: main chain (social .. v31) on tests/supabase_default_privs_stub.sql, then
# tests/v39_live_seed.py applies the live snapshot (tests/fixtures/v39_live_privilege_matrix_pre.json): function and
# table ACLs, the anon/public policies, public-schema default privileges of postgres and supabase_admin, and a pg_net
# stand-in. JSON matrices come from tests/v39_matrix_json.py (same shape as Release & QA's capture) and are compared
# with tests/v39_widening_diff.py.
#   A: before: matrix == live snapshot, including body md5s (the only exclusion: three non-audited v22 bodies whose live
#      text was not captured: dismiss_built_notification, get_my_built_notifications, moderate_community_variation); BEFORE scenarios (anon reaches the 28, score_history "allow all" hole); diff-tool self-test.
#   B: v39 x3 -> fingerprint identical; scope check; after matrix vs live: ZERO widenings, exactly 4 explicit grants that
#      replace a PUBLIC path; after-state JSON written to $OUT_V39/v39_after_privilege_matrix.json; AFTER scenarios.
#   C: rollback x2 -> matrix == live snapshot and fingerprint == A. D: v39 again == B.
#   S: score_history where the repo owner policies are missing: v39 creates score_history_v39_*; rollback removes them.
#   P: precheck refuses an unexpected body.
#   G: optional privileged file: refused for a non-supabase_admin role; as supabase_admin x2 + rollback x2 exact.
#   O: apply orders with v38 (origin/backend/v38-feedback or $V38_SQL).
#   E: regression: v24..v31 scenario files on live-state vs live-state + v39 (expected differences listed below).
#   F: static safeupdate scan.
# Env: PGDATA_V39 (/tmp/pgv39), PGPORT_V39 (54349), OUT_V39 (/tmp). SAFEUPDATE=1: scenarios run as login role
# authenticator with pg-safeupdate preloaded (PostgREST-like). Exits 1 on any unexpected result.
set -e
cd "$(dirname "$0")/.."
B=${PGBIN:-/usr/lib/postgresql/17/bin}; [ -x "$B/initdb" ] || B=/tmp/pgdeb/root/usr/lib/postgresql/17/bin
D=${PGDATA_V39:-/tmp/pgv39}; PORT=${PGPORT_V39:-54349}; O=${OUT_V39:-/tmp}; mkdir -p $O
python3 tests/v39_live_seed.py tests/fixtures/v39_live_privilege_matrix_pre.json tests/fixtures/v39_live_functiondefs.json > $O/v39_live_seed.sql
PQ="psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$B/pg_ctl -D $D stop -m immediate >/dev/null 2>&1 || true
rm -rf $D; $B/initdb -D $D -A trust -U postgres >/dev/null
$B/pg_ctl -D $D -o "-p $PORT -k /tmp -c listen_addresses='' -c wal_level=logical" -l $O/pgv39.log -w start >/dev/null
trap '$B/pg_ctl -D $D stop -m immediate >/dev/null 2>&1; echo "[cluster stopped]"' EXIT
PRIOR="supabase_social_migration.sql supabase_v20_features_migration.sql supabase_v22_migration.sql supabase_v24_player_linking.sql supabase_v24_1_linked_games_sync.sql supabase_v25_admin_drilldown.sql supabase_v26_favorites_game_edit.sql supabase_v27_test_account_exclusion.sql supabase_v28_pgcrypto_search_path.sql supabase_v29_account_deletion.sql supabase_v29_1_safeupdate_fix.sql supabase_v30_game_notes.sql supabase_v30_1_feed_own_posts.sql supabase_v31_photo_sweep.sql"
SU=postgres
if [ "${SAFEUPDATE:-0}" = 1 ]; then
  SA=${SAFEUPDATE_SO:-$(bash tests/build_safeupdate.sh | tail -1)}; SA=${SA%.so}
  [ -f "$SA.so" ] || { echo "safeupdate library not found: $SA.so"; exit 1; }
  $PQ -c "create role authenticator login superuser; alter role authenticator set session_preload_libraries = '$SA'" postgres
  SU=authenticator; echo "safeupdate: scenarios run as login role authenticator with pg-safeupdate preloaded"
fi
LST="select 'f:'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||'):'||md5(pg_get_functiondef(p.oid))||coalesce((select string_agg(x::text, ',' order by x::text) from unnest(p.proacl) x),'')||p.prosecdef::text||coalesce(array_to_string(p.proconfig,','),'') x from pg_proc p where p.pronamespace in ('public'::regnamespace,'storage'::regnamespace)
  union all select 'p:'||schemaname||'.'||tablename||'.'||policyname||':'||array_to_string(roles,',')||md5(coalesce(qual,'')||coalesce(with_check,'')) from pg_policies
  union all select 'c:'||conrelid::regclass||'.'||conname from pg_constraint where connamespace in ('public'::regnamespace,'storage'::regnamespace)
  union all select 'i:'||indexrelid::regclass::text from pg_index i join pg_class c on c.oid=i.indrelid where c.relnamespace='public'::regnamespace
  union all select 't:'||tgname||':'||tgrelid::regclass||':'||md5(pg_get_triggerdef(t.oid)) from pg_trigger t where not tgisinternal
  union all select 'b:'||id||':'||public||':'||coalesce(file_size_limit,0) from storage.buckets
  union all select 'g:'||c.relname||':'||coalesce((select string_agg(x::text, ',' order by x::text) from unnest(c.relacl) x),'') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','v')
  union all select 'k:'||table_name||'.'||column_name||':'||data_type from information_schema.columns where table_schema='public'"
FP="select md5(string_agg(x, '|' order by x)) from ($LST) s"
mkdb() {
  $PQ -c "create database $1" postgres
  if [ "$($PQ -d $1 -tAc "select count(*) from pg_roles where rolname='anon'")" = 0 ]; then $PQ -d $1 -f tests/supabase_auth_stub.sql >/dev/null
  else grep -v '^create role' tests/supabase_auth_stub.sql | $PQ -d $1 >/dev/null; fi
  $PQ -d $1 -f tests/supabase_storage_stub.sql >/dev/null
  $PQ -d $1 -c "create publication supabase_realtime" >/dev/null
  $PQ -d $1 -f tests/supabase_default_privs_stub.sql >/dev/null
  for f in $PRIOR; do $PQ -d $1 -f $f >/dev/null 2>&1 || { echo "apply $f failed in $1"; exit 1; }; done
  $PQ -d $1 -f $O/v39_live_seed.sql >/dev/null 2>&1 || { echo "live seed failed in $1"; exit 1; }
}
ap() { $PQ -d $1 -f $2 >/dev/null 2>$O/v39_err.txt || { cat $O/v39_err.txt; echo "apply $2 failed in $1"; exit 1; }; }
fp() { $PQ -d $1 -tAc "$FP"; }
mj() { python3 tests/v39_matrix_json.py "psql -h /tmp -p $PORT -U postgres -d $1" $1; }
count() { echo "PASS=$(grep -cE "^(psql:.*NOTICE:  )?PASS: " $1) FAIL=$(grep -cE "^(psql:.*NOTICE:  )?FAIL: " $1)"; }
TF=0
M=supabase_v39_auth_lockdown.sql; RB=supabase_v39_auth_lockdown_rollback.sql
PV=supabase_v39_auth_lockdown_privileged.sql; PR=supabase_v39_auth_lockdown_privileged_rollback.sql
LIVE=tests/fixtures/v39_live_privilege_matrix_pre.json
IGN="dismiss_built_notification(uuid);get_my_built_notifications();moderate_community_variation(uuid,boolean)"   # live text not captured (out of scope)
WD() { python3 tests/v39_widening_diff.py "$@"; }

# ---- A: before == live
mkdb a; FPa=$(fp a); mj a > $O/v39_before_matrix.json
WD $LIVE $O/v39_before_matrix.json equal --ignore-body "$IGN" | sed 's/^/A: before vs live snapshot: /' || { echo "FAIL: the seeded before-state does not equal the live snapshot"; TF=1; }
python3 - $O/v39_before_matrix.json $O/v39_selftest.json <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
for r in d['functions']:
    if r['fn'].startswith('_v24_apply_link('): r['authenticated'] = True
for r in d['extra_readonly']['function_owner_secdef_acl']:
    if r['fn'].startswith('_v24_apply_link('): r['acl'] += ',authenticated=X/postgres'
json.dump(d, open(sys.argv[2], 'w'))
PY
if WD $LIVE $O/v39_selftest.json nowiden >/dev/null; then echo "FAIL: diff self-test: an injected authenticated grant on _v24_apply_link was not caught"; TF=1
else echo "A: diff self-test: an injected authenticated grant on _v24_apply_link is reported as a widening"; fi
mkdb a2
psql -h /tmp -p $PORT -U $SU -d a2 -v ON_ERROR_STOP=1 -f tests/v39_before_scenarios.sql > $O/v39_before_out.txt 2>&1 || { tail -20 $O/v39_before_out.txt; echo "before scenarios aborted"; TF=1; }
grep -E "FAIL: " $O/v39_before_out.txt || true
echo "A: BEFORE scenarios ($SU): $(count $O/v39_before_out.txt)"
[ "$(grep -cE '^FAIL: ' $O/v39_before_out.txt)" = 0 ] && [ "$(grep -cE '^PASS: ' $O/v39_before_out.txt)" -eq 11 ] || TF=1

# ---- B: apply x3, scope, no widening, after scenarios
mkdb b; ap b $M; FPb1=$(fp b); ap b $M; FPb2=$(fp b); ap b $M; FPb3=$(fp b)
[ "$FPb1" = "$FPb2" ] && [ "$FPb2" = "$FPb3" ] && echo "B: v39 applied 3x, schema fingerprint identical" || { echo "FAIL: v39 not idempotent"; TF=1; }
$PQ -d a -tAc "$LST" | sort > $O/v39_a.txt; $PQ -d b -tAc "$LST" | sort > $O/v39_b.txt
CHF=$(diff $O/v39_a.txt $O/v39_b.txt | grep -E '^[<>] f:' | sed -E 's/^[<>] f:([^(]*).*/\1/' | sort -u | wc -l)
CHP=$(diff $O/v39_a.txt $O/v39_b.txt | grep -E '^[<>] p:' | sed -E 's/^[<>] p:([^:]*):.*/\1/' | sort -u | tr '\n' ' ')
CHG=$(diff $O/v39_a.txt $O/v39_b.txt | grep -E '^[<>] g:' | sed -E 's/^[<>] g:([^:]*):.*/\1/' | sort -u | wc -l)
CHO=$(diff $O/v39_a.txt $O/v39_b.txt | grep -E '^[<>] ' | grep -vE '^[<>] [fpg]:' | wc -l)
[ "$CHF" = 28 ] && [ "$CHP" = "public.community_variations.community_variations_public_select public.score_history.allow all " ] && [ "$CHG" = 12 ] && [ "$CHO" = 0 ] \
  && echo "B: scope check: only the 28 functions (ACLs; 6 guarded bodies), the 2 anon/public policies and the ACLs of the 12 tables anon had privileges on change" \
  || { echo "FAIL: scope: functions=$CHF policies=[$CHP] tables=$CHG other=$CHO"; TF=1; }
mj b > $O/v39_after_privilege_matrix.json
WD $LIVE $O/v39_after_privilege_matrix.json nowiden --expect-explicit 4 | sed 's/^/B: after vs live snapshot: /' || { echo "FAIL: v39 widens live access"; TF=1; }
echo "B: after-state JSON (same shape as privilege_matrix_pre.json): $O/v39_after_privilege_matrix.json"
mkdb b2; ap b2 $M
psql -h /tmp -p $PORT -U $SU -d b2 -v ON_ERROR_STOP=1 -f tests/v39_after_scenarios.sql > $O/v39_after_out.txt 2>&1 || { tail -20 $O/v39_after_out.txt; echo "after scenarios aborted"; TF=1; }
grep -E "FAIL: " $O/v39_after_out.txt || true
echo "B: AFTER scenarios ($SU): $(count $O/v39_after_out.txt)"
[ "$(grep -cE '^(psql:.*NOTICE:  )?FAIL: ' $O/v39_after_out.txt)" = 0 ] && [ "$(grep -cE '^(psql:.*NOTICE:  )?PASS: ' $O/v39_after_out.txt)" -eq 58 ] || TF=1

# ---- L: the three bodies built from the live capture differ from live only by the guard lines
psql -h /tmp -p $PORT -U postgres -d b -X -tA -c "select json_object_agg(p.oid::regprocedure::text, pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('list_community_variations','publish_custom_variation','submit_game_request')" > $O/v39_after_defs.json
python3 - tests/fixtures/v39_live_functiondefs.json $O/v39_after_defs.json <<'PY' || TF=1
import json, sys, difflib
live = {r['sig']: r['def'] for r in json.load(open(sys.argv[1]))}; now = json.load(open(sys.argv[2])); bad = 0
want = {'list_community_variations(text)': ['    and (select auth.uid()) is not null  -- v39: signed-in only\r\n']}
g = ['  -- v39: signed-in only (Rand, 2026-12-05).\r\n', '  if auth.uid() is null then\r\n',
     "    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');\r\n", '  end if;\r\n']
want['publish_custom_variation(text,text,text,jsonb,jsonb,text)'] = g; want['submit_game_request(text,text,text)'] = g
for sig, d in live.items():
    diff = [l for l in difflib.ndiff(d.splitlines(True), now[sig].splitlines(True)) if l[:2] in ('+ ', '- ')]
    added = [l[2:] for l in diff if l.startswith('+ ')]; removed = [l for l in diff if l.startswith('- ')]
    ok = not removed and added == want[sig]
    bad += not ok
    print(f'L: {sig}: vs live body {"+" + str(len(added))} lines, -{len(removed)} lines ->', 'only the guard lines (CRLF kept)' if ok else 'FAIL ' + repr(diff))
sys.exit(1 if bad else 0)
PY

# ---- C/D: rollback == live, round trip
mkdb c; ap c $M; ap c $RB; ap c $RB
mj c > $O/v39_rollback_matrix.json
WD $LIVE $O/v39_rollback_matrix.json equal --ignore-body "$IGN" | sed 's/^/C: rollback (x2) vs live snapshot: /' || { echo "FAIL: rollback does not restore the live state"; TF=1; }
[ "$(fp c)" = "$FPa" ] && echo "C: after rollback the schema fingerprint (bodies, ACLs, policies, constraints, triggers, columns) equals the before-state" || { echo "FAIL: rollback fingerprint differs"; TF=1; }
ap c $M
[ "$(fp c)" = "$FPb3" ] && echo "D: v39 -> rollback -> v39 round trip identical" || { echo "FAIL: round trip differs"; TF=1; }

# ---- S: score_history when live lacks the repo's owner policies
mkdb s; $PQ -d s -c 'drop policy score_history_select_own on public.score_history; drop policy score_history_insert_own on public.score_history; drop policy score_history_update_own on public.score_history; drop policy score_history_delete_own on public.score_history' >/dev/null
SP="select string_agg(policyname || ':' || cmd || ':' || array_to_string(roles, ','), ' ' order by policyname) from pg_policies where tablename = 'score_history'"
S0=$($PQ -d s -tAc "$SP"); ap s $M; ap s $M; S1=$($PQ -d s -tAc "$SP"); ap s $RB; S2=$($PQ -d s -tAc "$SP")
[ "$S0" = "allow all:ALL:public" ] && [ "$S1" = "score_history_v39_delete_own:DELETE:authenticated score_history_v39_insert_own:INSERT:authenticated score_history_v39_select_own:SELECT:authenticated score_history_v39_update_own:UPDATE:authenticated" ] && [ "$S2" = "$S0" ] \
  && echo "S: score_history without the repo owner policies: v39 (x2) creates the 4 score_history_v39_*_own policies and drops \"allow all\"; rollback restores exactly \"allow all\"" \
  || { echo "FAIL: S: [$S0] -> [$S1] -> [$S2]"; TF=1; }

# ---- P: precheck refuses a body that is neither the live one nor the guarded one
mkdb p; $PQ -d p -c "create or replace function public.record_game_play(p_game_key text, p_variation_key text default 'standard', p_player_count int default 2) returns jsonb language sql security definer set search_path = public as \$\$ select '{}'::jsonb \$\$" >/dev/null
if $PQ -d p -f $M >/dev/null 2>$O/v39_p.txt; then echo "FAIL: P: v39 ran over an unexpected body"; TF=1
else grep -q 'v39: a body differs from the live snapshot' $O/v39_p.txt && [ "$($PQ -d p -tAc "select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')")" = 28 ] \
  && echo "P: precheck refuses an unexpected record_game_play body and changes nothing" || { cat $O/v39_p.txt; TF=1; }; fi

# ---- G: optional privileged file (supabase_admin)
DAQ="select coalesce(string_agg(d.defaclrole::regrole::text||'/'||d.defaclobjtype::text||'/'||a.grantee::regrole::text||':'||a.privilege_type, ',' order by 1), '') from pg_default_acl d, aclexplode(d.defaclacl) a where d.defaclnamespace='public'::regnamespace"
NQ="select string_agg(p.oid::regprocedure::text||'='||has_function_privilege('anon',p.oid,'execute')::int||has_function_privilege('authenticated',p.oid,'execute')::int, ';' order by 1) from pg_proc p where p.pronamespace='net'::regnamespace"
mkdb g; ap g $M; DA0=$($PQ -d g -tAc "$DAQ"); N0=$($PQ -d g -tAc "$NQ")
$PQ -d g -c "create role v39_hosted_postgres nologin" >/dev/null 2>&1 || true
if $PQ -d g -c "set role v39_hosted_postgres" -f $PV >/dev/null 2>$O/v39_g.txt; then echo "FAIL: G: privileged file ran as a non-supabase_admin role"; TF=1
else grep -q 'run as supabase_admin' $O/v39_g.txt && [ "$($PQ -d g -tAc "$DAQ")" = "$DA0" ] && echo "G: privileged file refuses to run as a role that is not supabase_admin (hosted postgres) and changes nothing" || { cat $O/v39_g.txt; TF=1; }; fi
$PQ -d g -c "set role supabase_admin" -f $PV >/dev/null; $PQ -d g -c "set role supabase_admin" -f $PV >/dev/null
DA1=$($PQ -d g -tAc "$DAQ"); N1=$($PQ -d g -tAc "$NQ")
EXPDA=$(echo "$DA0" | tr ',' '\n' | grep -v '^supabase_admin/./anon:' | tr '\n' ',' | sed 's/,$//')
[ "$DA1" = "$EXPDA" ] && echo "G: as supabase_admin (x2): supabase_admin's public defaults lose anon (functions, tables, sequences); postgres defaults and other grantees unchanged" || { echo "FAIL: G: defaults [$DA1] want [$EXPDA]"; TF=1; }
EXPN=$(echo "$N0" | tr ';' '\n' | sed -E 's/^(net\.http_(get|post|delete)\(.*\))=11$/\1=00/' | tr '\n' ';' | sed 's/;$//')
[ "$N1" = "$EXPN" ] && echo "G: pg_net: anon/authenticated lose EXECUTE on net.http_get/http_post/http_delete; other net.* unchanged" || { echo "FAIL: G: net [$N1] want [$EXPN]"; TF=1; }
$PQ -d g -c "grant create on schema public to supabase_admin" >/dev/null
$PQ -d g -c "set role supabase_admin" -c "create function public.g_sa_fn() returns int language sql as 'select 1'; create table public.g_sa_t (id bigint generated always as identity primary key)" >/dev/null
GN=$($PQ -d g -tAc "select (select count(*) from pg_proc p, aclexplode(p.proacl) a where p.proname='g_sa_fn' and a.grantee='anon'::regrole)||':'||(select count(*) from pg_class c, aclexplode(c.relacl) a where c.relname in ('g_sa_t','g_sa_t_id_seq') and a.grantee='anon'::regrole)||':'||has_function_privilege('authenticated','public.g_sa_fn()','execute')::int")
[ "$GN" = "0:0:1" ] && echo "G: a function / table / sequence created later by supabase_admin gets no anon grant (authenticated default kept)" || { echo "FAIL: G: new supabase_admin objects $GN"; TF=1; }
$PQ -d g -c "drop function public.g_sa_fn(); drop table public.g_sa_t; revoke create on schema public from supabase_admin" >/dev/null
$PQ -d g -c "set role supabase_admin" -f $PR >/dev/null; $PQ -d g -c "set role supabase_admin" -f $PR >/dev/null
[ "$($PQ -d g -tAc "$DAQ")" = "$DA0" ] && [ "$($PQ -d g -tAc "$NQ")" = "$N0" ] && echo "G: privileged rollback (x2) restores the live default privileges and pg_net access exactly" || { echo "FAIL: G: privileged rollback"; TF=1; }

# ---- O: apply orders with v38
V38=${V38_SQL:-$O/v39_v38.sql}
[ -n "$V38_SQL" ] || git show origin/backend/v38-feedback:supabase_v38_game_feedback.sql > $V38 2>/dev/null || V38=
if [ -z "$V38" ] || [ ! -s "$V38" ]; then echo "O: SKIP (v38 SQL not available; set V38_SQL)"; else
  OK="select (select count(*) from pg_proc p where p.pronamespace='public'::regnamespace and has_function_privilege('anon',p.oid,'execute'))||':'||(select count(*) from pg_class c, aclexplode(c.relacl) a where c.relnamespace='public'::regnamespace and a.grantee in (0,'anon'::regrole))||':'||(select count(*) from pg_proc where proname='submit_game_feedback')"
  for ord in "$V38 $M" "$M $V38"; do
    on=o$RANDOM; mkdb $on; for x in $ord; do ap $on $x; done
    R=$($PQ -d $on -tAc "$OK"); lbl=$(echo $ord | sed -E "s#$V38#v38#; s#$M#v39#; s/ /,/")
    [ "$R" = "0:0:1" ] && echo "O: $lbl: anon executes 0 public functions, holds 0 table privileges; v38 present" || { echo "FAIL: O: $lbl -> $R"; TF=1; }
  done
fi

# ---- E: regression on the live state vs live state + v39
declare -A EXPD=([v24_sql]=1)
for s in v24_sql v25_sql v26_sql v27_sql v28_sql v29_sql v29_1_safeupdate v30_sql v30_friend_games v30_jpg_thumbs v30_feed v30_1_feed_own v31_photo_sweep; do
  sf=tests/${s}_scenarios.sql; [ -f $sf ] || continue
  n=$(echo $s | tr -c 'a-z0-9\n' '_')
  mkdb r0_$n; mkdb r1_$n; ap r1_$n $M
  RU=$SU; case $n in v24_sql|v25_sql|v26_sql|v27_sql|v28_sql) RU=postgres;; esac   # v24..v28 files have unqualified DELETEs (pre-safeupdate)
  psql -h /tmp -p $PORT -U $RU -d r0_$n -v ON_ERROR_STOP=0 -f $sf > $O/v39_reg0_$n.txt 2>&1 || true
  sf1=$sf
  # v24/v26 call now-closed functions as `set role anon` and stop at the grant (42501). For the with-v39 run those blocks
  # run as authenticated with no user id instead: the same signed-out call, but it reaches the body / guard.
  case $n in v24_sql|v26_sql) sf1=$O/v39_conv_$n.sql; sed '/^set role anon;/{N;/anon SELECT/!s/^set role anon;/set role authenticated;/}' $sf > $sf1;; esac
  psql -h /tmp -p $PORT -U $RU -d r1_$n -v ON_ERROR_STOP=0 -f $sf1 > $O/v39_reg1_$n.txt 2>&1 || true
  norm() { grep -vE "^(SET|RESET|$)" $1 | sed -E 's/^psql:[^:]*:[0-9]+: //'; }
  diff <(norm $O/v39_reg0_$n.txt) <(norm $O/v39_reg1_$n.txt) > $O/v39_regdiff_$n.txt || true
  d=$(grep -cE '^[<>]' $O/v39_regdiff_$n.txt || true)
  echo "E: $n: without v39 $(count $O/v39_reg0_$n.txt) | with v39 $(count $O/v39_reg1_$n.txt) | differing lines: $d (expected ${EXPD[$n]:-0})"
  [ "$d" = "${EXPD[$n]:-0}" ] || { echo "FAIL: unexpected regression difference in $n (see $O/v39_regdiff_$n.txt)"; TF=1; }
done
# Expected: v24 T6 (a signed-out claim preview) now returns not_signed_in instead of the preview line; v29_1_safeupdate's 3
# FAILs in stock mode are that file's own safeupdate probes (they pass with SAFEUPDATE=1) and are identical with and without v39.
node tests/safeupdate_scan.js $M $RB $PV $PR | sed 's/^/F: /' || TF=1
[ $TF = 0 ] && echo "TOTAL: OK" || { echo "TOTAL: FAILURES"; exit 1; }

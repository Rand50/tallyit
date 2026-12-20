#!/bin/bash
# Local PG17 harness for v38 (per-game feedback). Never touches live Supabase.
#   A: social..v31 (what main 2c6698e has live)  -> schema fingerprint FPa, md5 of _v29_anonymize_user and export_my_data
#   B: A + v38 applied 3x                        -> fingerprint identical across the 3 applies. Scope check vs A: the only
#                                                   functions changed are _v29_anonymize_user and export_my_data, five functions are
#                                                   added, everything else that differs belongs to game_feedback
#      diff proofs: the two replaced bodies differ from their v29.1 / v30 originals ONLY by added lines
#   S: tests/v38_feedback_scenarios.sql on B (as postgres, or under SAFEUPDATE=1 as login role authenticator with
#      pg-safeupdate preloaded, then SET ROLE anon/authenticated)
#   R: re-applying v38 on the database S just used keeps every feedback row
#   C: B + rollback (applied 2x)                 -> fingerprint == FPa and both function bodies identical to A (exact prior)
#   D: C + v38 again                             -> fingerprint == B's (round trip)
#   G: regression: every earlier scenario file (v24..v31) run without v38 and with v38; output must be identical
#   F: static safeupdate scan of the v38 SQL files
# Env: PGDATA_V38 (/tmp/pgv38), PGPORT_V38 (54348), OUT_V38 (/tmp). SAFEUPDATE=1 for the PostgREST-like run.
# Exits 1 on any unexpected result.
set -e
cd "$(dirname "$0")/.."
B=${PGBIN:-/usr/lib/postgresql/17/bin}; [ -x "$B/initdb" ] || B=/tmp/pgdeb/root/usr/lib/postgresql/17/bin
D=${PGDATA_V38:-/tmp/pgv38}; PORT=${PGPORT_V38:-54348}; O=${OUT_V38:-/tmp}; mkdir -p $O
PQ="psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$B/pg_ctl -D $D stop -m immediate >/dev/null 2>&1 || true
rm -rf $D; $B/initdb -D $D -A trust -U postgres >/dev/null
$B/pg_ctl -D $D -o "-p $PORT -k /tmp -c listen_addresses='' -c wal_level=logical" -l $O/pgv38.log -w start >/dev/null
trap '$B/pg_ctl -D $D stop -m immediate >/dev/null 2>&1; echo "[cluster stopped]"' EXIT
PRIOR="supabase_social_migration.sql supabase_v20_features_migration.sql supabase_v22_migration.sql supabase_v24_player_linking.sql supabase_v24_1_linked_games_sync.sql supabase_v25_admin_drilldown.sql supabase_v26_favorites_game_edit.sql supabase_v27_test_account_exclusion.sql supabase_v28_pgcrypto_search_path.sql supabase_v29_account_deletion.sql supabase_v29_1_safeupdate_fix.sql supabase_v30_game_notes.sql supabase_v30_1_feed_own_posts.sql supabase_v31_photo_sweep.sql"
SU=postgres
if [ "${SAFEUPDATE:-0}" = 1 ]; then
  SA=${SAFEUPDATE_SO:-$(bash tests/build_safeupdate.sh | tail -1)}; SA=${SA%.so}
  [ -f "$SA.so" ] || { echo "safeupdate library not found: $SA.so"; exit 1; }
  $PQ -c "create role authenticator login superuser; alter role authenticator set session_preload_libraries = '$SA'" postgres
  SU=authenticator; echo "safeupdate: scenarios run as login role authenticator with pg-safeupdate preloaded"
fi
LST="select 'f:'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||'):'||md5(pg_get_functiondef(p.oid))||coalesce(array_to_string(p.proacl,','),'')||p.prosecdef::text||coalesce(array_to_string(p.proconfig,','),'') x from pg_proc p where p.pronamespace in ('public'::regnamespace,'storage'::regnamespace)
  union all select 'p:'||schemaname||'.'||tablename||'.'||policyname||':'||md5(coalesce(qual,'')||coalesce(with_check,'')||cmd||array_to_string(roles,',')) from pg_policies
  union all select 'c:'||conrelid::regclass||'.'||conname||':'||md5(pg_get_constraintdef(oid)) from pg_constraint where connamespace in ('public'::regnamespace,'storage'::regnamespace)
  union all select 'i:'||indexrelid::regclass::text||':'||md5(pg_get_indexdef(indexrelid)) from pg_index i join pg_class c on c.oid=i.indrelid where c.relnamespace='public'::regnamespace
  union all select 't:'||tgname||':'||tgrelid::regclass||':'||md5(pg_get_triggerdef(t.oid)) from pg_trigger t where not tgisinternal
  union all select 'b:'||id||':'||public||':'||coalesce(file_size_limit,0) from storage.buckets
  union all select 'g:'||c.relname||':'||coalesce(array_to_string(c.relacl,','),'')||c.relrowsecurity::text from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','v')
  union all select 'a:'||c.relname||'.'||a.attname||':'||coalesce(array_to_string(a.attacl,','),'') from pg_attribute a join pg_class c on c.oid=a.attrelid where c.relnamespace='public'::regnamespace and c.relkind='r' and a.attacl is not null
  union all select 'k:'||table_name||'.'||column_name||':'||data_type||':'||coalesce(column_default,'') from information_schema.columns where table_schema='public'"
FP="select md5(string_agg(x, '|' order by x)) from ($LST) s"
FN="select md5(string_agg(pg_get_functiondef(p.oid)||coalesce(array_to_string(p.proacl,','),'')||p.prosecdef::text||coalesce(array_to_string(p.proconfig,','),''), '|' order by p.oid::regprocedure::text)) from pg_proc p where p.oid in ('public._v29_anonymize_user(uuid)'::regprocedure, 'public.export_my_data()'::regprocedure)"
mkdb() { # $1 db name, $2 = v31 (before) | v38 (after, applied once)
  $PQ -c "create database $1" postgres
  if [ "$($PQ -d $1 -tAc "select count(*) from pg_roles where rolname='anon'")" = 0 ]; then $PQ -d $1 -f tests/supabase_auth_stub.sql >/dev/null
  else grep -v '^create role' tests/supabase_auth_stub.sql | $PQ -d $1 >/dev/null; fi
  $PQ -d $1 -f tests/supabase_storage_stub.sql >/dev/null
  $PQ -d $1 -c "create publication supabase_realtime" >/dev/null
  for f in $PRIOR; do $PQ -d $1 -f $f >/dev/null 2>&1 || { echo "apply $f failed in $1"; exit 1; }; done
  [ "${2:-v31}" = v38 ] && { $PQ -d $1 -f supabase_v38_game_feedback.sql >/dev/null 2>$O/v38_err.txt || { cat $O/v38_err.txt; echo "apply v38 failed in $1"; exit 1; }; }
  return 0
}
ap() { $PQ -d $1 -f $2 >/dev/null 2>$O/v38_err.txt || { cat $O/v38_err.txt; echo "apply $2 failed in $1"; exit 1; }; }
fp() { $PQ -d $1 -tAc "$FP"; }
fn() { $PQ -d $1 -tAc "$FN"; }
count() { echo "PASS=$(grep -cE "^(psql:.*NOTICE:  )?PASS: " $1) FAIL=$(grep -cE "^(psql:.*NOTICE:  )?FAIL: " $1)"; }
TF=0
mkdb a; FPa=$(fp a); FNa=$(fn a)
mkdb b; ap b supabase_v38_game_feedback.sql; FPb1=$(fp b); ap b supabase_v38_game_feedback.sql; FPb2=$(fp b); ap b supabase_v38_game_feedback.sql; FPb3=$(fp b)
[ "$FPb1" = "$FPb2" ] && [ "$FPb2" = "$FPb3" ] && echo "B: v38 applied 3x, schema fingerprint identical" || { echo "FAIL: v38 not idempotent"; TF=1; }
[ "$(fn b)" != "$FNa" ] && echo "B: _v29_anonymize_user and export_my_data bodies changed (expected)" || { echo "FAIL: v38 did not change the two functions"; TF=1; }
$PQ -d a -tAc "$LST" | sort > $O/v38_a.txt; $PQ -d b -tAc "$LST" | sort > $O/v38_b.txt
CH=$(diff $O/v38_a.txt $O/v38_b.txt | grep -E '^[<>] f:' | sed -E 's/^([<>]) ([a-z]):([^:(]*).*/\1 \2:\3/' | sort -u | tr '\n' ' ')
EXP=$(printf '%s\n' "< f:_v29_anonymize_user" "> f:_v29_anonymize_user" "< f:export_my_data" "> f:export_my_data" "> f:_v38_feedback_before_write" "> f:_v38_feedback_item" "> f:admin_list_feedback" "> f:admin_update_feedback" "> f:submit_game_feedback" | sort -u | tr '\n' ' ')
[ "$CH" = "$EXP" ] && echo "B: scope check: functions changed = _v29_anonymize_user, export_my_data; added = 5 v38 functions" || { echo "FAIL: unexpected function changes: $CH"; TF=1; }
OTHER=$(diff $O/v38_a.txt $O/v38_b.txt | grep -E '^[<>] [pcitgak]:' | grep -v game_feedback || true)
[ -z "$OTHER" ] && echo "B: scope check: every policy/constraint/index/trigger/grant/column difference belongs to game_feedback" || { echo "FAIL: non-feedback schema change: $OTHER"; TF=1; }
[ "$(diff $O/v38_a.txt $O/v38_b.txt | grep -E '^< ' | grep -vcE '^< f:(_v29_anonymize_user|export_my_data)\(')" = 0 ] && echo "B: scope check: nothing was removed or altered except the two replaced function bodies" || { echo "FAIL: v38 removes or alters existing schema"; TF=1; }
# diff proofs: only added lines
chk_additive() { # $1 label $2 original-file $3 first-line-regex $4 last-line-regex
  awk -v s="$3" -v e="$4" '$0 ~ s {f=1} f {print} f && $0 ~ e {exit}' $2 > $O/v38_orig_$1.txt
  awk -v s="$3" -v e="$4" '$0 ~ s {f=1} f {print} f && $0 ~ e {exit}' supabase_v38_game_feedback.sql > $O/v38_new_$1.txt
  sed -i 's/,$//' $O/v38_orig_$1.txt $O/v38_new_$1.txt   # a line that gains a trailing comma because a key follows it is not a removal
  if diff $O/v38_orig_$1.txt $O/v38_new_$1.txt | grep -qE '^<'; then echo "FAIL: $1: v38 body removes or changes original lines"; diff $O/v38_orig_$1.txt $O/v38_new_$1.txt | grep -E '^<'; TF=1
  else echo "B: diff proof: $1 differs from its original only by added lines (ignoring a trailing comma) ($(diff $O/v38_orig_$1.txt $O/v38_new_$1.txt | grep -cE '^>') added)"; fi
}
chk_additive anonymize supabase_v29_1_safeupdate_fix.sql '^create or replace function public._v29_anonymize_user' '^revoke all on function public._v29_anonymize_user'
chk_additive export supabase_v30_game_notes.sql '^create or replace function public.export_my_data' '^grant execute on function public.export_my_data'
# rollback file bodies are verbatim copies of the originals
for pair in "anonymize supabase_v29_1_safeupdate_fix.sql ^create.or.replace.function.public._v29_anonymize_user ^revoke.all.on.function.public._v29_anonymize_user" "export supabase_v30_game_notes.sql ^create.or.replace.function.public.export_my_data ^grant.execute.on.function.public.export_my_data"; do
  set -- $pair
  awk -v s="$3" -v e="$4" '$0 ~ s {f=1} f {print} f && $0 ~ e {exit}' $2 > $O/v38_o.txt
  awk -v s="$3" -v e="$4" '$0 ~ s {f=1} f {print} f && $0 ~ e {exit}' supabase_v38_game_feedback_rollback.sql > $O/v38_r.txt
  cmp -s $O/v38_o.txt $O/v38_r.txt && echo "C: rollback file carries the $1 body byte-for-byte from $2" || { echo "FAIL: rollback $1 body differs from $2"; TF=1; }
done
# S: scenarios
psql -h /tmp -p $PORT -U $SU -d b -v ON_ERROR_STOP=1 -f tests/v38_feedback_scenarios.sql > $O/v38_sql_out.txt 2>&1 || { tail -20 $O/v38_sql_out.txt; echo "v38 scenarios aborted"; TF=1; }
grep -E "FAIL: " $O/v38_sql_out.txt || true
echo "S: v38 scenarios ($SU): $(count $O/v38_sql_out.txt)"
[ "$(grep -cE '^FAIL: ' $O/v38_sql_out.txt)" = 0 ] && [ "$(grep -cE '^PASS: ' $O/v38_sql_out.txt)" -eq ${V38_EXPECT_PASS:-136} ] || TF=1
# R: re-apply keeps data
N1=$($PQ -d b -tAc "select count(*)||':'||md5(string_agg(f::text, '|' order by f.id)) from public.game_feedback f"); ap b supabase_v38_game_feedback.sql; N2=$($PQ -d b -tAc "select count(*)||':'||md5(string_agg(f::text, '|' order by f.id)) from public.game_feedback f")
[ "$N1" = "$N2" ] && echo "R: re-applying v38 on a database with feedback rows keeps every row (${N1%%:*} rows)" || { echo "FAIL: re-apply changed feedback rows"; TF=1; }
# C/D: rollback and round trip (with data present in c2 to prove the rollback runs on a populated table)
mkdb c; ap c supabase_v38_game_feedback.sql; ap c supabase_v38_game_feedback_rollback.sql; ap c supabase_v38_game_feedback_rollback.sql
[ "$(fp c)" = "$FPa" ] && [ "$(fn c)" = "$FNa" ] && echo "C: after rollback (x2) schema fingerprint identical to v30 + v30.1 + v31, both function bodies identical" || { echo "FAIL: rollback does not restore the prior schema"; TF=1; }
ap c supabase_v38_game_feedback.sql
[ "$(fp c)" = "$FPb3" ] && echo "D: v38 -> rollback -> v38 round trip identical" || { echo "FAIL: round trip differs"; TF=1; }
mkdb c2; ap c2 supabase_v38_game_feedback.sql
$PQ -d c2 -c "insert into public.game_feedback (game_key, message) values ('catan', 'orphan row')" >/dev/null
ap c2 supabase_v38_game_feedback_rollback.sql
[ "$(fp c2)" = "$FPa" ] && [ "$(fn c2)" = "$FNa" ] && echo "C: rollback on a populated table works (rows dropped, schema identical to before)" || { echo "FAIL: rollback with data"; TF=1; }
# the restored delete-account path works again after rollback (no reference to the dropped table)
$PQ -d c2 -c "insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000009901','rb@example.com'); insert into public.profiles (id, display_name, email, friend_code) values ('00000000-0000-0000-0000-000000009901','Rb','rb@example.com','RBBB-9901') on conflict (id) do nothing; select public._v29_anonymize_user('00000000-0000-0000-0000-000000009901'); delete from auth.users where id = '00000000-0000-0000-0000-000000009901'" >/dev/null && echo "C: after rollback, account removal still works (no dangling reference to game_feedback)" || { echo "FAIL: account removal broken after rollback"; TF=1; }
# G: regression of earlier scenario files, without and with v38
echo "--- G: earlier scenario files, without v38 vs with v38 (identical output required)"
for xf in tests/v24_sql_scenarios.sql tests/v25_sql_scenarios.sql tests/v26_sql_scenarios.sql tests/v27_sql_scenarios.sql tests/v28_sql_scenarios.sql tests/v29_sql_scenarios.sql tests/v30_sql_scenarios.sql tests/v30_friend_games_scenarios.sql tests/v30_jpg_thumbs_scenarios.sql tests/v30_feed_scenarios.sql tests/v30_1_feed_own_scenarios.sql tests/v31_photo_sweep_scenarios.sql; do
  [ -f "$xf" ] || continue
  n=$(basename "$xf" .sql)
  for mode in v31 v38; do
    db=g_${n}_$mode; mkdb $db $mode
    RU=$SU; case $n in v24_*|v25_*|v26_*|v27_*|v28_*) RU=postgres;; esac   # pre-safeupdate suites run as the superuser, like run_v29_sql.sh
    psql -h /tmp -p $PORT -U $RU -d $db -v ON_ERROR_STOP=1 -f "$xf" > $O/v38g_${n}_$mode.txt 2>&1 || echo "  ($n $mode: psql exited non-zero)"
  done
  W=$(count $O/v38g_${n}_v31.txt); X=$(count $O/v38g_${n}_v38.txt)
  if diff -q <(grep -vE "^(SET|RESET|$)" $O/v38g_${n}_v31.txt) <(grep -vE "^(SET|RESET|$)" $O/v38g_${n}_v38.txt) >/dev/null; then same=identical; else same=DIFFERENT; TF=1; fi
  echo "$n: without v38 $W | with v38 $X | output $same"
  [ "$W" = "$X" ] || TF=1
  [ "$(grep -cE '^FAIL: ' $O/v38g_${n}_v38.txt)" = 0 ] || { echo "  FAIL lines with v38 in $n:"; grep -E '^FAIL: ' $O/v38g_${n}_v38.txt | head -5; TF=1; }
done
# F: static safeupdate scan
node tests/safeupdate_scan.js supabase_v38_game_feedback.sql supabase_v38_game_feedback_rollback.sql | sed 's/^/F: /' || TF=1
[ $TF = 0 ] && echo "TOTAL: OK" || { echo "TOTAL: FAILURES"; exit 1; }

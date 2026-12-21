#!/bin/bash
# Local PG17 harness for v40 (Feed reactions + comments). Never touches live Supabase.
#   A: social..v38                         -> schema fingerprint FPa
#   B: A + v40 applied 3x                  -> fingerprint identical across the 3 applies
#   S: tests/v40_feed_interactions_scenarios.sql
#   C: B + rollback (applied 2x)           -> fingerprint == FPa
#   D: C + v40 again                       -> fingerprint == B
#   F: static safeupdate scan
# Env: PGDATA_V40 (/tmp/pgv40), PGPORT_V40 (54350), OUT_V40 (/tmp). SAFEUPDATE=1 optional.
set -e
cd "$(dirname "$0")/.."
B=${PGBIN:-/usr/lib/postgresql/17/bin}; [ -x "$B/initdb" ] || B=/tmp/pgdeb/root/usr/lib/postgresql/17/bin
D=${PGDATA_V40:-/tmp/pgv40}; PORT=${PGPORT_V40:-54350}; O=${OUT_V40:-/tmp}; mkdir -p $O
PQ="psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$B/pg_ctl -D $D stop -m immediate >/dev/null 2>&1 || true
rm -rf $D; $B/initdb -D $D -A trust -U postgres >/dev/null
$B/pg_ctl -D $D -o "-p $PORT -k /tmp -c listen_addresses='' -c wal_level=logical" -l $O/pgv40.log -w start >/dev/null
trap '$B/pg_ctl -D $D stop -m immediate >/dev/null 2>&1; echo "[cluster stopped]"' EXIT
PRIOR="supabase_social_migration.sql supabase_v20_features_migration.sql supabase_v22_migration.sql supabase_v24_player_linking.sql supabase_v24_1_linked_games_sync.sql supabase_v25_admin_drilldown.sql supabase_v26_favorites_game_edit.sql supabase_v27_test_account_exclusion.sql supabase_v28_pgcrypto_search_path.sql supabase_v29_account_deletion.sql supabase_v29_1_safeupdate_fix.sql supabase_v30_game_notes.sql supabase_v30_1_feed_own_posts.sql supabase_v31_photo_sweep.sql supabase_v38_game_feedback.sql"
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
  union all select 'g:'||c.relname||':'||coalesce(array_to_string(c.relacl,','),'')||c.relrowsecurity::text from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','v')
  union all select 'k:'||table_name||'.'||column_name||':'||data_type||':'||coalesce(column_default,'') from information_schema.columns where table_schema='public'"
FP="select md5(string_agg(x, '|' order by x)) from ($LST) s"
mkdb() {
  $PQ -c "create database $1" postgres
  if [ "$($PQ -d $1 -tAc "select count(*) from pg_roles where rolname='anon'")" = 0 ]; then $PQ -d $1 -f tests/supabase_auth_stub.sql >/dev/null
  else grep -v '^create role' tests/supabase_auth_stub.sql | $PQ -d $1 >/dev/null; fi
  $PQ -d $1 -f tests/supabase_storage_stub.sql >/dev/null
  $PQ -d $1 -c "create publication supabase_realtime" >/dev/null
  for f in $PRIOR; do $PQ -d $1 -f $f >/dev/null 2>$O/v40_prior_err.txt || { cat $O/v40_prior_err.txt; echo "apply $f failed in $1"; exit 1; }; done
  return 0
}
ap() { $PQ -d $1 -f $2 >/dev/null 2>$O/v40_err.txt || { cat $O/v40_err.txt; echo "apply $2 failed in $1"; exit 1; }; }
fp() { $PQ -d $1 -tAc "$FP"; }
count() { echo "PASS=$(grep -cE "^(psql:.*NOTICE:  )?PASS: " $1) FAIL=$(grep -cE "^(psql:.*NOTICE:  )?FAIL: " $1)"; }
TF=0
mkdb a; FPa=$(fp a)
mkdb b; ap b supabase_v40_feed_interactions.sql; FPb1=$(fp b); ap b supabase_v40_feed_interactions.sql; FPb2=$(fp b); ap b supabase_v40_feed_interactions.sql; FPb3=$(fp b)
[ "$FPb1" = "$FPb2" ] && [ "$FPb2" = "$FPb3" ] && echo "B: v40 applied 3x, schema fingerprint identical" || { echo "FAIL: v40 not idempotent"; TF=1; }
psql -h /tmp -p $PORT -U $SU -d b -v ON_ERROR_STOP=1 -f tests/v40_feed_interactions_scenarios.sql > $O/v40_sql_out.txt 2>&1 || { tail -30 $O/v40_sql_out.txt; echo "v40 scenarios aborted"; TF=1; }
grep -E "FAIL: " $O/v40_sql_out.txt || true
echo "S: v40 scenarios ($SU): $(count $O/v40_sql_out.txt)"
[ "$(grep -cE '^FAIL: ' $O/v40_sql_out.txt)" = 0 ] && [ "$(grep -cE '^PASS: ' $O/v40_sql_out.txt)" -ge 30 ] || TF=1
N1=$($PQ -d b -tAc "select count(*) from public.game_reactions"); ap b supabase_v40_feed_interactions.sql; N2=$($PQ -d b -tAc "select count(*) from public.game_reactions")
[ "$N1" = "$N2" ] && echo "R: re-applying v40 keeps reaction rows ($N1)" || { echo "FAIL: re-apply changed reaction rows"; TF=1; }
mkdb c; ap c supabase_v40_feed_interactions.sql; ap c supabase_v40_feed_interactions_rollback.sql; ap c supabase_v40_feed_interactions_rollback.sql
[ "$(fp c)" = "$FPa" ] && echo "C: after rollback (x2) schema fingerprint identical to v38" || { echo "FAIL: rollback does not restore the prior schema"; TF=1; }
ap c supabase_v40_feed_interactions.sql
[ "$(fp c)" = "$FPb3" ] && echo "D: v40 -> rollback -> v40 round trip identical" || { echo "FAIL: round trip differs"; TF=1; }
node tests/safeupdate_scan.js supabase_v40_feed_interactions.sql supabase_v40_feed_interactions_rollback.sql | sed 's/^/F: /' || TF=1
[ $TF = 0 ] && echo "TOTAL: OK" || { echo "TOTAL: FAILURES"; exit 1; }

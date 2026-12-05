#!/bin/bash
# Local PG17 harness for v39 (auth lockdown). Never touches live Supabase.
#   A: main chain (social .. v31) on top of tests/supabase_default_privs_stub.sql (Supabase's default grants to anon)
#      -> schema fingerprint FPa + privilege matrix Ma; BEFORE scenarios prove anon can call the six audited functions
#      (and the audit-missed helpers) today.
#   B: A + v39 applied 3x -> fingerprint identical each time; scope check: only the 57 function ACLs, the six bodies and the
#      community_variations policy/SELECT change; matrix check: authenticated + service_role access unchanged for every
#      function, anon false everywhere, PUBLIC closed, bodies unchanged except the six. AFTER scenarios (anon 42501 on every
#      public function, authenticated still works, guards, triggers fire without EXECUTE).
#   C: B + rollback (applied 2x) -> fingerprint == FPa and the whole matrix == Ma (exact prior grants and bodies).
#   D: C + v39 again -> fingerprint == B's (round trip).
#   E: regression: the v24..v31 scenario files on A vs on A + v39; the only differences allowed are the signed-out
#      claim preview and the signed-out calls that now stop at the grant.
#   G: optional defaults file (new functions stop auto-granting EXECUTE to anon) + its rollback.
#   F: static safeupdate scan of the v39 files.
# Env: PGDATA_V39 (/tmp/pgv39), PGPORT_V39 (54349), OUT_V39 (/tmp). SAFEUPDATE=1: scenarios run as login role
# authenticator with pg-safeupdate preloaded (PostgREST-like; every DELETE/UPDATE needs a WHERE). Exits 1 on any unexpected result.
set -e
cd "$(dirname "$0")/.."
B=${PGBIN:-/usr/lib/postgresql/17/bin}; [ -x "$B/initdb" ] || B=/tmp/pgdeb/root/usr/lib/postgresql/17/bin
D=${PGDATA_V39:-/tmp/pgv39}; PORT=${PGPORT_V39:-54349}; O=${OUT_V39:-/tmp}; mkdir -p $O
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
}
ap() { $PQ -d $1 -f $2 >/dev/null 2>$O/v39_err.txt || { cat $O/v39_err.txt; echo "apply $2 failed in $1"; exit 1; }; }
fp() { $PQ -d $1 -tAc "$FP"; }
mx() { $PQ -d $1 -tA -f tests/v39_privilege_matrix.sql; }
count() { echo "PASS=$(grep -cE "^(psql:.*NOTICE:  )?PASS: " $1) FAIL=$(grep -cE "^(psql:.*NOTICE:  )?FAIL: " $1)"; }
TF=0
M=supabase_v39_auth_lockdown.sql; RB=supabase_v39_auth_lockdown_rollback.sql
SIX="get_variation_popularity list_community_variations preview_participant_claim publish_custom_variation record_game_play submit_game_request"

# ---- A: before
mkdb a; FPa=$(fp a); mx a > $O/v39_ma.txt
echo "A: main chain + default privileges: anon can execute $(grep -cE '^[^|]+[|]t[|]' $O/v39_ma.txt) of $(grep -cE '^[^|]+[|][tf][|][tf][|][tf][|][tf][|]' $O/v39_ma.txt) public functions"
mkdb a2
psql -h /tmp -p $PORT -U $SU -d a2 -v ON_ERROR_STOP=1 -f tests/v39_before_scenarios.sql > $O/v39_before_out.txt 2>&1 || { tail -20 $O/v39_before_out.txt; echo "before scenarios aborted"; TF=1; }
grep -E "FAIL: " $O/v39_before_out.txt || true
echo "A: BEFORE scenarios ($SU): $(count $O/v39_before_out.txt)"; grep -E "^NOTE:" $O/v39_before_out.txt | sed 's/^/   /' | cut -c1-220
[ "$(grep -cE '^FAIL: ' $O/v39_before_out.txt)" = 0 ] && [ "$(grep -cE '^PASS: ' $O/v39_before_out.txt)" -eq 14 ] || TF=1

# ---- B: after, idempotent, scope
mkdb b; ap b $M; FPb1=$(fp b); ap b $M; FPb2=$(fp b); ap b $M; FPb3=$(fp b)
[ "$FPb1" = "$FPb2" ] && [ "$FPb2" = "$FPb3" ] && echo "B: v39 applied 3x, schema fingerprint identical" || { echo "FAIL: v39 not idempotent"; TF=1; }
$PQ -d a -tAc "$LST" | sort > $O/v39_a.txt; $PQ -d b -tAc "$LST" | sort > $O/v39_b.txt
CH=$(diff $O/v39_a.txt $O/v39_b.txt | grep -E '^[<>]' | sed -E 's/^[<>] ([a-z]):([^:(]*).*/\1:\2/' | sort -u | wc -l)
NONF=$(diff $O/v39_a.txt $O/v39_b.txt | grep -E '^[<>] [^f]:' | sed -E 's/^[<>] g:([^:]*):.*/g:\1/; s/^[<>] p:([^:]*):.*/p:\1/' | sort -u | tr '\n' ' ')
[ "$NONF" = "g:community_variations p:public.community_variations.community_variations_public_select " ] && echo "B: scope check: outside functions only the community_variations table ACL and its select policy change" || { echo "FAIL: unexpected non-function change: $NONF"; TF=1; }
mx b > $O/v39_mb.txt
python3 - $O/v39_ma.txt $O/v39_mb.txt "$SIX" <<'PY' || TF=1
import sys
def load(p):
    d={}
    for l in open(p):
        l=l.rstrip('\n').split('|')
        if len(l)==6 and l[1] in ('t','f'): d[l[0]]=l[1:]
    return d
a,b=load(sys.argv[1]),load(sys.argv[2]); six=set(sys.argv[3].split())
bad=[]
if set(a)!=set(b): bad.append('function set differs')
anon_before=[k for k in a if a[k][0]=='t']
for k in a:
    if b[k][0]!='f': bad.append('anon still t: '+k)
    if b[k][3]=='t': bad.append('PUBLIC still granted: '+k)
    if a[k][1]!=b[k][1] or a[k][2]!=b[k][2]: bad.append('authenticated/service_role changed: '+k)
changed={k.split('(')[0] for k in a if a[k][4]!=b[k][4]}
if changed!=six: bad.append('bodies changed: %s expected %s'%(sorted(changed),sorted(six)))
print('B: matrix: %d functions; anon %d -> 0; PUBLIC closed on %d; authenticated and service_role unchanged on all; bodies changed only for %s'%(len(a),len(anon_before),sum(1 for k in a if a[k][3]=='t'),sorted(changed)))
for x in bad: print('FAIL: matrix:',x)
sys.exit(1 if bad else 0)
PY
mkdb b2; ap b2 $M
psql -h /tmp -p $PORT -U $SU -d b2 -v ON_ERROR_STOP=1 -f tests/v39_after_scenarios.sql > $O/v39_after_out.txt 2>&1 || { tail -20 $O/v39_after_out.txt; echo "after scenarios aborted"; TF=1; }
grep -E "FAIL: " $O/v39_after_out.txt || true
echo "B: AFTER scenarios ($SU): $(count $O/v39_after_out.txt)"; grep -E "^NOTE:|NOTICE:  PASS: anon gets" $O/v39_after_out.txt | sed 's/^/   /' | cut -c1-200
[ "$(grep -cE '^FAIL: ' $O/v39_after_out.txt)" = 0 ] && [ "$(grep -cE '^(psql:.*NOTICE:  )?PASS: ' $O/v39_after_out.txt)" -eq 57 ] || TF=1

# ---- C/D: rollback
mkdb c; ap c $M; ap c $RB; ap c $RB
[ "$(fp c)" = "$FPa" ] && echo "C: after rollback (x2) schema fingerprint identical to the main chain" || { echo "FAIL: rollback does not restore the prior schema"; TF=1; }
mx c > $O/v39_mc.txt
cmp -s $O/v39_ma.txt $O/v39_mc.txt && echo "C: after rollback the whole privilege matrix (anon/authenticated/service_role/PUBLIC + every body md5) equals the prior one" || { echo "FAIL: rollback matrix differs"; diff $O/v39_ma.txt $O/v39_mc.txt | head; TF=1; }
ap c $M
[ "$(fp c)" = "$FPb3" ] && echo "D: v39 -> rollback -> v39 round trip identical" || { echo "FAIL: round trip differs"; TF=1; }

# ---- G: optional defaults file (new functions stop auto-granting to anon)
DF=supabase_v39_auth_lockdown_defaults.sql; DR=supabase_v39_auth_lockdown_defaults_rollback.sql
DAQ="select coalesce(string_agg(a.grantee::regrole::text||':'||a.privilege_type, ',' order by a.grantee::regrole::text), '') from pg_default_acl d, aclexplode(d.defaclacl) a where d.defaclobjtype='f' and d.defaclnamespace='public'::regnamespace"
mkdb g; ap g $M; DA0=$($PQ -d g -tAc "$DAQ")
for i in 1 2 3; do ap g $DF; done; DA1=$($PQ -d g -tAc "$DAQ")
$PQ -d g -c "create function public.g_new1() returns int language sql as 'select 1'; revoke all on function public.g_new1() from public; grant execute on function public.g_new1() to authenticated; create function public.g_new2() returns int language sql as 'select 1'"
N1=$($PQ -d g -tAc "select has_function_privilege('anon','public.g_new1()','execute')::int::text||has_function_privilege('authenticated','public.g_new1()','execute')::int::text||has_function_privilege('service_role','public.g_new1()','execute')::int::text")
N2=$($PQ -d g -tAc "select has_function_privilege('anon','public.g_new2()','execute')::int")
case "$DA0" in *anon:EXECUTE*) :;; *) echo "FAIL: G: expected the anon default before the defaults file: $DA0"; TF=1;; esac
case "$DA1" in *anon:EXECUTE*) echo "FAIL: G: anon default still present: $DA1"; TF=1;; *authenticated:EXECUTE*service_role:EXECUTE*) :;; *) echo "FAIL: G: authenticated/service_role defaults changed: $DA1"; TF=1;; esac
[ "$N1" = "011" ] && echo "G: defaults file (x3): a new function written in house style (revoke from public, grant to authenticated) is closed to anon; authenticated and service_role defaults kept" || { echo "FAIL: G: new function privileges $N1"; TF=1; }
[ "$N2" = "1" ] && echo "G: documented limit confirmed: a new function WITHOUT 'revoke ... from public' is still callable by anon through PUBLIC (v39 assertion + matrix catch it)" || { echo "FAIL: G: PUBLIC limit $N2"; TF=1; }
ap g $DR; ap g $DR
[ "$($PQ -d g -tAc "$DAQ")" = "$DA0" ] && echo "G: defaults rollback (x2) restores the prior default privileges exactly" || { echo "FAIL: G: defaults rollback"; TF=1; }
$PQ -d g -c "create function public.g_new3() returns int language sql as 'select 1'; revoke all on function public.g_new3() from public; grant execute on function public.g_new3() to authenticated"
[ "$($PQ -d g -tAc "select has_function_privilege('anon','public.g_new3()','execute')")" = "t" ] && echo "G: after the defaults rollback new functions are anon-callable again (Supabase default restored)" || { echo "FAIL: G: rollback did not restore the default"; TF=1; }

# ---- E: regression of the older scenario suites (full chain), without vs with v39
declare -A EXPD=([v24_sql]=1 [v26_sql]=2 [v28_sql]=2)
SAFEUPDATE_FAILS_OK=""
for s in v24_sql v25_sql v26_sql v27_sql v28_sql v29_sql v29_1_safeupdate v30_sql v30_friend_games v30_jpg_thumbs v30_feed v30_1_feed_own v31_photo_sweep; do
  sf=tests/${s}_scenarios.sql; [ -f $sf ] || continue
  n=$(echo $s | tr -c 'a-z0-9\n' '_')
  mkdb r0_$n; mkdb r1_$n; ap r1_$n $M
  RU=$SU; case $n in v24_sql|v25_sql|v26_sql|v27_sql|v28_sql) RU=postgres;; esac   # v24..v28 files have unqualified DELETEs (pre-safeupdate)
  psql -h /tmp -p $PORT -U $RU -d r0_$n -v ON_ERROR_STOP=0 -f $sf > $O/v39_reg0_$n.txt 2>&1 || true
  sf1=$sf
  # v24/v26/v28 call the now-closed functions as `set role anon` and would stop at the grant. For the with-v39 run those blocks
  # run as the authenticated role with no user id instead: same signed-out call, but it reaches the body guard.
  case $n in v24_sql|v26_sql|v28_sql) sf1=$O/v39_conv_$n.sql; sed 's/^set role anon;/set role authenticated;/' $sf > $sf1;; esac
  psql -h /tmp -p $PORT -U $RU -d r1_$n -v ON_ERROR_STOP=0 -f $sf1 > $O/v39_reg1_$n.txt 2>&1 || true
  norm() { grep -vE "^(SET|RESET|$)" $1 | sed -E 's/^psql:[^:]*:[0-9]+: //'; }
  d=$(diff <(norm $O/v39_reg0_$n.txt) <(norm $O/v39_reg1_$n.txt) | grep -cE '^[<>]' || true)
  diff <(norm $O/v39_reg0_$n.txt) <(norm $O/v39_reg1_$n.txt) > $O/v39_regdiff_$n.txt || true
  echo "E: $n: without v39 $(count $O/v39_reg0_$n.txt) | with v39 $(count $O/v39_reg1_$n.txt) | differing lines: $d (expected ${EXPD[$n]:-0})"
  [ "$d" = "${EXPD[$n]:-0}" ] || { echo "FAIL: unexpected regression difference in $n (see $O/v39_regdiff_$n.txt)"; TF=1; }
done
# Expected differences (all explained in docs/briefs/v39-auth-lockdown.md): v24 T6 (anon claim preview now refused),
# v26 "anon SELECT user_favorites denied" (an artifact of running that block as authenticated), v28 "create_participant_claim
# grants: anon=no" (FAILS without v39 under live-like default privileges, PASSES with v39).
# F: static safeupdate scan
node tests/safeupdate_scan.js supabase_v39_auth_lockdown.sql supabase_v39_auth_lockdown_rollback.sql supabase_v39_auth_lockdown_defaults.sql supabase_v39_auth_lockdown_defaults_rollback.sql | sed 's/^/F: /' || TF=1
[ $TF = 0 ] && echo "TOTAL: OK" || { echo "TOTAL: FAILURES"; exit 1; }

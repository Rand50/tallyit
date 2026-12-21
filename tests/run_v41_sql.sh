#!/bin/bash
# Local harness for v41 logged-only admin stats. Never touches live Supabase.
set -e
cd "$(dirname "$0")/.."
if [ -x /usr/lib/postgresql/17/bin/initdb ]; then B=/usr/lib/postgresql/17/bin
elif [ -x /usr/lib/postgresql/16/bin/initdb ]; then B=/usr/lib/postgresql/16/bin
else B=${PGBIN:-/tmp/pgdeb/root/usr/lib/postgresql/17/bin}; fi
D=${PGDATA_V41:-/tmp/pgv41}; PORT=${PGPORT_V41:-54351}; O=${OUT_V41:-/tmp}; mkdir -p "$O"
PQ="psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$B/pg_ctl -D $D stop -m immediate >/dev/null 2>&1 || true
rm -rf $D; $B/initdb -D $D -A trust -U postgres >/dev/null
$B/pg_ctl -D $D -o "-p $PORT -k /tmp -c listen_addresses='' -c wal_level=logical" -l $O/pgv41.log -w start >/dev/null
trap '$B/pg_ctl -D $D stop -m immediate >/dev/null 2>&1; echo "[cluster stopped]"' EXIT
PRIOR="supabase_social_migration.sql supabase_v20_features_migration.sql supabase_v22_migration.sql supabase_v24_player_linking.sql supabase_v24_1_linked_games_sync.sql supabase_v25_admin_drilldown.sql supabase_v26_favorites_game_edit.sql supabase_v27_test_account_exclusion.sql supabase_v28_pgcrypto_search_path.sql supabase_v29_account_deletion.sql supabase_v29_1_safeupdate_fix.sql supabase_v30_game_notes.sql supabase_v30_1_feed_own_posts.sql supabase_v31_photo_sweep.sql supabase_v38_game_feedback.sql supabase_v40_feed_interactions.sql"
$PQ -c "create database v41" postgres
$PQ -d v41 -f tests/supabase_auth_stub.sql >/dev/null
$PQ -d v41 -f tests/supabase_storage_stub.sql >/dev/null
$PQ -d v41 -c "create publication supabase_realtime" >/dev/null
for f in $PRIOR; do echo "apply $f"; $PQ -d v41 -f $f >/dev/null; done
echo "apply v41 (1st)"; $PQ -d v41 -f supabase_v41_admin_stats_logged_only.sql >/dev/null
echo "apply v41 (2nd, idempotency)"; $PQ -d v41 -f supabase_v41_admin_stats_logged_only.sql >/dev/null
echo "apply v41 (3rd)"; $PQ -d v41 -f supabase_v41_admin_stats_logged_only.sql >/dev/null
echo "--- scenarios"
psql -h /tmp -p $PORT -U postgres -d v41 -v ON_ERROR_STOP=1 -f tests/v41_sql_scenarios.sql 2>&1 | tee $O/v41_sql_out.txt
echo "PASS=$(grep -cE 'PASS: ' $O/v41_sql_out.txt) FAIL=$(grep -cE 'FAIL: ' $O/v41_sql_out.txt)"
# leftover QA row must be gone after the migration (scenarios re-insert it, then we re-apply)
$PQ -d v41 -c "insert into public.games (id, client_game_id, created_by, game_type, winner, payload, ended_at) values ('58ca09d7-35c6-4ff5-a849-94e5bc1b4ad4','g_qa_leftover',null,'nertz','QA Test','{}', now()) on conflict (id) do nothing;"
$PQ -d v41 -f supabase_v41_admin_stats_logged_only.sql >/dev/null
LEFT=$($PQ -d v41 -tAc "select count(*) from public.games where id = '58ca09d7-35c6-4ff5-a849-94e5bc1b4ad4'")
EVENTS=$($PQ -d v41 -tAc "select count(*) from public.game_play_events")
echo "QA leftover remaining=$LEFT play_events=$EVENTS"
[ "$LEFT" = 0 ] && [ "$EVENTS" = 40 ] || { echo "FAIL: QA delete or events table"; exit 1; }
node tests/safeupdate_scan.js supabase_v41_admin_stats_logged_only.sql supabase_v41_admin_stats_logged_only_rollback.sql
if grep -qE 'FAIL: ' $O/v41_sql_out.txt; then echo "TOTAL: FAILURES"; exit 1; fi
echo "TOTAL: OK"

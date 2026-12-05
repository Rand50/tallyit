# v39 auth lockdown: revoke-only, built against the live privilege state

Branch `backend/auth-lockdown`. **Not applied.** Only Release & QA applies SQL to live, and only after Rand gives the go in his own words through Manager.

Rand's rule (Dec 5, 2026, 1:38 PM ET): nobody uses the app unless they are signed in.

**This replaces the first v39 draft (b05139c) and the v40 draft, which was never pushed.** Release & QA's read-only capture of live (Dec 5, ~2:16 PM ET) showed two problems with the first draft:
- It would have **widened** live access. It granted `authenticated` EXECUTE on 8 owner-only helpers, including `_v24_apply_link`, which would have reopened the seat hijack that live already blocks. It also granted `service_role` EXECUTE on 29 functions.
- Its rollback would have given anon 29 functions that anon never had.

The repo's migration chain does not reproduce live's grants, so live is the reference. A copy of the capture is in `tests/fixtures/v39_live_privilege_matrix_pre.json`.

## Files

| File | Run as | What it does |
|---|---|---|
| `supabase_v39_auth_lockdown.sql` | postgres (normal migration) | Takes access away only. Its only GRANTs are the 4 in section 3. |
| `supabase_v39_auth_lockdown_rollback.sql` | postgres | Restores exactly the live snapshot. |
| `supabase_v39_auth_lockdown_privileged.sql` | **supabase_admin only**, optional, needs a separate go | Changes supabase_admin's default privileges and pg_net access. Refuses to run as postgres. |
| `supabase_v39_auth_lockdown_privileged_rollback.sql` | supabase_admin | Exact restore of what the privileged file changed. |
| `tests/run_v39_sql.sh` (needs `chmod +x`) | local only | PG17 harness, stock and `SAFEUPDATE=1`. |
| `tests/v39_privilege_matrix.sql` + `tests/v39_privilege_matrix_extra.sql` | read-only, safe on live | The same queries QA used for the capture. |
| `tests/v39_matrix_json.py` | local or QA | Runs both matrix files and writes JSON in the same shape as `privilege_matrix_pre.json`. |
| `tests/v39_widening_diff.py` | local or QA | `equal` / `nowiden` diff against the live snapshot. |
| `tests/v39_live_seed.py` | local only | Sets a local database to the live privilege state. |
| `tests/fixtures/v39_after_privilege_matrix_local.json` | n/a | The local after-state, for QA to diff. |
| `tests/fixtures/v39_live_functiondefs.json` | n/a | Live definitions of the three v22 audited functions (QA, 2:39 PM ET). |

Removed from the branch: the old `supabase_v39_auth_lockdown_defaults.sql` and its rollback (replaced by the privileged file). The v40 files were never pushed.

## What the migration does

### Section 0: precheck

- All 28 functions must exist.
- Each of the 3 bodies it replaces must have exactly the live md5 or the guarded md5. Otherwise it stops with P0001 and changes nothing.

### Section 1: body guards

All six audited functions get a signed-out guard: `auth.uid() is null` returns `{ok:false, error:'not_signed_in'}`, or no rows for the set-returning `list_community_variations`.

- **`record_game_play`, `get_variation_popularity`, `preview_participant_claim`:** the live body equals the repo body (md5 verified), so the guard is added to the repo text.
- **`submit_game_request`, `publish_custom_variation`, `list_community_variations`:** built from the **live definitions** Release & QA captured read-only at 2:39 PM ET Dec 5 (copy in `tests/fixtures/v39_live_functiondefs.json`; live has exactly one overload of each). Each new body is the live body byte-for-byte plus only the guard lines:
  - `list_community_variations`: one added line after `where cv.is_hidden = false`: `and (select auth.uid()) is not null  -- v39: signed-in only` (the same approach as `get_variation_popularity`).
  - `submit_game_request`, `publish_custom_variation`: four added lines right after `begin` (the comment, `if auth.uid() is null then`, `return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');`, `end if;`), the same as `record_game_play`.
  - Live stores these three bodies with **CRLF line endings** (saved from the dashboard). That is why their md5 differed from the repo. The migration and rollback keep the files LF-only and run `execute replace($def$...$def$, chr(10), chr(13)||chr(10))`, so the stored bodies are the exact live bytes. Header whitespace is not stored; `pg_get_functiondef` regenerates it.
  - CREATE OR REPLACE keeps the signature, return type, SECURITY DEFINER, `search_path`, volatility, owner and grants. Harness check L shows each body differs from live only by the guard lines (+1 / +4 / +4, nothing removed, CRLF kept).
- **Precheck:** each of the six bodies must have exactly the live md5 or the guarded md5. Otherwise the migration stops with P0001 and changes nothing.

| Function | Live md5 | Guarded md5 |
|---|---|---|
| list_community_variations(text) | 437973712dfb1d89b12647f1d9e358b3 | 8abab9d81fa711a6052667e1de29d6b5 |
| publish_custom_variation(...) | 9fd70ce990a857ad4de9fb9f5e3847eb | 0a4a06916c5759b9cf7899dffc67fcbe |
| submit_game_request(text,text,text) | 5fa0b73bdca774d429ac4ae2d4b79b79 | 863c667d370ac9b8618c267b867e406e |

Out of scope: three non-audited v22 functions whose live md5 also differs from the repo (probably CRLF too), and whose live text was not captured: `dismiss_built_notification(uuid)`, `get_my_built_notifications()`, `moderate_community_variation(uuid,boolean)`. v39 changes neither their bodies nor their grants (they are authenticated-only on live). They are the only body exclusion in the before/rollback comparisons.

### Section 2: the 28 anon-callable functions on live

Each gets `REVOKE EXECUTE ... FROM PUBLIC, anon`, by full signature.

- **12 had an explicit anon grant.** `authenticated` keeps its own explicit grant on these:
  - `get_game_detail(uuid)`, `get_my_favorites()`, `get_variation_popularity(text)`, `is_admin()`
  - `list_community_variations(text)`, `preview_participant_claim(text)`
  - `publish_custom_variation(text,text,text,jsonb,jsonb,text)`, `record_game_play(text,text,integer)`
  - `set_my_favorites(text[])`, `submit_game_request(text,text,text)`, `toggle_favorite(text)`
  - `update_game_record(uuid,jsonb,timestamp with time zone)`
- **16 were open through PUBLIC.** On live their ACL was NULL, which means the built-in default (PUBLIC + owner):
  - Trigger functions (5): `_v24_games_apply_links()`, `_v24_participant_apply_link()`, `_v26_games_guard_edit_cols()`, `_v30_games_guard_posted()`, `handle_new_user_profile()`
  - Helpers: `_v24_name_key(text)`, `_v24_payload_strip_user(jsonb,uuid)`, `_v24_try_uuid(text)`, `_v26_fav_key(text)`, `derive_display_name(jsonb,text)`, `generate_friend_code(text)`, `is_game_participant(uuid,uuid)`
  - RLS policy helpers: `can_view_game(uuid,uuid)`, `can_view_profile(uuid,uuid)`, `is_group_member(uuid,uuid)`, `is_group_owner(uuid,uuid)`

### Section 3: the only GRANTs (signed-in access kept, never widened)

For the 16 PUBLIC functions, PUBLIC was authenticated's only path. Revoking it would break four RLS policy helpers, because policy expressions run as the querying role and need EXECUTE even on SECURITY DEFINER functions.

| Function | Used by |
|---|---|
| `can_view_game(uuid,uuid)` | `games_select_shared`, `game_participants_select_shared` |
| `can_view_profile(uuid,uuid)` | `profiles_select_visible` |
| `is_group_member(uuid,uuid)` | `games_insert_creator`, `groups_select_member`, `group_members_select_member` |
| `is_group_owner(uuid,uuid)` | `group_members_insert_owner` / `_delete_self_or_owner` / `_select_member`, `groups_update_owner` |

`authenticated` is granted EXECUTE on exactly these four. That is the same effective access it has on live today. The widening diff reports these as "explicit grant replacing the PUBLIC path" and the harness requires exactly 4.

Nothing is granted for the other 12:
- **Trigger functions** fire without EXECUTE. The harness proves this: a role with no EXECUTE inserts into `auth.users`, and `handle_new_user_profile` creates the profile with a friend code. Signed-in game inserts, updates and seat inserts fire the 4 games/participant triggers.
- **The other 7 helpers** are only called from SECURITY DEFINER functions owned by postgres. Call graph:
  - `generate_friend_code` and `derive_display_name` ← `ensure_my_profile`, `handle_new_user_profile`
  - `is_game_participant` ← `can_view_game`
  - `_v26_fav_key` ← `set_my_favorites`, `toggle_favorite`
  - `_v24_name_key`, `_v24_try_uuid` and `_v24_payload_strip_user` ← the v24/v26/v29 definer RPCs, plus two INVOKER helpers (`_v29_payload_anon`, `_v26_sanitize_payload_users`). Those two are postgres-only on live, so they only ever run as postgres.
- **No client code calls any of the 16.** Searched `game_tracker.html`, `auth.html`, `index.html`, `social-auth.js`, `sw.js`, `v3/`, `supabase/functions/`: no `rpc('<name>')`. The generic `client.rpc(name, …)` wrappers are only fed the names in the rpc list.
- **service_role** loses the PUBLIC path on all 16. That narrows access. It bypasses RLS, and the edge functions call only `sweep_photos_*` and the auth admin API.

### Section 4: anon has no table privileges

- `REVOKE ALL ON ALL TABLES` (and sequences) in public `FROM anon`.
  - Live gave anon `TRUNCATE/REFERENCES/TRIGGER/MAINTAIN` on 12 tables, plus SELECT on `community_variations`.
- The `community_variations_public_select` policy is narrowed to `authenticated`.
- No client reads that table directly; only the RPCs do.

### Section 5: score_history

**Decision: tighten, not drop.** The table is still in use:
- the legacy sync in `game_tracker.html` (select/upsert of the caller's own row, about lines 25859/25882)
- `social-auth.js:1146` and `v3/social_auth.js:1387` (select own history)
- `v3/engine.js:242/265`
- `pwtest/test3.js`
- the v29 account deletion (`delete ... where user_id = p_uid`)

The live row count is unknown, so dropping it would risk data loss.

What the migration does:
- Removes the live policy `"allow all"` (`FOR ALL TO public USING (true) WITH CHECK (true)`). That policy let any signed-in user read and overwrite every row.
- Ensures owner-only policies for authenticated. It creates `score_history_v39_{select,insert,update,delete}_own` with `user_id = (select auth.uid())` only where the repo's `score_history_*_own` policy is missing. Live may or may not have those; the capture only lists anon/public policies.
- Changes no data.

### Section 6: assertions

After the migration:
- anon executes 0 public functions.
- The 4 policy helpers are still executable by authenticated.
- The 8 owner-only helpers are not executable by any client role.
- No relation in public grants anything to anon or PUBLIC.
- No public policy names anon or PUBLIC.

### Not touched

- The 8 owner-only helpers: `_v24_apply_link`, `_v24_are_friends`, `_v24_my_name_keys`, `_v24_payload_with_links`, `_v24_resolve_participant`, `_v26_favs_json`, `_v26_game_json`, `_v26_sanitize_payload_users`. They are postgres-only on live and get no grants.
- Every other authenticated / service_role grant.
- Storage (the 3 `game_photos_*` policies are still authenticated-only).
- postgres's default privileges.

## Optional privileged file (supabase_admin)

### Default privileges

In the live capture, the only public-schema default that gives anon anything is **supabase_admin's**: functions `anon=X`, tables `anon=arwdDxtm`, sequences `anon=rwU`. postgres's defaults stay as they are, as briefed:
- functions: postgres only
- sequences: postgres only
- tables: `anon=Dxtm`

The file revokes anon from supabase_admin's three defaults.

`ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin` requires membership in supabase_admin. On hosted Supabase the postgres role is not a member, so this cannot run in the normal migration. The file checks `pg_has_role(current_user,'supabase_admin','MEMBER')` and stops with 42501 otherwise. If we cannot get that role, skip the file; the main migration does not depend on it.

Limits:
- It only affects objects supabase_admin creates later.
- It cannot remove PostgreSQL's global EXECUTE-to-PUBLIC default for new functions.
- postgres's table default still gives anon `Dxtm` on new tables, so new-table migrations must keep revoking anon (v38 does).

### pg_net

Live lets anon and authenticated EXECUTE all `net.*` functions. Nothing needs that:
- No client code, policy, or function running as those roles calls `net.*`.
- The repo's only caller is the v31 nightly cron command (`supabase_v31_photo_sweep_cron.sql`), which pg_cron runs as postgres.
- PostgREST exposes only `public, graphql_public`.

The file revokes anon/authenticated EXECUTE on `net.http_get`, `net.http_post` and `net.http_delete`. Supabase grants those explicitly (`extensions.grant_pg_net_access`, grantor supabase_admin). If live reaches them through PUBLIC instead, the revoke is a no-op and the file prints a NOTICE. The other `net.*` internals are left alone.

## Harness results (`tests/run_v39_sql.sh`, PG17, both modes green)

Every database is the main chain plus `tests/v39_live_seed.py`, which applies the live snapshot: function/table ACLs, the two anon/public policies, the public defaults of postgres and supabase_admin, and a pg_net stand-in.

| Section | Result (stock and `SAFEUPDATE=1`) |
|---|---|
| A: before vs live snapshot | `equal: 0 differences`, including the md5s of the three bodies built from the live capture. The only exclusion is the 3 out-of-scope v22 bodies above. The diff tool's self-test catches an injected `_v24_apply_link` grant. BEFORE scenarios 11/11. |
| B: v39 applied ×3 | Fingerprint identical. Scope check: only the 28 functions (6 guarded bodies), 2 policies and 12 table ACLs change. **After vs live: 0 widenings, exactly 4 explicit grants replacing a PUBLIC path, 44 narrowings.** AFTER scenarios 58/58. |
| L: live-based bodies | Diff vs live is only the guard lines: +1 / +4 / +4, nothing removed. |
| C: rollback ×2 | `equal: 0 differences` vs live, including the three live-captured bodies. Fingerprint equals before. |
| D: v39 → rollback → v39 | Identical. |
| S: score_history without repo policies | v39 creates the 4 `score_history_v39_*`. Rollback restores exactly `"allow all"`. |
| P: precheck | Refuses an unexpected `record_game_play` body and changes nothing. |
| G: privileged file | Refused for a non-supabase_admin role. As supabase_admin ×2 it works on defaults, new objects and pg_net. Rollback ×2 is exact. |
| O: with v38 | v38 → v39 and v39 → v38: anon has 0 functions and 0 table privileges. |
| E: regression (v24–v31 suites) | Unchanged, except v24 T6: a signed-out claim preview now returns `not_signed_in`. |
| F: safeupdate scan | Clean. |

AFTER scenarios cover:
- the anon 42501 sweep over all 28
- triggers firing without EXECUTE (sign-up, game insert/update, seats)
- RLS helper policies (group, games, seats, profiles)
- friends: lookup, request, accept, list
- feed and friend games
- claim: create, preview, claim, suggested claim
- favorites
- the six guarded bodies: signed in they work (including submit_game_request, publish_custom_variation, list_community_variations); with no user they return not_signed_in or no rows and write nothing; anon gets 42501
- score_history owner-only behaviour
- anon 42501 on every table (select/insert/truncate)
- storage unchanged

## Release & QA plan

1. **Baseline (read-only).** Re-run the capture (`tests/v39_privilege_matrix.sql` + `tests/v39_privilege_matrix_extra.sql`, or `python3 tests/v39_matrix_json.py "<psql cmd>"`). Diff it with `python3 tests/v39_widening_diff.py <capture> tests/fixtures/v39_live_privilege_matrix_pre.json equal`; it must show 0 differences. If live changed, stop and report back.
2. **Also read-only:** `select policyname, roles, cmd from pg_policies where tablename='score_history';` This tells us whether the repo's owner policies exist on live.
3. **Dry run.** `BEGIN; \i supabase_v39_auth_lockdown.sql; <capture queries>; ROLLBACK;` The file's own assertions must pass. Save the in-transaction capture as JSON and run `v39_widening_diff.py <live_pre.json> <dry_run.json> nowiden --expect-explicit 4`; it must show 0 widenings.
4. **Apply** with Rand's own words: `\i supabase_v39_auth_lockdown.sql`. Then capture again and run `nowiden --expect-explicit 4`.
5. **REST checks:**
   - With the publishable key and no session, `/rest/v1/rpc/is_admin` and `/rest/v1/community_variations` → 401.
   - Signed in: the feed, a group game save, a claim link and favorites all work.
   - The legacy sync no longer logs score_history errors for the user's own row.
6. **Optional privileged file:** only if someone can run SQL as supabase_admin, and with a separate go.

## Rollback

`supabase_v39_auth_lockdown_rollback.sql` (as postgres) restores exactly the captured live state:
- the 6 prior bodies, md5-checked (the three from the live capture byte-for-byte, CRLF included)
- the 12 anon grants
- PUBLIC on the 16 functions, and no explicit authenticated grant on the 4
- anon's table privileges (including MAINTAIN, PG17 as on live)
- the policy roles on `community_variations`
- `"allow all"` on score_history, removing only the `score_history_v39_*` policies

It re-opens anon access on purpose, so run it only with Rand's own words. The harness diffs it against the snapshot with 0 differences.

One cosmetic difference: on live the 16 PUBLIC functions had a NULL ACL. After rollback the same privileges are stored explicitly (`=X/postgres,postgres=X/postgres`), and effective access is identical.

`supabase_v39_auth_lockdown_privileged_rollback.sql` (as supabase_admin) restores supabase_admin's anon defaults and the pg_net grants.

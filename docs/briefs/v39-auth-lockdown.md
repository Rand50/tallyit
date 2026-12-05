# v39 auth lockdown (anon cannot execute any public function)

Branch `backend/auth-lockdown` (base main 2c6698e = live SQL through v31). Built 2026-12-05 for Rand's rule
(1:38 PM ET): nobody uses the app unless signed in. Source: UI's audit `/workspace/auth-audit/REPORT.md`
(six anon-callable functions). **Nothing here has touched live.** Live SQL needs Rand's own words, through
Manager. Release & QA is the only operator.

## What it does

After `supabase_v39_auth_lockdown.sql`, the `anon` role (the publishable key with no session) can execute **no**
function in schema `public` and cannot read `community_variations`. Over `/rest/v1/rpc/<fn>` that is HTTP 401
with SQLSTATE 42501 "permission denied for function <fn>" (PostgREST maps 42501 to 401 for the anon role).
`authenticated` and `service_role` keep exactly the access they have today. No data changes. No new RPC.

## Why 57 functions, not six

Supabase's default privileges grant EXECUTE on every function the migration role creates in `public` to
`anon`, `authenticated` and `service_role`. `revoke ... from public` (the house style) does not remove that direct
anon grant. So besides the six audited functions and six more the repo granted to anon on purpose, 45 functions
were reachable by anon only through the defaults (checked by building the whole chain on PG17 with
`tests/supabase_default_privs_stub.sql`, which mirrors those defaults; the harness asserts the counts).
**Live must be confirmed read-only first:** `tests/v39_privilege_matrix.sql` (SELECT only).

## The six audited functions

| Function (exact signature) | Before | After | Anon | Why |
|---|---|---|---|---|
| `submit_game_request(text,text,text)` | anon+authenticated+service_role | authenticated+service_role | closed | No signed-out UI (v22_backend.js:219, v20_backend.js:279 run in the signed-in app). Body accepted a signed-out caller and stored a guest email; guard added. |
| `record_game_play(text,text,integer)` | anon+authenticated+service_role | authenticated+service_role | closed | Anon could insert play events (user_id null) and inflate popularity. Guard added. |
| `get_variation_popularity(text)` | anon+authenticated+service_role | authenticated+service_role | closed | Play counts readable by anyone. TABLE return cannot carry an error, so the body gets a one-line `where (select auth.uid()) is not null` (no rows when signed out). |
| `publish_custom_variation(text,text,text,jsonb,jsonb,text)` | anon+authenticated+service_role | authenticated+service_role | closed | Anon could publish a public community variation (spam/abuse). Guard added; author name now always comes from a real profile or the typed name. |
| `list_community_variations(text)` | anon+authenticated+service_role | authenticated+service_role | closed | Returned author_id and names of every visible variation to anyone. Same one-line WHERE guard as get_variation_popularity. |
| `preview_participant_claim(text)` | anon+authenticated+service_role | authenticated+service_role | closed | Only caller is the signed-in claim sheet (engine.js:2867 lookupClaim, :2914 v24HandlePendingClaim requires currentUser). A ?claim= link is stored before sign-in and previewed after it, so nothing needs anon. Guard added (code and error not_signed_in). |

Body changes are minimal and proven by diff (everything else in each body is byte-identical to v20/v22/v24):

### submit_game_request
```diff
--- prior
+++ v39
+  -- v39: signed-in only (Rand, 2026-12-05).
+  if auth.uid() is null then
+    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
+  end if;
```
### record_game_play
```diff
--- prior
+++ v39
+  -- v39: signed-in only (Rand, 2026-12-05).
+  if auth.uid() is null then
+    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
+  end if;
```
### get_variation_popularity
```diff
--- prior
+++ v39
-  where (nullif(lower(trim(coalesce(p_game_key, ''))), '') is null
+  where (select auth.uid()) is not null  -- v39: signed-in only
    and (nullif(lower(trim(coalesce(p_game_key, ''))), '') is null
```
### publish_custom_variation
```diff
--- prior
+++ v39
+  -- v39: signed-in only (Rand, 2026-12-05).
+  if auth.uid() is null then
+    return jsonb_build_object('ok', false, 'error', 'not_signed_in', 'message', 'Sign in first.');
+  end if;
```
### list_community_variations
```diff
--- prior
+++ v39
-  where cv.is_hidden = false
+  where (select auth.uid()) is not null  -- v39: signed-in only
    and cv.is_hidden = false
```
### preview_participant_claim
```diff
--- prior
+++ v39
+  -- v39: signed-in only (Rand, 2026-12-05).
+  if auth.uid() is null then
+    return jsonb_build_object('ok', false, 'code', 'not_signed_in', 'error', 'not_signed_in', 'message', 'Sign in first.');
+  end if;
```

## Six more granted to anon on purpose in the repo (closed)

| Function (exact signature) | Before | After | Anon | Why |
|---|---|---|---|---|
| `is_admin()` | anon+authenticated+service_role | authenticated+service_role | closed | Only called after getAuthUser() (v20_backend.js:411-436, account_deletion.js:134-138). Returns false for anon anyway; closed for a clean matrix. Body untouched. |
| `get_my_favorites()` | anon+authenticated+service_role | authenticated+service_role | closed | Already returns not_signed_in; anon grant removed. Body untouched. |
| `set_my_favorites(text[])` | anon+authenticated+service_role | authenticated+service_role | closed | Already returns not_signed_in; anon grant removed. Body untouched. |
| `toggle_favorite(text)` | anon+authenticated+service_role | authenticated+service_role | closed | Already returns not_signed_in; anon grant removed. Body untouched. |
| `get_game_detail(uuid)` | anon+authenticated+service_role | authenticated+service_role | closed | Already returns not_signed_in; anon grant removed. Body untouched. |
| `update_game_record(uuid,jsonb,timestamp with time zone)` | anon+authenticated+service_role | authenticated+service_role | closed | Already returns not_signed_in; anon grant removed. Body untouched. |

## Default-privilege exposures the audit did not list (closed; bodies untouched)

All 45 have no explicit anon grant in the repo. Revoke from PUBLIC and anon, re-grant to authenticated and
service_role (so their state does not depend on the defaults). Safe because every client call is signed in
(repo scan below), the only RLS policy that applied to anon was `community_variations_public_select`
(fixed in D), and firing a trigger does not check EXECUTE (harness proves a role without EXECUTE still fires one).

| Function (exact signature) | Returns | Before | After |
|---|---|---|---|
| `claim_game_participant(text)` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `claim_suggested_participant(uuid)` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `create_participant_claim(uuid,text)` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `dismiss_built_notification(uuid)` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `ensure_my_profile(text)` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | profiles | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `get_admin_stats()` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `get_my_built_notifications()` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | TABLE(id uuid, game_name text, website_u | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `link_game_participant(uuid,text,uuid)` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `list_my_friends()` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | TABLE(friendship_id uuid, requester_id u | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `lookup_profile(text)` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | TABLE(id uuid, display_name text, friend | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `moderate_community_variation(uuid,boolean)` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `remove_friend(uuid)` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `respond_friend_request(uuid,text)` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `send_friend_request(text)` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `suggest_my_unlinked_games()` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | TABLE(game_id uuid, participant_id uuid, | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `unlink_game_participant(uuid,text)` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `update_game_request_status(uuid,text)` (C1: RPC the signed-in client calls; body already checks auth.uid() or is_admin()) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `_v24_apply_link(uuid,text,uuid,uuid,text)` (C2: internal helper / RLS-policy function) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `_v24_are_friends(uuid,uuid)` (C2: internal helper / RLS-policy function) | boolean | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `_v24_my_name_keys(uuid)` (C2: internal helper / RLS-policy function) | TABLE(name_key text, reason text) | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `_v24_name_key(text)` (C2: internal helper / RLS-policy function) | text | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `_v24_payload_strip_user(jsonb,uuid)` (C2: internal helper / RLS-policy function) | jsonb | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `_v24_payload_with_links(jsonb,uuid)` (C2: internal helper / RLS-policy function) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `_v24_resolve_participant(uuid,text)` (C2: internal helper / RLS-policy function) | text | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `_v24_try_uuid(text)` (C2: internal helper / RLS-policy function) | uuid | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `_v26_fav_key(text)` (C2: internal helper / RLS-policy function) | text | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `_v26_favs_json(uuid)` (C2: internal helper / RLS-policy function) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `_v26_game_json(uuid,uuid)` (C2: internal helper / RLS-policy function) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `_v26_sanitize_payload_users(jsonb,uuid[])` (C2: internal helper / RLS-policy function) | jsonb | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `_v30_can_view_game_note(uuid,uuid)` (C2: internal helper / RLS-policy function) | boolean | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `_v30_is_game_recorder(uuid,uuid)` (C2: internal helper / RLS-policy function) | boolean | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `_v30_path_game(text)` (C2: internal helper / RLS-policy function) | uuid | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `_v30_photo_name_ok(text)` (C2: internal helper / RLS-policy function) | boolean | anon (default privilege), authenticated, service_role | authenticated, service_role |
| `can_view_game(uuid,uuid)` (C2: internal helper / RLS-policy function) | boolean | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `can_view_profile(uuid,uuid)` (C2: internal helper / RLS-policy function) | boolean | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `derive_display_name(jsonb,text)` (C2: internal helper / RLS-policy function) | text | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `generate_friend_code(text)` (C2: internal helper / RLS-policy function) | text | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `is_game_participant(uuid,uuid)` (C2: internal helper / RLS-policy function) | boolean | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `is_group_member(uuid,uuid)` (C2: internal helper / RLS-policy function) | boolean | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `is_group_owner(uuid,uuid)` (C2: internal helper / RLS-policy function) | boolean | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `_v24_games_apply_links()` (C3: trigger function) | trigger | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `_v24_participant_apply_link()` (C3: trigger function) | trigger | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `_v26_games_guard_edit_cols()` (C3: trigger function) | trigger | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `_v30_games_guard_posted()` (C3: trigger function) | trigger | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |
| `handle_new_user_profile()` (C3: trigger function) | trigger | anon (default privilege) + PUBLIC, authenticated, service_role | authenticated, service_role |

### D. community_variations
`community_variations_public_select` moves from `to anon, authenticated` to `to authenticated` (same USING clause,
`is_hidden = false or public.is_admin()`), and anon loses table SELECT. Rollback restores both.

## Kept for anon: nothing (justification)

Claim and invite flows capture the link before sign-in and use it after: `?claim=` is saved by
`capturePendingClaimFromUrl` (v3/v24_backend.js:240) and previewed only in `v24HandlePendingClaim`, which returns unless
`currentUser` is set (v3/engine.js:2912), and in the `lookupClaim` sheet inside the signed-in app (engine.js:2867).
`?addFriend=` is handled after sign-in (auth.html:530-544). Sign-in itself uses Supabase Auth, not a public RPC; the
new-user profile trigger `handle_new_user_profile` fires as the auth service and does not need anon EXECUTE.
Every `client.rpc(...)` in auth.html, social-auth.js and v3/*.js runs behind a session (scan of all call sites).

## Client impact

- Signed-in flows: none (harness: every function the client calls still works as `authenticated`).
- Calls made with no session now fail with 42501 (supabase-js error `{code:'42501', message:'permission denied for function ...'}`),
  where they used to succeed (six audited) or return not_signed_in (favorites, detail, update). None of the adapters
  treat 42501 as "migration missing" (v22_backend.js:53-62 matches 42P01, 42883, 42703, PGRST202, PGRST205 and
  "does not exist"), so no latch into local-only mode. The adapters for record_game_play and submit_game_request fall
  back to local results on any error.
- UI (optional, cosmetic): `previewParticipantClaim` passes `requireUser:false` (v24_backend.js:175) and its header says
  "works signed out". Switch to `requireUser:true` and fix the comment so a signed-out call returns `not_signed_in`
  locally instead of a network 401. Nothing else needs to change. UI's session-verification fix from the audit is
  independent and still wanted.
- Old scenario files that assert anon behavior: v24 T6 (anon preview) now fails by design; v26 and v28 anon blocks
  are covered below.

## Findings the audit missed (not all closed by v39)

1. **45 default-privilege exposures** (above): closed here.
2. **Internal SECURITY DEFINER helpers with no auth check were callable by anon and still are by any signed-in user**:
   `_v24_apply_link(game, name_key, user, linked_by, via)` (a signed-in stranger linked themself into another user's
   game seat in the harness, see the NOTE line in the output), `_v26_game_json(game, uid)` (full game JSON for any
   game and user id), `_v26_favs_json(uid)`, `_v24_my_name_keys(uid)` (name keys derived from the account email),
   `_v24_payload_with_links`, `_v24_resolve_participant`, `_v24_are_friends`. Each needs a guessable uuid, so the
   risk is modest, but they should not be RPCs. v39 closes anon only. **Recommend v40:** revoke EXECUTE from
   `authenticated` on exactly these seven; call-graph check shows their only callers are SECURITY DEFINER functions
   (run as the owner) and none is used in an RLS policy. Keep authenticated on the policy functions
   (`can_view_game`, `can_view_profile`, `is_group_member`, `is_group_owner`, `_v30_can_view_game_note`,
   `_v30_is_game_recorder`, `_v30_path_game`, `_v30_photo_name_ok`, `is_admin`).
3. **anon holds all table privileges on all 15 public tables** through the same defaults; only RLS (no anon policy
   except community_variations, now removed) protects them. Recommend v40: `revoke all on all tables in schema public from anon`
   plus a default-privilege revoke for tables and sequences.
4. **Anonymous sign-ins:** if "Allow anonymous sign-ins" is on in Supabase Auth, anonymous users get the `authenticated`
   role and pass every `auth.uid()` guard. Needs a dashboard check by Rand or Release & QA (off is expected).
5. Future functions: optional `supabase_v39_auth_lockdown_defaults.sql` (+ rollback) stops new functions from
   auto-granting to anon (`alter default privileges for role postgres in schema public revoke execute on functions from anon`).
   Needs its own approval. It cannot remove Postgres's PUBLIC default, so keep "revoke all ... from public" in every
   migration; v39's assertion block and `v39_privilege_matrix.sql` catch a miss.

## Files

| File | Purpose |
|---|---|
| `supabase_v39_auth_lockdown.sql` | the migration (idempotent, ends with an assertion that fails the transaction if anon can still execute anything) |
| `supabase_v39_auth_lockdown_rollback.sql` | exact prior grants (PUBLIC included), six prior bodies verbatim, prior policy and anon SELECT |
| `supabase_v39_auth_lockdown_defaults.sql` / `_rollback.sql` | OPTIONAL: future functions stop auto-granting to anon |
| `tests/v39_privilege_matrix.sql` | READ-ONLY matrix: run on live before and after |
| `tests/run_v39_sql.sh`, `tests/v39_common.sql`, `tests/v39_before_scenarios.sql`, `tests/v39_after_scenarios.sql`, `tests/supabase_default_privs_stub.sql` | PG17 harness (stock and `SAFEUPDATE=1`, port 54349) |

Needs `chmod +x tests/run_v39_sql.sh` (the push tool cannot set the exec bit; `bash tests/run_v39_sql.sh` works as is).

## Release & QA dry-run plan (nothing below has been run on live)

0. **Read-only baseline.** Run `tests/v39_privilege_matrix.sql` on live, save the output (this is the exact prior
   state). Expect anon = t on 57 functions (the list in this brief). If live differs, send the differing names to
   Backend before applying (the migration's assertion will also name any function it cannot close). Check Auth setting
   "Allow anonymous sign-ins" is off (finding 4).
1. **REST baseline** with the publishable key and no session: `POST /rest/v1/rpc/get_variation_popularity` (read-only)
   returns 200 today; after apply it must be 401 with code 42501. Do not call the writing RPCs as anon before the
   apply.
2. **Dry run in a transaction:** `BEGIN; \i supabase_v39_auth_lockdown.sql;` run the matrix (every anon = f, authenticated and
   service_role unchanged, PUBLIC = f), `select count(*) from pg_policies where tablename='community_variations' and
   roles = '{authenticated}'` = 1; `ROLLBACK;` then run the matrix again and compare with step 0 (must be identical).
3. **Apply for real** (single transaction; the assertion aborts it if anything is still open), run the matrix, then
   re-apply once (no-op).
4. **REST after:** anon key and no session: `rpc/get_variation_popularity`, `rpc/list_community_variations`,
   `rpc/preview_participant_claim`, `rpc/is_admin` and `GET /rest/v1/community_variations` all 401 (42501). As the QA
   test account (authenticated): `rpc/get_variation_popularity`, `rpc/list_community_variations`, `rpc/is_admin`,
   `rpc/get_my_favorites`, `rpc/preview_participant_claim` with a bad token (`invalid_token`) all 200 with the
   expected body. The writing RPCs (`submit_game_request`, `record_game_play`, `publish_custom_variation`) are
   unchanged for signed-in callers and are proven by the harness; call them live only with the QA account, if at all.
5. **App smoke (signed in, iPhone):** open Play and finish a game, Friends, History, a ?claim= link, community variations
   list, Settings (delete-account availability check uses is_admin). Admin screen for the admin account.
6. **Rollback** (only with Rand's words): `supabase_v39_auth_lockdown_rollback.sql`, then the matrix must equal step 0.
   If step 0 differs from the repo's assumed state, restore from your saved matrix instead.

## Tests (local PG17 with pg-safeupdate; no live access)

`bash tests/run_v39_sql.sh` and `SAFEUPDATE=1 bash tests/run_v39_sql.sh`:

- A: before scenarios 14 PASS / 0 FAIL: anon can call all six audited functions (including publishing a variation) and
  read the audit-missed helpers; 57 of 109 public functions anon-executable, 16 of them through PUBLIC.
- B: v39 applied 3x (fingerprint identical); scope check (only function ACLs, six bodies, one policy, one table ACL change);
  matrix check (anon 57 to 0, authenticated and service_role unchanged on all 109, bodies changed only for the six);
  after scenarios 57 PASS / 0 FAIL: anon 42501 on 21 named calls and on all 99 callable public functions,
  authenticated works for the six audited and the others, guards return not_signed_in / no rows, triggers fire
  without EXECUTE.
- C/D: rollback (x2) restores the schema fingerprint and the whole privilege matrix including every body md5; re-apply is identical.
- G: the optional defaults file and its rollback.
- E regression, with v39 vs without: v25, v27, v29, v30, v30 friend games, v30 jpg thumbs, v30 feed, v30.1, v31 outputs
  identical (0 differing lines). Three expected differences, all explained: v24 `T6 preview=open` is gone (anon claim
  preview refused, by design); v26 "anon SELECT user_favorites denied" flips only because that block runs as the
  authenticated role in the converted copy; v28 "create_participant_claim grants: anon=no" FAILS without v39 under live-like
  default privileges and PASSES with v39.
- F: static safeupdate scan of all four v39 SQL files.
- Order with v38 (feedback): v38 then v39 and v39 then v38 both apply cleanly and leave anon with 0 executable functions (manual check on the v38 branch's SQL, ea0cce5; not part of the harness because v38 is not on main).
- Not tested locally: PostgREST itself (the HTTP 401 mapping above is from PostgREST's documented 42501 handling) and live Supabase.

## Rollback

`supabase_v39_auth_lockdown_rollback.sql` (idempotent) restores the exact prior grants and bodies. It re-opens anon access on purpose
and needs Rand's own words. Nothing in v39 is destructive; no data changes.

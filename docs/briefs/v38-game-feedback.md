# Brief: v38 per-game feedback (backend contract)

Decision:
  Rand, 2026-12-05 1:18 PM ET (relayed by Manager): players can send feedback for each game; it lands in an admin inbox so the games can be tuned. Backend only here: `supabase_v38_game_feedback.sql` (+ rollback), tests, this contract. Branch `backend/v38-feedback` off main 2c6698e. Nothing applied to live; live SQL needs Rand's own words through Manager.

Files:
  `supabase_v38_game_feedback.sql`, `supabase_v38_game_feedback_rollback.sql`, `tests/run_v38_sql.sh` (needs `chmod +x`, the GitHub tool cannot set the bit), `tests/v38_feedback_scenarios.sql`, this file, DECISIONS and BACKLOG lines. No `v3/` file touched.

What it adds:
  Table `public.game_feedback` (RLS on). RPCs `submit_game_feedback`, `admin_list_feedback`, `admin_update_feedback`. Internal: `_v38_feedback_before_write` (trigger), `_v38_feedback_item`. Replaces two functions, additively: `_v29_anonymize_user` (one added step) and `export_my_data` (one added key).

Who can do what:
  - Signed-in user: send feedback (RPC, or a direct insert of their own row, same limits via the trigger), read their own rows. Cannot edit or delete after sending.
  - Admin (`public.is_admin()`, the check every admin RPC uses): read all rows, change status and note through `admin_update_feedback` only. No direct UPDATE or DELETE exists for anyone.
  - Signed out (anon): nothing. `submit_game_feedback` as a signed-in client without a user returns `not_signed_in`; as `anon` PostgREST answers 42501/401. The UI should show the feedback button only when signed in.

RPC 1: submit_game_feedback (authenticated)
  Args (PostgREST named): `p_game_key text` (required, `^[a-z0-9_]{1,40}$`, lower-cased and trimmed by the server; use the app's game id: `catan`, `7wonders`, `flip7`, `carcassonne`, `nertz`, `rummikub`, `hearts`, `ohhell`, `qwirkle`, `spoons`, `aeonsend`, `backgammon`, `tickettoride`, `other`; any new game works with no migration; suggested `app` for app-wide feedback), `p_message text` (required, 1 to 500 characters after trimming), `p_rating int` (optional 1 to 5, send null or omit when not rated), `p_build text` (optional, send the BUILD string, cut to 80), `p_device jsonb` (optional JSON object under 2000 characters, see below), `p_game_id uuid` (optional, the cloud `games.id` when the feedback is about a specific saved game).
  Success: `{ok:true, id, created_at, game_linked}`. `game_linked` is false when `p_game_id` was omitted or ignored.
  Errors (`{ok:false, error, message}`): `not_signed_in`, `invalid_game_key`, `invalid_rating`, `message_required`, `message_too_long`, `rate_limited` (also `retry_after_seconds`, whole seconds until one more is allowed).
  Rate limit: 10 per user per rolling 24 hours. Checked after validation, so a typo does not burn one. Show `message` or a friendly line; do not retry in a loop.
  `p_game_id` rule (decided): the caller must have recorded the game or hold a live seat in it (`deleted_at` null). Otherwise the id is ignored, the feedback is still saved and `game_linked` is false (no error, nothing is lost when a local game has not synced).
  Telemetry is best-effort: `p_build` over 80 chars is cut; `p_device` that is not an object or is over 2000 chars is dropped. Neither fails the submit.
  What to send: `p_build` = the `BUILD` constant (for example `v36-polish-2026-12-04`). `p_device` = a small object such as `{ua, w, h, dpr, standalone, lang}` (userAgent cut to 200 chars, window size, devicePixelRatio, `matchMedia('(display-mode: standalone)').matches`, `navigator.language`). No email, name, IP, location or ids: the admin already sees the sender's name, and device is erased when the sender deletes their account.

RPC 2: admin_list_feedback (authenticated, admin only)
  Args: `p_game_key text` (null = all games; exact match, trimmed, case-insensitive), `p_status text` (null or `all` = every status; `new|read|done`), `p_limit int` (default 50, clamped 1..100), `p_cursor jsonb` (null for the first page, else the previous `next_cursor` exactly as returned: `{created_at, id}`).
  Success: `{ok:true, items:[...], next_cursor:{created_at,id}|null, counts:{total,new,read,done}, by_game:[{game_key,total,new,avg_rating}]}`.
  Item: `{id, game_key, rating|null, message, build|null, device|null, game_id|null, status, admin_note|null, created_at, updated_at, user_id|null, display_name|null, is_test_account}`. `user_id` and `display_name` are null after the sender deleted their account (show "Deleted player" or "Anonymous"). `is_test_account` marks QA accounts (not filtered out; filter in the UI if wanted).
  Order: newest first (`created_at desc, id desc`), keyset paging, so new rows arriving mid-scroll never duplicate or skip. `next_cursor` is null on the last page. `counts` follow the `p_game_key` filter but not `p_status` (so the status tabs keep their numbers); `by_game` ignores both filters (one row per game that has feedback, most new first).
  Errors: `forbidden` (not the admin; also signed out), `invalid_status`, `invalid_cursor`.
  Note: unlike the v25 admin lists this returns `{ok:false,error:'forbidden'}` instead of raising 42501.

RPC 3: admin_update_feedback (authenticated, admin only)
  Args: `p_id uuid`, `p_status text` (null = leave; `new|read|done`), `p_admin_note text` (null = leave; empty string or spaces = clear; max 1000).
  Success: `{ok:true, item:{...same shape as a list item}}`.
  Errors: `forbidden`, `invalid_input` (no id, or both status and note null), `invalid_status`, `note_too_long`, `not_found`.

JS adapter (UI to add in `v3/social_auth.js`, same never-throws pattern as `listFeedGames`; Backend did not touch `v3/`):
  ```js
  function fbErr(error) {   // PGRST202 / 42883 = migration not applied -> {unavailable:true}; hide the feature, probe again later (about 30 s)
    const code = String(error.code || '').toUpperCase(), msg = String(error.message || '').toLowerCase();
    if (code === 'PGRST202' || code === '42883' || msg.includes('could not find the function')) return { ok: false, unavailable: true };
    return { ok: false, error: error.message || 'error', retry: true };
  }
  async function submitGameFeedback({ gameKey, message, rating, build, device, gameId }) {
    const client = getClient(); if (!client) return { ok: false, error: 'offline', retry: true };
    try {
      const { data, error } = await client.rpc('submit_game_feedback', { p_game_key: gameKey, p_message: message, p_rating: rating ?? null, p_build: build ?? null, p_device: device ?? null, p_game_id: gameId ?? null });
      if (error) return fbErr(error);
      return data || { ok: false, error: 'error', retry: true };   // {ok:true,id,created_at,game_linked} | {ok:false,error,message[,retry_after_seconds]}
    } catch (e) { return { ok: false, error: (e && e.message) || 'offline', retry: true }; }
  }
  // adminListFeedback({gameKey, status, limit, cursor}) -> rpc('admin_list_feedback', {p_game_key, p_status, p_limit, p_cursor})
  // adminUpdateFeedback(id, {status, note}) -> rpc('admin_update_feedback', {p_id, p_status, p_admin_note})  (same wrapper)
  ```
  Keep the Send-feedback control hidden while `unavailable` is true. After the user sends, keep their text if the call fails (offline, rate_limited) so they can retry.

Deleting an account (decided: ANONYMIZE, not delete):
  `_v29_anonymize_user` (run by `delete_my_account_prepare` and by the profile delete trigger, so also dashboard deletions) sets `user_id = null`, `device = null`, `game_id = null` on that user's feedback. Message, rating, game_key, build, status and admin_note stay. A BEFORE UPDATE trigger repeats the strip whenever `user_id` goes from a value to null, so the `auth.users ON DELETE SET NULL` path cannot leave a device behind whatever order Postgres fires the cascades in. A solo game that gets deleted nulls `game_id` through its FK; the row stays.
  Why: the privacy policy already says what deletion does: it removes the sign-in account, profile, friends, solo games and photos, and keeps game requests, community variations and play counts without the account link. Feedback is the same kind of product input, and once unlinked nothing ties it to a person. Keeping it is what lets the games be tuned. The honest caveat is the free-text message: someone can type their name into it.
  PRIVACY POLICY TEXT NEEDED (UI publishes, Manager decides; the current page never mentions feedback): add under "What you create in TallyIt": "**Feedback:** messages and optional ratings you send about a game, with the app version and basic device details (browser, screen size). Only the TallyIt operator reads them." and add to the deletion list: "Feedback you sent stays so we can improve the games, but it is no longer linked to you and its device details are erased. Please do not put personal details in feedback; email randw50@gmail.com to have a specific message removed." If Rand would rather hard-delete, it is a one-line swap in `_v29_anonymize_user`: replace the `update public.game_feedback ...` step with `delete from public.game_feedback where user_id = p_uid;` and the policy wording becomes "your feedback is deleted".

Data export (`export_my_data`, Download my data):
  Adds one key at the end, `feedback`: array of the caller's own rows `{id, game_key, rating, message, build, device, game_id, status, created_at}`, oldest first, `[]` when none. `admin_note` is the operator's internal note and is NOT exported. Every existing key and shape is unchanged (harness proves the new body differs from v30's only by added lines).

Dry-run plan (Release & QA only; Backend never applies it):
  1. Before: `select to_regclass('public.game_feedback');` (null). Save `md5(pg_get_functiondef('public._v29_anonymize_user(uuid)'::regprocedure))` and the same for `public.export_my_data()`. Live today they should equal a database built from main (v29.1 and v30 bodies). Grep the SQL for DELETE/UPDATE without WHERE (`node tests/safeupdate_scan.js supabase_v38_game_feedback.sql supabase_v38_game_feedback_rollback.sql`).
  2. `BEGIN; \i supabase_v38_game_feedback.sql;` check: table exists with RLS on; 3 policies (`game_feedback_select_own`, `game_feedback_select_admin`, `game_feedback_insert_own`); `has_table_privilege('authenticated','public.game_feedback','update')` false; `has_function_privilege('anon','public.submit_game_feedback(text,text,int,text,jsonb,uuid)','execute')` false and `authenticated` true (same for the other two); the two replaced functions are SECURITY DEFINER with `search_path=public` and `authenticated` has no EXECUTE on `_v29_anonymize_user`; `ROLLBACK;` and confirm `to_regclass` is null again.
  3. Apply in a transaction, COMMIT, apply the file again (no errors; fingerprint unchanged).
  4. Through PostgREST (authenticator role, safeupdate loaded), as a throwaway user then as the admin: `rpc/submit_game_feedback` ok and the 11th in 24 h `rate_limited`; `rpc/admin_list_feedback` as the throwaway user -> `forbidden`, as admin -> the rows; `rpc/admin_update_feedback`; `rpc/export_my_data` has `feedback`. A destructive check of delete-account only on a throwaway account (its feedback should remain with `user_id` null, `device` null). Delete the test rows afterward (they are the only rows) or leave them marked done.
  5. Record counts after: `select count(*) from public.game_feedback`.
  Order: v38 can go live any time after v31 (already live). The UI feature stays hidden until the RPC exists (`unavailable`), so SQL first, then the UI release.

Rollback (`supabase_v38_game_feedback_rollback.sql`, needs Rand's own words, destructive):
  Restores `_v29_anonymize_user` (v29.1 body) and `export_my_data` (v30 body) exactly, drops the three RPCs, the helper, the trigger, the policies and the table. DATA LOSS: every feedback row. Export them first (`copy (select * from public.game_feedback) to stdout with csv header`). Safe to run twice. The UI needs no rollback: it hides the feature when the RPC is gone.

Tests (local PG17, `tests/run_v38_sql.sh`; run with and without `SAFEUPDATE=1`, which loads pg-safeupdate and runs as the `authenticator` login role, then `SET ROLE` anon/authenticated):
  `tests/v38_feedback_scenarios.sql` 136 checks: grants and policies, anon denied, own-only insert and select, cannot insert as another user or set status/note, no update or delete for anyone, validation (rating 0/6, empty and 501-char messages, bad keys), telemetry rules, game_id rule (own, live seat, deleted seat, stranger, missing), rate limit (10, 11th refused, per user, rolling window, direct insert refused too), admin list (filters, ordering, ties, paging by 1 and 7, caps, bad cursor and status, counts, by_game, anonymized rows), admin update (every error), deletion by RPC and by dashboard-style user removal, export keys and shape. Harness also proves: v38 applied 3x identical; scope (only the two named functions changed, five added, everything else is `game_feedback`); both replaced bodies differ from their originals only by added lines; rollback bodies are byte copies; re-apply keeps rows; rollback x2 returns the exact prior schema; round trip; rollback on a populated table; account removal still works after rollback; every v24..v31 scenario file gives identical output with and without v38.

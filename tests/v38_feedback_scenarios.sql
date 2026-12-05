\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
-- =============================================================================
-- v38 per-game feedback scenarios. Prereq: stub + social..v31 + v38 (see tests/run_v38_sql.sh).
-- Runs as the superuser/login role (authenticator with pg-safeupdate preloaded under SAFEUPDATE=1) and
-- switches to anon / authenticated like PostgREST does. Each check prints "PASS: ..." or "FAIL: ...".
-- Cast: U Uma (submits), A Ava, B Bo, D Dee (rate limit), Z Zed (deletes account via the RPC),
--       E Eve (removed straight from auth.users), R admin (randw50@gmail.com), N Nia (no feedback)
-- =============================================================================
create or replace function pg_temp.chk(p_name text, p_ok boolean) returns text language sql as $$
  select case when coalesce(p_ok, false) then 'PASS: ' else 'FAIL: ' end || p_name $$;

create or replace function pg_temp.as_user(p uuid, p_email text default null, p_amr_age_s int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), false);
  perform set_config('request.jwt.claims',
    case when p is null then '{}'
    else jsonb_strip_nulls(jsonb_build_object('sub', p, 'role', 'authenticated', 'email', p_email,
           'iat', extract(epoch from now())::bigint,
           'amr', case when p_amr_age_s is null then null
                  else jsonb_build_array(jsonb_build_object('method', 'oauth', 'timestamp', extract(epoch from now())::bigint - p_amr_age_s)) end))::text
    end, false);
end $$;

create or replace function pg_temp.expect_err(p_name text, p_sql text, p_code text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'FAIL: ' || p_name || ' (no error raised)';
exception when others then
  return case when sqlstate = p_code then 'PASS: ' else 'FAIL: ' end || p_name || ' [' || sqlstate || ']';
end $$;

-- walks every page of admin_list_feedback; returns the ids in the order served ('{}' when forbidden etc.)
create or replace function pg_temp.walk(p_key text, p_status text, p_limit int) returns uuid[] language plpgsql as $$
declare cur jsonb := null; r jsonb; ids uuid[] := '{}'; guard int := 0;
begin
  loop
    r := public.admin_list_feedback(p_key, p_status, p_limit, cur);
    if not (r->>'ok')::boolean then return null; end if;
    ids := ids || coalesce((select array_agg((i->>'id')::uuid order by o) from jsonb_array_elements(r->'items') with ordinality t(i, o)), '{}');
    cur := r->'next_cursor';
    exit when cur is null or jsonb_typeof(cur) = 'null';
    guard := guard + 1; exit when guard > 200;
  end loop;
  return ids;
end $$;

-- ------------------------------------------------------------------ seed (superuser)
insert into auth.users (id, email, last_sign_in_at) values
 ('00000000-0000-0000-0000-000000003801','uma@example.com',  now()),
 ('00000000-0000-0000-0000-000000003802','ava@example.com',  now()),
 ('00000000-0000-0000-0000-000000003803','bo@example.com',   now()),
 ('00000000-0000-0000-0000-000000003804','dee@example.com',  now()),
 ('00000000-0000-0000-0000-000000003805','zed@example.com',  now() - interval '1 minute'),
 ('00000000-0000-0000-0000-000000003806','eve@example.com',  now()),
 ('00000000-0000-0000-0000-000000003807','randw50@gmail.com', now()),
 ('00000000-0000-0000-0000-000000003808','nia@example.com',  now());
insert into public.profiles (id, display_name, email, friend_code) values
 ('00000000-0000-0000-0000-000000003801','Uma U','uma@example.com','UMAU-3801'),
 ('00000000-0000-0000-0000-000000003802','Ava A','ava@example.com','AVAA-3802'),
 ('00000000-0000-0000-0000-000000003803','Bo B','bo@example.com','BOBB-3803'),
 ('00000000-0000-0000-0000-000000003804','Dee D','dee@example.com','DEED-3804'),
 ('00000000-0000-0000-0000-000000003805','Zed Z','zed@example.com','ZEDZ-3805'),
 ('00000000-0000-0000-0000-000000003806','Eve E','eve@example.com','EVEE-3806'),
 ('00000000-0000-0000-0000-000000003807','Rand R','randw50@gmail.com','RAND-3807'),
 ('00000000-0000-0000-0000-000000003808','Nia N','nia@example.com','NIAN-3808')
on conflict (id) do update set display_name = excluded.display_name, email = excluded.email, friend_code = excluded.friend_code;
set role postgres;   -- the v27 guard only lets postgres / service_role / the admin set the flag
update public.profiles set is_test_account = true where id = '00000000-0000-0000-0000-000000003803';
reset role;
select '00000000-0000-0000-0000-000000003801'::uuid as "U", '00000000-0000-0000-0000-000000003802'::uuid as "A",
       '00000000-0000-0000-0000-000000003803'::uuid as "B", '00000000-0000-0000-0000-000000003804'::uuid as "D",
       '00000000-0000-0000-0000-000000003805'::uuid as "Z", '00000000-0000-0000-0000-000000003806'::uuid as "E",
       '00000000-0000-0000-0000-000000003807'::uuid as "R", '00000000-0000-0000-0000-000000003808'::uuid as "N" \gset
-- games: G1 Uma recorded | G2 Ava recorded, Uma live seat | G3 Ava recorded, Uma seat deleted | G4 Ava only
--        GZ1 Zed solo | GZ2 Zed recorded with Ava seat (shared) | GE Eve solo
insert into public.games (id, client_game_id, created_by, game_type, winner, ended_at) values
 ('dddddddd-0000-0000-0000-000000003801','g1', :'U','catan','Uma','2026-11-19'),
 ('dddddddd-0000-0000-0000-000000003802','g2', :'A','catan','Ava','2026-11-19'),
 ('dddddddd-0000-0000-0000-000000003803','g3', :'A','catan','Ava','2026-11-19'),
 ('dddddddd-0000-0000-0000-000000003804','g4', :'A','hearts','Ava','2026-11-19'),
 ('dddddddd-0000-0000-0000-000000003811','z1', :'Z','flip7','Zed','2026-11-19'),
 ('dddddddd-0000-0000-0000-000000003812','z2', :'Z','carcassonne','Zed','2026-11-19'),
 ('dddddddd-0000-0000-0000-000000003821','e1', :'E','nertz','Eve','2026-11-19');
insert into public.game_participants (game_id, user_id, display_name, score, is_winner, seat_order, deleted_at) values
 ('dddddddd-0000-0000-0000-000000003801', :'U', 'Uma U', 10, true, 0, null),
 ('dddddddd-0000-0000-0000-000000003801', :'A', 'Ava A', 3, false, 1, now()),
 ('dddddddd-0000-0000-0000-000000003802', :'A', 'Ava A', 10, true, 0, null),
 ('dddddddd-0000-0000-0000-000000003802', :'U', 'Uma U', 3, false, 1, null),
 ('dddddddd-0000-0000-0000-000000003803', :'A', 'Ava A', 10, true, 0, null),
 ('dddddddd-0000-0000-0000-000000003803', :'U', 'Uma U', 3, false, 1, now()),
 ('dddddddd-0000-0000-0000-000000003804', :'A', 'Ava A', 10, true, 0, null),
 ('dddddddd-0000-0000-0000-000000003811', :'Z', 'Zed Z', 10, true, 0, null),
 ('dddddddd-0000-0000-0000-000000003812', :'Z', 'Zed Z', 10, true, 0, null),
 ('dddddddd-0000-0000-0000-000000003812', :'A', 'Ava A', 3, false, 1, null),
 ('dddddddd-0000-0000-0000-000000003821', :'E', 'Eve E', 10, true, 0, null);

-- ------------------------------------------------------------------ structure and grants
select pg_temp.chk('table exists with RLS on', (select relrowsecurity from pg_class where oid = 'public.game_feedback'::regclass));
select pg_temp.chk('exactly 3 policies (select own, select admin, insert own)',
  (select count(*) from pg_policies where tablename = 'game_feedback') = 3
  and (select count(*) from pg_policies where tablename = 'game_feedback' and cmd in ('UPDATE', 'DELETE', 'ALL')) = 0);
select pg_temp.chk('authenticated: select + insert only (no update, no delete)',
  has_table_privilege('authenticated', 'public.game_feedback', 'select')
  and not has_table_privilege('authenticated', 'public.game_feedback', 'update')
  and not has_table_privilege('authenticated', 'public.game_feedback', 'delete')
  and not has_table_privilege('authenticated', 'public.game_feedback', 'insert')   -- table-level insert is column-scoped
  and has_column_privilege('authenticated', 'public.game_feedback', 'message', 'insert')
  and not has_column_privilege('authenticated', 'public.game_feedback', 'status', 'insert')
  and not has_column_privilege('authenticated', 'public.game_feedback', 'admin_note', 'insert')
  and not has_column_privilege('authenticated', 'public.game_feedback', 'message', 'update'));
select pg_temp.chk('anon: no table access at all',
  not has_table_privilege('anon', 'public.game_feedback', 'select') and not has_table_privilege('anon', 'public.game_feedback', 'insert')
  and not has_table_privilege('anon', 'public.game_feedback', 'update') and not has_table_privilege('anon', 'public.game_feedback', 'delete'));
select pg_temp.chk('RPC grants: authenticated yes, anon no, internal helpers no',
  has_function_privilege('authenticated', 'public.submit_game_feedback(text,text,int,text,jsonb,uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.admin_list_feedback(text,text,int,jsonb)', 'execute')
  and has_function_privilege('authenticated', 'public.admin_update_feedback(uuid,text,text)', 'execute')
  and not has_function_privilege('anon', 'public.submit_game_feedback(text,text,int,text,jsonb,uuid)', 'execute')
  and not has_function_privilege('anon', 'public.admin_list_feedback(text,text,int,jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.admin_update_feedback(uuid,text,text)', 'execute')
  and not has_function_privilege('authenticated', 'public._v38_feedback_item(public.game_feedback)', 'execute')
  and not has_function_privilege('authenticated', 'public._v38_feedback_before_write()', 'execute'));
select pg_temp.chk('RPCs are security definer with search_path=public',
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
     and proname in ('submit_game_feedback', 'admin_list_feedback', 'admin_update_feedback', '_v38_feedback_item', '_v38_feedback_before_write')
     and prosecdef and 'search_path=public' = any (proconfig)) = 5);
select pg_temp.chk('4 listing/rate-limit indexes exist',
  (select count(*) from pg_indexes where tablename = 'game_feedback' and indexname in
    ('idx_game_feedback_created', 'idx_game_feedback_game_status', 'idx_game_feedback_status', 'idx_game_feedback_user_created')) = 4);
select pg_temp.chk('anonymize function still has no client EXECUTE', not has_function_privilege('authenticated', 'public._v29_anonymize_user(uuid)', 'execute'));

-- ------------------------------------------------------------------ anon / signed-out
select pg_temp.as_user(null);
set role anon;
select pg_temp.expect_err('anon: submit denied', $q$select public.submit_game_feedback('catan', 'hi')$q$, '42501');
select pg_temp.expect_err('anon: admin list denied', $q$select public.admin_list_feedback()$q$, '42501');
select pg_temp.expect_err('anon: admin update denied', $q$select public.admin_update_feedback('dddddddd-0000-0000-0000-000000003801', 'read')$q$, '42501');
select pg_temp.expect_err('anon: table select denied', $q$select count(*) from public.game_feedback$q$, '42501');
reset role;
set role authenticated;
select pg_temp.chk('no JWT: submit -> not_signed_in', public.submit_game_feedback('catan', 'hi')->>'error' = 'not_signed_in');
select pg_temp.chk('no JWT: admin list -> forbidden', public.admin_list_feedback()->>'error' = 'forbidden');
reset role;

-- ------------------------------------------------------------------ Uma submits
select pg_temp.as_user(:'U', 'uma@example.com');
set role authenticated;
select public.submit_game_feedback('catan', E'  Robber rule is unclear \n ', 4, 'v37-test-2026-12-05', '{"ua":"iPhone","w":402,"h":874}'::jsonb, 'dddddddd-0000-0000-0000-000000003801') as r1 \gset
select pg_temp.chk('U submit ok with id and created_at', (:'r1'::jsonb)->>'ok' = 'true' and (:'r1'::jsonb)->>'id' is not null and (:'r1'::jsonb)->>'created_at' is not null);
select pg_temp.chk('U submit: own recorded game is linked', (:'r1'::jsonb)->>'game_linked' = 'true');
reset role;
select pg_temp.chk('stored row: trimmed message, rating, build, device, game, status new, user',
  (select message = 'Robber rule is unclear' and rating = 4 and build = 'v37-test-2026-12-05' and device->>'ua' = 'iPhone'
          and game_id = 'dddddddd-0000-0000-0000-000000003801' and status = 'new' and user_id = :'U' and admin_note is null
          and game_key = 'catan' and updated_at is not null
     from public.game_feedback where id = ((:'r1'::jsonb)->>'id')::uuid));
set role authenticated;
select pg_temp.chk('game key is lower-cased and trimmed', public.submit_game_feedback('  CATAN ', 'case test')->>'ok' = 'true');
select pg_temp.chk('digits and underscore keys accepted (7wonders, flip7)',
  public.submit_game_feedback('7wonders', 'k1')->>'ok' = 'true' and public.submit_game_feedback('flip7', 'k2')->>'ok' = 'true');
select pg_temp.chk('rating is optional (null)', public.submit_game_feedback('catan', 'no rating', null)->>'ok' = 'true');
reset role;

-- validation (Uma has sent 5 so far; failures must not count toward the limit or create rows)
select count(*) as n_before from public.game_feedback where user_id = :'U' \gset
set role authenticated;
select pg_temp.chk('empty key -> invalid_game_key', public.submit_game_feedback('', 'x')->>'error' = 'invalid_game_key');
select pg_temp.chk('null key -> invalid_game_key', public.submit_game_feedback(null, 'x')->>'error' = 'invalid_game_key');
select pg_temp.chk('key with space/symbol -> invalid_game_key', public.submit_game_feedback('bad key!', 'x')->>'error' = 'invalid_game_key');
select pg_temp.chk('41-char key -> invalid_game_key', public.submit_game_feedback(repeat('a', 41), 'x')->>'error' = 'invalid_game_key');
select pg_temp.chk('rating 0 -> invalid_rating', public.submit_game_feedback('catan', 'x', 0)->>'error' = 'invalid_rating');
select pg_temp.chk('rating 6 -> invalid_rating', public.submit_game_feedback('catan', 'x', 6)->>'error' = 'invalid_rating');
select pg_temp.chk('rating -1 -> invalid_rating', public.submit_game_feedback('catan', 'x', -1)->>'error' = 'invalid_rating');
select pg_temp.chk('empty message -> message_required', public.submit_game_feedback('catan', '')->>'error' = 'message_required');
select pg_temp.chk('null message -> message_required', public.submit_game_feedback('catan', null)->>'error' = 'message_required');
select pg_temp.chk('whitespace-only message -> message_required', public.submit_game_feedback('catan', E'  \n\t ')->>'error' = 'message_required');
select pg_temp.chk('501-char message -> message_too_long', public.submit_game_feedback('catan', repeat('a', 501))->>'error' = 'message_too_long');
reset role;
select pg_temp.chk('failed validations created no rows', (select count(*) from public.game_feedback where user_id = :'U') = :n_before);
set role authenticated;
select pg_temp.chk('500-char message accepted', public.submit_game_feedback('catan', repeat('a', 500))->>'ok' = 'true');
select pg_temp.chk('500 multi-byte characters accepted (limit is characters, not bytes)', public.submit_game_feedback('catan', repeat(E'\u00e9', 500))->>'ok' = 'true');
reset role;

-- build / device are best-effort telemetry
select pg_temp.as_user(:'N', 'nia@example.com');
set role authenticated;
select public.submit_game_feedback('catan', 'telemetry 1', 3, repeat('b', 100), '[1,2,3]'::jsonb) as t1 \gset
select public.submit_game_feedback('catan', 'telemetry 2', 3, '   ', jsonb_build_object('pad', repeat('x', 2100))) as t2 \gset
select public.submit_game_feedback('catan', 'telemetry 3', 3, null, '"just a string"'::jsonb) as t3 \gset
select public.submit_game_feedback('catan', 'telemetry 4', 3, 'b4', jsonb_build_object('pad', repeat('x', 1900))) as t4 \gset
reset role;
select pg_temp.chk('all four telemetry submissions ok', (:'t1'::jsonb)->>'ok' = 'true' and (:'t2'::jsonb)->>'ok' = 'true' and (:'t3'::jsonb)->>'ok' = 'true' and (:'t4'::jsonb)->>'ok' = 'true');
select pg_temp.chk('build cut to 80 chars; array device dropped',
  (select char_length(build) = 80 and device is null from public.game_feedback where id = ((:'t1'::jsonb)->>'id')::uuid));
select pg_temp.chk('blank build -> null; oversize device dropped',
  (select build is null and device is null from public.game_feedback where id = ((:'t2'::jsonb)->>'id')::uuid));
select pg_temp.chk('string device dropped', (select device is null from public.game_feedback where id = ((:'t3'::jsonb)->>'id')::uuid));
select pg_temp.chk('device just under 2000 chars kept', (select device is not null and build = 'b4' from public.game_feedback where id = ((:'t4'::jsonb)->>'id')::uuid));

-- game_id rule: recorded or live seat, else ignored (saved with game_id null, game_linked false). Ava's games:
--   GZ2 (Zed recorded, Ava live seat) | G1 (Uma recorded, Ava's seat deleted) | GE (Eve's game) | missing id | G2 (own)
select pg_temp.as_user(:'A', 'ava@example.com');
set role authenticated;
select public.submit_game_feedback('catan', 'gid seat', null, null, null, 'dddddddd-0000-0000-0000-000000003812') as s1 \gset
select public.submit_game_feedback('catan', 'gid deleted seat', null, null, null, 'dddddddd-0000-0000-0000-000000003801') as s2 \gset
select public.submit_game_feedback('catan', 'gid stranger game', null, null, null, 'dddddddd-0000-0000-0000-000000003821') as s3 \gset
select public.submit_game_feedback('catan', 'gid missing game', null, null, null, 'dddddddd-0000-0000-0000-00000000ffff') as s4 \gset
select public.submit_game_feedback('catan', 'gid own recorded', null, null, null, 'dddddddd-0000-0000-0000-000000003802') as s5 \gset
reset role;
select pg_temp.chk('live seat in a game -> linked', (:'s1'::jsonb)->>'game_linked' = 'true'
  and (select game_id = 'dddddddd-0000-0000-0000-000000003812' from public.game_feedback where id = ((:'s1'::jsonb)->>'id')::uuid));
select pg_temp.chk('recorded game -> linked', (:'s5'::jsonb)->>'game_linked' = 'true');
select pg_temp.chk('deleted seat -> saved, not linked', (:'s2'::jsonb)->>'ok' = 'true' and (:'s2'::jsonb)->>'game_linked' = 'false'
  and (select game_id is null from public.game_feedback where id = ((:'s2'::jsonb)->>'id')::uuid));
select pg_temp.chk('someone else''s game -> saved, not linked', (:'s3'::jsonb)->>'ok' = 'true' and (:'s3'::jsonb)->>'game_linked' = 'false'
  and (select game_id is null from public.game_feedback where id = ((:'s3'::jsonb)->>'id')::uuid));
select pg_temp.chk('unknown game id -> saved, not linked', (:'s4'::jsonb)->>'ok' = 'true' and (:'s4'::jsonb)->>'game_linked' = 'false');

-- ------------------------------------------------------------------ direct table access (RLS)
select pg_temp.as_user(:'U', 'uma@example.com');
set role authenticated;
with i as (insert into public.game_feedback (user_id, game_key, message) values (:'U', 'catan', '  direct  ') returning *)
  select (status = 'new' and message = 'direct' and created_at is not null and id is not null) as ok1 from i \gset
select pg_temp.chk('direct insert as self works (id, defaults, status new, message trimmed)', :'ok1' = 't');
select pg_temp.expect_err('direct insert as another user -> RLS violation',
  format($q$insert into public.game_feedback (user_id, game_key, message) values (%L, 'catan', 'spoof')$q$, :'A'), '42501');
select pg_temp.expect_err('direct insert with user_id null -> RLS violation',
  $q$insert into public.game_feedback (user_id, game_key, message) values (null, 'catan', 'anon-ish')$q$, '42501');
select pg_temp.expect_err('direct insert cannot set status (column grant)',
  format($q$insert into public.game_feedback (user_id, game_key, message, status) values (%L, 'catan', 'x', 'done')$q$, :'U'), '42501');
select pg_temp.expect_err('direct insert cannot set admin_note (column grant)',
  format($q$insert into public.game_feedback (user_id, game_key, message, admin_note) values (%L, 'catan', 'x', 'n')$q$, :'U'), '42501');
select pg_temp.expect_err('direct insert: rating 7 -> check violation',
  format($q$insert into public.game_feedback (user_id, game_key, message, rating) values (%L, 'catan', 'x', 7)$q$, :'U'), '23514');
select pg_temp.expect_err('direct insert: bad game_key -> check violation',
  format($q$insert into public.game_feedback (user_id, game_key, message) values (%L, 'Bad Key', 'x')$q$, :'U'), '23514');
select pg_temp.expect_err('direct insert: 501-char message -> check violation',
  format($q$insert into public.game_feedback (user_id, game_key, message) values (%L, 'catan', repeat('a', 501))$q$, :'U'), '23514');
select pg_temp.expect_err('direct insert: blank message -> check violation',
  format($q$insert into public.game_feedback (user_id, game_key, message) values (%L, 'catan', '   ')$q$, :'U'), '23514');
with i as (insert into public.game_feedback (user_id, game_key, message, game_id)
           values (:'U', 'hearts', 'foreign gid', 'dddddddd-0000-0000-0000-000000003804') returning game_id)
  select (game_id is null) as ok2 from i \gset
select pg_temp.chk('direct insert with someone else''s game_id keeps the row, drops the link', :'ok2' = 't');
select pg_temp.expect_err('Uma cannot update anyone''s message (no UPDATE grant)',
  $q$update public.game_feedback set message = 'tamper' where true$q$, '42501');
select pg_temp.expect_err('Uma cannot update her own row', $q$update public.game_feedback set status = 'done' where user_id is not null$q$, '42501');
select pg_temp.expect_err('Uma cannot delete her own row', $q$delete from public.game_feedback where user_id is not null$q$, '42501');
reset role;

-- select own only
select count(*) as n_u from public.game_feedback where user_id = :'U' \gset
select count(*) as n_ava from public.game_feedback where user_id = :'A' \gset
select pg_temp.as_user(:'A', 'ava@example.com');
set role authenticated;
select pg_temp.chk('Ava sees none of Uma''s rows', (select count(*) from public.game_feedback where user_id = :'U') = 0);
select pg_temp.chk('Ava sees exactly her own rows', (select count(*) from public.game_feedback) = :n_ava and (select bool_and(user_id = :'A') from public.game_feedback));
select pg_temp.expect_err('Ava cannot delete', $q$delete from public.game_feedback where true$q$, '42501');
reset role;
select pg_temp.as_user(:'U', 'uma@example.com');
set role authenticated;
select pg_temp.chk('Uma sees exactly her own rows', (select count(*) from public.game_feedback) = :n_u + 0 and (select bool_and(user_id = :'U') from public.game_feedback));
select pg_temp.chk('non-admin: admin_list_feedback -> forbidden', public.admin_list_feedback()->>'error' = 'forbidden');
select pg_temp.chk('non-admin: admin_update_feedback -> forbidden', public.admin_update_feedback(((:'r1'::jsonb)->>'id')::uuid, 'done')->>'error' = 'forbidden');
reset role;
select pg_temp.chk('forbidden update changed nothing', (select status = 'new' from public.game_feedback where id = ((:'r1'::jsonb)->>'id')::uuid));
-- an email that merely looks like the admin's does not pass is_admin()
select pg_temp.as_user(:'U', 'randw50@gmail.com.evil.test');
set role authenticated;
select pg_temp.chk('look-alike email is not admin', public.admin_list_feedback()->>'error' = 'forbidden');
reset role;

-- ------------------------------------------------------------------ rate limit: 10 per user per rolling 24 h
select pg_temp.as_user(:'D', 'dee@example.com');
set role authenticated;
select pg_temp.chk('Dee: submissions 1..10 all ok',
  (select bool_and(public.submit_game_feedback('catan', 'rl ' || i)->>'ok' = 'true') from generate_series(1, 10) i));
select public.submit_game_feedback('catan', 'rl 11') as rl11 \gset
select pg_temp.chk('Dee: 11th -> rate_limited', (:'rl11'::jsonb)->>'error' = 'rate_limited' and (:'rl11'::jsonb)->>'ok' = 'false');
select pg_temp.chk('rate_limited reports retry_after_seconds within 24h',
  ((:'rl11'::jsonb)->>'retry_after_seconds')::int between 1 and 86400);
select pg_temp.expect_err('Dee: direct insert past the limit is refused too (trigger)',
  format($q$insert into public.game_feedback (user_id, game_key, message) values (%L, 'catan', 'bypass')$q$, :'D'), 'P0001');
select pg_temp.chk('Dee: bad input is rejected before the limit check (invalid_game_key)', public.submit_game_feedback('', 'x')->>'error' = 'invalid_game_key');
reset role;
select pg_temp.chk('Dee has exactly 10 rows', (select count(*) from public.game_feedback where user_id = :'D') = 10);
select pg_temp.as_user(:'B', 'bo@example.com');
set role authenticated;
select pg_temp.chk('limit is per user: Bo is unaffected', public.submit_game_feedback('catan', 'bo ok')->>'ok' = 'true');
select pg_temp.chk('rating 1 and 5 accepted', public.submit_game_feedback('hearts', 'low', 1)->>'ok' = 'true' and public.submit_game_feedback('hearts', 'high', 5)->>'ok' = 'true');
reset role;
-- rolling window: age one of Dee's rows past 24 h -> one more is allowed, then blocked again
update public.game_feedback set created_at = now() - interval '25 hours'
 where id = (select id from public.game_feedback where user_id = :'D' order by created_at, id limit 1);
select pg_temp.as_user(:'D', 'dee@example.com');
set role authenticated;
select pg_temp.chk('Dee: after one row ages out, 1 more is allowed', public.submit_game_feedback('catan', 'rl 12')->>'ok' = 'true');
select pg_temp.chk('Dee: then blocked again', public.submit_game_feedback('catan', 'rl 13')->>'error' = 'rate_limited');
reset role;
-- ------------------------------------------------------------------ admin list: filters, ordering, keyset pagination
-- 80 old seed rows (anonymized, outside the 24 h window): 3 games, mixed statuses, PAIRS SHARE created_at (ties by id)
insert into public.game_feedback (user_id, game_key, rating, message, created_at)
select null, (array['catan', 'hearts', 'flip7'])[1 + i % 3], 1 + i % 5, 'seed ' || i,
       '2026-11-01 00:00:00+00'::timestamptz + make_interval(mins => i / 2)
  from generate_series(1, 80) i;
update public.game_feedback set status = case when message::text ~ '[05]$' then 'done' when message ~ '[27]$' then 'read' else status end
 where message like 'seed %';
select pg_temp.as_user(:'R', 'randw50@gmail.com');
set role authenticated;
select public.admin_list_feedback() as l0 \gset
select pg_temp.chk('admin: default list ok, 50 items, has next_cursor',
  (:'l0'::jsonb)->>'ok' = 'true' and jsonb_array_length((:'l0'::jsonb)->'items') = 50 and (:'l0'::jsonb)->'next_cursor' is not null
  and jsonb_typeof((:'l0'::jsonb)->'next_cursor') = 'object');
select pg_temp.chk('admin: next_cursor has created_at and id', ((:'l0'::jsonb)->'next_cursor') ? 'created_at' and ((:'l0'::jsonb)->'next_cursor') ? 'id');
select pg_temp.chk('admin: p_limit 1000 is capped at 100', jsonb_array_length(public.admin_list_feedback(null, null, 1000)->'items') = 100);
select pg_temp.chk('admin: p_limit 0 and negative become 1', jsonb_array_length(public.admin_list_feedback(null, null, 0)->'items') = 1
  and jsonb_array_length(public.admin_list_feedback(null, null, -5)->'items') = 1);
select pg_temp.chk('admin: null limit -> default 50', jsonb_array_length(public.admin_list_feedback(null, null, null)->'items') = 50);
select pg_temp.chk('admin: newest first, ties by id',
  (select array_agg(id order by created_at desc, id desc) from public.game_feedback) = pg_temp.walk(null, null, 100));
select pg_temp.chk('admin: paging by 7 serves every row once, same order as one big read',
  pg_temp.walk(null, null, 7) = (select array_agg(id order by created_at desc, id desc) from public.game_feedback)
  and (select count(distinct x) = count(x) from unnest(pg_temp.walk(null, null, 7)) x));
select pg_temp.chk('admin: paging by 1 works too (ties across page boundaries)',
  pg_temp.walk(null, null, 1) = (select array_agg(id order by created_at desc, id desc) from public.game_feedback));
select public.admin_list_feedback(null, null, 100) as pg1 \gset
select pg_temp.chk('admin: last page has next_cursor null (JSON null)',
  public.admin_list_feedback(null, null, 100, (:'pg1'::jsonb)->'next_cursor')->'next_cursor' = 'null'::jsonb);
select count(*) as n_hearts from public.game_feedback where game_key = 'hearts' \gset
select pg_temp.chk('admin: a page that exactly fits has no phantom next page',
  public.admin_list_feedback('hearts', null, :n_hearts)->'next_cursor' = 'null'::jsonb
  and jsonb_array_length(public.admin_list_feedback('hearts', null, :n_hearts)->'items') = :n_hearts
  and public.admin_list_feedback('hearts', null, :n_hearts - 1)->'next_cursor' <> 'null'::jsonb);
select pg_temp.chk('admin: filter by game_key',
  pg_temp.walk('hearts', null, 9) = (select array_agg(id order by created_at desc, id desc) from public.game_feedback where game_key = 'hearts')
  and cardinality(pg_temp.walk('hearts', null, 9)) >= 20);
select pg_temp.chk('admin: game_key filter is case/space tolerant', pg_temp.walk('  HEARTS ', null, 100) = pg_temp.walk('hearts', null, 100));
select pg_temp.chk('admin: filter by status',
  pg_temp.walk(null, 'done', 6) = (select array_agg(id order by created_at desc, id desc) from public.game_feedback where status = 'done')
  and cardinality(pg_temp.walk(null, 'done', 6)) >= 10);
select pg_temp.chk('admin: game_key + status together',
  pg_temp.walk('flip7', 'read', 4) = (select array_agg(id order by created_at desc, id desc) from public.game_feedback where game_key = 'flip7' and status = 'read'));
select pg_temp.chk('admin: status all = no status filter', pg_temp.walk(null, 'all', 100) = pg_temp.walk(null, null, 100));
select pg_temp.chk('admin: unknown game key -> empty list, ok', public.admin_list_feedback('nope')->>'ok' = 'true' and jsonb_array_length(public.admin_list_feedback('nope')->'items') = 0
  and public.admin_list_feedback('nope')->'next_cursor' = 'null'::jsonb);
select pg_temp.chk('admin: bad status -> invalid_status', public.admin_list_feedback(null, 'bogus')->>'error' = 'invalid_status');
select pg_temp.chk('admin: bad cursor -> invalid_cursor',
  public.admin_list_feedback(null, null, 10, '{"created_at":"nope","id":"x"}'::jsonb)->>'error' = 'invalid_cursor'
  and public.admin_list_feedback(null, null, 10, '{"id":"dddddddd-0000-0000-0000-000000003801"}'::jsonb)->>'error' = 'invalid_cursor'
  and public.admin_list_feedback(null, null, 10, '[]'::jsonb)->>'error' = 'invalid_cursor');
select pg_temp.chk('admin: json null cursor = first page', public.admin_list_feedback(null, null, 5, 'null'::jsonb)->>'ok' = 'true');
select pg_temp.chk('admin: counts add up and match the table',
  (public.admin_list_feedback()->'counts'->>'total')::int = (select count(*) from public.game_feedback)
  and (public.admin_list_feedback()->'counts'->>'new')::int = (select count(*) from public.game_feedback where status = 'new')
  and (public.admin_list_feedback()->'counts'->>'read')::int = (select count(*) from public.game_feedback where status = 'read')
  and (public.admin_list_feedback()->'counts'->>'done')::int = (select count(*) from public.game_feedback where status = 'done')
  and (public.admin_list_feedback()->'counts'->>'total')::int =
      (public.admin_list_feedback()->'counts'->>'new')::int + (public.admin_list_feedback()->'counts'->>'read')::int + (public.admin_list_feedback()->'counts'->>'done')::int);
select pg_temp.chk('admin: counts follow the game_key filter (not the status filter)',
  (public.admin_list_feedback('hearts', 'done')->'counts'->>'total')::int = (select count(*) from public.game_feedback where game_key = 'hearts'));
select pg_temp.chk('admin: by_game covers every game key with totals',
  (select count(*) from jsonb_array_elements(public.admin_list_feedback()->'by_game')) = (select count(distinct game_key) from public.game_feedback)
  and (select sum((e->>'total')::int) from jsonb_array_elements(public.admin_list_feedback()->'by_game') e) = (select count(*) from public.game_feedback));
select pg_temp.chk('admin: item carries message, rating, build, device, display_name, status, user_id',
  (select i->>'message' = 'Robber rule is unclear' and (i->>'rating')::int = 4 and i->>'build' = 'v37-test-2026-12-05'
          and i->'device'->>'ua' = 'iPhone' and i->>'display_name' = 'Uma U' and i->>'status' = 'new' and i->>'user_id' = :'U'
          and i->>'game_id' = 'dddddddd-0000-0000-0000-000000003801' and (i->>'is_test_account')::boolean = false
     from jsonb_array_elements(public.admin_list_feedback('catan', null, 100)->'items') i where i->>'id' = (:'r1'::jsonb)->>'id'));
select pg_temp.chk('admin: test-account flag shown for Bo', (select (i->>'is_test_account')::boolean from jsonb_array_elements(public.admin_list_feedback(null, null, 100)->'items') i where i->>'message' = 'bo ok'));
select pg_temp.chk('admin: anonymized rows have user_id and display_name null',
  (select bool_and(i->'user_id' = 'null'::jsonb and i->'display_name' = 'null'::jsonb) from jsonb_array_elements(public.admin_list_feedback(null, null, 100)->'items') i where i->>'message' like 'seed %'));
select pg_temp.chk('admin can read the table directly under RLS', (select count(*) from public.game_feedback) = (select count(*) from public.game_feedback where true));
select pg_temp.expect_err('admin cannot UPDATE the table directly (RPC only)', $q$update public.game_feedback set status = 'done' where id is not null$q$, '42501');
select pg_temp.expect_err('admin cannot DELETE from the table', $q$delete from public.game_feedback where id is not null$q$, '42501');
select pg_temp.expect_err('admin cannot INSERT for someone else', format($q$insert into public.game_feedback (user_id, game_key, message) values (%L, 'catan', 'x')$q$, :'U'), '42501');

-- ------------------------------------------------------------------ admin update
select pg_temp.chk('update: status only', (public.admin_update_feedback(((:'r1'::jsonb)->>'id')::uuid, 'read')->'item'->>'status') = 'read'
  and (select admin_note is null and message = 'Robber rule is unclear' from public.game_feedback where id = ((:'r1'::jsonb)->>'id')::uuid));
select pg_temp.chk('update: note only keeps status', (public.admin_update_feedback(((:'r1'::jsonb)->>'id')::uuid, null, '  clarify in rules sheet  ')->'item'->>'admin_note') = 'clarify in rules sheet'
  and (select status = 'read' from public.game_feedback where id = ((:'r1'::jsonb)->>'id')::uuid));
select public.admin_update_feedback(((:'r1'::jsonb)->>'id')::uuid, ' DONE ', 'shipped in v38') as u3 \gset
select pg_temp.chk('update: status and note together (status is trimmed and lower-cased)', (:'u3'::jsonb)->'item'->>'status' = 'done'
  and (select admin_note = 'shipped in v38' from public.game_feedback where id = ((:'r1'::jsonb)->>'id')::uuid));
select pg_temp.chk('update: status filter now sees it under done and not under new',
  ((:'r1'::jsonb)->>'id')::uuid = any (pg_temp.walk('catan', 'done', 100)) and not ((:'r1'::jsonb)->>'id')::uuid = any (pg_temp.walk('catan', 'new', 100)));
select public.admin_update_feedback(((:'r1'::jsonb)->>'id')::uuid, 'new') as u5 \gset
select pg_temp.chk('update: updated_at moves forward, created_at does not',
  (select updated_at > created_at from public.game_feedback where id = ((:'r1'::jsonb)->>'id')::uuid)
  and (:'u5'::jsonb)->'item'->>'created_at' = (:'r1'::jsonb)->>'created_at'
  and ((:'u5'::jsonb)->'item'->>'updated_at')::timestamptz > ((:'u5'::jsonb)->'item'->>'created_at')::timestamptz);
select public.admin_update_feedback(((:'r1'::jsonb)->>'id')::uuid, null, '') as u6 \gset
select pg_temp.chk('update: empty string clears the note', (:'u6'::jsonb)->'item'->'admin_note' = 'null'::jsonb
  and (select admin_note is null from public.game_feedback where id = ((:'r1'::jsonb)->>'id')::uuid));
select pg_temp.chk('update: bad status -> invalid_status', public.admin_update_feedback(((:'r1'::jsonb)->>'id')::uuid, 'archived')->>'error' = 'invalid_status');
select pg_temp.chk('update: 1001-char note -> note_too_long', public.admin_update_feedback(((:'r1'::jsonb)->>'id')::uuid, null, repeat('n', 1001))->>'error' = 'note_too_long');
select pg_temp.chk('update: 1000-char note ok', public.admin_update_feedback(((:'r1'::jsonb)->>'id')::uuid, null, repeat('n', 1000))->>'ok' = 'true');
select pg_temp.chk('update: nothing to update -> invalid_input', public.admin_update_feedback(((:'r1'::jsonb)->>'id')::uuid)->>'error' = 'invalid_input');
select pg_temp.chk('update: null id -> invalid_input', public.admin_update_feedback(null, 'read')->>'error' = 'invalid_input');
select pg_temp.chk('update: unknown id -> not_found', public.admin_update_feedback('dddddddd-0000-0000-0000-00000000ffff', 'read')->>'error' = 'not_found');
select pg_temp.chk('update: failed calls changed nothing', (select status = 'new' and char_length(admin_note) = 1000 from public.game_feedback where id = ((:'r1'::jsonb)->>'id')::uuid));
reset role;

-- ------------------------------------------------------------------ account deletion: ANONYMIZE (keeps the feedback, drops the person)
select pg_temp.as_user(:'Z', 'zed@example.com');
set role authenticated;
select public.submit_game_feedback('flip7', 'zed solo game note', 2, 'v37', '{"ua":"Pixel"}', 'dddddddd-0000-0000-0000-000000003811') as z1 \gset
select public.submit_game_feedback('carcassonne', 'zed shared game note', 5, 'v37', '{"ua":"Pixel"}', 'dddddddd-0000-0000-0000-000000003812') as z2 \gset
select public.submit_game_feedback('catan', 'zed no game', null, null, '{"ua":"Pixel"}') as z3 \gset
reset role;
select pg_temp.chk('Zed has 3 linked feedback rows before deleting', (select count(*) from public.game_feedback where user_id = :'Z') = 3
  and (select count(*) from public.game_feedback where user_id = :'Z' and game_id is not null) = 2);
update public.game_feedback set status = 'read', admin_note = 'seen' where id = ((:'z3'::jsonb)->>'id')::uuid;
select count(*) as n_total_before from public.game_feedback \gset
select count(*) as n_other_before from public.game_feedback where user_id is distinct from :'Z' \gset
select md5(string_agg(f::text, '|' order by f.id)) as other_fp from public.game_feedback f where user_id is distinct from :'Z' \gset
select pg_temp.as_user(:'Z', 'zed@example.com', 30);
set role authenticated;
select public.delete_my_account_prepare('DELETE') as zdel \gset
reset role;
select pg_temp.chk('Zed: delete_my_account_prepare ok under safeupdate', (:'zdel'::jsonb)->>'ok' = 'true');
select pg_temp.chk('delete_my_account_prepare result keeps its v29/v30 shape (no new keys)',
  (select array_agg(k order by k) from jsonb_object_keys(:'zdel'::jsonb) k)
  = array['anonymized_games', 'anonymized_seats', 'cleared_notes', 'deleted_games', 'deleted_groups', 'ok', 'photo_paths', 'transferred_groups']);
select pg_temp.chk('Zed: all 3 feedback rows still exist, unlinked',
  (select count(*) from public.game_feedback where id in (((:'z1'::jsonb)->>'id')::uuid, ((:'z2'::jsonb)->>'id')::uuid, ((:'z3'::jsonb)->>'id')::uuid)) = 3
  and (select count(*) from public.game_feedback where user_id = :'Z') = 0
  and (select bool_and(user_id is null and device is null and game_id is null)
         from public.game_feedback where id in (((:'z1'::jsonb)->>'id')::uuid, ((:'z2'::jsonb)->>'id')::uuid, ((:'z3'::jsonb)->>'id')::uuid)));
select pg_temp.chk('Zed: message, rating, game_key, build, status and admin_note are kept',
  (select count(*) = 3 and bool_and(case message
            when 'zed solo game note' then rating = 2 and game_key = 'flip7' and build = 'v37' and status = 'new'
            when 'zed shared game note' then rating = 5 and game_key = 'carcassonne' and build = 'v37' and status = 'new'
            when 'zed no game' then rating is null and game_key = 'catan' and status = 'read' and admin_note = 'seen' end)
     from public.game_feedback where id in (((:'z1'::jsonb)->>'id')::uuid, ((:'z2'::jsonb)->>'id')::uuid, ((:'z3'::jsonb)->>'id')::uuid)));
select pg_temp.chk('Zed: total row count unchanged and nobody else''s rows touched',
  (select count(*) from public.game_feedback) = :n_total_before
  and (select md5(string_agg(f::text, '|' order by f.id)) from public.game_feedback f where user_id is distinct from :'Z'
         and id not in (((:'z1'::jsonb)->>'id')::uuid, ((:'z2'::jsonb)->>'id')::uuid, ((:'z3'::jsonb)->>'id')::uuid)) = :'other_fp');
-- the delete-account Edge Function then removes the auth user (profile and everything else cascades)
delete from auth.users where id = :'Z';
select pg_temp.chk('Zed: auth user removal after prepare still leaves the 3 anonymous rows',
  (select count(*) from public.game_feedback where id in (((:'z1'::jsonb)->>'id')::uuid, ((:'z2'::jsonb)->>'id')::uuid, ((:'z3'::jsonb)->>'id')::uuid) and user_id is null and device is null) = 3);
select pg_temp.as_user(:'R', 'randw50@gmail.com');
set role authenticated;
select pg_temp.chk('admin still lists the anonymized feedback (no name)',
  (select i->'display_name' = 'null'::jsonb and i->'user_id' = 'null'::jsonb and i->'device' = 'null'::jsonb and i->>'message' = 'zed shared game note'
     from jsonb_array_elements(public.admin_list_feedback('carcassonne')->'items') i where i->>'id' = (:'z2'::jsonb)->>'id'));
reset role;

-- Eve is removed straight from auth.users (dashboard deletion): FK ON DELETE SET NULL + the profile trigger, any order
select pg_temp.as_user(:'E', 'eve@example.com');
set role authenticated;
select public.submit_game_feedback('nertz', 'eve note', 3, 'v37', '{"ua":"Edge"}', 'dddddddd-0000-0000-0000-000000003821') as e1 \gset
reset role;
select pg_temp.chk('Eve: linked before deletion', (select user_id = :'E' and device is not null and game_id is not null from public.game_feedback where id = ((:'e1'::jsonb)->>'id')::uuid));
delete from auth.users where id = :'E';
select pg_temp.chk('Eve: dashboard-style deletion keeps the row, clears user, device and game link',
  (select user_id is null and device is null and game_id is null and message = 'eve note' and rating = 3 from public.game_feedback where id = ((:'e1'::jsonb)->>'id')::uuid));

-- a solo game deleted by someone else's account deletion path: game_id FK set null, row kept
select pg_temp.as_user(:'A', 'ava@example.com');
set role authenticated;
select public.submit_game_feedback('hearts', 'ava game fk', 4, null, null, 'dddddddd-0000-0000-0000-000000003804') as a2 \gset
reset role;
delete from public.games where id = 'dddddddd-0000-0000-0000-000000003804';
select pg_temp.chk('deleting the game keeps the feedback and nulls game_id (FK)',
  (select game_id is null and user_id = :'A' from public.game_feedback where id = ((:'a2'::jsonb)->>'id')::uuid));

-- ------------------------------------------------------------------ export_my_data
select pg_temp.as_user(:'U', 'uma@example.com');
set role authenticated;
select public.export_my_data() as ex_u \gset
reset role;
select pg_temp.chk('export (Uma): ok, same format, has the feedback key as an array',
  (:'ex_u'::jsonb)->>'ok' = 'true' and (:'ex_u'::jsonb)->>'format' = 'tallyit-export-v1' and jsonb_typeof((:'ex_u'::jsonb)->'feedback') = 'array');
select pg_temp.chk('export (Uma): all v30 keys still present, only feedback added',
  (select array_agg(k order by k) from jsonb_object_keys(:'ex_u'::jsonb) k)
  = array['community_variations', 'exported_at', 'favorites', 'feedback', 'format', 'friendships', 'game_requests', 'games', 'groups', 'ok', 'play_events', 'profile']);
select pg_temp.chk('export (Uma): feedback = exactly her own rows, no admin_note, no other users',
  jsonb_array_length((:'ex_u'::jsonb)->'feedback') = (select count(*) from public.game_feedback where user_id = :'U')
  and not exists (select 1 from jsonb_array_elements((:'ex_u'::jsonb)->'feedback') f where f ? 'admin_note' or f ? 'user_id')
  and exists (select 1 from jsonb_array_elements((:'ex_u'::jsonb)->'feedback') f where f->>'message' = 'Robber rule is unclear' and (f->>'rating')::int = 4
              and f->>'build' = 'v37-test-2026-12-05' and f->'device'->>'ua' = 'iPhone' and f->>'status' = 'new' and f->>'game_key' = 'catan'));
select pg_temp.chk('export (Uma): games[] keeps its v30 shape (note key per game)',
  jsonb_array_length((:'ex_u'::jsonb)->'games') >= 2
  and (select bool_and(g ? 'note' and g ? 'participants' and g ? 'is_posted') from jsonb_array_elements((:'ex_u'::jsonb)->'games') g));
select pg_temp.as_user(:'N', 'nia@example.com');
set role authenticated;
select pg_temp.chk('export (Nia): her 4 telemetry rows only', jsonb_array_length(public.export_my_data()->'feedback') = 4);
reset role;
select pg_temp.as_user(:'B', 'bo@example.com');
set role authenticated;
select pg_temp.chk('export (Bo): his 3 rows', jsonb_array_length(public.export_my_data()->'feedback') = 3);
reset role;
insert into auth.users (id, email, last_sign_in_at) values ('00000000-0000-0000-0000-000000003899', 'quiet@example.com', now());
insert into public.profiles (id, display_name, email, friend_code) values ('00000000-0000-0000-0000-000000003899', 'Quiet Q', 'quiet@example.com', 'QUIE-3899')
  on conflict (id) do nothing;
select pg_temp.as_user('00000000-0000-0000-0000-000000003899', 'quiet@example.com');
set role authenticated;
select pg_temp.chk('export (no feedback) -> empty array', public.export_my_data()->'feedback' = '[]'::jsonb);
reset role;
select pg_temp.as_user(null);
set role authenticated;
select pg_temp.chk('export without sign-in unchanged: not_signed_in', public.export_my_data()->>'error' = 'not_signed_in');
reset role;

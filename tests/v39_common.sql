-- Shared helpers + seed for tests/v39_before_scenarios.sql and tests/v39_after_scenarios.sql (\i from the repo root).
-- The database is the main chain with the LIVE privilege state applied (tests/v39_live_seed.py).
create or replace function pg_temp.chk(p_name text, p_ok boolean) returns text language sql as $$
  select case when coalesce(p_ok, false) then 'PASS: ' else 'FAIL: ' end || p_name $$;
create or replace function pg_temp.expect_err(p_name text, p_sql text, p_code text, p_msg text default null) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'FAIL: ' || p_name || ' (no error raised)';
exception when others then
  return case when sqlstate = p_code and (p_msg is null or sqlerrm like p_msg) then 'PASS: ' else 'FAIL: ' end || p_name || ' [' || sqlstate || ' ' || left(sqlerrm, 60) || ']';
end $$;
create or replace function pg_temp.as_user(p uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p::text,''), false);
  perform set_config('request.jwt.claims', case when p is null then '{}' else json_build_object('sub',p,'email',p_email,'role','authenticated')::text end, false);
end $$;

-- Harness check: safeupdate really is loaded in SAFEUPDATE mode (one line either way, so counts match).
create table public._v39_probe (a int); insert into public._v39_probe values (1);
select case when current_setting('session_preload_libraries', true) like '%safeupdate%'
  then pg_temp.expect_err('harness: safeupdate loaded, unqualified DELETE rejected (21000)', 'delete from public._v39_probe', '21000')
  else pg_temp.chk('harness: stock mode (safeupdate not loaded)', true) end;
drop table public._v39_probe;

-- Una records G1 (seats: Una linked, guests Zed and Tia). Dos is a stranger. Tres and Cuatro are Una's friends.
insert into auth.users (id, email, last_sign_in_at) values
 ('00000000-0000-0000-0000-0000000040a1','una40@example.com', now()),
 ('00000000-0000-0000-0000-0000000040a2','dos40@example.com', now()),
 ('00000000-0000-0000-0000-0000000040a3','tres40@example.com', now()),
 ('00000000-0000-0000-0000-0000000040a4','cuatro40@example.com', now());
insert into public.profiles (id, display_name, email, friend_code) values
 ('00000000-0000-0000-0000-0000000040a1','Una','una40@example.com','UNA-4001'),
 ('00000000-0000-0000-0000-0000000040a2','Dos','dos40@example.com','DOS-4002'),
 ('00000000-0000-0000-0000-0000000040a3','Tres','tres40@example.com','TRES-4003'),
 ('00000000-0000-0000-0000-0000000040a4','Tia Cuatro','cuatro40@example.com','CUAT-4004')
on conflict (id) do update set display_name = excluded.display_name;
insert into public.friendships (requester_id, addressee_id, status) values
 ('00000000-0000-0000-0000-0000000040a1','00000000-0000-0000-0000-0000000040a3','accepted'),
 ('00000000-0000-0000-0000-0000000040a1','00000000-0000-0000-0000-0000000040a4','accepted');
insert into public.games (id, client_game_id, created_by, game_type, version, target, winner, payload) values
 ('40404040-0000-4000-8000-000000000001','v40g1','00000000-0000-0000-0000-0000000040a1','catan','base',10,'Una',
  '{"rounds":[],"players":[{"name":"Una","score":10,"is_winner":true},{"name":"Zed","score":6},{"name":"Tia","score":4}],"meta":null,"version":"base","target":10}');
insert into public.game_participants (game_id, user_id, display_name, score, is_winner, seat_order) values
 ('40404040-0000-4000-8000-000000000001','00000000-0000-0000-0000-0000000040a1','Una',10,true,0),
 ('40404040-0000-4000-8000-000000000001',null,'Zed',6,false,1),
 ('40404040-0000-4000-8000-000000000001',null,'Tia',4,false,2);
insert into public.user_favorites (user_id, game_key, sort_order) values ('00000000-0000-0000-0000-0000000040a1','catan',0);

-- Group Grp (owner Una, member Tres) with game G3 in it; legacy score_history rows for Una and Dos.
insert into public.groups (id, name, created_by) values ('39393939-0000-4000-8000-0000000000a1', 'Grp', '00000000-0000-0000-0000-0000000040a1');
insert into public.group_members (group_id, user_id, role) values
 ('39393939-0000-4000-8000-0000000000a1','00000000-0000-0000-0000-0000000040a1','owner'),
 ('39393939-0000-4000-8000-0000000000a1','00000000-0000-0000-0000-0000000040a3','member')
on conflict do nothing;
insert into public.games (id, client_game_id, created_by, group_id, game_type, version, target, winner, payload) values
 ('40404040-0000-4000-8000-000000000003','v39g3','00000000-0000-0000-0000-0000000040a1','39393939-0000-4000-8000-0000000000a1','catan','base',10,'Una',
  '{"rounds":[],"players":[{"name":"Una","score":10,"is_winner":true},{"name":"Bea","score":3}],"meta":null,"version":"base","target":10}');
insert into public.score_history (user_id, players, history) values
 ('00000000-0000-0000-0000-0000000040a1', '["Una"]', '[{"g":1}]'),
 ('00000000-0000-0000-0000-0000000040a2', '["Dos"]', '[{"g":2}]');
-- A role like Supabase's supabase_auth_admin (GoTrue inserts auth.users as it): no EXECUTE on public functions.
do $r$ begin if not exists (select 1 from pg_roles where rolname = 'v39_auth_admin') then create role v39_auth_admin nologin; end if; end $r$;
grant usage on schema auth to v39_auth_admin; grant select, insert on auth.users to v39_auth_admin;

-- Shared helpers + seed for tests/v39_before_scenarios.sql and tests/v39_after_scenarios.sql (\i from the repo root).
create or replace function pg_temp.chk(p_name text, p_ok boolean) returns text language sql as $$
  select case when coalesce(p_ok, false) then 'PASS: ' else 'FAIL: ' end || p_name $$;
create or replace function pg_temp.expect_err(p_name text, p_sql text, p_code text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'FAIL: ' || p_name || ' (no error raised)';
exception when others then
  return case when sqlstate = p_code then 'PASS: ' else 'FAIL: ' end || p_name || ' [' || sqlstate || ']';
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

insert into auth.users (id, email, last_sign_in_at) values
 ('00000000-0000-0000-0000-0000000039a1','una39@example.com', now()),
 ('00000000-0000-0000-0000-0000000039a2','dos39@example.com', now());
insert into public.profiles (id, display_name, email, friend_code) values
 ('00000000-0000-0000-0000-0000000039a1','Una','una39@example.com','UNA-3901'),
 ('00000000-0000-0000-0000-0000000039a2','Dos','dos39@example.com','DOS-3902')
on conflict (id) do update set display_name = excluded.display_name;
insert into public.games (id, client_game_id, created_by, game_type, version, target, winner, payload) values
 ('39393939-0000-4000-8000-000000000001','v39g1','00000000-0000-0000-0000-0000000039a1','catan','base',10,'Una',
  '{"rounds":[],"players":[{"name":"Una","score":10,"is_winner":true},{"name":"Zed","score":6}],"meta":null,"version":"base","target":10}');
insert into public.game_participants (game_id, user_id, display_name, score, is_winner, seat_order) values
 ('39393939-0000-4000-8000-000000000001','00000000-0000-0000-0000-0000000039a1','Una',10,true,0),
 ('39393939-0000-4000-8000-000000000001',null,'Zed',6,false,1);
insert into public.user_favorites (user_id, game_key, sort_order) values ('00000000-0000-0000-0000-0000000039a1','catan',0);

-- a claim link created the normal way (signed in, as the game's recorder)
select pg_temp.as_user('00000000-0000-0000-0000-0000000039a1','una39@example.com');
set role authenticated;
select set_config('test.claim', public.create_participant_claim('39393939-0000-4000-8000-000000000001','Zed')->>'token', false) is not null as made_claim \gset
select pg_temp.chk('seed: claim link created by the recorder', length(current_setting('test.claim')) > 10);
reset role;

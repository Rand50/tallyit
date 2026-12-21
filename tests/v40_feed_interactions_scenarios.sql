\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
-- v40 Feed reactions + comments. Prereq: stub + social..v38 + v40.
create or replace function pg_temp.chk(p_name text, p_ok boolean) returns text language sql as $$
  select case when coalesce(p_ok, false) then 'PASS: ' else 'FAIL: ' end || p_name $$;
create or replace function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), false);
  perform set_config('request.jwt.claims', case when p is null then '{}' else
    jsonb_build_object('sub', p, 'role', 'authenticated')::text end, false);
end $$;
create or replace function pg_temp.u(p_name text) returns uuid language sql as $$
  select id from public.profiles where display_name = p_name $$;
create or replace function pg_temp.g(n int) returns uuid language sql as $$
  select ('eeeeeeee-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;

insert into auth.users (id, email, last_sign_in_at)
select ('00000000-0000-0000-0000-0000000004' || lpad(i::text, 2, '0'))::uuid, lower(n) || '@example.com', now()
  from unnest(array['Uma','Ava','Bo','Pen','Dee']) with ordinality as t(n, i);
insert into public.profiles (id, display_name, email, friend_code)
select ('00000000-0000-0000-0000-0000000004' || lpad(i::text, 2, '0'))::uuid, n, lower(n) || '@example.com', upper(rpad(n, 4, 'X')) || '-' || lpad(i::text, 4, '0')
  from unnest(array['Uma','Ava','Bo','Pen','Dee']) with ordinality as t(n, i)
on conflict (id) do update set display_name = excluded.display_name, email = excluded.email, friend_code = excluded.friend_code;

insert into public.friendships (requester_id, addressee_id, status)
select pg_temp.u('Uma'), pg_temp.u('Ava'), 'accepted'
union all select pg_temp.u('Bo'), pg_temp.u('Uma'), 'accepted'
union all select pg_temp.u('Pen'), pg_temp.u('Uma'), 'pending';

insert into public.games (id, client_game_id, created_by, game_type, winner, ended_at, is_posted) values
 (pg_temp.g(1), 'v40-1', pg_temp.u('Uma'), 'catan', 'Uma', '2026-12-01', true),
 (pg_temp.g(2), 'v40-2', pg_temp.u('Uma'), 'catan', 'Uma', '2026-12-01', false),
 (pg_temp.g(3), 'v40-3', pg_temp.u('Ava'), 'flip7', 'Ava', '2026-12-01', true),
 (pg_temp.g(4), 'v40-4', pg_temp.u('Dee'), 'nertz', 'Dee', '2026-12-01', true),
 (pg_temp.g(5), 'v40-5', pg_temp.u('Pen'), 'hearts', 'Pen', '2026-12-01', true),
 (pg_temp.g(6), 'v40-6', pg_temp.u('Dee'), 'catan', 'Dee', '2026-12-01', true);
do $$ begin
  perform set_config('tallyit.v30_post', 'on', true);
  update public.games set posted_at = ended_at where id in (pg_temp.g(1), pg_temp.g(3), pg_temp.g(4), pg_temp.g(5), pg_temp.g(6));
end $$;
insert into public.game_participants (game_id, user_id, display_name, score, is_winner, seat_order) values
 (pg_temp.g(1), pg_temp.u('Uma'), 'Uma', 10, true, 0),
 (pg_temp.g(2), pg_temp.u('Uma'), 'Uma', 10, true, 0),
 (pg_temp.g(3), pg_temp.u('Ava'), 'Ava', 10, true, 0),
 (pg_temp.g(4), pg_temp.u('Dee'), 'Dee', 10, true, 0),
 (pg_temp.g(4), pg_temp.u('Bo'), 'Bo', 8, false, 1),
 (pg_temp.g(5), pg_temp.u('Pen'), 'Pen', 10, true, 0),
 (pg_temp.g(6), pg_temp.u('Dee'), 'Dee', 10, true, 0),
 (pg_temp.g(6), pg_temp.u('Uma'), 'Uma', 8, false, 1);

-- grants / RLS
select pg_temp.chk('game_reactions RLS on', (select relrowsecurity from pg_class where oid = 'public.game_reactions'::regclass));
select pg_temp.chk('game_comments RLS on', (select relrowsecurity from pg_class where oid = 'public.game_comments'::regclass));
select pg_temp.chk('anon cannot select game_reactions', not has_table_privilege('anon', 'public.game_reactions', 'select'));
select pg_temp.chk('anon cannot select game_comments', not has_table_privilege('anon', 'public.game_comments', 'select'));
select pg_temp.chk('authenticated cannot select game_reactions (RPC only)', not has_table_privilege('authenticated', 'public.game_reactions', 'select'));
select pg_temp.chk('authenticated cannot insert game_comments (RPC only)', not has_table_privilege('authenticated', 'public.game_comments', 'insert'));
select pg_temp.chk('anon cannot execute toggle_game_reaction', not has_function_privilege('anon', 'public.toggle_game_reaction(uuid,text)', 'execute'));
select pg_temp.chk('authenticated can execute toggle_game_reaction', has_function_privilege('authenticated', 'public.toggle_game_reaction(uuid,text)', 'execute'));
select pg_temp.chk('anon cannot execute list_feed_interactions', not has_function_privilege('anon', 'public.list_feed_interactions(uuid[])', 'execute'));
select pg_temp.chk('authenticated can execute list_feed_interactions', has_function_privilege('authenticated', 'public.list_feed_interactions(uuid[])', 'execute'));
select pg_temp.chk('anon cannot execute list_game_comments', not has_function_privilege('anon', 'public.list_game_comments(uuid,int)', 'execute'));
select pg_temp.chk('anon cannot execute add_game_comment', not has_function_privilege('anon', 'public.add_game_comment(uuid,text)', 'execute'));
select pg_temp.chk('anon cannot execute delete_game_comment', not has_function_privilege('anon', 'public.delete_game_comment(uuid)', 'execute'));
select pg_temp.chk('helper is not executable by authenticated', not has_function_privilege('authenticated', 'public._v40_can_interact_feed_game(uuid,uuid)', 'execute'));
select pg_temp.chk('zero anon policies on game_reactions', (select count(*) from pg_policies where tablename = 'game_reactions' and 'anon' = any(roles)) = 0);
select pg_temp.chk('zero anon policies on game_comments', (select count(*) from pg_policies where tablename = 'game_comments' and 'anon' = any(roles)) = 0);

-- signed out
select pg_temp.as_user(null);
select pg_temp.chk('toggle signed out -> not_signed_in', (public.toggle_game_reaction(pg_temp.g(1), 'like')->>'error') = 'not_signed_in');
select pg_temp.chk('list signed out -> not_signed_in', (public.list_feed_interactions(array[pg_temp.g(1)])->>'error') = 'not_signed_in');

-- visibility
select pg_temp.as_user(pg_temp.u('Uma'));
select pg_temp.chk('Uma can interact with own posted game', public._v40_can_interact_feed_game(pg_temp.g(1), pg_temp.u('Uma')));
select pg_temp.chk('Uma cannot interact with own unposted game', not public._v40_can_interact_feed_game(pg_temp.g(2), pg_temp.u('Uma')));
select pg_temp.chk('Uma can interact with friend Ava posted game', public._v40_can_interact_feed_game(pg_temp.g(3), pg_temp.u('Uma')));
select pg_temp.chk('Uma can interact when friend Bo has a live seat', public._v40_can_interact_feed_game(pg_temp.g(4), pg_temp.u('Uma')));
select pg_temp.chk('pending friend Pen posted game is hidden', not public._v40_can_interact_feed_game(pg_temp.g(5), pg_temp.u('Uma')));
select pg_temp.chk('own seat alone does not qualify a stranger game', not public._v40_can_interact_feed_game(pg_temp.g(6), pg_temp.u('Uma')));

select pg_temp.chk('toggle own posted like on', (public.toggle_game_reaction(pg_temp.g(1), 'like')->>'ok')::boolean
  and (public.toggle_game_reaction(pg_temp.g(1), 'like')->>'active')::boolean is false);
-- first call above turned it on; second turned it off. Turn on again and add gg.
select public.toggle_game_reaction(pg_temp.g(1), 'like');
select public.toggle_game_reaction(pg_temp.g(1), 'gg');
select pg_temp.chk('two reaction types can be active together',
  (select count(*) from public.game_reactions where game_id = pg_temp.g(1) and user_id = pg_temp.u('Uma')) = 2);
select pg_temp.chk('invalid reaction rejected', (public.toggle_game_reaction(pg_temp.g(1), 'sparkle')->>'error') = 'invalid_input');
select pg_temp.chk('toggle unposted -> not_found', (public.toggle_game_reaction(pg_temp.g(2), 'like')->>'error') = 'not_found');
select pg_temp.chk('toggle pending friend game -> not_found', (public.toggle_game_reaction(pg_temp.g(5), 'like')->>'error') = 'not_found');

select pg_temp.as_user(pg_temp.u('Ava'));
select public.toggle_game_reaction(pg_temp.g(1), 'like');
select public.toggle_game_reaction(pg_temp.g(3), 'trophy');

select pg_temp.as_user(pg_temp.u('Uma'));
select pg_temp.chk('list_feed_interactions batches counts and my_reactions',
  (public.list_feed_interactions(array[pg_temp.g(1), pg_temp.g(3), pg_temp.g(5)])->'items'->pg_temp.g(1)::text->'counts'->>'like')::int = 2
  and (public.list_feed_interactions(array[pg_temp.g(1)])->'items'->pg_temp.g(1)::text->'my_reactions') ? 'like'
  and (public.list_feed_interactions(array[pg_temp.g(1)])->'items'->pg_temp.g(1)::text->'my_reactions') ? 'gg'
  and (public.list_feed_interactions(array[pg_temp.g(5)])->'items' ? pg_temp.g(5)::text) is false);
select pg_temp.chk('list omits games the viewer cannot see',
  not (public.list_feed_interactions(array[pg_temp.g(2), pg_temp.g(6)])->'items' ? pg_temp.g(2)::text));

select pg_temp.chk('empty comment rejected', (public.add_game_comment(pg_temp.g(1), '   ')->>'error') = 'invalid_input');
select pg_temp.chk('501-char comment rejected', (public.add_game_comment(pg_temp.g(1), repeat('x', 501))->>'error') = 'invalid_input');
select pg_temp.chk('add comment on own posted game', (public.add_game_comment(pg_temp.g(1), '  Well played  ')->>'ok')::boolean
  and (public.add_game_comment(pg_temp.g(1), 'Second')->>'ok')::boolean);

select pg_temp.as_user(pg_temp.u('Ava'));
select public.add_game_comment(pg_temp.g(1), 'From Ava');
select pg_temp.as_user(pg_temp.u('Uma'));
select pg_temp.chk('list_game_comments ordered with is_mine and can_delete',
  jsonb_array_length(public.list_game_comments(pg_temp.g(1), 50)->'comments') = 3
  and (public.list_game_comments(pg_temp.g(1), 50)->'comments'->0->>'body') = 'Well played'
  and (public.list_game_comments(pg_temp.g(1), 50)->'comments'->0->>'is_mine')::boolean
  and (public.list_game_comments(pg_temp.g(1), 50)->'comments'->2->>'can_delete')::boolean);
select pg_temp.chk('comment preview on the batch RPC',
  (public.list_feed_interactions(array[pg_temp.g(1)])->'items'->pg_temp.g(1)::text->>'comment_count')::int = 3);

-- Ava cannot delete Uma's comment; Uma (recorder) can delete Ava's
select pg_temp.as_user(pg_temp.u('Ava'));
select pg_temp.chk('comment author can delete own comment',
  (public.delete_game_comment((select id from public.game_comments where body = 'From Ava'))->>'ok')::boolean);
select public.add_game_comment(pg_temp.g(1), 'From Ava again');
select pg_temp.as_user(pg_temp.u('Bo'));
select pg_temp.chk('other friend cannot delete someone else''s comment on Uma''s game',
  (public.delete_game_comment((select id from public.game_comments where body = 'Well played'))->>'error') = 'forbidden');
select pg_temp.as_user(pg_temp.u('Uma'));
select pg_temp.chk('recorder can delete a comment on their post',
  (public.delete_game_comment((select id from public.game_comments where body = 'From Ava again'))->>'ok')::boolean);

select pg_temp.chk('list_feed_interactions null ids -> invalid_input',
  (public.list_feed_interactions(null)->>'error') = 'invalid_input');
select pg_temp.chk('empty id list is ok', (public.list_feed_interactions('{}'::uuid[])->>'ok')::boolean);

-- cascade: deleting the game removes reactions and comments
delete from public.games where id = pg_temp.g(3);
select pg_temp.chk('game delete cascades reactions', (select count(*) from public.game_reactions where game_id = pg_temp.g(3)) = 0);

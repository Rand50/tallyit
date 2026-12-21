-- =============================================================================
-- TallyIt v40 ROLLBACK - removes Feed reactions and comments.
-- DATA LOSS: drops public.game_reactions and public.game_comments.
-- Save them first if any rows matter:
--   copy (select * from public.game_reactions) to stdout with csv header;
--   copy (select * from public.game_comments) to stdout with csv header;
-- Safe to run more than once. The UI hides itself when the RPCs are missing.
-- Never applied by this PR; Release & QA runs it only if told to.
-- =============================================================================

drop function if exists public.delete_game_comment(uuid);
drop function if exists public.add_game_comment(uuid, text);
drop function if exists public.list_game_comments(uuid, int);
drop function if exists public.list_feed_interactions(uuid[]);
drop function if exists public.toggle_game_reaction(uuid, text);
drop function if exists public._v40_comment_item(public.game_comments, uuid, uuid);
drop function if exists public._v40_recent_reactors(uuid, text);
drop function if exists public._v40_reaction_state(uuid, uuid);
drop function if exists public._v40_can_interact_feed_game(uuid, uuid);

drop table if exists public.game_comments;
drop table if exists public.game_reactions;

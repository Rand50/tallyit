// v42 per-player sharing: creator posting labels + participant share_with_friends Feed rules.
// Usage: node v3/tests/v42_sharing_tests.js
'use strict';
const fs = require('fs');
const path = require('path');
const S = require('../v42_sharing.js');

let pass = 0, fail = 0;
const t = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } };

const CHRISTIAN = 'u-christian';
const RAND = 'u-rand';
const C_FRIEND = 'u-c-friend';
const R_FRIEND = 'u-r-friend';
const BOTH = 'u-both';
const STRANGER = 'u-stranger';

const friends = [
  [CHRISTIAN, C_FRIEND],
  [RAND, R_FRIEND],
  [CHRISTIAN, BOTH],
  [RAND, BOTH]
];
const isFriend = (a, b) => friends.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

function game(over) {
  return Object.assign({
    id: 'g1',
    created_by: CHRISTIAN,
    is_posted: true,
    seats: [
      { user_id: CHRISTIAN, deleted_at: null, share_with_friends: true },
      { user_id: RAND, deleted_at: null, share_with_friends: true }
    ]
  }, over || {});
}

t('creator labels: Share with friends when posted', S.creatorTitle(true) === 'Share with friends' && S.creatorAction(true) === 'Players only');
t('creator labels: Players only when private', S.creatorTitle(false) === 'Players only' && S.creatorAction(false) === 'Share with friends');
t('log sheet labels: Save to History, optional Also share with friends', S.LOG_SAVE === 'Save to History' && S.LOG_SHARE === 'Also share with friends');
t('history creator labels stay Share with friends / Players only', S.LOG_POST === 'Share with friends' && S.LOG_PRIVATE === 'Players only');
t('participant toggle copy', S.shareToggleLabel(true) === 'Share with my friends' && S.shareToggleLabel(false) === 'Share with my friends' && S.hiddenHint(false) === 'Hidden from your friends' && S.hiddenHint(true) === '');

t('Share with friends (is_posted true): creator sees the game', S.feedVisible(CHRISTIAN, game(), isFriend));
t('Share with friends: creator\'s friend sees the game', S.feedVisible(C_FRIEND, game(), isFriend));
t('Share with friends: participant sees the game even with share ON', S.feedVisible(RAND, game(), isFriend));
t('Share with friends: participant\'s friend sees the game while share is ON', S.feedVisible(R_FRIEND, game(), isFriend));
t('Players only (is_posted false): nobody\'s friends see it, including the creator\'s friend',
  !S.feedVisible(C_FRIEND, game({ is_posted: false }), isFriend) &&
  !S.feedVisible(R_FRIEND, game({ is_posted: false }), isFriend) &&
  !S.feedVisible(STRANGER, game({ is_posted: false }), isFriend));
t('Players only: players still see it in their own view (History), Feed stays off',
  S.playerCanSee(RAND, game({ is_posted: false })) && S.playerCanSee(CHRISTIAN, game({ is_posted: false })) &&
  !S.feedVisible(RAND, game({ is_posted: false }), isFriend));

const opted = game({
  seats: [
    { user_id: CHRISTIAN, deleted_at: null, share_with_friends: true },
    { user_id: RAND, deleted_at: null, share_with_friends: false }
  ]
});
t('participant share OFF: participant still sees the posted game', S.feedVisible(RAND, opted, isFriend) && S.playerCanSee(RAND, opted));
t('participant share OFF: participant\'s friends who are not friends with the creator or another sharing player do NOT see it',
  !S.feedVisible(R_FRIEND, opted, isFriend));
t('participant share OFF: creator\'s friends still see it', S.feedVisible(C_FRIEND, opted, isFriend));
t('participant share OFF: a friend of both still sees it through the creator', S.feedVisible(BOTH, opted, isFriend));
t('participant share OFF: stranger still does not see it', !S.feedVisible(STRANGER, opted, isFriend));
t('participant share OFF: creator still sees own posted game', S.feedVisible(CHRISTIAN, opted, isFriend));

const bothOff = game({
  seats: [
    { user_id: CHRISTIAN, deleted_at: null, share_with_friends: false },
    { user_id: RAND, deleted_at: null, share_with_friends: false }
  ]
});
t('creator share_with_friends OFF does not hide the game from the creator\'s friends (creator posting is is_posted)',
  S.feedVisible(C_FRIEND, bothOff, isFriend) && S.feedVisible(CHRISTIAN, bothOff, isFriend));
t('both participants opted out: participant-only friend still blocked', !S.feedVisible(R_FRIEND, bothOff, isFriend));

t('deleted seat does not grant friend access', !S.feedVisible(R_FRIEND, game({
  seats: [
    { user_id: CHRISTIAN, deleted_at: null, share_with_friends: true },
    { user_id: RAND, deleted_at: '2026-12-01T00:00:00Z', share_with_friends: true }
  ]
}), isFriend));

t('feed item flags: participant ON', JSON.stringify(S.feedFlags(RAND, game())) === JSON.stringify({ is_participant: true, my_share_with_friends: true }));
t('feed item flags: participant OFF', JSON.stringify(S.feedFlags(RAND, opted)) === JSON.stringify({ is_participant: true, my_share_with_friends: false }));
t('feed item flags: creator friend is not a participant', JSON.stringify(S.feedFlags(C_FRIEND, game())) === JSON.stringify({ is_participant: false, my_share_with_friends: true }));
t('show toggle only for a linked participant on a posted game', S.showShareToggle({ is_participant: true, is_posted: true }) && !S.showShareToggle({ is_participant: false, is_posted: true }) && !S.showShareToggle({ is_participant: true, is_posted: false }));

t('rpcResult: missing function is unavailable (v42 not live)', S.rpcResult({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.set_participant_feed_share' } }).unavailable === true);
t('rpcResult: ok payload', S.rpcResult({ data: { ok: true, game_id: 'g1', share_with_friends: false }, error: null }).ok === true);

const root = path.join(__dirname, '..', '..');
const mig = fs.readFileSync(path.join(root, 'supabase_v42_per_player_sharing.sql'), 'utf8');
const rb = fs.readFileSync(path.join(root, 'supabase_v42_per_player_sharing_rollback.sql'), 'utf8');
t('migration adds share_with_friends boolean not null default true', /share_with_friends boolean not null default true/.test(mig));
t('migration updates list_feed_games with share_with_friends = true on the friend-seat branch', /list_feed_games/.test(mig) && /gp\.share_with_friends\s*=\s*true/.test(mig));
t('migration returns my_share_with_friends and is_participant', /my_share_with_friends/.test(mig) && /is_participant/.test(mig));
t('migration updates _v40_can_interact_feed_game with the same share rule', /_v40_can_interact_feed_game/.test(mig) && /share_with_friends/.test(mig));
t('migration adds set_participant_feed_share', /create or replace function public\.set_participant_feed_share/.test(mig));
t('migration: SECURITY DEFINER and search_path public', /security definer/.test(mig) && /set search_path to 'public'/.test(mig));
t('migration: zero anon grants; authenticated execute on the new RPC',
  !/grant execute on function public\.set_participant_feed_share[\s\S]*anon/.test(mig) &&
  /revoke all on function public\.set_participant_feed_share\(uuid, boolean\) from public, anon/.test(mig) &&
  /grant execute on function public\.set_participant_feed_share\(uuid, boolean\) to authenticated/.test(mig));
t('rollback drops the column and restores list_feed_games', /drop column if exists share_with_friends/.test(rb) && /list_feed_games/.test(rb));
t('rollback drops set_participant_feed_share', /drop function if exists public\.set_participant_feed_share/.test(rb));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

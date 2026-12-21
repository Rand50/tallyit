// v57 Rematch payload + Activity Inbox aggregation. Usage: node v3/tests/v57_rematch_activity_tests.js
'use strict';
const R = require('../rematch.js');
const A = require('../activity_inbox.js');
let pass = 0, fail = 0;
const t = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); } };

const ME = 'user-rand';
const AUD = 'user-audrey';
const ZED = 'user-zach';

const catan = {
  type: 'catan',
  version: 'Cities & Knights (to 13 VP)',
  startTime: '2026-12-20T18:00:00.000Z',
  endTime: '2026-12-20T20:00:00.000Z',
  duration_seconds: 7200,
  winner: 'Audrey',
  players: [
    { name: 'Audrey', score: 13, userId: AUD },
    { name: 'Rand', score: 10, userId: ME, isSelf: true },
    { name: 'Kit', score: 8 }
  ],
  rounds: [{ deltas: [2, 1, 0] }],
  meta: {
    diceStats: { totalRolls: 38, counts: { 7: 5 } },
    catanBoard: { hexes: [{ id: 0 }], seed: 42 },
    duration_seconds: 7200
  }
};

t('playable: listed games including Custom', R.PLAYABLE.indexOf('catan') >= 0 && R.PLAYABLE.indexOf('euchre') >= 0 && R.isPlayable({ type: 'other' }) && R.isPlayable({ type: 'custom' }));
t('playable: unknown type is rejected', R.isPlayable({ type: 'chess' }) === false && R.buildPayload({ type: 'chess', players: [{ name: 'A' }] }).ok === false);

const p = R.buildPayload(catan, { selfId: ME });
t('payload: ok + same type', p.ok === true && p.type === 'catan');
t('payload: preserves C&K version', p.version === 'Cities & Knights (to 13 VP)');
t('payload: players stay in original order', p.players.map((x) => x.name).join(',') === 'Audrey,Rand,Kit');
t('payload: linked user_ids preserved', p.players[0].userId === AUD && p.players[1].userId === ME && p.players[2].userId == null);
t('payload: self seat marked', p.players[1].isSelf === true);
t('payload: Catan does not need extra setup', p.needsSetup === false);
t('payload: Aeon\'s End needs setup', R.buildPayload({ type: 'aeonsend', version: 'Normal', players: [{ name: 'Rand' }, { name: 'Audrey' }] }).needsSetup === true);

const fresh = R.freshSession(p, '2026-12-21T12:00:00.000Z');
t('fresh: scores reset to 0', fresh.players.every((x) => x.score === 0));
t('fresh: linked ids kept on reset players', fresh.players[0].userId === AUD && fresh.players[1].userId === ME);
t('fresh: rounds empty', Array.isArray(fresh.rounds) && fresh.rounds.length === 0);
t('fresh: timer cleared', fresh.duration_seconds === 0 && fresh.meta.duration_seconds == null);
t('fresh: dice stats cleared', fresh.diceStats == null && fresh.meta.diceStats == null);
t('fresh: catan board cleared', fresh.catanBoard == null && fresh.meta.catanBoard == null);
t('fresh: winner and end cleared', fresh.winner == null && fresh.endTime == null);
t('fresh: new startTime', fresh.startTime === '2026-12-21T12:00:00.000Z');
t('fresh: does not copy old scores from the source record', catan.players[0].score === 13 && fresh.players[0].score === 0);

const nertz = {
  type: 'nertz', version: 'Long game (to 150)', nertzMode: 'teams',
  players: [
    { name: 'Team 1', partners: [{ name: 'Rand', userId: ME }, { name: 'Audrey', userId: AUD }] },
    { name: 'Team 2', partners: [{ name: 'Zach', userId: ZED }, { name: 'Kit' }] }
  ]
};
const np = R.buildPayload(nertz, { selfId: ME });
t('nertz: teams flatten to roster order', np.players.map((x) => x.name).join(',') === 'Rand,Audrey,Zach,Kit');
t('nertz: mode preserved', np.nertzMode === 'teams' && np.nertzTeams.length === 2 && np.nertzTeams[0].partners[1].userId === AUD);
t('nertz: version preserved', np.version === 'Long game (to 150)');

t('game_type alias works', R.buildPayload({ game_type: 'qwirkle', version: 'Short game (to 300)', players: ['Audrey', 'Rand'] }).type === 'qwirkle');
t('5-6 Catan version kept', R.buildPayload({ type: 'catan', version: '5-6 Player (to 10 VP)', players: [{ name: 'A' }, { name: 'B' }] }).version === '5-6 Player (to 10 VP)');

const now = Date.parse('2026-12-21T18:00:00.000Z');
t('when: 12m ago', A.activityWhen('2026-12-21T17:48:00.000Z', now) === '12m ago');
t('when: 2h ago', A.activityWhen('2026-12-21T16:00:00.000Z', now) === '2h ago');
t('when: Yesterday', A.activityWhen('2026-12-20T18:00:00.000Z', now) === 'Yesterday');

const games = [
  { game_id: 'g-catan', game_type: 'catan', is_mine: true, i_played: true, posted_at: '2026-12-21T17:00:00.000Z', recorder_name: 'Rand' },
  { game_id: 'g-nertz', game_type: 'nertz', is_mine: true, i_played: true, posted_at: '2026-12-21T15:00:00.000Z', recorder_name: 'Rand' },
  { game_id: 'g-qwirkle', game_type: 'qwirkle', is_mine: false, i_played: true, posted_at: '2026-12-20T18:00:00.000Z', recorder_name: 'Audrey' },
  { game_id: 'g-other', game_type: 'hearts', is_mine: false, i_played: false, posted_at: '2026-12-21T17:50:00.000Z', recorder_name: 'Zach' }
];
const reactions = [
  { game_id: 'g-catan', user_id: AUD, display_name: 'Audrey', reaction: 'trophy', created_at: '2026-12-21T17:48:00.000Z' },
  { game_id: 'g-catan', user_id: AUD, display_name: 'Audrey', reaction: 'trophy', created_at: '2026-12-21T17:48:00.000Z' },
  { game_id: 'g-catan', user_id: ME, display_name: 'Rand', reaction: 'like', created_at: '2026-12-21T17:49:00.000Z' }
];
const comments = [
  { id: 'c1', game_id: 'g-nertz', user_id: ZED, display_name: 'Christian', body: 'Wild comeback', created_at: '2026-12-21T16:00:00.000Z' },
  { id: 'c1', game_id: 'g-nertz', user_id: ZED, display_name: 'Christian', body: 'Wild comeback', created_at: '2026-12-21T16:00:00.000Z' },
  { id: 'c2', game_id: 'g-nertz', user_id: ME, display_name: 'Rand', body: 'Thanks', created_at: '2026-12-21T16:10:00.000Z', is_mine: true }
];

const list = A.aggregate({ games, reactions, comments }, { selfId: ME, now });
t('inbox: three event kinds', list.length === 3, list.map((x) => x.kind));
t('inbox: reverse chronological', list[0].kind === 'reaction' && list[1].kind === 'comment' && list[2].kind === 'logged');
t('inbox: reaction copy', list[0].line === 'Audrey reacted Trophy on your Catan game' && list[0].when === '12m ago');
t('inbox: comment copy', list[1].line === "Christian commented on your Nertz game: 'Wild comeback'" && list[1].when === '2h ago');
t('inbox: logged-with-you copy', list[2].line === 'Audrey logged Qwirkle with you' && list[2].when === 'Yesterday');
t('inbox: skips own reaction and own comment', list.every((x) => x.actorId !== ME));
t('inbox: skips games you did not play and did not record', list.every((x) => x.gameId !== 'g-other'));
t('dedupe: reaction and comment duplicates collapse', A.dedupe(list.concat(list)).length === 3);

t('unread: empty seen means unread', A.hasUnread(list, '') === true);
t('unread: seen after newest is clear', A.hasUnread(list, '2026-12-21T17:49:00.000Z') === false);
t('unread: seen before newest stays on', A.hasUnread(list, '2026-12-21T17:00:00.000Z') === true);
t('unread: no items is clear', A.hasUnread([], '') === false);

t('empty aggregate', A.aggregate({ games: [], reactions: [], comments: [] }, { selfId: ME }).length === 0);
t('reaction label Trophy', A.reactionLabel('trophy') === 'Trophy' && A.reactionLabel('nope') === '');

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

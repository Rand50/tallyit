/* Player stats + head-to-head. Run: node v3/tests/v56_player_stats_tests.js */
'use strict';
const assert = require('assert');
const S = require('../player_stats.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

const ME = { id: 'user-me', displayName: 'Rand' };

function game(over) {
  return Object.assign({
    id: over && over.id || ('g-' + Math.random().toString(16).slice(2)),
    type: 'catan',
    endTime: '2026-12-01T20:00:00.000Z',
    players: []
  }, over || {});
}

t('empty history yields empty stats with no NaN win rate', () => {
  const s = S.computePlayerStats([], ME);
  assert.strictEqual(s.empty, true);
  assert.strictEqual(s.overview.gamesPlayed, 0);
  assert.strictEqual(s.overview.winRate, null);
  assert.strictEqual(s.overview.currentWinStreak, 0);
  assert.strictEqual(s.byGame.length, 0);
  assert.strictEqual(s.headToHead.length, 0);
  const html = S.renderStatsHtml(s);
  assert.ok(!/NaN/.test(html));
  assert.ok(!/0\/0/.test(html));
  assert.match(html, /No logged games yet/);
  assert.match(html, /Log your first game to unlock win streaks, Personal Bests, and Head-to-Head records/);
});

t('incomplete drafts and in-progress games are ignored', () => {
  const s = S.computePlayerStats([
    { id: 'draft', type: 'catan', inProgress: true, players: [{ name: 'Rand', userId: ME.id, score: 4 }] },
    { id: 'open', type: 'nertz', status: 'active', players: [{ name: 'Rand', userId: ME.id, score: 10 }, { name: 'Ned', score: 8 }] },
    game({
      id: 'done',
      players: [
        { name: 'Rand', userId: ME.id, score: 10, isWinner: true },
        { name: 'Ned', userId: 'user-ned', score: 7 }
      ]
    })
  ], ME);
  assert.strictEqual(s.overview.gamesPlayed, 1);
  assert.strictEqual(s.overview.wins, 1);
});

t('overview KPIs, win rate, and play time from durationMs and duration_seconds', () => {
  const s = S.computePlayerStats([
    game({
      id: 'a', endTime: '2026-12-01T18:00:00.000Z', durationMs: 30 * 60000,
      players: [{ name: 'Rand', userId: ME.id, score: 10, isWinner: true }, { name: 'Ned', userId: 'n', score: 8 }]
    }),
    game({
      id: 'b', endTime: '2026-12-02T18:00:00.000Z', duration_seconds: 45 * 60,
      players: [{ name: 'Rand', userId: ME.id, score: 7 }, { name: 'Ned', userId: 'n', score: 11, isWinner: true }]
    }),
    game({
      id: 'c', type: 'flip7', endTime: '2026-12-03T18:00:00.000Z',
      players: [{ name: 'Rand', userId: ME.id, score: 200, isWinner: true }, { name: 'Fay', userId: 'f', score: 140 }]
    })
  ], ME);
  assert.strictEqual(s.empty, false);
  assert.strictEqual(s.overview.gamesPlayed, 3);
  assert.strictEqual(s.overview.wins, 2);
  assert.strictEqual(s.overview.winRate, 67);
  assert.strictEqual(s.overview.playTimeMs, 75 * 60000);
  assert.strictEqual(s.overview.playTimeLabel, '1h 15m');
});

t('current and best win streaks break on a loss or tie', () => {
  const mk = (id, day, win, oppWin) => game({
    id, endTime: '2026-12-' + day + 'T18:00:00.000Z',
    players: [
      { name: 'Rand', userId: ME.id, score: win ? 10 : 6, isWinner: !!win },
      { name: 'Ned', userId: 'n', score: oppWin ? 10 : 6, isWinner: !!oppWin }
    ]
  });
  const s = S.computePlayerStats([
    mk('1', '01', true, false),
    mk('2', '02', true, false),
    mk('3', '03', true, false),
    mk('4', '04', false, true),
    mk('5', '05', true, false),
    mk('6', '06', true, false)
  ], ME);
  assert.strictEqual(s.overview.bestWinStreak, 3);
  assert.strictEqual(s.overview.currentWinStreak, 2);
});

t('Hearts uses low score as Best Score and still counts the winner', () => {
  const s = S.computePlayerStats([
    game({
      id: 'h1', type: 'hearts', endTime: '2026-12-04T18:00:00.000Z',
      players: [
        { name: 'Rand', userId: ME.id, score: 42 },
        { name: 'Ned', userId: 'n', score: 61 },
        { name: 'Fay', userId: 'f', score: 55 }
      ]
    }),
    game({
      id: 'h2', type: 'hearts', endTime: '2026-12-05T18:00:00.000Z',
      players: [
        { name: 'Rand', userId: ME.id, score: 28 },
        { name: 'Ned', userId: 'n', score: 19 },
        { name: 'Fay', userId: 'f', score: 70 }
      ]
    })
  ], ME);
  const hearts = s.byGame.find((r) => r.gameKey === 'hearts');
  assert.ok(hearts);
  assert.strictEqual(hearts.played, 2);
  assert.strictEqual(hearts.wins, 1);
  assert.strictEqual(hearts.lowWins, true);
  assert.strictEqual(hearts.scoreLabel, 'Best Score');
  assert.strictEqual(hearts.bestScore, 28);
  assert.strictEqual(s.overview.wins, 1);
});

t('Oh Hell remains high-score-wins', () => {
  const s = S.computePlayerStats([
    game({
      id: 'oh1', type: 'ohhell',
      players: [
        { name: 'Rand', userId: ME.id, score: 40 },
        { name: 'Ned', userId: 'n', score: 52 }
      ]
    })
  ], ME);
  const oh = s.byGame.find((r) => r.gameKey === 'ohhell');
  assert.strictEqual(oh.lowWins, false);
  assert.strictEqual(oh.scoreLabel, 'High Score');
  assert.strictEqual(oh.bestScore, 40);
  assert.strictEqual(oh.wins, 0);
});

t("Aeon's End counts a team win and does not treat teammates as H2H opponents", () => {
  const s = S.computePlayerStats([
    game({
      id: 'ae-win', type: 'aeonsend',
      meta: { result: 'players' },
      players: [
        { name: 'Rand', userId: ME.id, score: 0 },
        { name: 'Ned', userId: 'n', score: 0 },
        { name: 'Fay', userId: 'f', score: 0 }
      ]
    }),
    game({
      id: 'ae-loss', type: 'aeonsend', endTime: '2026-12-08T18:00:00.000Z',
      meta: { result: 'nemesis' },
      players: [
        { name: 'Rand', userId: ME.id, score: 0 },
        { name: 'Ned', userId: 'n', score: 0 }
      ]
    })
  ], ME);
  assert.strictEqual(s.overview.gamesPlayed, 2);
  assert.strictEqual(s.overview.wins, 1);
  assert.strictEqual(s.overview.losses, 1);
  assert.strictEqual(s.headToHead.length, 0);
  const ae = s.byGame.find((r) => r.gameKey === 'aeonsend');
  assert.strictEqual(ae.played, 2);
  assert.strictEqual(ae.wins, 1);
  assert.strictEqual(ae.coop, true);
  assert.strictEqual(ae.bestScore, null);
  assert.strictEqual(ae.scoreLabel, 'Co-op');
});

t('multiplayer H2H is W-L-T: you won, they won, or neither', () => {
  const s = S.computePlayerStats([
    game({
      id: 'm1', endTime: '2026-12-01T12:00:00.000Z',
      players: [
        { name: 'Rand', userId: ME.id, score: 10, isWinner: true },
        { name: 'Ned', userId: 'n', score: 8 },
        { name: 'Fay', userId: 'f', score: 6 }
      ]
    }),
    game({
      id: 'm2', endTime: '2026-12-02T12:00:00.000Z',
      players: [
        { name: 'Rand', userId: ME.id, score: 7 },
        { name: 'Ned', userId: 'n', score: 11, isWinner: true },
        { name: 'Fay', userId: 'f', score: 5 }
      ]
    }),
    game({
      id: 'm3', endTime: '2026-12-03T12:00:00.000Z',
      players: [
        { name: 'Rand', userId: ME.id, score: 6 },
        { name: 'Ned', userId: 'n', score: 5 },
        { name: 'Fay', userId: 'f', score: 12, isWinner: true }
      ]
    })
  ], ME);
  const ned = s.headToHead.find((r) => r.userId === 'n');
  const fay = s.headToHead.find((r) => r.userId === 'f');
  assert.ok(ned && fay);
  assert.strictEqual(ned.played, 3);
  assert.strictEqual(ned.wins, 1);
  assert.strictEqual(ned.losses, 1);
  assert.strictEqual(ned.ties, 1);
  assert.strictEqual(fay.wins, 1);
  assert.strictEqual(fay.losses, 1);
  assert.strictEqual(fay.ties, 1);
  assert.strictEqual(ned.recordLabel, '1W \u2013 1L \u2013 1T');
  assert.strictEqual(fay.recordLabel, '1W \u2013 1L \u2013 1T');
  const catan = ned.byGame.find((g) => g.gameKey === 'catan');
  assert.strictEqual(catan.wins, 1);
  assert.strictEqual(catan.losses, 1);
  assert.strictEqual(catan.ties, 1);
});

t('linked user_id wins over a colliding display name', () => {
  const s = S.computePlayerStats([
    game({
      id: 'link',
      players: [
        { name: 'Rand', userId: 'someone-else', score: 12, isWinner: true },
        { name: 'Guest Rand', userId: ME.id, score: 4 }
      ]
    })
  ], ME);
  assert.strictEqual(s.overview.gamesPlayed, 1);
  assert.strictEqual(s.overview.wins, 0);
});

t('unlinked seat falls back to normalized display name', () => {
  const s = S.computePlayerStats([
    game({
      id: 'guest',
      createdBy: ME.id,
      players: [
        { name: 'Rand', score: 10, isWinner: true },
        { name: 'Ned', score: 3 }
      ]
    })
  ], ME);
  assert.strictEqual(s.overview.gamesPlayed, 1);
  assert.strictEqual(s.overview.wins, 1);
  const ned = s.headToHead.find((r) => S.normName(r.name) === 'ned');
  assert.ok(ned);
  assert.strictEqual(ned.wins, 1);
});

t('Nertz teammates are not H2H opponents', () => {
  const s = S.computePlayerStats([
    game({
      id: 'nz', type: 'nertz',
      players: [
        { name: 'Us', score: 100, isWinner: true, members: [{ name: 'Rand', userId: ME.id }, { name: 'Ned', userId: 'n' }] },
        { name: 'Them', score: 80, members: [{ name: 'Fay', userId: 'f' }, { name: 'Otis', userId: 'o' }] }
      ]
    })
  ], ME);
  assert.strictEqual(s.overview.wins, 1);
  assert.ok(!s.headToHead.find((r) => r.userId === 'n'));
  assert.ok(s.headToHead.find((r) => r.userId === 'f'));
  assert.ok(s.headToHead.find((r) => r.userId === 'o'));
});

t('by-game rows sort by games played descending', () => {
  const s = S.computePlayerStats([
    game({ id: 'c1', type: 'catan', players: [{ name: 'Rand', userId: ME.id, score: 10, isWinner: true }, { name: 'Ned', score: 8 }] }),
    game({ id: 'c2', type: 'catan', endTime: '2026-12-02T00:00:00.000Z', players: [{ name: 'Rand', userId: ME.id, score: 9 }, { name: 'Ned', score: 10, isWinner: true }] }),
    game({ id: 'f1', type: 'flip7', players: [{ name: 'Rand', userId: ME.id, score: 200, isWinner: true }, { name: 'Ned', score: 10 }] })
  ], ME);
  assert.strictEqual(s.byGame[0].gameKey, 'catan');
  assert.strictEqual(s.byGame[0].played, 2);
  assert.strictEqual(s.byGame[1].gameKey, 'flip7');
});

t('findHeadToHead matches a friend by user id then name', () => {
  const s = S.computePlayerStats([
    game({
      id: 'hh',
      players: [{ name: 'Rand', userId: ME.id, score: 10, isWinner: true }, { name: 'Ned', userId: 'user-ned', score: 4 }]
    })
  ], ME);
  const byId = S.findHeadToHead(s, { userId: 'user-ned', displayName: 'Edward' });
  const byName = S.findHeadToHead(s, { displayName: 'Ned' });
  assert.ok(byId);
  assert.strictEqual(byId.wins, 1);
  assert.ok(byName);
});

t('rendered stats HTML never contains NaN', () => {
  const s = S.computePlayerStats([
    game({
      id: 'r',
      players: [{ name: 'Rand', userId: ME.id, score: 10, isWinner: true }, { name: 'Ned', userId: 'n', score: 2 }]
    })
  ], ME);
  const html = S.renderStatsHtml(s);
  assert.ok(!/NaN/.test(html));
  assert.match(html, /Personal Bests/);
  assert.match(html, /Head-to-Head/);
  assert.match(html, /Current win streak/);
  const sheet = S.renderH2hHtml(s.headToHead[0]);
  assert.match(sheet, /1W/);
  assert.match(sheet, /Recent games/);
});

if (fail) {
  console.log(fail + ' FAILED, ' + pass + ' passed');
  process.exit(1);
}
console.log(pass + ' passed');

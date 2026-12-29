/* Option B History Stats: Matches | Stats | Rivals.
   Run: node v3/tests/v92_history_stats_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const S = require('../player_stats.js');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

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

function seat(name, userId, score, win) {
  return { name, userId, score, isWinner: !!win };
}

t('empty history: streaks are 0 and stats stay empty', () => {
  const s = S.computePlayerStats([], ME);
  assert.strictEqual(s.empty, true);
  assert.strictEqual(s.overview.currentWinStreak, 0);
  assert.strictEqual(s.overview.bestWinStreak, 0);
  assert.strictEqual(s.overview.gamesPlayed, 0);
  assert.strictEqual(s.byGame.length, 0);
  assert.strictEqual(s.headToHead.length, 0);
});

t('current win streak counts consecutive wins from the latest match', () => {
  const s = S.computePlayerStats([
    game({ id: '1', endTime: '2026-12-01T18:00:00.000Z', players: [seat('Rand', ME.id, 10, true), seat('Ned', 'n', 7, false)] }),
    game({ id: '2', endTime: '2026-12-02T18:00:00.000Z', players: [seat('Rand', ME.id, 11, true), seat('Ned', 'n', 8, false)] }),
    game({ id: '3', endTime: '2026-12-03T18:00:00.000Z', players: [seat('Rand', ME.id, 9, true), seat('Ned', 'n', 6, false)] })
  ], ME);
  assert.strictEqual(s.overview.currentWinStreak, 3);
  assert.strictEqual(s.overview.bestWinStreak, 3);
});

t('a loss breaks the current streak and a later win starts a new one', () => {
  const s = S.computePlayerStats([
    game({ id: '1', endTime: '2026-12-01T18:00:00.000Z', players: [seat('Rand', ME.id, 10, true), seat('Ned', 'n', 7, false)] }),
    game({ id: '2', endTime: '2026-12-02T18:00:00.000Z', players: [seat('Rand', ME.id, 10, true), seat('Ned', 'n', 7, false)] }),
    game({ id: '3', endTime: '2026-12-03T18:00:00.000Z', players: [seat('Rand', ME.id, 6, false), seat('Ned', 'n', 10, true)] }),
    game({ id: '4', endTime: '2026-12-04T18:00:00.000Z', players: [seat('Rand', ME.id, 12, true), seat('Ned', 'n', 8, false)] })
  ], ME);
  assert.strictEqual(s.overview.bestWinStreak, 2);
  assert.strictEqual(s.overview.currentWinStreak, 1);
});

t('a tie breaks both current and running win streaks', () => {
  const s = S.computePlayerStats([
    game({ id: '1', endTime: '2026-12-01T18:00:00.000Z', players: [seat('Rand', ME.id, 10, true), seat('Ned', 'n', 7, false)] }),
    game({ id: '2', endTime: '2026-12-02T18:00:00.000Z', players: [seat('Rand', ME.id, 10, true), seat('Ned', 'n', 7, false)] }),
    game({
      id: '3', endTime: '2026-12-03T18:00:00.000Z',
      players: [seat('Rand', ME.id, 9, true), seat('Ned', 'n', 9, true)]
    }),
    game({ id: '4', endTime: '2026-12-04T18:00:00.000Z', players: [seat('Rand', ME.id, 11, true), seat('Ned', 'n', 4, false)] })
  ], ME);
  assert.strictEqual(s.overview.bestWinStreak, 2);
  assert.strictEqual(s.overview.currentWinStreak, 1);
  assert.strictEqual(s.overview.ties, 1);
});

t('streaks follow chronological order even when games arrive newest-first', () => {
  const s = S.computePlayerStats([
    game({ id: 'late', endTime: '2026-12-05T18:00:00.000Z', players: [seat('Rand', ME.id, 10, true), seat('Ned', 'n', 3, false)] }),
    game({ id: 'early', endTime: '2026-12-01T18:00:00.000Z', players: [seat('Rand', ME.id, 4, false), seat('Ned', 'n', 10, true)] }),
    game({ id: 'mid', endTime: '2026-12-03T18:00:00.000Z', players: [seat('Rand', ME.id, 11, true), seat('Ned', 'n', 8, false)] })
  ], ME);
  assert.strictEqual(s.overview.currentWinStreak, 2);
  assert.strictEqual(s.overview.bestWinStreak, 2);
});

t('Personal Bests: Catan uses Best VP and tracks the high score', () => {
  const s = S.computePlayerStats([
    game({ id: 'c1', type: 'catan', endTime: '2026-12-01T18:00:00.000Z', players: [seat('Rand', ME.id, 10, true), seat('Ned', 'n', 8, false)] }),
    game({ id: 'c2', type: 'catan', endTime: '2026-12-02T18:00:00.000Z', players: [seat('Rand', ME.id, 8, false), seat('Ned', 'n', 11, true)] }),
    game({ id: 'c3', type: 'catan', endTime: '2026-12-03T18:00:00.000Z', players: [seat('Rand', ME.id, 12, true), seat('Ned', 'n', 9, false)] })
  ], ME);
  const catan = s.byGame.find((r) => r.gameKey === 'catan');
  assert.ok(catan);
  assert.strictEqual(catan.played, 3);
  assert.strictEqual(catan.wins, 2);
  assert.strictEqual(catan.winRate, 67);
  assert.strictEqual(catan.bestScore, 12);
  assert.strictEqual(catan.bestLabel, 'Best VP');
  assert.strictEqual(catan.bestUnit, 'VP');
});

t('Personal Bests: Hearts keeps the lowest score as Best', () => {
  const s = S.computePlayerStats([
    game({
      id: 'h1', type: 'hearts', endTime: '2026-12-04T18:00:00.000Z',
      players: [seat('Rand', ME.id, 42, false), seat('Ned', 'n', 18, true), seat('Fay', 'f', 55, false)]
    }),
    game({
      id: 'h2', type: 'hearts', endTime: '2026-12-05T18:00:00.000Z',
      players: [seat('Rand', ME.id, 27, true), seat('Ned', 'n', 40, false), seat('Fay', 'f', 61, false)]
    })
  ], ME);
  const hearts = s.byGame.find((r) => r.gameKey === 'hearts');
  assert.strictEqual(hearts.bestScore, 27);
  assert.strictEqual(hearts.lowWins, true);
  assert.match(hearts.bestLabel, /Best/);
});

t('Personal Bests sort by most played, then highest wins', () => {
  const s = S.computePlayerStats([
    game({ id: 'f1', type: 'flip7', endTime: '2026-12-01T18:00:00.000Z', players: [seat('Rand', ME.id, 200, true), seat('Ned', 'n', 120, false)] }),
    game({ id: 'c1', type: 'catan', endTime: '2026-12-02T18:00:00.000Z', players: [seat('Rand', ME.id, 10, true), seat('Ned', 'n', 7, false)] }),
    game({ id: 'c2', type: 'catan', endTime: '2026-12-03T18:00:00.000Z', players: [seat('Rand', ME.id, 9, false), seat('Ned', 'n', 10, true)] }),
    game({ id: 'w1', type: 'wingspan', endTime: '2026-12-04T18:00:00.000Z', players: [seat('Rand', ME.id, 80, true), seat('Ned', 'n', 70, false)] }),
    game({ id: 'w2', type: 'wingspan', endTime: '2026-12-05T18:00:00.000Z', players: [seat('Rand', ME.id, 90, true), seat('Ned', 'n', 60, false)] })
  ], ME);
  assert.strictEqual(s.byGame[0].gameKey, 'wingspan');
  assert.strictEqual(s.byGame[0].played, 2);
  assert.strictEqual(s.byGame[0].wins, 2);
  assert.strictEqual(s.byGame[1].gameKey, 'catan');
  assert.strictEqual(s.byGame[1].played, 2);
  assert.strictEqual(s.byGame[2].gameKey, 'flip7');
});

t('Head-to-Head W-L-T: compares each pair by score, so a non-winner is not automatically tied', () => {
  const s = S.computePlayerStats([
    game({
      id: 'm1', endTime: '2026-12-01T12:00:00.000Z',
      players: [seat('Rand', ME.id, 10, true), seat('Ned', 'n', 8, false), seat('Fay', 'f', 6, false)]
    }),
    game({
      id: 'm2', endTime: '2026-12-02T12:00:00.000Z',
      players: [seat('Rand', ME.id, 7, false), seat('Ned', 'n', 11, true), seat('Fay', 'f', 5, false)]
    }),
    game({
      id: 'm3', endTime: '2026-12-03T12:00:00.000Z',
      players: [seat('Rand', ME.id, 6, false), seat('Ned', 'n', 5, false), seat('Fay', 'f', 12, true)]
    })
  ], ME);
  const ned = s.headToHead.find((r) => r.userId === 'n');
  const fay = s.headToHead.find((r) => r.userId === 'f');
  assert.ok(ned && fay);
  assert.strictEqual(ned.played, 3);
  assert.strictEqual(ned.wins, 2);
  assert.strictEqual(ned.losses, 1);
  assert.strictEqual(ned.ties, 0);
  assert.strictEqual(ned.winRate, 67);
  assert.strictEqual(fay.wins, 2);
  assert.strictEqual(fay.losses, 1);
  assert.strictEqual(fay.ties, 0);
  assert.strictEqual(ned.recordLabel, '2W \u2013 1L');
});

t('Head-to-Head sorts rivals by games together', () => {
  const s = S.computePlayerStats([
    game({ id: 'a', endTime: '2026-12-01T12:00:00.000Z', players: [seat('Rand', ME.id, 10, true), seat('Ned', 'n', 4, false)] }),
    game({ id: 'b', endTime: '2026-12-02T12:00:00.000Z', players: [seat('Rand', ME.id, 10, true), seat('Ned', 'n', 4, false)] }),
    game({ id: 'c', endTime: '2026-12-03T12:00:00.000Z', players: [seat('Rand', ME.id, 10, true), seat('Fay', 'f', 4, false)] })
  ], ME);
  assert.strictEqual(s.headToHead[0].userId, 'n');
  assert.strictEqual(s.headToHead[0].played, 2);
  assert.strictEqual(s.headToHead[1].userId, 'f');
});

t('Option B Stats HTML shows streak banner, 3-stat strip, Personal Bests, and See all rivals', () => {
  const s = S.computePlayerStats([
    game({ id: '1', endTime: '2026-12-01T18:00:00.000Z', players: [seat('Rand', ME.id, 10, true), seat('Ned', 'n', 7, false)] }),
    game({ id: '2', type: 'flip7', endTime: '2026-12-02T18:00:00.000Z', players: [seat('Rand', ME.id, 180, false), seat('Fay', 'f', 200, true)] }),
    game({ id: '3', endTime: '2026-12-03T18:00:00.000Z', players: [seat('Rand', ME.id, 11, true), seat('Ned', 'n', 8, false)] })
  ], ME);
  const html = S.renderStatsHtml(s);
  assert.ok(!/NaN/.test(html));
  assert.match(html, /Current win streak/);
  assert.match(html, /Best streak/);
  assert.match(html, /1 win/);
  assert.match(html, />Games</);
  assert.match(html, />Wins</);
  assert.match(html, /Win %/);
  assert.match(html, /Personal Bests/);
  assert.match(html, /played/);
  assert.match(html, /Best VP/);
  assert.match(html, /Win rate/);
  assert.match(html, /See all rivals/);
  assert.match(html, /Ned/);
  assert.ok(!/Games Played/.test(html));
  assert.ok(!/See all rivals &gt;/.test(html), 'See all rivals must use the SVG chevron, not a literal >');
  assert.match(html, /ps-see-rivals[\s\S]*ps-chev/);
  const bestBlock = html.slice(html.indexOf('ps-best-score'), html.indexOf('ps-best-score') + 180);
  assert.ok(bestBlock.indexOf('ps-best-v') < bestBlock.indexOf('ps-best-k'), 'best score sits above the Best caption');
  assert.ok(html.indexOf('id="ps-bests-h"') < html.indexOf('class="ps-card"'), 'Personal Bests heading sits above its card');
  assert.ok(html.indexOf('id="ps-h2h-h"') < html.lastIndexOf('class="ps-card"'), 'Head-to-Head heading sits above its card');
});

t('Friends View Stats scrolls to the top of History instead of the inner panel', () => {
  const js = read('v3/player_stats.js');
  assert.match(js, /function openMyStats\(\)[\s\S]*scrollHistoryTop/);
  assert.ok(!/function openMyStats\(\)[\s\S]*scrollIntoView/.test(js));
});

t('Option B Rivals HTML lists every opponent with W-L-T and win rate', () => {
  const s = S.computePlayerStats([
    game({ id: '1', endTime: '2026-12-01T18:00:00.000Z', players: [seat('Rand', ME.id, 10, true), seat('Ned', 'n', 7, false)] }),
    game({ id: '2', endTime: '2026-12-02T18:00:00.000Z', players: [seat('Rand', ME.id, 6, false), seat('Fay', 'f', 10, true)] })
  ], ME);
  assert.strictEqual(typeof S.renderRivalsHtml, 'function');
  const html = S.renderRivalsHtml(s);
  assert.ok(!/NaN/.test(html));
  assert.match(html, /Ned/);
  assert.match(html, /Fay/);
  assert.match(html, /1\u20130/);
  assert.match(html, /0\u20131/);
  assert.match(html, /games together|game together/);
});

t('expanded rival Shared matches uses the head-to-head result, so an 8-8 tie is Tie', () => {
  const s = S.computePlayerStats([
    game({
      id: 'tie8', type: 'catan', endTime: '2026-12-04T12:00:00.000Z',
      players: [seat('Rand', ME.id, 8, false), seat('Ned', 'n', 8, false), seat('Fay', 'f', 12, true)]
    })
  ], ME);
  const ned = s.headToHead.find((r) => r.userId === 'n');
  assert.ok(ned);
  assert.strictEqual(ned.ties, 1);
  const html = S.renderRivalsHtml(s, ned.key);
  assert.match(html, /Shared matches/);
  assert.match(html, /ps-shared-r">Tie</);
  assert.doesNotMatch(html, /ps-shared-r">Loss</);
});

t('empty Stats and Rivals HTML invite the player to log a first game', () => {
  const s = S.computePlayerStats([], ME);
  const stats = S.renderStatsHtml(s);
  const rivals = S.renderRivalsHtml(s);
  const copy = /Log your first game to unlock win streaks, Personal Bests, and Head-to-Head records/;
  assert.match(stats, copy);
  assert.match(rivals, copy);
  assert.match(stats, /data-ps="play"/);
  assert.match(rivals, /data-ps="play"/);
});

t('History segmented control source is Matches | Stats | Rivals', () => {
  const js = read('v3/player_stats.js');
  const css = read('v3/player_stats.css');
  assert.match(js, /data-ps-mode="matches"/);
  assert.match(js, />Matches</);
  assert.match(js, />Stats</);
  assert.match(js, />Rivals</);
  assert.ok(!/>Games<\/button>/.test(js));
  assert.match(css, /#0c0d10/);
  assert.match(css, /grid-template-columns:\s*repeat\(3/);
});

t('BUILD and CACHE_NAME are v117-nertz-counter-team-edit-2026-12-28', () => {
  assert.match(read('sw.js'), /const CACHE_NAME = 'v117-nertz-counter-team-edit-2026-12-28'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v117-nertz-counter-team-edit-2026-12-28'/m);
});

if (fail) {
  console.log(fail + ' FAILED, ' + pass + ' passed');
  process.exit(1);
}
console.log(pass + ' passed');

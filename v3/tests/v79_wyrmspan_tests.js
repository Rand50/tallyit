/* Run: node v3/tests/v79_wyrmspan_tests.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let WY;
try { WY = require('../wyrmspan_logic.js'); } catch (e) { WY = null; }
const RT = require('../v26_record_tools.js');
const Social = require('../social_scoring.js');
const HR = require('../house_rules.js');
const VC = require('../variations_catalog.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}
function read(rel) { return fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8'); }

function game(names, opts) {
  assert.ok(WY, 'WyrmspanLogic is missing');
  const r = WY.createGame(names || ['Rand', 'Audrey'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}

const CATS = ['guild', 'dragons', 'abilities', 'eggs', 'cached', 'tucked', 'objectives', 'leftovers'];

t('createGame: 1-5 players, default 2-ready pad, eight categories at 0, highest wins', () => {
  const s = game();
  assert.strictEqual(WY.GAME_KEY, 'wyrmspan');
  assert.strictEqual(s.type, 'wyrmspan');
  assert.strictEqual(s.players.length, 2);
  assert.strictEqual(s.lowWins, false);
  assert.deepStrictEqual(WY.ALL_KEYS, CATS);
  assert.strictEqual(WY.CATEGORIES.length, 8);
  assert.deepStrictEqual(s.players.map((p) => p.score), [0, 0]);
  CATS.forEach((k) => assert.strictEqual(s.players[0][k], 0));
  assert.strictEqual(s.players[0].visibleDragons, 0);
  assert.ok(WY.createGame(['Solo']).ok);
  assert.ok(WY.createGame(['A', 'B', 'C', 'D', 'E']).ok);
  assert.ok(!WY.createGame([]).ok);
  assert.ok(!WY.createGame(['A', 'B', 'C', 'D', 'E', 'F']).ok);
  assert.ok(!WY.createGame(['Rand', 'rand']).ok);
  const n = WY.normalize({ players: [{ name: 'Rand' }, { name: 'Audrey' }, { name: 'Sam' }] });
  assert.ok(n.ok);
  assert.strictEqual(WY.init(['A', 'B']).ok, true);
});

t('category steps and direct entry add into the live total', () => {
  let s = game();
  s = must(WY.adjustScore(s, 0, 'guild', 1));
  s = must(WY.setScore(s, 0, 'guild', 12));
  s = must(WY.setScore(s, 0, 'dragons', 34));
  s = must(WY.setScore(s, 0, 'abilities', 9));
  s = must(WY.setScore(s, 0, 'eggs', 7));
  s = must(WY.setScore(s, 0, 'cached', 6));
  s = must(WY.setScore(s, 0, 'tucked', 8));
  s = must(WY.setScore(s, 0, 'objectives', 15));
  s = must(WY.setScore(s, 0, 'leftovers', 5));
  assert.strictEqual(s.players[0].guild, 12);
  assert.strictEqual(WY.playerTotal(s, 0), 96);
  assert.strictEqual(s.players[0].score, 96);
  assert.ok(!WY.setScore(s, 0, 'guild', -1).ok);
  assert.ok(!WY.setScore(s, 0, 'unknown', 3).ok);
  s = must(WY.adjustScore(s, 0, 'eggs', -2));
  assert.strictEqual(s.players[0].eggs, 5);
  s = must(WY.adjustScore(s, 0, 'eggs', -20));
  assert.strictEqual(s.players[0].eggs, 0);
});

t('leftovers helper scores 1 VP per coin plus 1 VP per 4 leftover items, rounded down', () => {
  assert.strictEqual(WY.leftoverVp(3, 7), 4);
  assert.strictEqual(WY.leftoverVp(0, 3), 0);
  assert.strictEqual(WY.leftoverVp(2, 8), 4);
  let s = game();
  s = must(WY.setLeftovers(s, 0, 3, 7));
  assert.strictEqual(s.players[0].coins, 3);
  assert.strictEqual(s.players[0].items, 7);
  assert.strictEqual(s.players[0].leftovers, 4);
  assert.strictEqual(s.players[0].score, 4);
  s = must(WY.setScore(s, 0, 'leftovers', 9));
  assert.strictEqual(s.players[0].leftovers, 9);
  assert.strictEqual(s.players[0].score, 9);
});

t('undo restores every increment, helper, and direct edit', () => {
  let s = game();
  s = must(WY.setScore(s, 1, 'dragons', 30));
  s = must(WY.adjustScore(s, 1, 'dragons', 1));
  assert.strictEqual(s.players[1].dragons, 31);
  assert.ok(WY.canUndo(s));
  s = must(WY.undo(s));
  assert.strictEqual(s.players[1].dragons, 30);
  s = must(WY.undo(s));
  assert.strictEqual(s.players[1].dragons, 0);
  assert.ok(!WY.canUndo(s));
  assert.ok(!WY.undo(s).ok);
});

t('tied highest totals break on most visible dragons, then share the win', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  s = must(WY.setScore(s, 0, 'guild', 40));
  s = must(WY.setScore(s, 1, 'guild', 40));
  s = must(WY.setScore(s, 2, 'guild', 30));
  assert.ok(WY.needsTiebreak(s));
  let ranked = WY.standings(s);
  assert.strictEqual(ranked.filter((r) => r.isWinner).length, 2);
  s = must(WY.setVisibleDragons(s, 0, 8));
  s = must(WY.setVisibleDragons(s, 1, 6));
  ranked = WY.standings(s);
  assert.strictEqual(ranked[0].name, 'Rand');
  assert.ok(ranked[0].isWinner);
  assert.ok(!ranked[1].isWinner);
  assert.strictEqual(ranked.filter((r) => r.isWinner).length, 1);
  s = must(WY.setVisibleDragons(s, 1, 8));
  ranked = WY.standings(s);
  assert.strictEqual(ranked.filter((r) => r.isWinner).length, 2);
  assert.strictEqual(WY.finish(s).record.winner, 'Rand, Audrey');
  s = must(WY.setScore(s, 1, 'guild', 41));
  assert.ok(!WY.needsTiebreak(s));
  ranked = WY.standings(s);
  assert.strictEqual(ranked[0].name, 'Audrey');
  assert.strictEqual(ranked.filter((r) => r.isWinner).length, 1);
});

t('solo games never need a tiebreaker and still finish', () => {
  let s = game(['Solo']);
  s = must(WY.setScore(s, 0, 'eggs', 4));
  assert.ok(!WY.needsTiebreak(s));
  const rec = WY.finish(s).record;
  assert.strictEqual(rec.winner, 'Solo');
  assert.strictEqual(rec.players[0].score, 4);
});

t('finish writes History with the eight-category breakdown and dragon tiebreak', () => {
  let s = game(['Rand', 'Audrey'], { id: 'wy1' });
  s = must(WY.setScore(s, 0, 'guild', 12));
  s = must(WY.setScore(s, 0, 'dragons', 34));
  s = must(WY.setScore(s, 0, 'abilities', 9));
  s = must(WY.setScore(s, 0, 'eggs', 7));
  s = must(WY.setScore(s, 0, 'cached', 6));
  s = must(WY.setScore(s, 0, 'tucked', 8));
  s = must(WY.setScore(s, 0, 'objectives', 15));
  s = must(WY.setScore(s, 0, 'leftovers', 5));
  s = must(WY.setScore(s, 1, 'dragons', 40));
  s = must(WY.setScore(s, 1, 'eggs', 20));
  const fin = WY.finish(s);
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.type, 'wyrmspan');
  assert.strictEqual(rec.game_key, 'wyrmspan');
  assert.strictEqual(rec.lowWins, false);
  assert.strictEqual(rec.players[0].score, 96);
  assert.strictEqual(rec.players[1].score, 60);
  assert.strictEqual(rec.winner, 'Rand');
  assert.strictEqual(rec.players[0].guild, 12);
  assert.strictEqual(rec.players[0].objectives, 15);
  assert.ok(rec.meta && rec.meta.wyrmspan);
  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'wyrmspan');
  assert.strictEqual(d.gameName, 'Wyrmspan');
  assert.strictEqual(d.mode, 'categories');
  CATS.forEach((k) => assert.ok(d.categories.some((c) => c.key === k), k));
  assert.deepStrictEqual(d.players.map((p) => p.score), [96, 60]);
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'wyrmspan' });
  assert.ok(Array.isArray(lb));
});

t('History record_tools edit recomputes Wyrmspan totals from categories', () => {
  let s = game(['Rand', 'Audrey']);
  s = must(WY.setScore(s, 0, 'dragons', 20));
  s = must(WY.setScore(s, 1, 'dragons', 18));
  const rec = WY.finish(s).record;
  const edited = RT.recomputeRecord(rec, { categories: [{ index: 1, key: 'dragons', value: 25 }] }, { enforcePermission: false });
  assert.ok(edited.ok, (edited.errors || []).join('; '));
  assert.strictEqual(edited.record.players[1].dragons, 25);
  assert.strictEqual(edited.record.players[1].score, 25);
  assert.strictEqual(edited.record.winner, 'Audrey');
});

t('catalog, house rules, and aliases register Wyrmspan', () => {
  assert.strictEqual(Social.GAMES_META.wyrmspan.low, false);
  assert.strictEqual(Social.GAMES_META.wyrmspan.name, 'Wyrmspan');
  assert.strictEqual(VC.normalizeGameKey('wyrmspan'), 'wyrmspan');
  assert.strictEqual(VC.normalizeGameKey('Wyrmspan'), 'wyrmspan');
  const schema = HR.getRuleSchema('wyrmspan');
  assert.ok(Array.isArray(schema));
  assert.strictEqual(RT.GAMES.wyrmspan.name, 'Wyrmspan');
  const vars = VC.getVariationsForGame('wyrmspan');
  assert.ok(vars.some((v) => v.isDefault));
});

t('markup, safe-area, IP, and cache stay scoped to Wyrmspan', () => {
  const css = read('v3/wyrmspan.css');
  const ui = read('v3/wyrmspan.js');
  const markup = read('v3/wyrmspan_markup.html');
  const shell = read('v3/shell.html');
  assert.match(css, /var\(--tt-sat, 0px\)/);
  assert.ok(!/--tt-sat-c/.test(css), 'Wyrmspan header must not use --tt-sat-c');
  assert.match(css, /wyrmspan-header/);
  assert.match(css, /pointer-events:\s*none/);
  assert.match(ui, /WyrmspanEngineSync/);
  assert.match(markup, /id="wy-shell"/);
  assert.ok(!/id="wy-undo"/.test(markup) && !/id="wy-save"/.test(markup), 'scoring uses the shared dock, not a second Undo / Save Game bar');
  assert.match(markup, /4\/1\/0/);
  assert.ok(css.indexOf('body.theme-wyrmspan') === css.indexOf('body.theme-'));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(css + ui + markup));
  assert.ok(!/wyrmspan-box/.test(css + markup + ui), 'box art stays on the Play tile');
  assert.ok(!/assets\/games\/wyrmspan/.test(css + markup), 'Play tile art stays out of scoring screens');
  assert.match(shell, /id="wy-shell"|__WY_MARKUP__/);
  assert.match(read('sw.js'), /wyrmspan-header/);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

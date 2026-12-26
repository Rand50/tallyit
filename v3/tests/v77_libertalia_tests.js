/* Run: node v3/tests/v77_libertalia_tests.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const LB = require('../libertalia_logic.js');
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
  const r = LB.createGame(names || ['Audrey', 'Rand', 'Sam', 'Mia'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}

t('createGame: 1-6 players, three empty voyages, totals start at 0', () => {
  const s = game();
  assert.strictEqual(LB.GAME_KEY, 'libertalia');
  assert.strictEqual(s.type, 'libertalia');
  assert.strictEqual(s.players.length, 4);
  s.players.forEach((p) => {
    assert.deepStrictEqual(p.voyages, [0, 0, 0]);
    assert.strictEqual(p.score, 0);
    assert.strictEqual(p.reputation, null);
  });
  assert.strictEqual(s.selectedPlayer, 0);
  assert.strictEqual(s.selectedVoyage, 0);
  assert.ok(LB.createGame(['Solo']).ok);
  assert.ok(LB.createGame(['A', 'B', 'C', 'D', 'E', 'F']).ok);
  assert.ok(!LB.createGame([]).ok);
  assert.ok(!LB.createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G']).ok);
  assert.ok(!LB.createGame(['Rand', 'rand']).ok);
});

t('voyage scores sum to the running doubloon total', () => {
  let s = game(['Audrey', 'Rand']);
  s = must(LB.setScore(s, 0, 0, 14));
  s = must(LB.setScore(s, 0, 1, 18));
  s = must(LB.setScore(s, 0, 2, 9));
  assert.strictEqual(LB.playerTotal(s.players[0]), 41);
  assert.strictEqual(s.players[0].score, 41);
  s = must(LB.setScore(s, 1, 0, 12));
  s = must(LB.setScore(s, 1, 1, 15));
  s = must(LB.setScore(s, 1, 2, 11));
  assert.strictEqual(s.players[1].score, 38);
  const ranked = LB.standings(s);
  assert.strictEqual(ranked[0].name, 'Audrey');
  assert.ok(ranked[0].isWinner);
  assert.strictEqual(s.winner, 'Audrey');
});

t('bumpScore supports -1 / +1 / +5 and voyage totals never drop below 0', () => {
  let s = game(['Audrey', 'Rand']);
  s = must(LB.bumpScore(s, 0, 1, 5));
  assert.strictEqual(s.players[0].voyages[1], 5);
  s = must(LB.bumpScore(s, 0, 1, 1));
  assert.strictEqual(s.players[0].voyages[1], 6);
  s = must(LB.bumpScore(s, 0, 1, -1));
  assert.strictEqual(s.players[0].voyages[1], 5);
  s = must(LB.setScore(s, 0, 1, 0));
  assert.ok(!LB.bumpScore(s, 0, 1, -1).ok);
  assert.strictEqual(s.players[0].voyages[1], 0);
  assert.ok(!LB.setScore(s, 0, 1, -3).ok);
});

t('highest total wins; Reputation breaks a tie only when totals match', () => {
  let s = game(['Audrey', 'Rand', 'Sam']);
  s = must(LB.setScore(s, 0, 0, 10));
  s = must(LB.setScore(s, 1, 0, 12));
  s = must(LB.setScore(s, 2, 0, 8));
  assert.strictEqual(LB.isTied(s), false);
  assert.ok(!LB.setReputation(s, 0, 5).ok, 'Reputation stays closed when nobody is tied');
  assert.strictEqual(LB.isTied(game(['Audrey', 'Rand'])), false, 'opening zeros are not a scored tie');
  let ranked = LB.standings(s);
  assert.strictEqual(ranked[0].name, 'Rand');
  assert.strictEqual(ranked.filter((r) => r.isWinner).length, 1);

  s = must(LB.setScore(s, 0, 0, 12));
  assert.strictEqual(LB.isTied(s), true);
  ranked = LB.standings(s);
  assert.strictEqual(ranked.filter((r) => r.isWinner).length, 2);
  assert.strictEqual(s.winner, 'Audrey, Rand');

  s = must(LB.setReputation(s, 0, 4));
  s = must(LB.setReputation(s, 1, 7));
  ranked = LB.standings(s);
  assert.strictEqual(ranked[0].name, 'Rand');
  assert.ok(ranked[0].isWinner);
  assert.strictEqual(ranked.filter((r) => r.isWinner).length, 1);
  assert.strictEqual(s.winner, 'Rand');
  assert.strictEqual(s.tiebreaker, 'Reputation');

  s = must(LB.setReputation(s, 0, 7));
  ranked = LB.standings(s);
  assert.strictEqual(ranked.filter((r) => r.isWinner).length, 2);
});

t('undo restores the previous voyage score', () => {
  let s = game();
  assert.strictEqual(LB.canUndo(s), false);
  s = must(LB.setScore(s, 2, 2, 10));
  assert.strictEqual(LB.canUndo(s), true);
  s = must(LB.undo(s));
  assert.strictEqual(s.players[2].voyages[2], 0);
  assert.strictEqual(LB.canUndo(s), false);
});

t('finish writes History with voyages, total doubloons, winner, and tiebreaker', () => {
  let s = game(['Audrey', 'Rand', 'Sam', 'Mia']);
  s = must(LB.setScore(s, 0, 0, 14));
  s = must(LB.setScore(s, 0, 1, 18));
  s = must(LB.setScore(s, 0, 2, 9));
  s = must(LB.setScore(s, 1, 0, 12));
  s = must(LB.setScore(s, 1, 1, 15));
  s = must(LB.setScore(s, 1, 2, 11));
  const fin = LB.finish(s);
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.type, 'libertalia');
  assert.strictEqual(rec.lowWins, false);
  rec.players.forEach((p) => {
    assert.ok(Array.isArray(p.voyages) && p.voyages.length === 3);
    assert.strictEqual(p.score, p.voyages[0] + p.voyages[1] + p.voyages[2]);
  });
  assert.strictEqual(rec.players[0].score, 41);
  assert.strictEqual(rec.winner, 'Audrey');
  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'libertalia');
  assert.strictEqual(d.gameName, 'Libertalia');
  assert.ok(d.categories.some((c) => c.key === 'voyage1'));
  assert.ok(d.categories.some((c) => c.key === 'voyage2'));
  assert.ok(d.categories.some((c) => c.key === 'voyage3'));
  assert.ok(d.categories.some((c) => c.key === 'total'));
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'libertalia' });
  assert.ok(Array.isArray(lb));
});

t('History record_tools edit recomputes voyage totals and winner', () => {
  let s = game(['Audrey', 'Rand']);
  s = must(LB.setScore(s, 0, 0, 5));
  s = must(LB.setScore(s, 1, 0, 4));
  const rec = LB.finish(s).record;
  const edited = RT.recomputeRecord(rec, {
    categories: [{ index: 1, key: 'voyage1', value: 9 }]
  }, { enforcePermission: false });
  assert.ok(edited.ok, (edited.errors || []).join('; '));
  assert.strictEqual(edited.record.players[1].voyages[0], 9);
  assert.strictEqual(edited.record.players[1].score, 9);
  assert.strictEqual(edited.record.winner, 'Rand');
});

t('catalog, house rules, and aliases register Libertalia', () => {
  assert.strictEqual(Social.GAMES_META.libertalia.low, false);
  assert.strictEqual(Social.GAMES_META.libertalia.name, 'Libertalia');
  assert.strictEqual(VC.normalizeGameKey('libertalia'), 'libertalia');
  assert.strictEqual(VC.normalizeGameKey('Libertalia'), 'libertalia');
  assert.strictEqual(VC.normalizeGameKey('winds of galecrest'), 'libertalia');
  const schema = HR.getRuleSchema('libertalia');
  assert.ok(Array.isArray(schema));
  assert.strictEqual(RT.GAMES.libertalia.name, 'Libertalia');
  const vars = VC.getVariationsForGame('libertalia');
  assert.ok(vars.some((v) => v.isDefault));
});

t('markup, safe-area, original header, and cache stay scoped to Libertalia', () => {
  const css = read('v3/libertalia.css');
  const ui = read('v3/libertalia.js');
  const markup = read('v3/libertalia_markup.html');
  const shell = read('v3/shell.html');
  assert.match(css, /var\(--tt-sat, 0px\)/);
  assert.ok(!/--tt-sat-c/.test(css), 'Libertalia header must not use --tt-sat-c');
  assert.match(css, /libertalia-header-a/);
  assert.match(css, /libertalia-parchment/);
  assert.match(css, /pointer-events:\s*none/);
  assert.ok(!/libertalia-box-art|assets\/games\/libertalia/.test(css), 'scoring CSS must not use box art');
  assert.ok(!/libertalia-box-art|assets\/games\/libertalia/.test(markup), 'scoring markup must not use box art');
  assert.match(ui, /LibertaliaEngineSync/);
  assert.match(markup, /id="lb-shell"/);
  assert.match(markup, /Tiebreaker: Reputation/);
  assert.ok(!/id="lb-voyage-tabs"/.test(markup), 'voyage pills are replaced by clickable column headers');
  assert.match(markup, /class="lb-col"/);
  assert.match(read('v3/engine.js'), /setupImg: 'assets\/libertalia\/libertalia-header-a\.webp'/);
  assert.match(read('v3/engine.js'), /art: 'assets\/libertalia\/libertalia-header-a\.webp'/);
  assert.ok(!/id="lb-undo"/.test(markup) && !/id="lb-save"/.test(markup), 'scoring uses the shared dock, not a second Undo / Save Game bar');
  assert.ok(css.indexOf('body.theme-libertalia') === css.indexOf('body.theme-'));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(css + ui + markup));
  assert.match(shell, /id="lb-shell"|__LB_MARKUP__/);
  assert.match(read('sw.js'), /libertalia-header-a/);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

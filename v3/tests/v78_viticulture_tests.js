/* Run: node v3/tests/v78_viticulture_tests.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const VT = require('../viticulture_logic.js');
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
  const r = VT.createGame(names || ['Rand', 'Audrey', 'Sam', 'Mia'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}

t('createGame: 1-6 players, default Essential 20 VP, scores start at 0', () => {
  const s = game();
  assert.strictEqual(VT.GAME_KEY, 'viticulture');
  assert.strictEqual(s.type, 'viticulture');
  assert.strictEqual(s.players.length, 4);
  assert.strictEqual(s.target, 20);
  assert.strictEqual(s.tuscany, false);
  assert.strictEqual(s.finalYear, false);
  s.players.forEach((p) => assert.strictEqual(p.score, 0));
  assert.strictEqual(VT.createGame(['Solo']).ok, true);
  assert.strictEqual(VT.createGame(['A', 'B', 'C', 'D', 'E', 'F']).ok, true);
  assert.strictEqual(VT.createGame([]).ok, false);
  assert.strictEqual(VT.createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G']).ok, false);
});

t('fast VP steps update the selected player and undo restores the previous total', () => {
  let s = game(['Rand', 'Audrey']);
  s = must(VT.bumpScore(s, 0, 5));
  s = must(VT.bumpScore(s, 0, 3));
  s = must(VT.bumpScore(s, 0, 2));
  s = must(VT.bumpScore(s, 0, 1));
  assert.strictEqual(s.players[0].score, 11);
  s = must(VT.bumpScore(s, 0, -1));
  assert.strictEqual(s.players[0].score, 10);
  assert.strictEqual(VT.canUndo(s), true);
  s = must(VT.undo(s));
  assert.strictEqual(s.players[0].score, 11);
  assert.strictEqual(VT.bumpScore(s, 0, 4).ok, false);
});

t('reaching 20 VP starts the final year and scores may exceed 20', () => {
  let s = game(['Rand', 'Audrey']);
  s = must(VT.setScore(s, 0, 19));
  assert.strictEqual(s.finalYear, false);
  s = must(VT.setScore(s, 0, 20));
  assert.strictEqual(s.finalYear, true);
  s = must(VT.setScore(s, 0, 23));
  assert.strictEqual(s.players[0].score, 23);
  assert.strictEqual(s.finalYear, true);
  assert.strictEqual(VT.finalYear(s), true);
});

t('Tuscany uses a 25 VP target for the final-year trigger', () => {
  let s = game(['Rand', 'Audrey'], { tuscany: true });
  assert.strictEqual(s.tuscany, true);
  assert.strictEqual(s.target, 25);
  s = must(VT.setScore(s, 0, 20));
  assert.strictEqual(s.finalYear, false);
  s = must(VT.setScore(s, 1, 25));
  assert.strictEqual(s.finalYear, true);
  s = must(VT.setScore(s, 1, 27));
  assert.strictEqual(s.players[1].score, 27);
});

t('highest VP wins; Lira then Cellar then Grapes break a shared top score', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  assert.strictEqual(VT.tiedLeaders(s).length, 0);
  s = must(VT.setScore(s, 0, 18));
  s = must(VT.setScore(s, 1, 18));
  s = must(VT.setScore(s, 2, 12));
  let ranked = VT.standings(s);
  assert.strictEqual(ranked[0].score, 18);
  assert.strictEqual(ranked.filter((r) => r.isWinner).length, 2);
  assert.strictEqual(VT.tiedLeaders(s).length, 2);

  assert.strictEqual(VT.setTiebreak(s, 2, 'lira', 9).ok, false);
  s = must(VT.setTiebreak(s, 0, 'lira', 4));
  s = must(VT.setTiebreak(s, 1, 'lira', 7));
  s = must(VT.setTiebreak(s, 0, 'cellar', 3));
  s = must(VT.setTiebreak(s, 1, 'cellar', 1));
  s = must(VT.setTiebreak(s, 0, 'grapes', 2));
  s = must(VT.setTiebreak(s, 1, 'grapes', 8));
  ranked = VT.standings(s);
  assert.strictEqual(ranked[0].name, 'Audrey');
  assert.strictEqual(ranked[0].isWinner, true);
  assert.strictEqual(ranked[1].name, 'Rand');

  s = must(VT.setTiebreak(s, 0, 'lira', 7));
  ranked = VT.standings(s);
  assert.strictEqual(ranked[0].name, 'Rand');

  s = must(VT.setTiebreak(s, 1, 'cellar', 3));
  s = must(VT.setTiebreak(s, 0, 'grapes', 1));
  s = must(VT.setTiebreak(s, 1, 'grapes', 5));
  ranked = VT.standings(s);
  assert.strictEqual(ranked[0].name, 'Audrey');
});

t('finish writes History with VP, target mode, winner, and tiebreaker', () => {
  let s = game(['Rand', 'Audrey', 'Sam', 'Mia'], { tuscany: true });
  s = must(VT.setScore(s, 0, 21));
  s = must(VT.setScore(s, 1, 18));
  s = must(VT.setScore(s, 2, 15));
  s = must(VT.setScore(s, 3, 12));
  const fin = VT.finish(s);
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.type, 'viticulture');
  assert.strictEqual(rec.target, 25);
  assert.strictEqual(rec.tuscany, true);
  assert.strictEqual(rec.finalYear, false);
  assert.strictEqual(rec.winner, 'Rand');
  assert.strictEqual(rec.players[0].score, 21);
  assert.strictEqual(rec.meta.viticulture.target, 25);
  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'viticulture');
  assert.strictEqual(d.gameName, 'Viticulture');
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'viticulture' });
  assert.ok(Array.isArray(lb));
});

t('History record_tools edit recomputes VP winner and Tuscany target', () => {
  let s = game(['Rand', 'Audrey']);
  s = must(VT.setScore(s, 0, 16));
  s = must(VT.setScore(s, 1, 14));
  const rec = VT.finish(s).record;
  const edited = RT.recomputeRecord(rec, {
    players: [{ index: 1, score: 22 }]
  }, { enforcePermission: false });
  assert.ok(edited.ok, (edited.errors || []).join('; '));
  assert.strictEqual(edited.record.players[1].score, 22);
  assert.strictEqual(edited.record.winner, 'Audrey');
});

t('catalog, house rules, and aliases register Viticulture', () => {
  assert.strictEqual(Social.GAMES_META.viticulture.low, false);
  assert.strictEqual(Social.GAMES_META.viticulture.name, 'Viticulture');
  assert.strictEqual(VC.normalizeGameKey('viticulture'), 'viticulture');
  assert.strictEqual(VC.normalizeGameKey('Viticulture'), 'viticulture');
  const schema = HR.getRuleSchema('viticulture');
  assert.ok(Array.isArray(schema));
  assert.ok(schema.some((r) => r.key === 'tuscany' && r.defaultValue === false));
  assert.strictEqual(RT.GAMES.viticulture.name, 'Viticulture');
  const vars = VC.getVariationsForGame('viticulture');
  assert.ok(vars.some((v) => v.isDefault));
});

t('markup, safe-area, original header art, and cache stay scoped to Viticulture', () => {
  const css = read('v3/viticulture.css');
  const ui = read('v3/viticulture.js');
  const markup = read('v3/viticulture_markup.html');
  const shell = read('v3/shell.html');
  assert.match(css, /var\(--tt-sat, 0px\)/);
  assert.ok(!/--tt-sat-c/.test(css), 'Viticulture header must not use --tt-sat-c');
  assert.match(css, /viticulture-header-a/);
  assert.ok(!/viticulture-box-art|box-art/.test(css), 'scoring CSS must not use box art');
  assert.match(css, /pointer-events:\s*none/);
  assert.match(ui, /ViticultureEngineSync/);
  assert.match(ui, /viticulture-header-a\.webp/);
  assert.match(ui, /vt-cluster/);
  assert.match(markup, /id="vt-shell"/);
  assert.match(markup, /Tuscany: 25/);
  assert.match(markup, /Tiebreaker: Lira/);
  assert.ok(!/id="vt-undo"/.test(markup) && !/id="vt-save"/.test(markup), 'scoring uses the shared dock, not a second Undo / Save Game bar');
  assert.ok(css.indexOf('body.theme-viticulture') === css.indexOf('body.theme-'));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(css + ui + markup));
  assert.match(shell, /id="vt-shell"|__VT_MARKUP__/);
  assert.match(read('sw.js'), /viticulture-header-a/);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

/* Run: node v3/tests/v69_azul_tests.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const AZ = require('../azul_logic.js');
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
  const r = AZ.createGame(names || ['Rand', 'Audrey', 'Sam'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}

t('createGame: 2-4 players, round 1 at 0, highest wins', () => {
  const s = game();
  assert.strictEqual(AZ.GAME_KEY, 'azul');
  assert.strictEqual(s.type, 'azul');
  assert.strictEqual(s.players.length, 3);
  assert.strictEqual(s.lowWins, false);
  assert.strictEqual(s.roundCount, 1);
  assert.strictEqual(s.currentRound, 0);
  assert.deepStrictEqual(s.players.map((p) => p.score), [0, 0, 0]);
  assert.strictEqual(s.players[0].rounds[0].tilePoints, 0);
  assert.strictEqual(s.players[0].rounds[0].floorCount, 0);
  assert.strictEqual(s.players[0].completedRows, 0);
  assert.ok(!AZ.createGame(['Solo']).ok);
  assert.ok(AZ.createGame(['A', 'B']).ok);
  assert.ok(AZ.createGame(['A', 'B', 'C', 'D']).ok);
  assert.ok(!AZ.createGame(['A', 'B', 'C', 'D', 'E']).ok);
  assert.ok(!AZ.createGame(['Rand', 'rand']).ok);
  const n = AZ.normalize({ players: [{ name: 'Rand' }, { name: 'Audrey' }] });
  assert.ok(n.ok);
  assert.strictEqual(AZ.init(['A', 'B']).ok, true);
});

t('floor line maps 0..7 broken tiles to official cumulative penalties', () => {
  assert.deepStrictEqual(AZ.FLOOR_PENALTIES, [0, -1, -2, -4, -6, -8, -11, -14]);
  for (let n = 0; n <= 7; n++) {
    assert.strictEqual(AZ.floorPenalty(n), AZ.FLOOR_PENALTIES[n]);
  }
  assert.strictEqual(AZ.floorPenalty(-1), 0);
  assert.strictEqual(AZ.floorPenalty(9), -14);
});

t('all 8 floor-line values apply to the live round score', () => {
  for (let n = 0; n <= 7; n++) {
    let s = game(['Rand', 'Audrey']);
    s = must(AZ.setTilePoints(s, 0, 0, 12));
    s = must(AZ.setFloorCount(s, 0, 0, n));
    const round = AZ.roundBreakdown(s, 0, 0);
    assert.strictEqual(round.tilePoints, 12);
    assert.strictEqual(round.floorCount, n);
    assert.strictEqual(round.floorPenalty, AZ.FLOOR_PENALTIES[n]);
    assert.strictEqual(round.net, 12 + AZ.FLOOR_PENALTIES[n]);
    assert.strictEqual(AZ.playerTotal(s, 0), Math.max(0, 12 + AZ.FLOOR_PENALTIES[n]));
  }
});

t('tapping the active floor pill again clears it back to 0', () => {
  let s = game(['Rand', 'Audrey']);
  s = must(AZ.setFloorCount(s, 0, 0, 3));
  assert.strictEqual(s.players[0].rounds[0].floorCount, 3);
  s = must(AZ.toggleFloorCount(s, 0, 0, 3));
  assert.strictEqual(s.players[0].rounds[0].floorCount, 0);
  s = must(AZ.toggleFloorCount(s, 0, 0, 5));
  assert.strictEqual(s.players[0].rounds[0].floorCount, 5);
});

t('0-point floor clamp never lets a running total drop below 0', () => {
  let s = game(['Rand', 'Audrey']);
  s = must(AZ.setTilePoints(s, 0, 0, 3));
  s = must(AZ.setFloorCount(s, 0, 0, 7));
  assert.strictEqual(AZ.roundBreakdown(s, 0, 0).net, 3 - 14);
  assert.strictEqual(AZ.playerRunning(s, 0), 0);
  assert.strictEqual(AZ.playerTotal(s, 0), 0);
  s = must(AZ.addRound(s));
  s = must(AZ.setTilePoints(s, 0, 1, 8));
  s = must(AZ.setFloorCount(s, 0, 1, 1));
  assert.strictEqual(AZ.playerRunning(s, 0), 7);
  assert.strictEqual(AZ.playerTotal(s, 0), 7);
});

t('multi-round accumulation clamps after every round', () => {
  let s = game(['Rand', 'Audrey']);
  s = must(AZ.setTilePoints(s, 0, 0, 10));
  s = must(AZ.setFloorCount(s, 0, 0, 2));
  assert.strictEqual(AZ.playerRunning(s, 0), 8);
  s = must(AZ.addRound(s));
  s = must(AZ.setCurrentRound(s, 1));
  s = must(AZ.setTilePoints(s, 0, 1, 4));
  s = must(AZ.setFloorCount(s, 0, 1, 6));
  assert.strictEqual(AZ.playerRunning(s, 0), 1);
  s = must(AZ.addRound(s));
  s = must(AZ.setTilePoints(s, 0, 2, 2));
  s = must(AZ.setFloorCount(s, 0, 2, 4));
  assert.strictEqual(AZ.roundBreakdown(s, 0, 2).clamped, true);
  assert.strictEqual(AZ.playerRunning(s, 0), 0);
  s = must(AZ.addRound(s));
  s = must(AZ.setTilePoints(s, 0, 3, 12));
  s = must(AZ.setFloorCount(s, 0, 3, 3));
  assert.strictEqual(AZ.roundBreakdown(s, 0, 3).net, 8);
  assert.strictEqual(AZ.playerRunning(s, 0), 8);
});

t('end-game row, column, and color bonuses clamp to 0..5', () => {
  let s = game(['Rand', 'Audrey']);
  s = must(AZ.setBonus(s, 0, 'completedRows', 2));
  s = must(AZ.setBonus(s, 0, 'completedColumns', 1));
  s = must(AZ.setBonus(s, 0, 'completedColors', 0));
  assert.strictEqual(AZ.bonusTotal(s.players[0]), 2 * 2 + 1 * 7 + 0 * 10);
  s = must(AZ.adjustBonus(s, 0, 'completedRows', 10));
  assert.strictEqual(s.players[0].completedRows, 5);
  s = must(AZ.adjustBonus(s, 0, 'completedColumns', -9));
  assert.strictEqual(s.players[0].completedColumns, 0);
  s = must(AZ.setBonus(s, 0, 'completedColors', 5));
  s = must(AZ.setTilePoints(s, 0, 0, 20));
  assert.strictEqual(AZ.playerTotal(s, 0), 20 + 5 * 2 + 0 * 7 + 5 * 10);
  assert.ok(!AZ.setBonus(s, 0, 'completedRows', 6).ok);
  assert.ok(!AZ.setBonus(s, 0, 'nope', 1).ok);
});

t('row-count tiebreaker and shared victory', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  s = must(AZ.setTilePoints(s, 0, 0, 20));
  s = must(AZ.setTilePoints(s, 1, 0, 20));
  s = must(AZ.setTilePoints(s, 2, 0, 11));
  let fin = AZ.finish(s);
  assert.strictEqual(fin.record.winner, 'Rand, Audrey');
  s = must(AZ.setBonus(s, 0, 'completedRows', 2));
  s = must(AZ.setBonus(s, 1, 'completedRows', 3));
  s = must(AZ.setTilePoints(s, 0, 0, 22));
  s = must(AZ.setTilePoints(s, 1, 0, 20));
  fin = AZ.finish(s);
  assert.strictEqual(AZ.playerTotal(s, 0), 26);
  assert.strictEqual(AZ.playerTotal(s, 1), 26);
  assert.strictEqual(fin.record.winner, 'Audrey');
  assert.strictEqual(fin.record.players[1].place, 1);
  assert.strictEqual(fin.record.players[0].place, 2);
  s = must(AZ.setBonus(s, 0, 'completedRows', 3));
  s = must(AZ.setTilePoints(s, 1, 0, 22));
  fin = AZ.finish(s);
  assert.strictEqual(AZ.playerTotal(s, 0), 28);
  assert.strictEqual(AZ.playerTotal(s, 1), 28);
  assert.strictEqual(fin.record.winner, 'Rand, Audrey');
});

t('undo restores tile points, floor, rounds, and bonuses', () => {
  let s = game();
  s = must(AZ.setTilePoints(s, 1, 0, 9));
  s = must(AZ.setFloorCount(s, 1, 0, 3));
  s = must(AZ.addRound(s));
  s = must(AZ.setBonus(s, 1, 'completedRows', 2));
  assert.ok(AZ.canUndo(s));
  s = must(AZ.undo(s));
  assert.strictEqual(s.players[1].completedRows, 0);
  s = must(AZ.undo(s));
  assert.strictEqual(s.roundCount, 1);
  s = must(AZ.undo(s));
  assert.strictEqual(s.players[1].rounds[0].floorCount, 0);
  s = must(AZ.undo(s));
  assert.strictEqual(s.players[1].rounds[0].tilePoints, 0);
  assert.ok(!AZ.canUndo(s));
  assert.ok(!AZ.undo(s).ok);
});

t('finish writes placements, round breakdown, and History record tools', () => {
  let s = game(['Rand', 'Audrey', 'Sam'], { id: 'az1' });
  s = must(AZ.setTilePoints(s, 0, 0, 12));
  s = must(AZ.setFloorCount(s, 0, 0, 3));
  s = must(AZ.addRound(s));
  s = must(AZ.setTilePoints(s, 0, 1, 8));
  s = must(AZ.setBonus(s, 0, 'completedRows', 2));
  s = must(AZ.setBonus(s, 0, 'completedColumns', 1));
  s = must(AZ.setTilePoints(s, 1, 0, 10));
  s = must(AZ.setTilePoints(s, 2, 0, 7));
  const fin = AZ.finish(s);
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.type, 'azul');
  assert.strictEqual(rec.lowWins, false);
  assert.strictEqual(rec.players[0].score, 12 - 4 + 8 + 4 + 7);
  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'azul');
  assert.strictEqual(d.gameName, 'Azul');
  assert.ok(d.categories.some((c) => c.key === 'completedRows' && c.label === 'Rows'));
  assert.ok(d.categories.some((c) => c.key === 'completedColumns'));
  assert.ok(d.categories.some((c) => c.key === 'completedColors'));
  assert.ok(d.categories.some((c) => /Round 1/.test(c.label)));
  assert.ok(d.rounds && d.rounds.length >= 2);
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'azul' });
  assert.ok(Array.isArray(lb));
  const perm = RT.canEditRecord(rec, null);
  assert.strictEqual(perm.canEdit, true);
});

t('History record_tools edit recomputes Azul totals, clamp, and row tiebreak', () => {
  let s = game(['Rand', 'Audrey']);
  s = must(AZ.setTilePoints(s, 0, 0, 10));
  s = must(AZ.setTilePoints(s, 1, 0, 10));
  const rec = AZ.finish(s).record;
  assert.strictEqual(rec.winner, 'Rand, Audrey');
  const edited = RT.recomputeRecord(rec, { categories: [{ index: 1, key: 'round-0', value: 16 }] }, { enforcePermission: false });
  assert.ok(edited.ok, (edited.errors || []).join('; '));
  assert.strictEqual(edited.record.players[1].rounds[0].tilePoints, 16);
  assert.strictEqual(edited.record.winner, 'Audrey');
  const rows = RT.recomputeRecord(edited.record, { categories: [
    { index: 0, key: 'round-0', value: 16 },
    { index: 1, key: 'round-0', value: 16 },
    { index: 0, key: 'completedRows', value: 2 },
    { index: 1, key: 'completedRows', value: 1 }
  ] }, { enforcePermission: false });
  assert.ok(rows.ok, (rows.errors || []).join('; '));
  assert.strictEqual(rows.record.players[0].score, 20);
  assert.strictEqual(rows.record.players[1].score, 18);
  assert.strictEqual(rows.record.winner, 'Rand');
});

t('catalog, house rules, and aliases register Azul', () => {
  assert.strictEqual(Social.GAMES_META.azul.low, false);
  assert.strictEqual(Social.GAMES_META.azul.name, 'Azul');
  assert.strictEqual(VC.normalizeGameKey('azul'), 'azul');
  assert.strictEqual(VC.normalizeGameKey('Azul'), 'azul');
  const schema = HR.getRuleSchema('azul');
  assert.ok(Array.isArray(schema));
  assert.strictEqual(RT.GAMES.azul.name, 'Azul');
  const vars = VC.getVariationsForGame('azul');
  assert.ok(vars.some((v) => v.isDefault));
});

t('tracker markup, icons, safe-area, and cache stay scoped to Azul', () => {
  const css = read('v3/azul.css');
  const ui = read('v3/azul.js');
  const markup = read('v3/azul_markup.html');
  const shell = read('v3/shell.html');
  assert.match(css, /var\(--tt-sat, 0px\)/);
  assert.ok(!/--tt-sat-c/.test(css), 'Azul header must not use --tt-sat-c');
  assert.match(css, /azul-panorama\.jpg/);
  assert.match(css, /pointer-events:\s*none/);
  assert.match(ui, /AzulEngineSync/);
  assert.match(ui, /preventScroll:\s*true/);
  assert.match(markup, /id="az-shell"/);
  assert.match(markup, /END-GAME BONUSES|End-Game Bonuses/);
  assert.ok(css.indexOf('body.theme-azul') === css.indexOf('body.theme-'));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(css + ui + markup));
  assert.match(shell, /id="az-shell"|__AZ_MARKUP__/);
  assert.match(read('sw.js'), /azul\.svg|azul-box-art/);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

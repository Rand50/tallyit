/* Run: node v3/tests/v68_cascadia_tests.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const CA = require('../cascadia_logic.js');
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
  const r = CA.createGame(names || ['Rand', 'Audrey', 'Sam'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}
function setHab(s, i, key, n) { return must(CA.setScore(s, i, key, n)); }

t('createGame: 1-6 players, categories at 0, highest wins', () => {
  const s = game();
  assert.strictEqual(CA.GAME_KEY, 'cascadia');
  assert.strictEqual(s.type, 'cascadia');
  assert.strictEqual(s.players.length, 3);
  assert.strictEqual(s.lowWins, false);
  assert.deepStrictEqual(s.players.map((p) => p.score), [0, 0, 0]);
  assert.strictEqual(s.players[0].bear, 0);
  assert.strictEqual(s.players[0].natureTokens, 0);
  assert.ok(!CA.createGame([]).ok);
  assert.ok(CA.createGame(['Solo']).ok);
  assert.ok(CA.createGame(['A', 'B', 'C', 'D', 'E', 'F']).ok);
  assert.ok(!CA.createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G']).ok);
  assert.ok(!CA.createGame(['Rand', 'rand']).ok);
  const n = CA.normalize({ players: [{ name: 'Rand', bear: 4, mountains: 6, natureTokens: 2 }] });
  assert.ok(n.ok);
  assert.strictEqual(n.state.players[0].bear, 4);
  assert.strictEqual(CA.init(['A', 'B']).ok, true);
});

t('wildlife, corridors, and nature tokens add into the player total', () => {
  let s = game();
  s = must(CA.adjustScore(s, 0, 'bear', 1));
  s = must(CA.setScore(s, 0, 'bear', 11));
  s = must(CA.setScore(s, 0, 'elk', 14));
  s = must(CA.setScore(s, 0, 'salmon', 12));
  s = must(CA.setScore(s, 0, 'hawk', 11));
  s = must(CA.setScore(s, 0, 'fox', 11));
  s = must(CA.setScore(s, 0, 'mountains', 6));
  s = must(CA.setScore(s, 0, 'forests', 4));
  s = must(CA.setScore(s, 0, 'prairies', 7));
  s = must(CA.setScore(s, 0, 'wetlands', 8));
  s = must(CA.setScore(s, 0, 'rivers', 5));
  s = must(CA.setScore(s, 0, 'natureTokens', 2));
  assert.strictEqual(CA.wildlifeTotal(s.players[0]), 59);
  assert.strictEqual(CA.habitatTotal(s.players[0]), 30);
  assert.ok(!CA.setScore(s, 0, 'bear', -1).ok);
  s = must(CA.adjustScore(s, 0, 'fox', -20));
  assert.strictEqual(s.players[0].fox, 0);
});

t('1P solo: +2 for each habitat corridor of 7 or more', () => {
  let s = game(['Rand']);
  s = setHab(s, 0, 'mountains', 7);
  s = setHab(s, 0, 'forests', 6);
  s = setHab(s, 0, 'rivers', 8);
  const b = CA.habitatBonuses(s);
  assert.strictEqual(b.mountains[0], 2);
  assert.strictEqual(b.forests[0], 0);
  assert.strictEqual(b.rivers[0], 2);
  assert.strictEqual(CA.playerTotal(s, 0), 7 + 6 + 8 + 2 + 2);
});

t('2P: sole largest gets +2; a tie for largest gives +1 each', () => {
  let s = game(['Rand', 'Audrey']);
  s = setHab(s, 0, 'mountains', 6);
  s = setHab(s, 1, 'mountains', 4);
  assert.deepStrictEqual(CA.habitatBonuses(s).mountains, [2, 0]);
  s = setHab(s, 1, 'mountains', 6);
  assert.deepStrictEqual(CA.habitatBonuses(s).mountains, [1, 1]);
  s = setHab(s, 0, 'forests', 0);
  s = setHab(s, 1, 'forests', 0);
  assert.deepStrictEqual(CA.habitatBonuses(s).forests, [0, 0]);
});

t('3-4P: sole first +3 and sole second +1', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  s = setHab(s, 0, 'wetlands', 8);
  s = setHab(s, 1, 'wetlands', 5);
  s = setHab(s, 2, 'wetlands', 3);
  assert.deepStrictEqual(CA.habitatBonuses(s).wetlands, [3, 1, 0]);
  s = game(['A', 'B', 'C', 'D']);
  s = setHab(s, 0, 'rivers', 9);
  s = setHab(s, 1, 'rivers', 7);
  s = setHab(s, 2, 'rivers', 4);
  s = setHab(s, 3, 'rivers', 2);
  assert.deepStrictEqual(CA.habitatBonuses(s).rivers, [3, 1, 0, 0]);
});

t('3-4P: two-way tie for first is +2 each and no second place', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  s = setHab(s, 0, 'prairies', 7);
  s = setHab(s, 1, 'prairies', 7);
  s = setHab(s, 2, 'prairies', 6);
  assert.deepStrictEqual(CA.habitatBonuses(s).prairies, [2, 2, 0]);
});

t('3-4P: three-way tie for first is +1 each and no second place', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  s = setHab(s, 0, 'forests', 5);
  s = setHab(s, 1, 'forests', 5);
  s = setHab(s, 2, 'forests', 5);
  assert.deepStrictEqual(CA.habitatBonuses(s).forests, [1, 1, 1]);
});

t('3-4P: a tie for second place awards 0 to second', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  s = setHab(s, 0, 'mountains', 8);
  s = setHab(s, 1, 'mountains', 5);
  s = setHab(s, 2, 'mountains', 5);
  assert.deepStrictEqual(CA.habitatBonuses(s).mountains, [3, 0, 0]);
});

t('0-tile habitats award no majority, and a player with 0 never gets a bonus', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  assert.deepStrictEqual(CA.habitatBonuses(s).rivers, [0, 0, 0]);
  s = setHab(s, 0, 'rivers', 4);
  s = setHab(s, 1, 'rivers', 0);
  s = setHab(s, 2, 'rivers', 0);
  assert.deepStrictEqual(CA.habitatBonuses(s).rivers, [3, 0, 0]);
});

t('undo restores every increment and majority bonus', () => {
  let s = game();
  s = must(CA.setScore(s, 1, 'bear', 12));
  s = must(CA.adjustScore(s, 1, 'bear', 1));
  assert.strictEqual(s.players[1].bear, 13);
  assert.ok(CA.canUndo(s));
  s = must(CA.undo(s));
  assert.strictEqual(s.players[1].bear, 12);
  s = must(CA.undo(s));
  assert.strictEqual(s.players[1].bear, 0);
  assert.ok(!CA.canUndo(s));
  assert.ok(!CA.undo(s).ok);
});

t('Nature Tokens break a score tie; a remaining tie is shared', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  s = must(CA.setScore(s, 0, 'bear', 20));
  s = must(CA.setScore(s, 1, 'bear', 20));
  s = must(CA.setScore(s, 2, 'bear', 11));
  let fin = CA.finish(s);
  assert.strictEqual(fin.record.winner, 'Rand, Audrey');
  s = must(CA.setScore(s, 0, 'natureTokens', 2));
  s = must(CA.setScore(s, 1, 'natureTokens', 5));
  fin = CA.finish(s);
  assert.strictEqual(fin.record.winner, 'Audrey');
  assert.strictEqual(fin.record.players[1].place, 1);
  assert.strictEqual(fin.record.players[0].place, 2);
  s = must(CA.setScore(s, 0, 'natureTokens', 5));
  fin = CA.finish(s);
  assert.strictEqual(fin.record.winner, 'Rand, Audrey');
});

t('finish writes placements, majority breakdown, and History record tools', () => {
  let s = game(['Rand', 'Audrey', 'Sam'], { id: 'ca1' });
  s = must(CA.setScore(s, 0, 'bear', 11));
  s = must(CA.setScore(s, 0, 'elk', 14));
  s = must(CA.setScore(s, 0, 'salmon', 12));
  s = must(CA.setScore(s, 0, 'hawk', 11));
  s = must(CA.setScore(s, 0, 'fox', 11));
  s = must(CA.setScore(s, 0, 'mountains', 6));
  s = must(CA.setScore(s, 0, 'forests', 4));
  s = must(CA.setScore(s, 0, 'prairies', 7));
  s = must(CA.setScore(s, 0, 'wetlands', 8));
  s = must(CA.setScore(s, 0, 'rivers', 5));
  s = must(CA.setScore(s, 0, 'natureTokens', 2));
  s = must(CA.setScore(s, 1, 'bear', 10));
  s = must(CA.setScore(s, 1, 'wetlands', 5));
  s = must(CA.setScore(s, 1, 'mountains', 4));
  s = must(CA.setScore(s, 1, 'natureTokens', 1));
  s = must(CA.setScore(s, 2, 'elk', 9));
  s = must(CA.setScore(s, 2, 'rivers', 7));
  const fin = CA.finish(s);
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.type, 'cascadia');
  assert.strictEqual(rec.lowWins, false);
  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'cascadia');
  assert.strictEqual(d.gameName, 'Cascadia');
  assert.strictEqual(d.mode, 'categories');
  assert.ok(d.categories.some((c) => c.key === 'bear' && c.label === 'Bear'));
  assert.ok(d.categories.some((c) => c.key === 'wetlands'));
  assert.ok(d.categories.some((c) => c.key === 'natureTokens'));
  assert.ok(d.categories.some((c) => c.key === 'majorityBonus'));
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'cascadia' });
  assert.ok(Array.isArray(lb));
});

t('History record_tools edit recomputes Cascadia totals, majority, and Nature Token tiebreak', () => {
  let s = game(['Rand', 'Audrey']);
  s = must(CA.setScore(s, 0, 'bear', 10));
  s = must(CA.setScore(s, 1, 'bear', 10));
  s = must(CA.setScore(s, 0, 'mountains', 6));
  s = must(CA.setScore(s, 1, 'mountains', 4));
  const rec = CA.finish(s).record;
  assert.strictEqual(rec.winner, 'Rand');
  const edited = RT.recomputeRecord(rec, { categories: [{ index: 1, key: 'bear', value: 16 }] }, { enforcePermission: false });
  assert.ok(edited.ok, (edited.errors || []).join('; '));
  assert.strictEqual(edited.record.players[1].bear, 16);
  assert.strictEqual(edited.record.winner, 'Audrey');
  const tokens = RT.recomputeRecord(edited.record, { categories: [{ index: 0, key: 'bear', value: 10 }, { index: 1, key: 'bear', value: 16 }, { index: 0, key: 'natureTokens', value: 2 }] }, { enforcePermission: false });
  assert.ok(tokens.ok, (tokens.errors || []).join('; '));
  assert.strictEqual(tokens.record.players[0].score, 20);
  assert.strictEqual(tokens.record.players[1].score, 20);
  assert.strictEqual(tokens.record.players[0].natureTokens, 2);
  assert.strictEqual(tokens.record.winner, 'Rand');
});

t('catalog, house rules, and aliases register Cascadia', () => {
  assert.strictEqual(Social.GAMES_META.cascadia.low, false);
  assert.strictEqual(Social.GAMES_META.cascadia.name, 'Cascadia');
  assert.strictEqual(VC.normalizeGameKey('cascadia'), 'cascadia');
  assert.strictEqual(VC.normalizeGameKey('Cascadia'), 'cascadia');
  const schema = HR.getRuleSchema('cascadia');
  assert.ok(Array.isArray(schema));
  assert.strictEqual(RT.GAMES.cascadia.name, 'Cascadia');
  const vars = VC.getVariationsForGame('cascadia');
  assert.ok(vars.some((v) => v.isDefault));
});

t('tracker markup, icons, safe-area, and cache stay scoped to Cascadia', () => {
  const css = read('v3/cascadia.css');
  const ui = read('v3/cascadia.js');
  const markup = read('v3/cascadia_markup.html');
  const shell = read('v3/shell.html');
  assert.match(css, /var\(--tt-sat, 0px\)/);
  assert.ok(!/--tt-sat-c/.test(css), 'Cascadia header must not use --tt-sat-c');
  assert.match(css, /cascadia-panorama\.jpg/);
  assert.match(css, /\.ca-panorama \{[\s\S]*?top:\s*0;/);
  assert.ok(!/\.ca-panorama \{[\s\S]*?top:\s*var\(--tt-sat/.test(css), 'Cascadia panorama must bleed to y=0, not start below the safe area');
  assert.match(css, /pointer-events:\s*none/);
  assert.match(ui, /CascadiaEngineSync/);
  assert.match(ui, /preventScroll:\s*true/);
  assert.match(markup, /id="ca-shell"/);
  assert.match(markup, /Habitat Corridors/);
  assert.ok(css.indexOf('body.theme-cascadia') === css.indexOf('body.theme-'));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(css + ui + markup));
  assert.match(shell, /id="ca-shell"|__CA_MARKUP__/);
  assert.match(read('sw.js'), /cascadia\.svg|cascadia-box-art/);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

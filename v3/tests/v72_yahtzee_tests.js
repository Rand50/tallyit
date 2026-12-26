/* Run: node v3/tests/v72_yahtzee_tests.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let YZ;
try { YZ = require('../yahtzee_logic.js'); } catch (e) { YZ = null; }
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
  assert.ok(YZ, 'YahtzeeLogic is missing');
  const r = YZ.createGame(names || ['Rand', 'Audrey'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}

const UPPER = ['aces', 'twos', 'threes', 'fours', 'fives', 'sixes'];
const LOWER = ['threeKind', 'fourKind', 'fullHouse', 'smallStraight', 'largeStraight', 'yahtzee', 'chance'];
const ALL = UPPER.concat(LOWER);

t('createGame: 1-8 players, default scores empty, highest Grand Total wins', () => {
  const s = game();
  assert.strictEqual(YZ.GAME_KEY, 'yahtzee');
  assert.strictEqual(s.type, 'yahtzee');
  assert.strictEqual(s.players.length, 2);
  assert.strictEqual(s.lowWins, false);
  assert.deepStrictEqual(s.players.map((p) => p.score), [0, 0]);
  ALL.forEach((k) => assert.strictEqual(s.players[0].scores[k], null));
  assert.strictEqual(s.players[0].yahtzeeBonus, 0);
  assert.ok(YZ.createGame(['Solo']).ok);
  assert.ok(YZ.createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']).ok);
  assert.ok(!YZ.createGame([]).ok);
  assert.ok(!YZ.createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']).ok);
  assert.ok(!YZ.createGame(['Rand', 'rand']).ok);
  const n = YZ.normalize({ players: [{ name: 'Rand' }, { name: 'Audrey' }] });
  assert.ok(n.ok);
  assert.strictEqual(YZ.init(['A', 'B']).ok, true);
});

t('upper section accepts only 0 or multiples of that face, up to five dice', () => {
  let s = game(['Rand', 'Audrey']);
  assert.deepStrictEqual(YZ.upperChoices('fours'), [0, 4, 8, 12, 16, 20]);
  assert.deepStrictEqual(YZ.upperChoices('aces'), [0, 1, 2, 3, 4, 5]);
  assert.deepStrictEqual(YZ.upperChoices('sixes'), [0, 6, 12, 18, 24, 30]);
  s = must(YZ.setScore(s, 0, 'fours', 12));
  assert.strictEqual(s.players[0].scores.fours, 12);
  assert.ok(!YZ.setScore(s, 0, 'fours', 5).ok);
  assert.ok(!YZ.setScore(s, 0, 'fours', 24).ok);
  assert.ok(!YZ.setScore(s, 0, 'aces', 6).ok);
  s = must(YZ.setScore(s, 0, 'aces', 0));
  assert.strictEqual(s.players[0].scores.aces, 0);
});

t('upper bonus is 0 at 62 and +35 at 63', () => {
  let s = game(['Rand', 'Audrey']);
  s = must(YZ.setScore(s, 0, 'aces', 2));
  s = must(YZ.setScore(s, 0, 'twos', 6));
  s = must(YZ.setScore(s, 0, 'threes', 9));
  s = must(YZ.setScore(s, 0, 'fours', 12));
  s = must(YZ.setScore(s, 0, 'fives', 15));
  s = must(YZ.setScore(s, 0, 'sixes', 18));
  let sum = YZ.playerSummary(s, 0);
  assert.strictEqual(sum.upperSubtotal, 62);
  assert.strictEqual(sum.upperBonus, 0);
  assert.strictEqual(sum.upperTotal, 62);
  s = must(YZ.setScore(s, 0, 'aces', 3));
  sum = YZ.playerSummary(s, 0);
  assert.strictEqual(sum.upperSubtotal, 63);
  assert.strictEqual(sum.upperBonus, 35);
  assert.strictEqual(sum.upperTotal, 98);
  assert.strictEqual(YZ.playerTotal(s, 0), 98);
});

t('all 13 categories score with official values', () => {
  let s = game(['Rand', 'Audrey']);
  s = must(YZ.setScore(s, 0, 'aces', 5));
  s = must(YZ.setScore(s, 0, 'twos', 10));
  s = must(YZ.setScore(s, 0, 'threes', 15));
  s = must(YZ.setScore(s, 0, 'fours', 20));
  s = must(YZ.setScore(s, 0, 'fives', 25));
  s = must(YZ.setScore(s, 0, 'sixes', 30));
  s = must(YZ.setScore(s, 0, 'threeKind', 22));
  s = must(YZ.setScore(s, 0, 'fourKind', 18));
  s = must(YZ.setScore(s, 0, 'fullHouse', 25));
  s = must(YZ.setScore(s, 0, 'smallStraight', 30));
  s = must(YZ.setScore(s, 0, 'largeStraight', 40));
  s = must(YZ.setScore(s, 0, 'yahtzee', 50));
  s = must(YZ.setScore(s, 0, 'chance', 19));
  const sum = YZ.playerSummary(s, 0);
  assert.strictEqual(sum.upperSubtotal, 105);
  assert.strictEqual(sum.upperBonus, 35);
  assert.strictEqual(sum.lowerTotal, 22 + 18 + 25 + 30 + 40 + 50 + 19);
  assert.strictEqual(sum.grandTotal, 105 + 35 + sum.lowerTotal);
  assert.strictEqual(YZ.playerTotal(s, 0), sum.grandTotal);
  assert.ok(YZ.isComplete(s, 0));
  assert.ok(!YZ.setScore(s, 0, 'fullHouse', 20).ok);
  assert.ok(!YZ.setScore(s, 0, 'smallStraight', 25).ok);
  assert.ok(!YZ.setScore(s, 0, 'largeStraight', 30).ok);
  assert.ok(!YZ.setScore(s, 0, 'yahtzee', 25).ok);
  assert.ok(!YZ.setScore(s, 0, 'threeKind', 4).ok);
  assert.ok(!YZ.setScore(s, 0, 'fourKind', 31).ok);
  assert.ok(!YZ.setScore(s, 0, 'chance', 3).ok);
  s = must(YZ.setScore(s, 0, 'threeKind', 0));
  s = must(YZ.setScore(s, 0, 'chance', 5));
  s = must(YZ.setScore(s, 0, 'fourKind', 30));
  assert.strictEqual(s.players[0].scores.threeKind, 0);
});

t('Yahtzee Bonus +100 is gated on a scored 50 in YAHTZEE', () => {
  let s = game(['Rand', 'Audrey']);
  assert.ok(!YZ.addYahtzeeBonus(s, 0).ok);
  s = must(YZ.setScore(s, 0, 'yahtzee', 0));
  assert.ok(!YZ.addYahtzeeBonus(s, 0).ok);
  s = must(YZ.setScore(s, 0, 'yahtzee', 50));
  s = must(YZ.addYahtzeeBonus(s, 0));
  assert.strictEqual(s.players[0].yahtzeeBonus, 1);
  assert.strictEqual(YZ.playerSummary(s, 0).yahtzeeBonusPoints, 100);
  assert.strictEqual(YZ.playerTotal(s, 0), 150);
  s = must(YZ.addYahtzeeBonus(s, 0));
  assert.strictEqual(s.players[0].yahtzeeBonus, 2);
  assert.strictEqual(YZ.playerTotal(s, 0), 250);
  s = must(YZ.removeYahtzeeBonus(s, 0));
  assert.strictEqual(s.players[0].yahtzeeBonus, 1);
  s = must(YZ.setScore(s, 0, 'yahtzee', 0));
  assert.strictEqual(s.players[0].yahtzeeBonus, 0);
  assert.strictEqual(YZ.playerTotal(s, 0), 0);
});

t('editing a scored category replaces the previous value', () => {
  let s = game(['Rand', 'Audrey']);
  s = must(YZ.setScore(s, 0, 'chance', 18));
  s = must(YZ.setScore(s, 0, 'chance', 24));
  assert.strictEqual(s.players[0].scores.chance, 24);
  s = must(YZ.clearScore(s, 0, 'chance'));
  assert.strictEqual(s.players[0].scores.chance, null);
});

t('tie-breaking shares the win when Grand Totals match', () => {
  let s = game(['Rand', 'Audrey', 'Sam']);
  s = must(YZ.setScore(s, 0, 'chance', 20));
  s = must(YZ.setScore(s, 1, 'chance', 20));
  s = must(YZ.setScore(s, 2, 'chance', 12));
  const ranked = YZ.standings(s);
  assert.strictEqual(ranked[0].score, 20);
  assert.strictEqual(ranked.filter((r) => r.isWinner).map((r) => r.name).join(', '), 'Rand, Audrey');
  const fin = YZ.finish(s);
  assert.strictEqual(fin.record.winner, 'Rand, Audrey');
  assert.strictEqual(fin.record.lowWins, false);
});

t('multi-player completion requires all 13 categories for every player', () => {
  let s = game(['Rand', 'Audrey']);
  ALL.forEach((k) => {
    const cat = YZ.CATEGORIES.find((c) => c.key === k);
    const value = cat.kind === 'upper' ? cat.face * 3 : cat.kind === 'fixed' ? cat.value : 15;
    s = must(YZ.setScore(s, 0, k, value));
  });
  assert.ok(YZ.isComplete(s, 0));
  assert.ok(!YZ.isGameComplete(s));
  ALL.forEach((k) => {
    const cat = YZ.CATEGORIES.find((c) => c.key === k);
    const value = cat.kind === 'upper' ? 0 : cat.kind === 'fixed' ? 0 : 0;
    s = must(YZ.setScore(s, 1, k, value));
  });
  assert.ok(YZ.isGameComplete(s));
  const fin = YZ.finish(s);
  assert.ok(fin.ok);
  assert.strictEqual(fin.record.players[0].score, YZ.playerTotal(s, 0));
  assert.ok(fin.record.players[0].score > fin.record.players[1].score);
  assert.strictEqual(fin.record.winner, 'Rand');
});

t('undo restores scores and Yahtzee bonuses', () => {
  let s = game();
  s = must(YZ.setScore(s, 1, 'fives', 20));
  s = must(YZ.setScore(s, 1, 'yahtzee', 50));
  s = must(YZ.addYahtzeeBonus(s, 1));
  assert.ok(YZ.canUndo(s));
  s = must(YZ.undo(s));
  assert.strictEqual(s.players[1].yahtzeeBonus, 0);
  s = must(YZ.undo(s));
  assert.strictEqual(s.players[1].scores.yahtzee, null);
  s = must(YZ.undo(s));
  assert.strictEqual(s.players[1].scores.fives, null);
  assert.ok(!YZ.canUndo(s));
});

t('finish writes placements, category breakdown, and History record tools', () => {
  let s = game(['Rand', 'Audrey'], { id: 'yz1' });
  s = must(YZ.setScore(s, 0, 'aces', 3));
  s = must(YZ.setScore(s, 0, 'yahtzee', 50));
  s = must(YZ.addYahtzeeBonus(s, 0));
  s = must(YZ.setScore(s, 1, 'sixes', 24));
  const fin = YZ.finish(s);
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.type, 'yahtzee');
  assert.strictEqual(rec.lowWins, false);
  assert.strictEqual(rec.players[0].score, 3 + 50 + 100);
  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'yahtzee');
  assert.strictEqual(d.gameName, 'Yahtzee');
  assert.ok(d.categories.some((c) => c.key === 'aces'));
  assert.ok(d.categories.some((c) => c.key === 'yahtzee'));
  assert.ok(d.categories.some((c) => c.key === 'yahtzeeBonus'));
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'yahtzee' });
  assert.ok(Array.isArray(lb));
  const perm = RT.canEditRecord(rec, null);
  assert.strictEqual(perm.canEdit, true);
});

t('History record_tools edit recomputes Yahtzee totals and upper bonus', () => {
  let s = game(['Rand', 'Audrey']);
  s = must(YZ.setScore(s, 0, 'sixes', 18));
  s = must(YZ.setScore(s, 1, 'sixes', 18));
  const rec = YZ.finish(s).record;
  assert.strictEqual(rec.winner, 'Rand, Audrey');
  const edited = RT.recomputeRecord(rec, { categories: [{ index: 1, key: 'sixes', value: 24 }] }, { enforcePermission: false });
  assert.ok(edited.ok, (edited.errors || []).join('; '));
  assert.strictEqual(edited.record.players[1].scores.sixes, 24);
  assert.strictEqual(edited.record.winner, 'Audrey');
});

t('catalog, house rules, and aliases register Yahtzee', () => {
  assert.strictEqual(Social.GAMES_META.yahtzee.low, false);
  assert.strictEqual(Social.GAMES_META.yahtzee.name, 'Yahtzee');
  assert.strictEqual(VC.normalizeGameKey('yahtzee'), 'yahtzee');
  assert.strictEqual(VC.normalizeGameKey('Yahtzee'), 'yahtzee');
  const schema = HR.getRuleSchema('yahtzee');
  assert.ok(Array.isArray(schema));
  assert.ok(schema.some((f) => f.key === 'diceRoller' && f.type === 'boolean' && f.defaultValue === true));
  const defs = HR.getDefaultRules('yahtzee');
  assert.strictEqual(defs.diceRoller, true);
  assert.strictEqual(RT.GAMES.yahtzee.name, 'Yahtzee');
  const vars = VC.getVariationsForGame('yahtzee');
  assert.ok(vars.some((v) => v.isDefault));
});

t('diceRoller defaults on and can be turned off from house rules', () => {
  const on = game(['Rand', 'Audrey']);
  assert.ok(on.rules);
  assert.strictEqual(on.rules.diceRoller, true);
  const off = game(['Rand', 'Audrey'], { houseRules: { diceRoller: false } });
  assert.strictEqual(off.rules.diceRoller, false);
  const rec = YZ.finish(off).record;
  assert.strictEqual(rec.houseRules.diceRoller, false);
});

t('engine wires Yahtzee 5d6 diceConfig from diceRoller and scoring markup has Roll Dice', () => {
  const engine = read('v3/engine.js');
  const markup = read('v3/yahtzee_markup.html');
  const ui = read('v3/yahtzee.js');
  const css = read('v3/yahtzee.css');
  assert.match(engine, /count:\s*5,\s*sides:\s*6,\s*label:\s*'5d6'/);
  assert.match(engine, /diceRoller/);
  assert.match(markup, /id="yz-roll"/);
  assert.match(ui, /yz-roll/);
  assert.match(ui, /openDiceModal/);
  assert.match(css, /\.yz-roll/);
  assert.match(read('v3/dice_markup.html'), /id="die-wrap-4"/);
  assert.match(read('v3/dice_markup.html'), /id="dice-face-log"/);
});

t('tracker markup, header art, safe-area, and cache stay scoped to Yahtzee', () => {
  const css = read('v3/yahtzee.css');
  const ui = read('v3/yahtzee.js');
  const markup = read('v3/yahtzee_markup.html');
  const shell = read('v3/shell.html');
  assert.match(css, /var\(--tt-sat, 0px\)/);
  assert.ok(!/--tt-sat-c/.test(css), 'Yahtzee header must not use --tt-sat-c');
  assert.match(css, /yahtzee-header/);
  assert.match(css, /linear-gradient\(90deg, #e31c23/);
  assert.match(ui, /yz-crown/);
  assert.match(ui, /#e31c23/);
  assert.match(css, /pointer-events:\s*none/);
  assert.match(ui, /YahtzeeEngineSync/);
  assert.match(markup, /id="yz-shell"/);
  assert.match(markup, /UPPER SECTION/);
  assert.match(markup, /LOWER SECTION/);
  assert.ok(css.indexOf('body.theme-yahtzee') === css.indexOf('body.theme-'));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(css + ui + markup));
  assert.match(shell, /id="yz-shell"|__YZ_MARKUP__/);
  assert.match(read('sw.js'), /yahtzee/);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

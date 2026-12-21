/* Run: node v3/tests/euchre_tests.js */
const assert = require('assert');
const EU = require('../euchre_logic.js');
const RT = require('../v26_record_tools.js');
const Social = require('../social_scoring.js');
const HR = require('../house_rules.js');
const VC = require('../variations_catalog.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}

function game(names, opts) {
  const r = EU.createGame(names || ['Rand', 'Audrey', 'Alex', 'Sam'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}

t('createGame: 4 partners, race to 10, hand 1, dealer 0, spades, Stick the Dealer on', () => {
  const s = game();
  assert.strictEqual(EU.GAME_KEY, 'euchre');
  assert.strictEqual(s.type, 'euchre');
  assert.strictEqual(s.players.length, 4);
  assert.deepStrictEqual(s.scores, [0, 0]);
  assert.strictEqual(s.targetScore, 10);
  assert.strictEqual(s.stickTheDealer, true);
  assert.strictEqual(s.hand, 1);
  assert.strictEqual(s.dealerIndex, 0);
  assert.strictEqual(s.trump, 'spades');
  assert.strictEqual(s.makerTeam, 0);
  assert.strictEqual(s.alone, false);
  assert.deepStrictEqual(s.history, []);
  assert.strictEqual(s.winnerTeam, null);
  assert.strictEqual(EU.teamLabel(s, 0), 'Rand & Audrey');
  assert.strictEqual(EU.teamLabel(s, 1), 'Alex & Sam');
  assert.ok(!EU.createGame(['Rand', 'Alex']).ok);
  assert.ok(!EU.createGame([]).ok);
});

t('+1 Made It awards the maker team and rotates the dealer', () => {
  let s = game();
  s = must(EU.setMaker(s, 0));
  s = must(EU.scoreHand(s, 'made'));
  assert.deepStrictEqual(s.scores, [1, 0]);
  assert.strictEqual(s.hand, 2);
  assert.strictEqual(s.dealerIndex, 1);
  assert.strictEqual(s.history.length, 1);
  assert.strictEqual(s.history[0].outcome, 'made');
  assert.strictEqual(s.history[0].points, 1);
  assert.strictEqual(s.history[0].scoringTeam, 0);
  assert.strictEqual(s.winnerTeam, null);
});

t('+2 March awards the maker team two points', () => {
  let s = game();
  s = must(EU.setMaker(s, 1));
  s = must(EU.scoreHand(s, 'march'));
  assert.deepStrictEqual(s.scores, [0, 2]);
  assert.strictEqual(s.history[0].outcome, 'march');
  assert.strictEqual(s.history[0].alone, false);
});

t('+2 Euchred credits the defending team, not the maker', () => {
  let s = game();
  s = must(EU.setMaker(s, 0));
  s = must(EU.scoreHand(s, 'euchred'));
  assert.deepStrictEqual(s.scores, [0, 2]);
  assert.strictEqual(s.history[0].scoringTeam, 1);
  assert.strictEqual(s.history[0].points, 2);
  s = must(EU.setMaker(s, 1));
  s = must(EU.scoreHand(s, 'euchred'));
  assert.deepStrictEqual(s.scores, [2, 2]);
  assert.strictEqual(s.dealerIndex, 2);
  assert.strictEqual(s.hand, 3);
});

t('+4 Lone March awards the maker four and records alone', () => {
  let s = game();
  s = must(EU.setMaker(s, 0));
  s = must(EU.setAlone(s, true));
  s = must(EU.scoreHand(s, 'lone'));
  assert.deepStrictEqual(s.scores, [4, 0]);
  assert.strictEqual(s.history[0].outcome, 'lone');
  assert.strictEqual(s.history[0].alone, true);
  assert.strictEqual(s.history[0].points, 4);
  assert.strictEqual(s.alone, false);
});

t('dealer rotates clockwise through all four seats', () => {
  let s = game();
  assert.strictEqual(EU.dealerName(s), 'Rand');
  s = must(EU.scoreHand(s, 'made'));
  assert.strictEqual(s.dealerIndex, 1);
  assert.strictEqual(EU.dealerName(s), 'Audrey');
  s = must(EU.scoreHand(s, 'made'));
  assert.strictEqual(EU.dealerName(s), 'Alex');
  s = must(EU.scoreHand(s, 'made'));
  assert.strictEqual(EU.dealerName(s), 'Sam');
  s = must(EU.scoreHand(s, 'made'));
  assert.strictEqual(s.dealerIndex, 0);
  assert.strictEqual(EU.dealerName(s), 'Rand');
});

t('trump can be set and is stored on the hand', () => {
  let s = game();
  s = must(EU.setTrump(s, 'hearts'));
  assert.strictEqual(s.trump, 'hearts');
  s = must(EU.scoreHand(s, 'made'));
  assert.strictEqual(s.history[0].trump, 'hearts');
  assert.ok(!EU.setTrump(s, 'jokers').ok);
});

t('Undo restores scores, hand, dealer, maker, trump, and clears a winner', () => {
  let s = game();
  s = must(EU.setTrump(s, 'clubs'));
  s = must(EU.setMaker(s, 1));
  s = must(EU.setAlone(s, true));
  const before = JSON.parse(JSON.stringify({
    scores: s.scores, hand: s.hand, dealerIndex: s.dealerIndex,
    makerTeam: s.makerTeam, trump: s.trump, alone: s.alone
  }));
  s = must(EU.scoreHand(s, 'lone'));
  assert.ok(EU.canUndo(s));
  s = must(EU.undo(s));
  assert.deepStrictEqual(s.scores, before.scores);
  assert.strictEqual(s.hand, before.hand);
  assert.strictEqual(s.dealerIndex, before.dealerIndex);
  assert.strictEqual(s.makerTeam, before.makerTeam);
  assert.strictEqual(s.trump, before.trump);
  assert.strictEqual(s.alone, before.alone);
  assert.strictEqual(s.history.length, 0);
  assert.strictEqual(s.winnerTeam, null);
  assert.ok(!EU.canUndo(s));
});

t('win detection when a team reaches the target score', () => {
  let s = game(null, { targetScore: 10 });
  for (let i = 0; i < 4; i++) {
    s = must(EU.setMaker(s, 0));
    s = must(EU.scoreHand(s, 'march'));
  }
  assert.deepStrictEqual(s.scores, [8, 0]);
  assert.strictEqual(s.winnerTeam, null);
  s = must(EU.setMaker(s, 0));
  s = must(EU.scoreHand(s, 'march'));
  assert.deepStrictEqual(s.scores, [10, 0]);
  assert.strictEqual(s.winnerTeam, 0);
  assert.ok(!EU.scoreHand(s, 'made').ok);
  s = must(EU.undo(s));
  assert.strictEqual(s.winnerTeam, null);
  assert.deepStrictEqual(s.scores, [8, 0]);
});

t('defenders can win by euchring the makers', () => {
  let s = game(null, { targetScore: 10 });
  s.scores = [3, 8];
  s = must(EU.setMaker(s, 0));
  s = must(EU.scoreHand(s, 'euchred'));
  assert.deepStrictEqual(s.scores, [3, 10]);
  assert.strictEqual(s.winnerTeam, 1);
});

t('target 11 and 15, Stick the Dealer can be turned off', () => {
  const a = game(null, { targetScore: 11, stickTheDealer: false });
  assert.strictEqual(a.targetScore, 11);
  assert.strictEqual(a.stickTheDealer, false);
  const b = game(null, { targetScore: 15 });
  assert.strictEqual(b.targetScore, 15);
});

t('finish writes a History record with team scores on every partner', () => {
  let s = game(['Rand', 'Audrey', 'Alex', 'Sam'], { id: 'eu1', targetScore: 10 });
  s = must(EU.setMaker(s, 0));
  s = must(EU.scoreHand(s, 'lone'));
  s = must(EU.setMaker(s, 1));
  s = must(EU.scoreHand(s, 'march'));
  const fin = EU.finish(s);
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.type, 'euchre');
  assert.strictEqual(rec.game_key, 'euchre');
  assert.strictEqual(rec.players[0].score, 4);
  assert.strictEqual(rec.players[1].score, 4);
  assert.strictEqual(rec.players[2].score, 2);
  assert.strictEqual(rec.players[3].score, 2);
  assert.ok(rec.meta && rec.meta.euchre);
  assert.strictEqual(rec.meta.euchre.hands.length, 2);
  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'euchre');
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'euchre' });
  assert.ok(Array.isArray(lb));
});

t('catalog, house rules, and record tools register Euchre', () => {
  assert.strictEqual(Social.GAMES_META.euchre.low, false);
  assert.strictEqual(Social.GAMES_META.euchre.name, 'Euchre');
  assert.strictEqual(VC.normalizeGameKey('euchre'), 'euchre');
  const schema = HR.getRuleSchema('euchre');
  assert.ok(Array.isArray(schema) && schema.some((r) => r.key === 'stickTheDealer'));
  const defs = HR.getDefaultRules('euchre');
  assert.strictEqual(defs.stickTheDealer, true);
  assert.strictEqual(defs.targetScore, 10);
  assert.strictEqual(RT.GAMES.euchre.name, 'Euchre');
  const vars = VC.getVariationsForGame('euchre');
  assert.ok(vars.some((v) => /10/.test(v.versionLabel || v.name)));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

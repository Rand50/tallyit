/* Run: node v3/tests/v60_wingspan_tests.js */
const assert = require('assert');
const WS = require('../wingspan_logic.js');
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
  const r = WS.createGame(names || ['Audrey', 'Rand', 'Sam'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}

t('createGame: 1-7 players, default categories at 0, nectar off, highest wins', () => {
  const s = game();
  assert.strictEqual(WS.GAME_KEY, 'wingspan');
  assert.strictEqual(s.type, 'wingspan');
  assert.strictEqual(s.players.length, 3);
  assert.strictEqual(s.lowWins, false);
  assert.strictEqual(s.oceaniaNectar, false);
  assert.deepStrictEqual(s.players.map((p) => p.score), [0, 0, 0]);
  assert.strictEqual(s.players[0].birds, 0);
  assert.ok(!WS.createGame([]).ok);
  assert.ok(!WS.createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']).ok);
  assert.ok(WS.createGame(['Solo']).ok);
  assert.ok(WS.createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G']).ok);
  assert.ok(!WS.createGame(['Rand', 'rand']).ok);
});

t('category steps and direct entry add into the player total', () => {
  let s = game();
  s = must(WS.adjustScore(s, 0, 'birds', 1));
  s = must(WS.setScore(s, 0, 'birds', 38));
  s = must(WS.setScore(s, 0, 'foodOnCards', 4));
  s = must(WS.setScore(s, 0, 'eggs', 11));
  s = must(WS.setScore(s, 0, 'roundGoals', 16));
  s = must(WS.setScore(s, 0, 'tuckedCards', 6));
  s = must(WS.setScore(s, 0, 'bonusCards', 9));
  assert.strictEqual(s.players[0].birds, 38);
  assert.strictEqual(WS.playerTotal(s, 0), 84);
  assert.strictEqual(s.players[0].score, 84);
  assert.ok(!WS.setScore(s, 0, 'birds', -1).ok);
  assert.ok(!WS.setScore(s, 0, 'nectar', 3).ok);
  s = must(WS.adjustScore(s, 0, 'eggs', -2));
  assert.strictEqual(s.players[0].eggs, 9);
  s = must(WS.adjustScore(s, 0, 'eggs', -20));
  assert.strictEqual(s.players[0].eggs, 0);
});

t('undo restores every increment and direct edit', () => {
  let s = game();
  s = must(WS.setScore(s, 1, 'birds', 30));
  s = must(WS.adjustScore(s, 1, 'birds', 1));
  assert.strictEqual(s.players[1].birds, 31);
  assert.ok(WS.canUndo(s));
  s = must(WS.undo(s));
  assert.strictEqual(s.players[1].birds, 30);
  s = must(WS.undo(s));
  assert.strictEqual(s.players[1].birds, 0);
  assert.ok(!WS.canUndo(s));
  assert.ok(!WS.undo(s).ok);
});

t('Oceania Nectar toggle adds a Nectar row and includes it in the total', () => {
  let s = game(['Audrey', 'Rand'], { oceaniaNectar: false });
  s = must(WS.setScore(s, 0, 'birds', 10));
  assert.strictEqual(s.players[0].score, 10);
  s = must(WS.setOceaniaNectar(s, true));
  assert.strictEqual(s.oceaniaNectar, true);
  s = must(WS.setScore(s, 0, 'nectar', 7));
  assert.strictEqual(s.players[0].nectar, 7);
  assert.strictEqual(s.players[0].score, 17);
  s = must(WS.setOceaniaNectar(s, false));
  assert.strictEqual(s.players[0].score, 10);
  s = must(WS.undo(s));
  assert.strictEqual(s.oceaniaNectar, true);
  assert.strictEqual(s.players[0].score, 17);
});

t('finish writes placements, winner, and History category breakdown', () => {
  let s = game(['Audrey', 'Rand', 'Sam'], { id: 'ws1' });
  s = must(WS.setScore(s, 0, 'birds', 38));
  s = must(WS.setScore(s, 0, 'foodOnCards', 4));
  s = must(WS.setScore(s, 0, 'eggs', 11));
  s = must(WS.setScore(s, 0, 'roundGoals', 16));
  s = must(WS.setScore(s, 0, 'tuckedCards', 6));
  s = must(WS.setScore(s, 0, 'bonusCards', 9));
  s = must(WS.setScore(s, 1, 'birds', 40));
  s = must(WS.setScore(s, 1, 'eggs', 20));
  s = must(WS.setScore(s, 1, 'bonusCards', 18));
  s = must(WS.setScore(s, 2, 'birds', 30));
  s = must(WS.setScore(s, 2, 'eggs', 20));
  s = must(WS.setScore(s, 2, 'roundGoals', 17));
  const fin = WS.finish(s);
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.type, 'wingspan');
  assert.strictEqual(rec.game_key, 'wingspan');
  assert.strictEqual(rec.lowWins, false);
  assert.strictEqual(rec.players[0].score, 84);
  assert.strictEqual(rec.players[1].score, 78);
  assert.strictEqual(rec.players[2].score, 67);
  assert.strictEqual(rec.winner, 'Audrey');
  assert.strictEqual(rec.players[0].place, 1);
  assert.strictEqual(rec.players[1].place, 2);
  assert.strictEqual(rec.players[2].place, 3);
  assert.ok(rec.players[0].isWinner);
  assert.ok(!rec.players[1].isWinner);
  assert.strictEqual(rec.players[0].birds, 38);
  assert.strictEqual(rec.players[0].foodOnCards, 4);
  assert.ok(rec.meta && rec.meta.wingspan);
  assert.strictEqual(rec.meta.wingspan.oceaniaNectar, false);
  assert.ok(!('nectar' in rec.players[0]));

  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'wingspan');
  assert.strictEqual(d.gameName, 'Wingspan');
  assert.strictEqual(d.mode, 'categories');
  assert.ok(d.categories && d.categories.some((c) => c.key === 'birds' && c.label === 'Birds'));
  assert.ok(d.categories.some((c) => c.key === 'foodOnCards'));
  assert.ok(!d.categories.some((c) => c.key === 'nectar'));
  assert.deepStrictEqual(d.players.map((p) => p.score), [84, 78, 67]);
  assert.deepStrictEqual(d.players.map((p) => p.place), [1, 2, 3]);
  assert.strictEqual(d.winnerNames.join(', '), 'Audrey');
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'wingspan' });
  assert.ok(Array.isArray(lb));
});

t('History record_tools edit recomputes Wingspan totals from categories', () => {
  let s = game(['Audrey', 'Rand']);
  s = must(WS.setScore(s, 0, 'birds', 20));
  s = must(WS.setScore(s, 1, 'birds', 18));
  const rec = WS.finish(s).record;
  const edited = RT.recomputeRecord(rec, { categories: [{ index: 1, key: 'birds', value: 25 }] }, { enforcePermission: false });
  assert.ok(edited.ok, (edited.errors || []).join('; '));
  assert.strictEqual(edited.record.players[1].birds, 25);
  assert.strictEqual(edited.record.players[1].score, 25);
  assert.strictEqual(edited.record.winner, 'Rand');
  const d = RT.describeRecord(edited.record);
  assert.strictEqual(d.players[1].place, 1);
});

t('nectar finish and History breakdown include the Nectar row', () => {
  let s = game(['Audrey', 'Rand'], { houseRules: { oceaniaNectar: true } });
  s = must(WS.setScore(s, 0, 'birds', 10));
  s = must(WS.setScore(s, 0, 'nectar', 5));
  s = must(WS.setScore(s, 1, 'birds', 12));
  const rec = WS.finish(s).record;
  assert.strictEqual(rec.players[0].nectar, 5);
  assert.strictEqual(rec.players[0].score, 15);
  assert.strictEqual(rec.winner, 'Audrey');
  const d = RT.describeRecord(rec);
  assert.ok(d.categories.some((c) => c.key === 'nectar' && c.label === 'Nectar'));
});

t('ties share first place; catalog, house rules, and aliases register Wingspan', () => {
  let s = game(['Audrey', 'Rand']);
  s = must(WS.setScore(s, 0, 'eggs', 10));
  s = must(WS.setScore(s, 1, 'eggs', 10));
  const rec = WS.finish(s).record;
  assert.strictEqual(rec.winner, 'Audrey, Rand');
  assert.ok(rec.players[0].isWinner && rec.players[1].isWinner);
  const d = RT.describeRecord(rec);
  assert.ok(d.placements[0].tied);

  assert.strictEqual(Social.GAMES_META.wingspan.low, false);
  assert.strictEqual(Social.GAMES_META.wingspan.name, 'Wingspan');
  assert.strictEqual(VC.normalizeGameKey('wingspan'), 'wingspan');
  const schema = HR.getRuleSchema('wingspan');
  assert.ok(Array.isArray(schema) && schema.some((r) => r.key === 'oceaniaNectar' && r.defaultValue === false));
  const defs = HR.getDefaultRules('wingspan');
  assert.strictEqual(defs.oceaniaNectar, false);
  assert.strictEqual(RT.GAMES.wingspan.name, 'Wingspan');
  const vars = VC.getVariationsForGame('wingspan');
  assert.ok(vars.some((v) => v.versionLabel === 'Base Game'));
  assert.ok(vars.some((v) => /Oceania/i.test(v.name)));
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

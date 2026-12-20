/* Run: node v3/tests/backgammon_tests.js */
const assert = require('assert');
const BG = require('../backgammon_scoring.js');
const RT = require('../v26_record_tools.js');
const Social = require('../social_scoring.js');
const HR = require('../house_rules.js');
const VC = require('../variations_catalog.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}

function game(opts) {
  const r = BG.createGame(['Rand', 'Alex'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}

t('createGame: exactly 2 players, cube centered at 1, default 5-point match', () => {
  const s = game();
  assert.strictEqual(BG.GAME_KEY, 'backgammon');
  assert.strictEqual(s.type, 'backgammon');
  assert.strictEqual(s.players.length, 2);
  assert.deepStrictEqual(s.players.map((p) => p.score), [0, 0]);
  assert.strictEqual(s.cube.value, 1);
  assert.strictEqual(s.cube.owner, null);
  assert.strictEqual(s.cube.offered, null);
  assert.strictEqual(s.rules.target, 5);
  assert.strictEqual(s.rules.doublingCube, true);
  assert.strictEqual(s.rules.crawford, true);
  assert.strictEqual(s.rules.diceRoller, true);
  assert.strictEqual(s.crawford.active, false);
  assert.ok(!s.over);
  assert.throws(() => { const bad = BG.createGame(['Solo']); assert.ok(!bad.ok); if (!bad.ok) throw new Error(bad.error); });
  const three = BG.createGame(['A', 'B', 'C']);
  assert.ok(!three.ok);
});

t('Single / Gammon / Backgammon award 1x / 2x / 3x the cube and reset the cube', () => {
  let s = game();
  s = must(BG.recordWin(s, 0, 'single'));
  assert.deepStrictEqual(s.players.map((p) => p.score), [1, 0]);
  assert.strictEqual(s.rounds[0].detail.winType, 'single');
  assert.strictEqual(s.rounds[0].detail.points, 1);
  assert.strictEqual(s.cube.value, 1);
  assert.strictEqual(s.cube.owner, null);

  s = must(BG.recordWin(s, 1, 'gammon'));
  assert.deepStrictEqual(s.players.map((p) => p.score), [1, 2]);
  assert.strictEqual(s.rounds[1].detail.points, 2);

  s = must(BG.recordWin(s, 0, 'backgammon'));
  assert.deepStrictEqual(s.players.map((p) => p.score), [4, 2]);
  assert.strictEqual(s.rounds[2].detail.points, 3);
  assert.strictEqual(s.rounds[2].detail.running[0], 4);
});

t('Doubling cube take: value doubles, ownership moves to the taker, only owner may redouble', () => {
  let s = game();
  assert.ok(BG.canOfferDouble(s, 0));
  assert.ok(BG.canOfferDouble(s, 1));
  s = must(BG.offerDouble(s, 0));
  assert.strictEqual(s.cube.value, 1);
  assert.strictEqual(s.cube.offered, 2);
  assert.strictEqual(s.cube.offeredBy, 0);
  assert.ok(!BG.canOfferDouble(s, 1));
  s = must(BG.takeDouble(s));
  assert.strictEqual(s.cube.value, 2);
  assert.strictEqual(s.cube.owner, 1);
  assert.strictEqual(s.cube.offered, null);
  assert.ok(!BG.canOfferDouble(s, 0));
  assert.ok(BG.canOfferDouble(s, 1));
  s = must(BG.offerDouble(s, 1));
  s = must(BG.takeDouble(s));
  assert.strictEqual(s.cube.value, 4);
  assert.strictEqual(s.cube.owner, 0);
});

t('Doubling cube chain reaches 64 and refuses a double past 64', () => {
  let s = game();
  const chain = [2, 4, 8, 16, 32, 64];
  let offerer = 0;
  chain.forEach((want) => {
    s = must(BG.offerDouble(s, offerer));
    assert.strictEqual(s.cube.offered, want);
    s = must(BG.takeDouble(s));
    assert.strictEqual(s.cube.value, want);
    offerer = s.cube.owner;
  });
  assert.strictEqual(s.cube.value, 64);
  const blocked = BG.offerDouble(s, s.cube.owner);
  assert.ok(!blocked.ok);
});

t('Drop awards current cube value to the doubler, logs Drop, resets the cube', () => {
  let s = game();
  s = must(BG.offerDouble(s, 0));
  s = must(BG.takeDouble(s));
  s = must(BG.offerDouble(s, 1));
  s = must(BG.dropDouble(s));
  assert.deepStrictEqual(s.players.map((p) => p.score), [0, 2]);
  assert.strictEqual(s.rounds[0].detail.winType, 'drop');
  assert.strictEqual(s.rounds[0].detail.points, 2);
  assert.strictEqual(s.rounds[0].detail.cube, 2);
  assert.strictEqual(s.cube.value, 1);
  assert.strictEqual(s.cube.owner, null);
});

t('Drop from a centered cube awards 1 point', () => {
  let s = game();
  s = must(BG.offerDouble(s, 1));
  s = must(BG.dropDouble(s));
  assert.deepStrictEqual(s.players.map((p) => p.score), [0, 1]);
  assert.strictEqual(s.rounds[0].detail.winType, 'drop');
});

t('Win after a take uses the new cube value', () => {
  let s = game();
  s = must(BG.offerDouble(s, 0));
  s = must(BG.takeDouble(s));
  s = must(BG.recordWin(s, 1, 'gammon'));
  assert.deepStrictEqual(s.players.map((p) => p.score), [0, 4]);
  assert.strictEqual(s.rounds[0].detail.cube, 2);
  assert.strictEqual(s.rounds[0].detail.points, 4);
});

t('Crawford starts the game after a player first reaches target-1; cube disabled that game only', () => {
  let s = game({ houseRules: { matchLength: 5 } });
  s = must(BG.recordWin(s, 0, 'gammon')); // 2-0
  s = must(BG.recordWin(s, 0, 'gammon')); // 4-0  target-1
  assert.strictEqual(s.players[0].score, 4);
  assert.strictEqual(s.crawford.active, true);
  assert.ok(!BG.canOfferDouble(s, 0));
  const noDouble = BG.offerDouble(s, 0);
  assert.ok(!noDouble.ok);
  s = must(BG.recordWin(s, 1, 'single')); // 4-1, post-Crawford
  assert.strictEqual(s.crawford.active, false);
  assert.ok(s.crawford.used);
  assert.ok(BG.canOfferDouble(s, 0));
});

t('Crawford does not apply for a 1-point match, cube off, or Crawford rule off', () => {
  let one = game({ houseRules: { matchLength: 1 } });
  one = must(BG.recordWin(one, 0, 'single'));
  assert.ok(one.over);

  let cubeOff = game({ houseRules: { matchLength: 5, doublingCube: false, crawford: true } });
  cubeOff = must(BG.recordWin(cubeOff, 0, 'backgammon'));
  cubeOff = must(BG.recordWin(cubeOff, 0, 'single'));
  assert.strictEqual(cubeOff.players[0].score, 4);
  assert.strictEqual(cubeOff.crawford.active, false);
  assert.ok(!BG.canOfferDouble(cubeOff, 0));

  let off = game({ houseRules: { matchLength: 5, crawford: false } });
  off = must(BG.recordWin(off, 0, 'gammon'));
  off = must(BG.recordWin(off, 0, 'gammon'));
  assert.strictEqual(off.crawford.active, false);
  assert.ok(BG.canOfferDouble(off, 1));
});

t('Match ends when a player reaches or exceeds the target', () => {
  let s = game({ houseRules: { matchLength: 3 } });
  s = must(BG.recordWin(s, 0, 'single'));
  s = must(BG.recordWin(s, 0, 'gammon'));
  assert.ok(s.over);
  assert.strictEqual(s.winner, 'Rand');
  const extra = BG.recordWin(s, 1, 'single');
  assert.ok(!extra.ok);
});

t('Unlimited match never auto-ends; finish records the leader', () => {
  let s = game({ houseRules: { matchLength: 0 } });
  assert.strictEqual(s.rules.target, null);
  s = must(BG.recordWin(s, 0, 'backgammon'));
  s = must(BG.recordWin(s, 1, 'gammon'));
  s = must(BG.recordWin(s, 0, 'single'));
  assert.ok(!s.over);
  assert.strictEqual(s.crawford.active, false);
  const fin = BG.finish(s);
  assert.ok(fin.ok, fin.error);
  assert.strictEqual(fin.record.type, 'backgammon');
  assert.strictEqual(fin.record.winner, 'Rand');
  assert.deepStrictEqual(fin.record.players.map((p) => p.score), [4, 2]);
});

t('Undo restores the snapshot from before a double, take, drop, or win', () => {
  let s = game();
  const start = JSON.stringify({ cube: s.cube, scores: s.players.map((p) => p.score), rounds: s.rounds.length });
  s = must(BG.offerDouble(s, 0));
  s = must(BG.takeDouble(s));
  s = must(BG.recordWin(s, 0, 'gammon'));
  assert.strictEqual(s.players[0].score, 4);
  s = must(BG.undo(s));
  assert.strictEqual(s.cube.value, 2);
  assert.strictEqual(s.cube.owner, 1);
  assert.strictEqual(s.players[0].score, 0);
  s = must(BG.undo(s));
  assert.strictEqual(s.cube.offered, 2);
  s = must(BG.undo(s));
  assert.strictEqual(JSON.stringify({ cube: s.cube, scores: s.players.map((p) => p.score), rounds: s.rounds.length }), start);

  s = must(BG.offerDouble(s, 1));
  s = must(BG.dropDouble(s));
  assert.strictEqual(s.players[1].score, 1);
  s = must(BG.undo(s));
  assert.strictEqual(s.cube.offered, 2);
  assert.strictEqual(s.players[1].score, 0);
  assert.strictEqual(s.rounds.length, 0);
});

t('Undo across a Crawford transition restores the pre-Crawford game', () => {
  let s = game();
  s = must(BG.recordWin(s, 0, 'gammon'));
  s = must(BG.recordWin(s, 0, 'gammon'));
  assert.ok(s.crawford.active);
  s = must(BG.undo(s));
  assert.strictEqual(s.players[0].score, 2);
  assert.strictEqual(s.crawford.active, false);
});

t('finish emits a History record that record tools can describe and edit', () => {
  let s = game({ id: 'bg1' });
  s = must(BG.offerDouble(s, 0));
  s = must(BG.takeDouble(s));
  s = must(BG.recordWin(s, 0, 'single'));
  s = must(BG.recordWin(s, 1, 'gammon'));
  s = must(BG.recordWin(s, 0, 'backgammon'));
  const fin = BG.finish(s, { force: true });
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.game_key, 'backgammon');
  assert.strictEqual(rec.players.length, 2);
  assert.ok(Array.isArray(rec.rounds) && rec.rounds.length === 3);
  rec.rounds.forEach((r) => {
    assert.ok(Array.isArray(r.deltas) && r.deltas.length === 2);
  });
  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'backgammon');
  assert.strictEqual(d.mode, 'rounds');
  assert.strictEqual(d.rounds.length, 3);
  assert.deepStrictEqual(d.winnerNames, ['Rand']);
  const edited = RT.recomputeRecord(rec, { players: [{ index: 1, score: 1 }] });
  assert.ok(edited.ok, (edited.errors || []).join());
  const perm = RT.canEditRecord(rec, { id: 'u1' });
  assert.ok(perm.canEdit);
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'backgammon' });
  const rows = Array.isArray(lb) ? lb : (lb.rows || lb.leaderboard || []);
  assert.ok(rows.find((r) => /rand/i.test(r.name || r.display_name || '')));
});

t('catalog registration: house rules, variations, social meta, record tools', () => {
  assert.strictEqual(Social.GAMES_META.backgammon.low, false);
  assert.strictEqual(Social.GAMES_META.backgammon.name, 'Backgammon');
  assert.strictEqual(VC.normalizeGameKey('backgammon'), 'backgammon');
  const schema = HR.getRuleSchema('backgammon');
  assert.strictEqual(schema.length, 4);
  const keys = schema.map((f) => f.key).sort();
  assert.deepStrictEqual(keys, ['crawford', 'diceRoller', 'doublingCube', 'matchLength']);
  const defs = HR.getDefaultRules('backgammon');
  assert.strictEqual(defs.matchLength, 5);
  assert.strictEqual(defs.doublingCube, true);
  assert.strictEqual(defs.crawford, true);
  assert.strictEqual(defs.diceRoller, true);
  assert.strictEqual(RT.GAMES.backgammon.name, 'Backgammon');
});

t('immutable updates: original state is not mutated', () => {
  const s0 = game();
  const snap = JSON.stringify(s0);
  BG.recordWin(s0, 0, 'single');
  BG.offerDouble(s0, 1);
  assert.strictEqual(JSON.stringify(s0), snap);
});

t('team mode scores the two sides, keeps cube ownership, and finishes with members', () => {
  const started = BG.createGame([
    { name: 'Ivory', members: [{ name: 'Rand', userId: 'u1' }, { name: 'Kim' }] },
    { name: 'Obsidian', members: [{ name: 'Alex' }, { name: 'Sam' }] }
  ], { mode: 'teams', houseRules: { matchLength: 3 } });
  assert.ok(started.ok, started.error);
  let s = started.state;
  assert.strictEqual(s.mode, 'teams');
  assert.deepStrictEqual(s.players.map((p) => p.name), ['Ivory', 'Obsidian']);
  s = must(BG.offerDouble(s, 0));
  s = must(BG.takeDouble(s));
  assert.strictEqual(s.cube.owner, 1);
  s = must(BG.recordWin(s, 0, 'gammon'));
  assert.deepStrictEqual(s.players.map((p) => p.score), [4, 0]);
  assert.ok(s.over);
  s = must(BG.undo(s));
  assert.ok(!s.over);
  assert.strictEqual(s.cube.value, 2);
  s = must(BG.recordWin(s, 0, 'gammon'));
  const fin = BG.finish(s);
  assert.ok(fin.ok, fin.error);
  assert.strictEqual(fin.record.meta.mode, 'teams');
  assert.strictEqual(fin.record.winner, 'Ivory (Rand & Kim)');
  assert.deepStrictEqual(fin.record.players[0].members.map((m) => m.name), ['Rand', 'Kim']);
  assert.strictEqual(fin.record.players[0].members[0].userId, 'u1');
  const d = RT.describeRecord(fin.record);
  assert.strictEqual(d.gameKey, 'backgammon');
  assert.ok(d.players[0].members && d.players[0].members.length === 2);
  const lb = Social.computeGroupLeaderboard([fin.record], [], { gameType: 'backgammon' });
  const rows = Array.isArray(lb) ? lb : (lb.rows || lb.leaderboard || []);
  const kim = rows.find((r) => /kim/i.test(r.name || r.display_name || ''));
  assert.ok(kim, 'Kim credited on the team win');
  assert.strictEqual(kim.wins, 1);
});

t('team mode rejects a side with no players and a two-player team table', () => {
  const empty = BG.createGame([
    { name: 'Ivory', members: [{ name: 'Rand' }, { name: 'Kim' }] },
    { name: 'Obsidian', members: [] }
  ], { mode: 'teams' });
  assert.ok(!empty.ok);
  const two = BG.createGame([
    { name: 'Ivory', members: [{ name: 'Rand' }] },
    { name: 'Obsidian', members: [{ name: 'Alex' }] }
  ], { mode: 'teams' });
  assert.ok(!two.ok);
});

t('standings rank the higher match score first', () => {
  let s = game();
  s = must(BG.recordWin(s, 1, 'gammon'));
  const st = BG.standings(s);
  assert.deepStrictEqual(st.map((r) => [r.name, r.score, r.place]), [['Alex', 2, 1], ['Rand', 0, 2]]);
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

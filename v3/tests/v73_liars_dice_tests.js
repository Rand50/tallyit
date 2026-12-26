/* Run: node v3/tests/v73_liars_dice_tests.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const LD = require('../liars_dice_logic.js');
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
  const r = LD.createGame(names || ['Rand', 'Audrey', 'Sam', 'Alex'], opts || {});
  assert.ok(r.ok, r.error);
  return r.state;
}
function must(r) {
  assert.ok(r && r.ok, r && r.error);
  return r.state;
}

t('createGame: 2-8 players, default 5 starting dice, round 1', () => {
  const s = game();
  assert.strictEqual(LD.GAME_KEY, 'liarsdice');
  assert.strictEqual(s.type, 'liarsdice');
  assert.strictEqual(s.players.length, 4);
  assert.strictEqual(s.startingDice, 5);
  assert.strictEqual(s.round, 1);
  assert.deepStrictEqual(s.players.map((p) => p.dice), [5, 5, 5, 5]);
  assert.strictEqual(LD.totalDice(s), 20);
  assert.strictEqual(LD.standingCount(s), 4);
  assert.strictEqual(s.winner, null);
  assert.ok(!LD.createGame(['Rand']).ok);
  assert.ok(!LD.createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']).ok);
  assert.ok(LD.createGame(['A', 'B']).ok);
  assert.ok(LD.createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']).ok);
});

t('starting dice 3-6 are accepted; other counts fall back or reject', () => {
  [3, 4, 5, 6].forEach((n) => {
    const s = game(['Rand', 'Audrey'], { startingDice: n });
    assert.strictEqual(s.startingDice, n);
    assert.deepStrictEqual(s.players.map((p) => p.dice), [n, n]);
    assert.strictEqual(LD.totalDice(s), n * 2);
  });
  const fromVersion = game(['Rand', 'Audrey'], { version: '4 Dice' });
  assert.strictEqual(fromVersion.startingDice, 4);
  assert.ok(!LD.createGame(['Rand', 'Audrey'], { startingDice: 2 }).ok);
  assert.ok(!LD.createGame(['Rand', 'Audrey'], { startingDice: 7 }).ok);
});

t('-1 Die removes one die, increments round, and updates the table total', () => {
  let s = game();
  s = must(LD.loseDie(s, 0));
  assert.strictEqual(s.players[0].dice, 4);
  assert.strictEqual(s.round, 2);
  assert.strictEqual(LD.totalDice(s), 19);
  assert.strictEqual(s.players[0].out, false);
  s = must(LD.loseDie(s, 1));
  assert.strictEqual(s.players[1].dice, 4);
  assert.strictEqual(s.round, 3);
  assert.strictEqual(LD.totalDice(s), 18);
});

t('-1 Die stops at 0 and marks the player Out', () => {
  let s = game(['Rand', 'Audrey'], { startingDice: 3 });
  s = must(LD.loseDie(s, 0));
  s = must(LD.loseDie(s, 0));
  s = must(LD.loseDie(s, 0));
  assert.strictEqual(s.players[0].dice, 0);
  assert.strictEqual(s.players[0].out, true);
  assert.strictEqual(LD.standingCount(s), 1);
  const blocked = LD.loseDie(s, 0);
  assert.ok(!blocked.ok);
  assert.strictEqual(blocked.state.players[0].dice, 0);
});

t('+1 restores a die, caps at starting dice, and revives an Out player', () => {
  let s = game(['Rand', 'Audrey'], { startingDice: 5 });
  const atCap = LD.restoreDie(s, 0);
  assert.ok(!atCap.ok);
  s = must(LD.loseDie(s, 0));
  s = must(LD.restoreDie(s, 0));
  assert.strictEqual(s.players[0].dice, 5);
  s = must(LD.loseDie(s, 0));
  s = must(LD.loseDie(s, 0));
  s = must(LD.loseDie(s, 0));
  s = must(LD.loseDie(s, 0));
  s = must(LD.loseDie(s, 0));
  assert.strictEqual(s.players[0].out, true);
  s = must(LD.restoreDie(s, 0));
  assert.strictEqual(s.players[0].dice, 1);
  assert.strictEqual(s.players[0].out, false);
  assert.strictEqual(LD.standingCount(s), 2);
});

t('Undo restores previous dice counts and the round counter', () => {
  let s = game();
  assert.strictEqual(LD.canUndo(s), false);
  s = must(LD.loseDie(s, 2));
  s = must(LD.loseDie(s, 2));
  assert.strictEqual(s.round, 3);
  assert.strictEqual(s.players[2].dice, 3);
  assert.strictEqual(LD.canUndo(s), true);
  s = must(LD.undo(s));
  assert.strictEqual(s.round, 2);
  assert.strictEqual(s.players[2].dice, 4);
  s = must(LD.undo(s));
  assert.strictEqual(s.round, 1);
  assert.strictEqual(s.players[2].dice, 5);
  assert.strictEqual(LD.canUndo(s), false);
});

t('automatic Last Player Standing when exactly one player still has dice', () => {
  let s = game(['Rand', 'Audrey'], { startingDice: 3 });
  assert.strictEqual(LD.lastStanding(s), null);
  for (let i = 0; i < 3; i++) s = must(LD.loseDie(s, 1));
  assert.strictEqual(s.players[1].dice, 0);
  assert.strictEqual(LD.lastStanding(s), 0);
  assert.strictEqual(s.winner, 'Rand');
  assert.strictEqual(LD.standingCount(s), 1);
  s = must(LD.restoreDie(s, 1));
  assert.strictEqual(LD.lastStanding(s), null);
  assert.strictEqual(s.winner, null);
});

t('finish writes History payload: winner, remaining dice, rounds, starting dice', () => {
  let s = game(['Rand', 'Audrey', 'Sam'], { startingDice: 4, id: 'ld1' });
  s = must(LD.loseDie(s, 1));
  s = must(LD.loseDie(s, 2));
  s = must(LD.loseDie(s, 2));
  const fin = LD.finish(s);
  assert.ok(fin.ok, fin.error);
  const rec = fin.record;
  assert.strictEqual(rec.type, 'liarsdice');
  assert.strictEqual(rec.lowWins, false);
  assert.strictEqual(rec.players[0].score, 4);
  assert.strictEqual(rec.players[1].score, 3);
  assert.strictEqual(rec.players[2].score, 2);
  assert.strictEqual(rec.winner, 'Rand');
  assert.strictEqual(rec.meta.liarsdice.startingDice, 4);
  assert.strictEqual(rec.meta.liarsdice.roundsPlayed, 4);
  assert.strictEqual(rec.meta.liarsdice.totalDice, 9);
  const d = RT.describeRecord(rec);
  assert.strictEqual(d.gameKey, 'liarsdice');
  assert.strictEqual(d.gameName, "Liar's Dice");
  assert.ok(d.categories.some((c) => c.key === 'dice' && c.label === 'Dice left'));
  const lb = Social.computeGroupLeaderboard([rec], [], { gameType: 'liarsdice' });
  assert.ok(Array.isArray(lb));
});

t('History record_tools edit recomputes remaining dice and winner', () => {
  let s = game(['Rand', 'Audrey'], { startingDice: 5 });
  s = must(LD.loseDie(s, 1));
  const rec = LD.finish(s).record;
  const edited = RT.recomputeRecord(rec, { players: [{ index: 0, score: 2 }, { index: 1, score: 5 }] }, { enforcePermission: false });
  assert.ok(edited.ok, (edited.errors || []).join('; '));
  assert.strictEqual(edited.record.players[0].score, 2);
  assert.strictEqual(edited.record.players[1].score, 5);
  assert.strictEqual(edited.record.winner, 'Audrey');
});

t('catalog, house rules, and aliases register Liar\'s Dice', () => {
  assert.strictEqual(Social.GAMES_META.liarsdice.low, false);
  assert.strictEqual(Social.GAMES_META.liarsdice.name, "Liar's Dice");
  assert.strictEqual(VC.normalizeGameKey('liarsdice'), 'liarsdice');
  assert.strictEqual(VC.normalizeGameKey("Liar's Dice"), 'liarsdice');
  assert.strictEqual(VC.normalizeGameKey('liars-dice'), 'liarsdice');
  const schema = HR.getRuleSchema('liarsdice');
  assert.ok(Array.isArray(schema));
  assert.strictEqual(RT.GAMES.liarsdice.name, "Liar's Dice");
  const vars = VC.getVariationsForGame('liarsdice');
  assert.ok(vars.some((v) => v.isDefault));
});

t('tracker markup, safe-area, and cache stay scoped to Liar\'s Dice', () => {
  const css = read('v3/liars_dice.css');
  const ui = read('v3/liars_dice.js');
  const markup = read('v3/liars_dice_markup.html');
  const shell = read('v3/shell.html');
  assert.match(css, /var\(--tt-sat, 0px\)/);
  assert.ok(!/--tt-sat-c/.test(css), 'Liar\'s Dice header must not use --tt-sat-c');
  assert.match(css, /liars-dice-header/);
  assert.match(css, /pointer-events:\s*none/);
  assert.match(css, /flex-wrap:\s*nowrap/);
  assert.match(ui, /LiarsDiceEngineSync/);
  assert.match(markup, /id="ld-shell"/);
  assert.match(markup, /DICE ON TABLE/);
  assert.ok(css.indexOf('body.theme-liars-dice') === css.indexOf('body.theme-'));
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(css + ui + markup));
  assert.match(shell, /id="ld-shell"|__LD_MARKUP__/);
  assert.match(read('sw.js'), /liars-dice/);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

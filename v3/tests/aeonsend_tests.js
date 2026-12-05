/* Run: node v3/tests/aeonsend_tests.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const AE = require('../aeonsend_logic.js');
const Social = require('../social_scoring.js');
const RT = require('../v26_record_tools.js');
const HR = require('../house_rules.js');
const VC = require('../variations_catalog.js');
const Hist = require('../v27_history_list.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.stack || e.message); }
}

function counts(list) {
  const m = {};
  list.forEach((c) => { m[c] = (m[c] || 0) + 1; });
  return m;
}
function game(players, opts) {
  const mages = (opts && opts.mages) || players.map(() => 'Brama');
  const made = AE.createGame(players, Object.assign({ mages: mages, nemesis: 'Rageborne' }, opts || {}));
  assert.strictEqual(made.ok, true, made.error);
  return made.state;
}
function must(res) {
  assert.strictEqual(res.ok, true, res.error);
  return res.state;
}

t('catalog: 42 mages, 13 nemeses, window name', () => {
  assert.strictEqual(AE.GAME_KEY, 'aeonsend');
  assert.strictEqual(AE.MAGES.length, 42);
  assert.strictEqual(AE.NEMESES.length, 13);
  assert.strictEqual(global.AeonsEndLogic, AE);
  const kadir = AE.MAGES.find((m) => m.name === 'Kadir' && m.set === 'Core');
  assert.deepStrictEqual(kadir.breaches.map((b) => b.status === 'open' ? 'O' : b.orient), ['O', 'L', 'D', 'L']);
  const pha = AE.MAGES.find((m) => m.name === 'Phaedraxa');
  assert.strictEqual(pha.breaches[0].status, 'none');
  const kain = AE.MAGES.find((m) => m.name === 'Kain');
  assert.strictEqual(kain.breaches[2].special, 'Spirit');
  assert.strictEqual(kain.breaches[2].orientUnverified, true);
  assert.strictEqual(AE.NEMESES.find((n) => n.name === 'Umbra Titan').hp, 70);
});

t('turn order composition for 1-4 players', () => {
  assert.deepStrictEqual(counts(AE.turnOrderCards(1)), { P1: 4, N1: 1, N2: 1 });
  assert.deepStrictEqual(counts(AE.turnOrderCards(1, { turnOrder: 'solo3' })), { P1: 3, N1: 1, N2: 1 });
  assert.deepStrictEqual(counts(AE.turnOrderCards(2)), { P1: 2, P2: 2, N1: 1, N2: 1 });
  assert.deepStrictEqual(counts(AE.turnOrderCards(3)), { P1: 1, P2: 1, P3: 1, W: 1, N1: 1, N2: 1 });
  assert.deepStrictEqual(counts(AE.turnOrderCards(4)), { '12a': 1, '12b': 1, '34a': 1, '34b': 1, N1: 1, N2: 1 });
  assert.deepStrictEqual(counts(AE.turnOrderCards(2, { turnOrder: 'solo4' })), { P1: 4, N1: 1, N2: 1 });
});

t('draw order, nemesis card, reshuffle at round end, misdraw correction and undo', () => {
  const order = ['P1', 'N1', 'P2', 'P1', 'N2', 'P2'];
  let s = game(['Ann', 'Bo'], { order: order, mages: ['Brama', 'Jian'] });
  assert.deepStrictEqual(s.aeonsend.deck, order);
  s = must(AE.drawTurnCard(s));
  assert.strictEqual(s.aeonsend.current.kind, 'mage');
  assert.strictEqual(s.aeonsend.current.seat, 1);
  s = must(AE.drawTurnCard(s));
  assert.strictEqual(s.aeonsend.current.kind, 'nemesis');
  assert.strictEqual(s.aeonsend.current.card, 'N1');
  assert.strictEqual(s.aeonsend.turns.nemesis, 1);
  assert.strictEqual(s.aeonsend.turns.total, 2);
  s = must(AE.drawTurnCard(s));
  s = must(AE.drawTurnCard(s));
  s = must(AE.drawTurnCard(s));
  s = must(AE.drawTurnCard(s));
  assert.strictEqual(s.aeonsend.deck.length, 0);
  assert.strictEqual(s.aeonsend.turnRound, 1);
  const before = s.aeonsend.discard.slice();
  const drawn = AE.drawTurnCard(s, { rng: () => 0 });
  assert.strictEqual(drawn.ok, true, drawn.error);
  assert.strictEqual(drawn.reshuffled, true);
  s = drawn.state;
  assert.strictEqual(s.aeonsend.turnRound, 2);
  assert.strictEqual(s.aeonsend.discard.length, 1);
  assert.strictEqual(s.aeonsend.deck.length, 5);
  assert.ok(before.indexOf(s.aeonsend.discard[0]) >= 0);
  const back = must(AE.undo(s));
  assert.strictEqual(back.aeonsend.turnRound, 1);
  assert.strictEqual(back.aeonsend.deck.length, 0);

  let mis = game(['Ann', 'Bo'], { order: ['P1', 'N1', 'P2', 'P2', 'N2', 'P1'], mages: ['Brama', 'Jian'] });
  mis = must(AE.drawTurnCard(mis));
  assert.strictEqual(mis.aeonsend.current.card, 'P1');
  const fixed = AE.correctTurnCard(mis, 'N1');
  assert.strictEqual(fixed.ok, true, fixed.error);
  assert.strictEqual(fixed.state.aeonsend.current.kind, 'nemesis');
  assert.strictEqual(fixed.state.aeonsend.discard[fixed.state.aeonsend.discard.length - 1], 'N1');
  assert.ok(fixed.state.aeonsend.deck.indexOf('P1') >= 0);
  const undone = must(AE.undo(fixed.state));
  assert.strictEqual(undone.aeonsend.current.card, 'P1');
  assert.strictEqual(AE.setCurrentCard, AE.correctTurnCard);
});

t('3-player wild and 4-player pair choice', () => {
  let s = game(['A', 'B', 'C'], { order: ['W', 'P1', 'P2', 'P3', 'N1', 'N2'], mages: ['Brama', 'Jian', 'Kadir'], turnOrder: '3p_wild' });
  s = must(AE.drawTurnCard(s));
  assert.strictEqual(s.aeonsend.current.seat, 1);
  assert.strictEqual(s.aeonsend.wildHolder, 2);
  let four = game(['A', 'B', 'C', 'D'], {
    order: ['12a', '12b', '34a', '34b', 'N1', 'N2'],
    mages: ['Brama', 'Jian', 'Kadir', 'Lash'], turnOrder: '4p_pairs'
  });
  const pending = AE.drawTurnCard(four);
  assert.strictEqual(pending.needsChoice, true);
  four = pending.state;
  four = must(AE.chooseTurnPlayer(four, 2));
  assert.strictEqual(four.aeonsend.current.seat, 2);
  four = must(AE.drawTurnCard(four));
  assert.strictEqual(four.aeonsend.current.seat, 1);
  assert.strictEqual(four.aeonsend.pairs['12'].firstWent, null);
});

t('breach focus rotates then opens; unverified Kain advances', () => {
  let s = game(['Ann'], { mages: ['Kadir'], turnOrder: 'solo4', order: ['P1', 'P1', 'P1', 'P1', 'N1', 'N2'] });
  const ii = () => s.aeonsend.mages[0].breaches.find((b) => b.slot === 'II');
  assert.strictEqual(ii().orient, 'L');
  s = must(AE.focusBreach(s, 1, 'II'));
  assert.strictEqual(ii().status, 'closed');
  assert.strictEqual(ii().orient, 'U');
  assert.strictEqual(ii().focusedThisTurn, true);
  s = must(AE.focusBreach(s, 1, 'II'));
  assert.strictEqual(ii().status, 'open');
  s = must(AE.openBreach(s, 1, 'IV'));
  assert.strictEqual(s.aeonsend.mages[0].breaches.find((b) => b.slot === 'IV').status, 'open');
  s = must(AE.destroyBreach(s, 1, 'III'));
  assert.strictEqual(s.aeonsend.mages[0].breaches.find((b) => b.slot === 'III').status, 'destroyed');
  const back = must(AE.undo(s));
  assert.strictEqual(back.aeonsend.mages[0].breaches.find((b) => b.slot === 'III').status, 'closed');

  let kain = game(['Ann'], { mages: ['Kain'], turnOrder: 'solo4', order: ['P1', 'P1', 'P1', 'P1', 'N1', 'N2'] });
  kain = must(AE.focusBreach(kain, 1, 'III'));
  const spirit = kain.aeonsend.mages[0].breaches.find((b) => b.slot === 'III');
  assert.strictEqual(spirit.status, 'closed');
  assert.strictEqual(spirit.orient, 'D');
});

t('win on nemesis HP 0 and on an empty deck', () => {
  let s = game(['Ann', 'Bo'], { mages: ['Brama', 'Jian'], nemesis: 'Rageborne' });
  const hp = s.aeonsend.nemesis.hp;
  s = must(AE.damageNemesis(s, hp));
  assert.strictEqual(s.aeonsend.result, 'players');
  assert.strictEqual(s.aeonsend.reason, 'nemesis_hp_zero');
  const rec = AE.finish(s).record;
  assert.strictEqual(rec.meta.result, 'players');
  assert.strictEqual(rec.winner, 'Ann, Bo');
  assert.ok(rec.players.every((p) => p.isWinner));
  assert.ok(!rec.meta.aeonsend.skin);

  let deck = game(['Ann'], { mages: ['Kadir'], nemesis: 'Rageborne', turnOrder: 'solo3', order: ['P1', 'P1', 'P1', 'N1', 'N2'] });
  const size = deck.aeonsend.nemesisDeck.remaining;
  for (let i = 0; i < size; i++) deck = must(AE.drawNemesisCard(deck, { kind: 'attack' }));
  assert.strictEqual(deck.aeonsend.result, 'players');
  assert.strictEqual(deck.aeonsend.reason, 'nemesis_deck_cleared');
});

t('loss: Gravehold 0, all mages exhausted, true solo does not lose on exhaust', () => {
  let s = game(['Ann', 'Bo'], { mages: ['Brama', 'Jian'] });
  s = must(AE.damageGravehold(s, s.aeonsend.gravehold.life));
  assert.strictEqual(s.aeonsend.result, 'nemesis');
  assert.strictEqual(s.aeonsend.reason, 'gravehold_zero');
  assert.strictEqual(AE.finish(s).record.winner, '');

  let ex = game(['Ann', 'Bo'], { mages: ['Brama', 'Jian'] });
  ex = must(AE.damageMage(ex, 1, 10, { destroySlot: 'IV' }));
  assert.strictEqual(ex.aeonsend.over, false);
  assert.strictEqual(ex.aeonsend.mages[0].exhausted, true);
  assert.strictEqual(ex.aeonsend.mages[0].breaches.find((b) => b.slot === 'IV').status, 'destroyed');
  ex = must(AE.damageMage(ex, 2, 10, { destroySlot: 'II' }));
  assert.strictEqual(ex.aeonsend.reason, 'all_exhausted');
  assert.ok(ex.players.every((p) => p.isWinner === false));

  let solo = game(['Ann'], { mages: ['Kadir'], turnOrder: 'solo4', order: ['P1', 'P1', 'P1', 'P1', 'N1', 'N2'] });
  solo = must(AE.damageMage(solo, 1, 10));
  assert.strictEqual(solo.aeonsend.over, false);
  assert.strictEqual(solo.aeonsend.mages[0].exhausted, true);
});

t('special losses: Carapace swarm, Maggoth top row, Umbra tokens, Fenrix, Knight, Prince, Bladius', () => {
  let cara = game(['Ann'], { mages: ['Kadir'], nemesis: 'Carapace Queen', turnOrder: 'solo4', order: ['P1', 'P1', 'P1', 'P1', 'N1', 'N2'] });
  cara = must(AE.setCounter(cara, 'husks', 13));
  assert.strictEqual(cara.aeonsend.over, false);
  cara = must(AE.swarm(cara));
  assert.strictEqual(cara.aeonsend.detail, 'carapace_swarm');

  let mag = game(['Ann'], { mages: ['Kadir'], nemesis: 'Maggoth', turnOrder: 'solo4', order: ['P1', 'P1', 'P1', 'P1', 'N1', 'N2'] });
  let guard = 0;
  while (!mag.aeonsend.over && guard < 40) { mag = must(AE.placeNest(mag, 'maggot')); guard++; }
  assert.strictEqual(mag.aeonsend.detail, 'maggoth_top_row');
  assert.ok(mag.aeonsend.gravehold.life > 0);

  let umbra = game(['Ann'], { mages: ['Kadir'], nemesis: 'Umbra Titan', turnOrder: 'solo4', order: ['P1', 'P1', 'P1', 'P1', 'N1', 'N2'] });
  assert.strictEqual(umbra.aeonsend.counters.tokens, 8);
  umbra = must(AE.setCounter(umbra, 'tokens', 0));
  assert.strictEqual(umbra.aeonsend.detail, 'umbra_tokens');

  let fen = game(['A', 'B', 'C', 'D'], { mages: ['Brama', 'Jian', 'Kadir', 'Lash'], nemesis: 'Fenrix', turnOrder: '4p_old', order: ['P1', 'P2', 'P3', 'P4', 'N1', 'N2'] });
  assert.strictEqual(fen.aeonsend.counters.tokens, 0);
  assert.strictEqual(fen.aeonsend.over, false);
  fen = must(AE.emptyClawDeck(fen));
  assert.strictEqual(fen.aeonsend.detail, 'fenrix_claw_deck');

  let knight = game(['Ann'], { mages: ['Kadir'], nemesis: 'Knight of Shackles', turnOrder: 'solo4', order: ['P1', 'P1', 'P1', 'P1', 'N1', 'N2'] });
  assert.ok(knight.aeonsend.nemesisBreaches.every((b) => b.orient === 'R' && b.status === 'closed'));
  knight = must(AE.openNemesisBreach(knight, 'IV'));
  assert.strictEqual(knight.aeonsend.detail, 'knight_breach_iv');

  let prince = game(['Ann'], { mages: ['Kadir'], nemesis: 'Prince of Gluttons', turnOrder: 'solo4', order: ['P1', 'P1', 'P1', 'P1', 'N1', 'N2'] });
  prince = must(AE.setSupplyEmpty(prince));
  assert.strictEqual(prince.aeonsend.detail, 'prince_supply');

  let blad = game(['Ann'], { mages: ['Kadir'], nemesis: 'Bladius', turnOrder: 'solo4', order: ['P1', 'P1', 'P1', 'P1', 'N1', 'N2'] });
  blad = must(AE.setInPlay(blad, { minions: 1, powers: 0 }));
  const left = blad.aeonsend.nemesisDeck.remaining;
  for (let i = 0; i < left; i++) blad = must(AE.drawNemesisCard(blad, { kind: 'attack' }));
  assert.strictEqual(blad.aeonsend.over, false);
  blad = must(AE.drawNemesisCard(blad));
  assert.strictEqual(blad.aeonsend.detail, 'bladius_cannot_draw');
});

t('undo restores life, a charge, and a draw', () => {
  let s = game(['Ann', 'Bo'], { mages: ['Brama', 'Jian'] });
  s = must(AE.damageMage(s, 1, 3));
  s = must(AE.gainCharge(s, 2, 2));
  s = must(AE.drawTurnCard(s, { rng: () => 0 }));
  assert.strictEqual(AE.canUndo(s), true);
  s = must(AE.undo(s));
  assert.strictEqual(s.aeonsend.discard.length, 0);
  s = must(AE.undo(s));
  assert.strictEqual(s.aeonsend.mages[1].charges, 0);
  s = must(AE.undo(s));
  assert.strictEqual(s.aeonsend.mages[0].life, 10);
  assert.strictEqual(AE.canUndo(s), false);
});

t('Hollow Crown wins when no acolytes remain at end of turn, and ignores HP damage', () => {
  let s = game(['Ann'], { mages: ['Kadir'], nemesis: 'Hollow Crown', turnOrder: 'solo4', order: ['N1', 'P1', 'P1', 'P1', 'P1', 'N2'] });
  s = must(AE.damageNemesis(s, 5));
  assert.strictEqual(s.aeonsend.nemesis.hp, 1);
  assert.strictEqual(s.aeonsend.over, false);
  s = must(AE.setCounter(s, 'acolytes', 0));
  assert.strictEqual(s.aeonsend.over, false);
  s = must(AE.endTurn(s));
  assert.strictEqual(s.aeonsend.reason, 'nemesis_special_win');
});

t('a loss never yields a winner in computeWinner, social, leaderboard, record edit, or history', () => {
  const loss = {
    type: 'aeonsend', version: 'Normal', winner: '',
    players: [
      { name: 'Rand', score: 9, isWinner: false },
      { name: 'Sam', score: 1, isWinner: false }
    ],
    meta: { mode: 'coop', result: 'nemesis', reason: 'gravehold_zero', aeonsend: { v: 1, mages: [
      { seat: 1, player: 'Rand', lifeEnd: 9 }, { seat: 2, player: 'Sam', lifeEnd: 1 }
    ] } }
  };
  const win = JSON.parse(JSON.stringify(loss));
  win.meta.result = 'players';
  win.meta.reason = 'nemesis_hp_zero';
  win.players.forEach((p) => { p.isWinner = true; });
  win.winner = 'Rand, Sam';

  const root = path.join(__dirname, '..');
  const sandbox = {
    console: console, setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: () => 0, clearInterval: () => {},
    Date: Date, Math: Math, JSON: JSON, Object: Object, Array: Array, String: String, Number: Number,
    Boolean: Boolean, Error: Error, RegExp: RegExp, parseInt: parseInt, parseFloat: parseFloat,
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    navigator: { vibrate() {}, onLine: true }, alert() {}, confirm() { return true; },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
    document: {
      hidden: true, readyState: 'complete', activeElement: null,
      body: { classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } },
      documentElement: { classList: { add() {}, remove() {}, toggle() {} } },
      getElementById() { return { classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, style: {}, hidden: true, textContent: '', innerHTML: '', dataset: {}, appendChild() {}, setAttribute() {}, addEventListener() {} }; },
      querySelector() { return null; }, querySelectorAll() { return []; },
      addEventListener() {}, removeEventListener() {}, createElement() { return {}; }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, 'engine.js'), 'utf8'), sandbox);
  assert.strictEqual(sandbox.ScoreTracker.computeWinner(loss), '');
  assert.strictEqual(sandbox.ScoreTracker.computeWinner(win), 'Rand, Sam');

  assert.deepStrictEqual(Social.computeWinnersForGame(loss).winnerNames, []);
  assert.deepStrictEqual(Social.computeWinnersForGame(win).winnerNames, ['Rand', 'Sam']);
  const legacy = Social.mergePersonalHistory([], [loss], null);
  const row = legacy.find((g) => g.type === 'aeonsend') || legacy[0];
  assert.strictEqual(row.winner, '');
  assert.ok(row.players.every((p) => p.isWinner === false));

  const lb = Social.computeGroupLeaderboard([loss], [], { gameType: 'aeonsend' });
  assert.ok(lb.every((r) => r.wins === 0));
  const lbWin = Social.computeGroupLeaderboard([win], [], { gameType: 'aeonsend' });
  assert.ok(lbWin.every((r) => r.wins === 1));
  assert.ok(lbWin.every((r) => r.bestScore == null || r.avgScore === 0));

  const described = RT.describeRecord(loss);
  assert.deepStrictEqual(described.winnerNames, []);
  assert.ok(described.players.every((p) => p.isWinner === false));
  const edited = RT.recomputeRecord(loss, { players: [{ index: 0, name: 'Rook' }, { index: 0, score: 4 }] });
  assert.strictEqual(edited.ok, true, (edited.errors || []).join(';'));
  assert.strictEqual(edited.record.winner, '');
  assert.ok(edited.record.players.every((p) => p.isWinner === false));
  assert.strictEqual(edited.record.meta.result, 'nemesis');
  const editedWin = RT.recomputeRecord(win, { players: [{ index: 0, score: 1 }] });
  assert.strictEqual(editedWin.record.winner, 'Rand, Sam');
  assert.ok(editedWin.record.players.every((p) => p.isWinner === true));

  const fb = Hist.fallbackModel(loss, 'aeonsend');
  assert.ok(fb.players.every((p) => p.isWinner === false));
  const fbWin = Hist.fallbackModel(win, 'aeonsend');
  assert.ok(fbWin.players.every((p) => p.isWinner === true));
});

t('house rules, variations, and dock undo', () => {
  const schema = HR.getRuleSchema('aeonsend').map((f) => f.key);
  assert.deepStrictEqual(schema, ['startMageLife', 'startGravehold', 'trackNemesisCounters', 'soloMages']);
  assert.strictEqual(VC.normalizeGameKey("aeon's end"), 'aeonsend');
  assert.strictEqual(VC.getDefaultVariation('aeonsend').versionLabel, 'Normal');
  assert.strictEqual(VC.getVariationsForGame('aeonsend').length, 4);

  const Dock = require('../dock_undo.js');
  let s = game(['Ann'], { mages: ['Kadir'], turnOrder: 'solo4', order: ['P1', 'P1', 'P1', 'P1', 'N1', 'N2'] });
  AE.attach(s);
  assert.strictEqual(AE.installDockUndo(), true);
  assert.strictEqual(Dock.canUndo('aeonsend'), false);
  s = must(AE.damageGravehold(s, 1));
  AE.attach(s);
  Dock.notify('aeonsend');
  assert.strictEqual(Dock.canUndo('aeonsend'), true);
  assert.strictEqual(Dock.undo('aeonsend'), true);
  assert.strictEqual(Dock.canUndo('aeonsend'), false);
});

t('Beginner life and record has no skin', () => {
  const s = game(['Ann', 'Bo'], { version: 'Beginner', mages: ['Brama', 'Jian'], nemesis: 'Rageborne' });
  assert.strictEqual(s.aeonsend.mages[0].life, 12);
  assert.strictEqual(s.aeonsend.gravehold.life, 35);
  assert.strictEqual(s.aeonsend.nemesis.hp, 60);
  assert.strictEqual(s.aeonsend.turnMode, 'deck');
  const rec = AE.abandon(s).record;
  assert.strictEqual(rec.meta.reason, 'abandoned');
  assert.strictEqual(rec.meta.result, undefined);
  assert.strictEqual(rec.winner, '');
  assert.ok(!('skin' in rec.meta.aeonsend));
});

t('createGame(picks) is ready for each player count and rejects bad ids', () => {
  [1, 2, 3, 4].forEach((n) => {
    const ids = ['core-brama', 'core-jian', 'core-kadir', 'core-lash'].slice(0, n);
    const nem = n === 4 ? 'fenrix' : 'rageborne';
    const s = AE.createGame({ playerCount: n, mages: ids, nemesis: nem, difficulty: 'Normal', rng: () => 0.3 });
    assert.strictEqual(s.type, 'aeonsend');
    assert.strictEqual(s.aeonsend.mages.length, n);
    assert.strictEqual(s.aeonsend.gravehold.life, 30);
    assert.ok(s.aeonsend.mages.every((m) => m.life === 10 && m.charges === 0 && m.breaches.length === 4));
    const nemRow = AE.NEMESES.find((x) => x.id === nem);
    assert.strictEqual(s.aeonsend.nemesis.name, nemRow.name);
    assert.strictEqual(s.aeonsend.nemesis.hp, nemRow.hp);
    assert.strictEqual(s.aeonsend.deck.length + s.aeonsend.discard.length, AE.turnOrderCards(n).length);
    assert.strictEqual(s.aeonsend.deck.length, AE.turnOrderCards(n).length);
    if (n === 4) assert.strictEqual(s.aeonsend.counters.tokens, 0);
    if (n === 1) assert.strictEqual(s.aeonsend.trueSolo, true);
  });
  const old = AE.createGame(['Ann', 'Bo'], { mages: ['Brama', 'Jian'], nemesis: 'Rageborne' });
  assert.strictEqual(old.ok, true);
  assert.throws(() => AE.createGame({ playerCount: 2, mages: ['no-such-mage', 'core-brama'], nemesis: 'rageborne' }), /Unknown mage/);
  assert.throws(() => AE.createGame({ playerCount: 2, mages: ['core-brama'], nemesis: 'rageborne' }), /2 mages/);
  assert.throws(() => AE.createGame({ playerCount: 5, mages: ['core-brama'], nemesis: 'rageborne' }), /playerCount/);
  assert.throws(() => AE.createGame({ playerCount: 1, mages: ['core-kadir'], nemesis: 'not-a-nemesis' }), /Unknown nemesis/);
});

t('endTurn strikes Rageborne, reshuffles a finished round, auto-wins a cleared deck, and undoes as one step', () => {
  let s = AE.createGame({ playerCount: 2, mages: ['core-brama', 'core-jian'], nemesis: 'rageborne', difficulty: 'Normal', order: ['P1', 'P2', 'N1', 'P1', 'P2', 'N2'] });
  const seen = [];
  const sub = AE.on((ev) => seen.push(ev.type));
  for (let i = 0; i < 6; i++) s = must(AE.drawTurnCard(s));
  assert.strictEqual(s.aeonsend.deck.length, 0);
  s.aeonsend.current = { kind: 'nemesis', card: 'N2' };
  s.aeonsend.counters.fury = 4;
  seen.length = 0;
  const closed = AE.endTurn(s);
  assert.strictEqual(closed.ok, true, closed.error);
  s = closed.state;
  assert.strictEqual(s.aeonsend.counters.fury, 1);
  assert.strictEqual(s.aeonsend.turnRound, 2);
  assert.strictEqual(s.aeonsend.discard.length, 0);
  assert.strictEqual(s.aeonsend.deck.length, 6);
  assert.ok(seen.indexOf('end-turn') >= 0);
  assert.ok(seen.indexOf('reshuffle') >= 0);
  const back = must(AE.undo(s));
  assert.strictEqual(back.aeonsend.turnRound, 1);
  assert.strictEqual(back.aeonsend.deck.length, 0);
  assert.strictEqual(back.aeonsend.counters.fury, 4);
  AE.off(sub);

  let cleared = AE.createGame({ playerCount: 1, mages: ['core-kadir'], nemesis: 'rageborne', difficulty: 'Normal' });
  cleared.aeonsend.nemesisDeck.remaining = 0;
  cleared.aeonsend.inPlay = { minions: 0, powers: 0 };
  cleared = must(AE.endTurn(cleared));
  assert.strictEqual(cleared.aeonsend.result, 'players');
  assert.strictEqual(cleared.aeonsend.outcomeReason, 'nemesis_deck_cleared');
  const undone = must(AE.undo(cleared));
  assert.strictEqual(undone.aeonsend.over, false);
  assert.strictEqual(undone.aeonsend.result, null);
});

t('declareOutcome both ways, saved reason, undo, and every automatic trigger reason', () => {
  let s = AE.createGame({ playerCount: 2, mages: ['brama', 'jian'], nemesis: 'Rageborne', difficulty: 'Normal', names: ['Ann', 'Bo'] });
  assert.throws(() => AE.declareOutcome(s, 'draw', 'nope'), /players/);
  const win = AE.declareOutcome(s, 'players', 'called');
  assert.strictEqual(win.ok, true, win.error);
  const rec = AE.finish(win.state).record;
  assert.strictEqual(rec.meta.result, 'players');
  assert.strictEqual(rec.meta.reason, 'called');
  assert.strictEqual(rec.meta.aeonsend.outcomeReason, 'called');
  assert.strictEqual(rec.winner, 'Ann, Bo');
  const back = must(AE.undo(win.state));
  assert.strictEqual(back.aeonsend.over, false);

  const loss = AE.declareOutcome(s, 'nemesis', 'table');
  const lossRec = AE.finish(loss.state).record;
  assert.strictEqual(lossRec.meta.result, 'nemesis');
  assert.strictEqual(lossRec.winner, '');
  assert.strictEqual(lossRec.meta.aeonsend.outcomeReason, 'table');

  function reasonOf(state) { return state.aeonsend.outcomeReason; }
  let hp = AE.createGame({ playerCount: 1, mages: ['kadir'], nemesis: 'rageborne', difficulty: 'Normal' });
  hp = must(AE.damageNemesis(hp, hp.aeonsend.nemesis.hp));
  assert.strictEqual(reasonOf(hp), 'nemesis_hp_zero');
  let gh = AE.createGame({ playerCount: 1, mages: ['kadir'], nemesis: 'rageborne', difficulty: 'Normal' });
  gh = must(AE.damageGravehold(gh, 30));
  assert.strictEqual(reasonOf(gh), 'gravehold_zero');
  let ex = AE.createGame({ playerCount: 2, mages: ['brama', 'jian'], nemesis: 'rageborne', difficulty: 'Normal' });
  ex = must(AE.damageMage(ex, 1, 10));
  ex = must(AE.damageMage(ex, 2, 10));
  assert.strictEqual(reasonOf(ex), 'all_exhausted');
  let cara = AE.createGame({ playerCount: 1, mages: ['kadir'], nemesis: 'carapace-queen', difficulty: 'Normal' });
  cara = must(AE.setCounter(cara, 'husks', 13));
  cara = must(AE.swarm(cara));
  assert.strictEqual(reasonOf(cara), 'carapace_swarm');
  let mag = AE.createGame({ playerCount: 1, mages: ['kadir'], nemesis: 'maggoth', difficulty: 'Normal' });
  let guard = 0;
  while (!mag.aeonsend.over && guard < 40) { mag = must(AE.placeNest(mag, 'maggot')); guard++; }
  assert.strictEqual(reasonOf(mag), 'maggoth_top_row');
  let umbra = AE.createGame({ playerCount: 1, mages: ['kadir'], nemesis: 'umbra', difficulty: 'Normal' });
  umbra = must(AE.setCounter(umbra, 'tokens', 0));
  assert.strictEqual(reasonOf(umbra), 'umbra_tokens');
  let deck = AE.createGame({ playerCount: 1, mages: ['kadir'], nemesis: 'rageborne', difficulty: 'Normal' });
  deck.aeonsend.nemesisDeck.remaining = 0;
  deck = must(AE.endTurn(deck));
  assert.strictEqual(reasonOf(deck), 'nemesis_deck_cleared');
});

t('phase is ended after endTurn, cleared by the next action, and undo restores it', () => {
  let s = AE.createGame({ playerCount: 2, mages: ['core-brama', 'core-jian'], nemesis: 'rageborne', difficulty: 'Normal', order: ['P1', 'N1', 'P2', 'P2', 'N2', 'P1'] });
  assert.strictEqual(s.phase, 'turn');
  s = must(AE.drawTurnCard(s));
  s = must(AE.endTurn(s));
  assert.strictEqual(s.phase, 'ended');
  const saved = JSON.parse(JSON.stringify(s));
  assert.strictEqual(saved.phase, 'ended');
  s = must(AE.drawTurnCard(s));
  assert.strictEqual(s.phase, 'turn');
  s = must(AE.undo(s));
  assert.strictEqual(s.phase, 'ended');
  s = must(AE.endTurn(s));
  s = must(AE.damageGravehold(s, 1));
  assert.strictEqual(s.phase, 'turn');
  s = must(AE.undo(s));
  assert.strictEqual(s.phase, 'ended');
});

t('Fenrix and Bladius losses use their spec reasons and undo', () => {
  let fen = AE.createGame({ playerCount: 1, mages: ['core-kadir'], nemesis: 'fenrix', difficulty: 'Normal' });
  fen = must(AE.emptyClawDeck(fen));
  assert.strictEqual(fen.aeonsend.reason, 'fenrix_claw_deck');
  assert.strictEqual(fen.aeonsend.outcomeReason, 'fenrix_claw_deck');
  assert.strictEqual(AE.outcome(fen).reason, 'fenrix_claw_deck');
  const fenRec = AE.finish(fen).record;
  assert.strictEqual(fenRec.meta.reason, 'fenrix_claw_deck');
  assert.strictEqual(fenRec.meta.aeonsend.outcomeReason, 'fenrix_claw_deck');
  assert.strictEqual(fenRec.meta.result, 'nemesis');
  const fenBack = must(AE.undo(fen));
  assert.strictEqual(fenBack.aeonsend.over, false);
  assert.notStrictEqual(fenBack.aeonsend.counters.clawDeck, 0);

  let blad = AE.createGame({ playerCount: 1, mages: ['core-kadir'], nemesis: 'bladius', difficulty: 'Normal' });
  blad = must(AE.setInPlay(blad, { minions: 1, powers: 0 }));
  const left = blad.aeonsend.nemesisDeck.remaining;
  for (let i = 0; i < left; i++) blad = must(AE.drawNemesisCard(blad, { kind: 'attack' }));
  assert.strictEqual(blad.aeonsend.over, false);
  blad = must(AE.drawNemesisCard(blad));
  assert.strictEqual(blad.aeonsend.reason, 'bladius_cannot_draw');
  assert.strictEqual(blad.aeonsend.outcomeReason, 'bladius_cannot_draw');
  assert.strictEqual(AE.outcome(blad).reason, 'bladius_cannot_draw');
  const bladRec = AE.finish(blad).record;
  assert.strictEqual(bladRec.meta.reason, 'bladius_cannot_draw');
  assert.strictEqual(bladRec.meta.aeonsend.outcomeReason, 'bladius_cannot_draw');
  const bladBack = must(AE.undo(blad));
  assert.strictEqual(bladBack.aeonsend.over, false);
  assert.strictEqual(bladBack.aeonsend.reason, null);
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

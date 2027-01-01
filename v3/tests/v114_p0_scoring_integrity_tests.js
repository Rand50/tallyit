/* v114 P0 scoring integrity: SW reload, undo, confirm debounce, unconfirmed Log,
   dock clearance, H2H ties, target-score wins.
   Run: node v3/tests/v114_p0_scoring_integrity_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const REPO = path.join(ROOT, '..');
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const BUILD = 'v126-nertz-signtoggle-2027-01-01';

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e); }
}

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
  assert.match(read('game_tracker.html'), new RegExp('Build ' + BUILD));
});

t('P0-1: auto-update never force-reloads; Refresh tap still can', () => {
  const src = read('v3/auto_update.js');
  assert.match(src, /never auto-reload/);
  assert.match(src, /awaiting-user/);
  assert.doesNotMatch(src, /st\.reloaded = true; stopPoll\(\); d\.reload\(\);\s*return 'reloaded';\s*\}\s*function applyNow/);
  const AU = require('../auto_update.js');
  assert.strictEqual(AU.shouldShowUpdatePill({ pending: true, reason: 'awaiting-user', dismissed: false }), true);
  assert.strictEqual(AU.shouldShowUpdatePill({ pending: true, reason: 'game-in-play', dismissed: false }), true);
  const log = { reloads: 0 };
  const c = AU.createController({
    now: () => 1, snapshot: () => ({ visible: true, online: true, ready: true, view: 'view-active', setupStep: '', overlay: false, editing: false, unsavedText: false, authUrl: false, pendingSync: 0, parkedGames: 0, sinceInteractionMs: 60000 }),
    reload: () => { log.reloads++; }, storage: { getItem() { return null; }, setItem() {} }, pageBuild: 'old', hadController: true,
    askWorkerBuild: async () => 'new', updateRegistration: async () => {}, setInterval: () => 1, clearInterval: () => {}
  });
  return c.check(true).then(() => {
    assert.strictEqual(log.reloads, 0);
    assert.strictEqual(c.state.pending, true);
    assert.strictEqual(c.applyNow(), 'reloaded');
    assert.strictEqual(log.reloads, 1);
  });
});

t('P0-5: dock clearance CSS covers scoring shells and preserves btc keyboard files', () => {
  const css = read('v3/v114_p0_scoring.css');
  assert.match(css, /--v114-dock-clear/);
  assert.doesNotMatch(css, /padding-bottom:\s*calc\(28px \+ var\(--v114-dock-clear\)\)/);
  assert.match(read('v3/v114_p0_scoring.js'), /cg-header/);
  assert.match(read('v3/v114_p0_scoring.js'), /placeWinBanner/);
  assert.match(css, /#nz-confirm/);
  assert.match(css, /#ht-btn-record/);
  assert.match(css, /#sw-btn-next/);
  assert.match(css, /#qw-chip-grid/);
  assert.match(css, /body\.theme-azul \.az-body/);
  assert.match(css, /#nz-winner-banner/);
  assert.match(css, /#hm-shell/);
  assert.match(css, /Keyboard clearance stays in ios_kb_clearance/);
  const kb = read('v3/ios_kb_clearance.css') + read('v3/ios_kb_clearance.js');
  assert.match(kb, /btc-body/);
  assert.doesNotMatch(css, /\.btc-body\s*\{[^}]*padding-bottom:\s*12px/);
});

t('P0-4: unconfirmed Log prompt copy and actions exist', () => {
  const js = read('v3/v114_p0_scoring.js');
  assert.match(js, /You have an unconfirmed score/);
  assert.match(js, /Add it/);
  assert.match(js, /Discard it/);
  assert.match(js, /Cancel/);
  assert.match(read('v3/v262_controls.js'), /promptPending/);
});

t('P0-6: H2H compares scores so a non-winner is a loss, not a tie', () => {
  const S = require('../player_stats.js');
  const ME = { id: 'me', displayName: 'Rand' };
  const s = S.computePlayerStats([{
    id: 'g1', type: 'catan', endTime: '2026-12-01T20:00:00.000Z',
    players: [
      { name: 'Rand', userId: 'me', score: 7 },
      { name: 'Ned', userId: 'n', score: 9 },
      { name: 'Fay', userId: 'f', score: 12, isWinner: true }
    ]
  }], ME);
  const ned = s.headToHead.find((r) => r.userId === 'n');
  const fay = s.headToHead.find((r) => r.userId === 'f');
  assert.ok(ned && fay);
  assert.strictEqual(ned.losses, 1);
  assert.strictEqual(ned.ties, 0);
  assert.strictEqual(fay.losses, 1);
  const tied = S.computePlayerStats([{
    id: 'g2', type: 'catan', endTime: '2026-12-02T20:00:00.000Z',
    players: [
      { name: 'Rand', userId: 'me', score: 8 },
      { name: 'Ned', userId: 'n', score: 8 },
      { name: 'Fay', userId: 'f', score: 12, isWinner: true }
    ]
  }], ME);
  assert.strictEqual(tied.headToHead.find((r) => r.userId === 'n').ties, 1);
});

t('P0-6: Hearts low-wins uses lower score as the better placing', () => {
  const S = require('../player_stats.js');
  const ME = { id: 'me', displayName: 'Rand' };
  const s = S.computePlayerStats([{
    id: 'h1', type: 'hearts', endTime: '2026-12-01T20:00:00.000Z',
    players: [
      { name: 'Rand', userId: 'me', score: 40 },
      { name: 'Ned', userId: 'n', score: 55 },
      { name: 'Fay', userId: 'f', score: 100, isWinner: false }
    ]
  }], ME);
  const ned = s.headToHead.find((r) => r.userId === 'n');
  assert.strictEqual(ned.wins, 1);
  assert.strictEqual(ned.ties, 0);
});

// ---- engine harness (same stub style as dock_undo_tests) ----
function makeClassList() {
  const set = new Set();
  return {
    add(...names) { names.forEach((n) => set.add(n)); },
    remove(...names) { names.forEach((n) => set.delete(n)); },
    toggle(name, force) {
      const has = set.has(name);
      const next = force === undefined ? !has : !!force;
      if (next) set.add(name); else set.delete(name);
      return next;
    },
    contains(name) { return set.has(name); },
    [Symbol.iterator]() { return set[Symbol.iterator](); }
  };
}
function makeEl() {
  return {
    hidden: false, style: {}, dataset: {}, className: '', value: '', textContent: '', innerHTML: '',
    id: '', disabled: false, checked: false, title: '', type: '', placeholder: '',
    classList: makeClassList(),
    children: [], childNodes: [], parentElement: null, parentNode: null, offsetParent: {},
    offsetWidth: 12, offsetHeight: 12, offsetLeft: 0, scrollLeft: 0, clientWidth: 200, isConnected: true,
    setAttribute() {}, getAttribute() { return null; }, removeAttribute() {},
    appendChild(c) { return c; }, removeChild(c) { return c; }, remove() {},
    addEventListener() {}, removeEventListener() {}, focus() {}, blur() {}, click() {}, select() {},
    scrollIntoView() {},
    getBoundingClientRect() { return { top: 8, bottom: 20, left: 0, right: 40, width: 40, height: 12 }; },
    querySelector() { return makeEl(); }, querySelectorAll() { return []; }, closest() { return null; }, contains() { return false; }
  };
}
const ids = new Map();
const documentStub = {
  hidden: false, readyState: 'complete', activeElement: null,
  body: makeEl(), documentElement: makeEl(),
  getElementById(id) { if (!ids.has(id)) ids.set(id, makeEl()); return ids.get(id); },
  querySelector() { return null; }, querySelectorAll() { return []; },
  addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
  createElement() { return makeEl(); }, createElementNS() { return makeEl(); },
  createTextNode(text) { return { textContent: String(text == null ? '' : text) }; }
};
documentStub.body.classList = makeClassList();
documentStub.documentElement.classList = makeClassList();
global.window = global;
global.document = documentStub;
global.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
try { global.navigator = { vibrate() {}, onLine: true }; } catch (_) {
  Object.defineProperty(global, 'navigator', { value: { vibrate() {}, onLine: true }, configurable: true });
}
global.alert = () => {};
global.confirm = () => true;
global.prompt = () => null;
global.scrollTo = () => {};
global.requestAnimationFrame = (fn) => { fn(); return 1; };
global.cancelAnimationFrame = () => {};
global.setInterval = () => 0;
global.clearInterval = () => {};
global.setTimeout = (fn) => { if (typeof fn === 'function') fn(); return 0; };
global.clearTimeout = () => {};
global.addEventListener = () => {};
global.removeEventListener = () => {};

function loadScript(file) {
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), { filename: file });
}
require(path.join(ROOT, 'dock_undo.js'));
['carcassonne_logic.js', 'nertz_logic.js', 'rummikub_logic.js', 'seven_wonders_logic.js', 'hearts_scoring.js',
  'ohhell_scoring.js', 'qwirkle_scoring.js', 'spoons_scoring.js', 'backgammon_scoring.js', 'tickettoride_scoring.js',
  'terraformingmars_logic.js', 'euchre_logic.js', 'wingspan_logic.js', 'harmonies_logic.js', 'cascadia_logic.js',
  'azul_logic.js', 'yahtzee_logic.js', 'liars_dice_logic.js', 'betweentwocities_logic.js', 'betweentwocastles_logic.js',
  'wyrmspan_logic.js', 'viticulture_logic.js', 'libertalia_logic.js'].forEach((f) => require(path.join(ROOT, f)));
loadScript('spoons.js');
loadScript('engine.js');
global.EuchreSetup = { pending(chosen) { return { ok: true, sides: chosen, targetScore: 10, stickTheDealer: true, dealerIndex: 0 }; } };
loadScript('v21_controller.js');

const ST = global.ScoreTracker;
function begin(type, names) {
  global.selectGame(type);
  (names || ['Ann', 'Bo']).forEach((n) => {
    document.getElementById('new-player-name').value = n;
    global.addPlayer();
  });
  const want = names || ['Ann', 'Bo'];
  (ST.getState().players || []).forEach((name, i) => global.togglePlayer(i, want.includes(name)));
  const game = global.startGame();
  assert.ok(game, 'start ' + type);
  return game;
}

t('P0-2: Nertz undo after round 1 + player 1 score keeps round 1', () => {
  const game = begin('nertz', ['Ann', 'Bo']);
  global.NertzLogic.nzSetDraftDelta(game, 0, 10);
  global.nzConfirmRound();
  global.NertzLogic.nzSetDraftDelta(ST.getState().currentGame, 1, 4);
  global.nzConfirmRound();
  assert.strictEqual(ST.getState().currentGame.rounds.length, 1);
  const r1 = ST.getState().currentGame.players.map((p) => p.score);
  global.NertzLogic.nzSetDraftDelta(ST.getState().currentGame, 0, 7);
  global.nzConfirmRound();
  assert.deepStrictEqual(ST.getState().currentGame.nzDone, [0]);
  global.nzUndo();
  const g = ST.getState().currentGame;
  assert.strictEqual(g.rounds.length, 1, 'round 1 stays');
  assert.deepStrictEqual(g.players.map((p) => p.score), r1);
  assert.ok(!g.nzDone.length, 'round 2 confirm was undone');
});

t('P0-2: Rummikub undo after round 1 + player 1 score keeps round 1', () => {
  const game = begin('rummikub', ['Ann', 'Bo']);
  global.RummikubLogic.rkSetDraftDelta(game, 0, 8);
  global.rkConfirmRound();
  global.RummikubLogic.rkSetDraftDelta(ST.getState().currentGame, 1, 3);
  global.rkConfirmRound();
  assert.strictEqual(ST.getState().currentGame.rounds.length, 1);
  const r1 = ST.getState().currentGame.players.map((p) => p.score);
  global.RummikubLogic.rkSetDraftDelta(ST.getState().currentGame, 0, 5);
  global.rkConfirmRound();
  global.rkUndo();
  const g = ST.getState().currentGame;
  assert.strictEqual(g.rounds.length, 1);
  assert.deepStrictEqual(g.players.map((p) => p.score), r1);
});

t('P0-3: Nertz double confirm tap does not record a blank 0 for player 2', () => {
  const game = begin('nertz', ['Ann', 'Bo']);
  global.NertzLogic.nzSetDraftDelta(game, 0, 10);
  const first = global.nzConfirmTap();
  assert.ok(first && first.next === 1);
  const second = global.nzConfirmTap();
  assert.strictEqual(second, null);
  const g = ST.getState().currentGame;
  assert.strictEqual(g.nzSel, 1);
  assert.deepStrictEqual(g.nzDone, [0]);
  assert.strictEqual(g.rounds.length, 0);
  assert.ok(!((g.nertzDraft || {})[1] || {}).touched);
});

t('P0-3: blank confirm asks before recording 0', () => {
  const game = begin('nertz', ['Ann', 'Bo']);
  global.NertzLogic.nzSetDraftDelta(game, 0, 10);
  global.nzConfirmRound();
  global.confirm = () => false;
  const denied = global.nzConfirmRound();
  assert.strictEqual(denied, null);
  assert.strictEqual(ST.getState().currentGame.nzSel, 1);
  assert.strictEqual(ST.getState().currentGame.rounds.length, 0);
  global.confirm = () => true;
});

t('P0-4: pending Flip 7 / Nertz / Qwirkle / Hearts / Rummikub scores are detected', () => {
  begin('nertz', ['Ann', 'Bo']);
  global.NertzLogic.nzSetDraftDelta(ST.getState().currentGame, 0, 9);
  assert.ok(ST.pendingUnconfirmed());
  ST.discardPendingScore();
  assert.ok(!ST.pendingUnconfirmed());

  begin('rummikub', ['Ann', 'Bo']);
  global.RummikubLogic.rkSetDraftDelta(ST.getState().currentGame, 0, 6);
  assert.ok(ST.pendingUnconfirmed());
  ST.discardPendingScore();

  begin('flip7', ['Ann', 'Bo']);
  global.f7Select(0);
  global.f7SetMode('num');
  global.f7Num('8');
  assert.ok(ST.pendingUnconfirmed());
  ST.commitPendingScore();
  assert.strictEqual(ST.getState().currentGame.players[0].score, 8);

  begin('qwirkle', ['Ann', 'Bo']);
  global.QwirkleUI.toggleQwirkle();
  assert.ok(ST.pendingUnconfirmed());
  ST.discardPendingScore();
  assert.ok(!ST.pendingUnconfirmed());
  global.QwirkleUI.addPoints(6);
  assert.strictEqual(ST.getState().currentGame.qw.players[0].score, 6);

  begin('hearts', ['Ann', 'Bo', 'Cy']);
  global.HeartsUI.stepHearts(0, 1);
  assert.ok(ST.pendingUnconfirmed());
  ST.discardPendingScore();
  assert.ok(!ST.pendingUnconfirmed());
});

t('P0-7: Catan reaching 10 locks scoring, keeps undo, reports the winner', () => {
  begin('catan', ['Ann', 'Bo']);
  for (let i = 0; i < 10; i++) global.catanStep(1);
  const info = ST.targetWinInfo();
  assert.ok(info && info.reached);
  assert.ok(info.names.includes('Ann') || info.names.length);
  assert.strictEqual(ST.scoringLockedByTarget(), true);
  const before = ST.getState().currentGame.players[0].score;
  global.catanStep(1);
  assert.strictEqual(ST.getState().currentGame.players[0].score, before);
  global.undoLastRound();
  assert.strictEqual(ST.scoringLockedByTarget(), false);
});

t('P0-7: Custom target locks further scoring until undo', () => {
  const game = begin('other', ['Ann', 'Bo']);
  game.target = 10;
  ST.getState().currentGame.target = 10;
  global.customSetScore(0, 10);
  assert.strictEqual(ST.scoringLockedByTarget(), true);
  assert.strictEqual(global.customSetScore(1, 4), false);
  global.undoLastRound();
  assert.strictEqual(ST.getState().currentGame.players[0].score, 0);
  assert.strictEqual(ST.scoringLockedByTarget(), false);
});

t('P0-7: Nertz reaching target locks confirm and undo still works', () => {
  const game = begin('nertz', ['Ann', 'Bo']);
  game.target = 10;
  ST.getState().currentGame.target = 10;
  global.NertzLogic.nzSetDraftDelta(ST.getState().currentGame, 0, 10);
  global.nzConfirmRound();
  global.NertzLogic.nzSetDraftDelta(ST.getState().currentGame, 1, 1);
  global.nzConfirmRound();
  assert.strictEqual(ST.scoringLockedByTarget(), true);
  global.nzConfirmRound();
  assert.strictEqual(ST.getState().currentGame.rounds.length, 1);
  global.nzUndo();
  assert.strictEqual(ST.getState().currentGame.rounds.length, 0);
  assert.strictEqual(ST.scoringLockedByTarget(), false);
});

(async () => {
  // one async stamp test returned a promise
  await Promise.resolve();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();

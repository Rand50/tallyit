/* Run: node v3/tests/dock_undo_tests.js   (plain node, no jsdom) */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.stack || e.message); }
}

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
    querySelector() { return null; }, querySelectorAll() { return []; }, closest() { return null; }, contains() { return false; }
  };
}

const ids = new Map();
const listeners = Object.create(null);
const docListeners = (type) => listeners[type] || (listeners[type] = []);
const documentStub = {
  hidden: false,
  readyState: 'complete',
  activeElement: null,
  body: makeEl(),
  documentElement: makeEl(),
  getElementById(id) {
    if (!ids.has(id)) ids.set(id, makeEl());
    return ids.get(id);
  },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  addEventListener(type, fn) { docListeners(type).push(fn); },
  removeEventListener(type, fn) {
    const arr = listeners[type] || [];
    const i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  },
  dispatchEvent(ev) {
    (listeners[ev.type] || []).slice().forEach((fn) => fn(ev));
    return true;
  },
  createElement() { return makeEl(); },
  createElementNS() { return makeEl(); },
  createTextNode(text) { return { textContent: String(text == null ? '' : text) }; }
};
documentStub.body.classList = makeClassList();
documentStub.documentElement.classList = makeClassList();

global.window = global;
global.document = documentStub;
global.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
global.navigator = { vibrate() {}, onLine: true };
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
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  vm.runInThisContext(src, { filename: file });
}

require(path.join(ROOT, 'dock_undo.js'));
require(path.join(ROOT, 'carcassonne_logic.js'));
require(path.join(ROOT, 'nertz_logic.js'));
require(path.join(ROOT, 'rummikub_logic.js'));
require(path.join(ROOT, 'seven_wonders_logic.js'));
require(path.join(ROOT, 'hearts_scoring.js'));
require(path.join(ROOT, 'ohhell_scoring.js'));
require(path.join(ROOT, 'qwirkle_scoring.js'));
require(path.join(ROOT, 'spoons_scoring.js'));
require(path.join(ROOT, 'backgammon_scoring.js'));
require(path.join(ROOT, 'tickettoride_scoring.js'));
require(path.join(ROOT, 'terraformingmars_logic.js'));
require(path.join(ROOT, 'euchre_logic.js'));
require(path.join(ROOT, 'wingspan_logic.js'));
require(path.join(ROOT, 'harmonies_logic.js'));
require(path.join(ROOT, 'cascadia_logic.js'));
require(path.join(ROOT, 'azul_logic.js'));
require(path.join(ROOT, 'yahtzee_logic.js'));
require(path.join(ROOT, 'liars_dice_logic.js'));
require(path.join(ROOT, 'betweentwocities_logic.js'));
require(path.join(ROOT, 'betweentwocastles_logic.js'));
require(path.join(ROOT, 'wyrmspan_logic.js'));
require(path.join(ROOT, 'viticulture_logic.js'));
require(path.join(ROOT, 'libertalia_logic.js'));
loadScript('spoons.js');
loadScript('engine.js');
global.BackgammonSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length !== 2) return { ok: false, error: 'Backgammon 1 vs 1 needs exactly 2 players.' };
    return { ok: true, mode: 'solo', sides: list };
  }
};
global.TicketToRideSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 2 || list.length > 5) return { ok: false, error: 'Ticket to Ride needs 2 to 5 players.' };
    return { ok: true, mode: 'solo', sides: list };
  }
};
global.TerraformingMarsSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 5) return { ok: false, error: 'Terraforming Mars needs 1 to 5 players.' };
    return { ok: true, map: 'tharsis', sides: list };
  }
};
global.EuchreSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length !== 4) return { ok: false, error: 'Euchre needs exactly 4 players.' };
    return { ok: true, sides: list, targetScore: 10, stickTheDealer: true, dealerIndex: 0 };
  }
};
global.WingspanSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 7) return { ok: false, error: 'Wingspan needs 1 to 7 players.' };
    return { ok: true, oceaniaNectar: false, sides: list };
  }
};
global.HarmoniesSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 4) return { ok: false, error: 'Harmonies needs 1 to 4 players.' };
    return { ok: true, naturesSpirit: false, boardSide: 'river', sides: list };
  }
};
global.CascadiaSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 6) return { ok: false, error: 'Cascadia needs 1 to 6 players.' };
    return { ok: true, sides: list };
  }
};
global.AzulSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 2 || list.length > 4) return { ok: false, error: 'Azul needs 2 to 4 players.' };
    return { ok: true, sides: list };
  }
};
global.YahtzeeSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 8) return { ok: false, error: 'Yahtzee needs 1 to 8 players.' };
    return { ok: true, sides: list };
  }
};
global.LiarsDiceSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 2 || list.length > 8) return { ok: false, error: "Liar's Dice needs 2 to 8 players." };
    return { ok: true, sides: list };
  }
};
global.BetweenTwoCitiesSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 2 || list.length > 7) return { ok: false, error: 'Between Two Cities needs 2 to 7 players.' };
    return { ok: true, sides: list };
  }
};
global.BetweenTwoCastlesSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 2 || list.length > 8) return { ok: false, error: 'Between Two Castles needs 2 to 8 players.' };
    return { ok: true, sides: list };
  }
};
global.WyrmspanSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 5) return { ok: false, error: 'Wyrmspan needs 1 to 5 players.' };
    return { ok: true, sides: list };
  }
};
global.ViticultureSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 6) return { ok: false, error: 'Viticulture needs 1 to 6 players.' };
    return { ok: true, tuscany: false, sides: list };
  }
};
global.LibertaliaSetup = {
  pending(chosen) {
    const list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 6) return { ok: false, error: 'Libertalia needs 1 to 6 players.' };
    return { ok: true, sides: list };
  }
};
loadScript('v21_controller.js');

const D = global.TallyDockUndo;
const ST = global.ScoreTracker;
const events = [];
document.addEventListener('tally:undo-change', (e) => events.push(e.detail));

function g() { return ST.getState().currentGame; }
function scored(game) {
  const src = game || g();
  return JSON.parse(JSON.stringify({
    type: src.type,
    players: (src.players || []).map((p) => ({
      name: p.name, score: p.score,
      flip7Count: p.flip7Count == null ? null : p.flip7Count,
      breakdown: p.breakdown || null,
      scores: p.scores || null,
      place: p.place == null ? null : p.place,
      outRound: p.outRound == null ? null : p.outRound
    })),
    rounds: (src.rounds || []).map((r) => {
      const c = JSON.parse(JSON.stringify(r));
      delete c.ts;
      return c;
    }),
    hands: src.hands ? src.hands.length : null,
    undo: (src.undoStack || []).length,
    qwHist: src.qw && src.qw.history ? src.qw.history.length : null,
    qwScores: src.qw && src.qw.players ? src.qw.players.map((p) => p.score) : null,
    qwOver: src.qw ? !!src.qw.isGameOver : null,
    active: src.spoons ? src.spoons.active : null,
    elim: src.spoons && src.spoons.eliminations ? src.spoons.eliminations.length : null
  }));
}

function begin(type) {
  global.selectGame(type);
  ['Ann', 'Bo', 'Cy'].concat(type === 'euchre' ? ['Dee'] : []).forEach((n) => {
    document.getElementById('new-player-name').value = n;
    global.addPlayer();
  });
  (ST.getState().players || []).forEach((name, i) => {
    global.togglePlayer(i, type === 'euchre' ? i < 4 : type !== 'backgammon' || i < 2);
  });
  if (type === 'aeonsend') {
    require(path.join(ROOT, 'aeonsend_logic.js'));
    const ids = ['core-brama', 'core-jian', 'core-kadir', 'core-lash'];
    const mages = {};
    (ST.getState().players || []).forEach((name, i) => { mages[name] = ids[i % ids.length]; });
    global.AeonsEndUI = { pending() { return { mages: mages, nemesis: 'rageborne', difficulty: 'Normal' }; } };
  }
  const game = global.startGame();
  assert.ok(game, 'start ' + type);
  assert.strictEqual(game.type, type);
  assert.strictEqual(D.canUndo(type), false, type + ' canUndo before any action');
  return game;
}

function roundTrip(type, act) {
  begin(type);
  const before = scored();
  assert.strictEqual(D.canUndo(type), false);
  act();
  assert.strictEqual(D.canUndo(type), true, type + ' canUndo after action');
  assert.notDeepStrictEqual(scored(), before, type + ' action changed state');
  assert.strictEqual(D.undo(type), true, type + ' undo returns true');
  assert.deepStrictEqual(scored(), before, type + ' undo restored prior state');
  assert.strictEqual(D.canUndo(type), false, type + ' canUndo false when nothing left');
  assert.strictEqual(D.undo(type), false, type + ' second undo is a no-op');
  assert.deepStrictEqual(scored(), before);
}

t('event name is defined once', () => {
  const src = fs.readFileSync(path.join(ROOT, 'dock_undo.js'), 'utf8');
  assert.strictEqual(src.split('tally:undo-change').length - 1, 1);
});

t('unknown key and missing handlers do not throw', () => {
  assert.strictEqual(D.canUndo('no-such-game'), false);
  assert.strictEqual(D.undo('no-such-game'), false);
  assert.strictEqual(D.canUndo(undefined), false);
  assert.strictEqual(D.undo(null), false);
  assert.strictEqual(D.register('', { canUndo: () => true, undo: () => true }), false);
  assert.strictEqual(D.register('x', null), false);
  const saved = global.document;
  global.document = null;
  assert.deepStrictEqual(D.notify('catan').game, 'catan');
  global.document = saved;
});

t('catan: settlement is one undo back to the opening scores', () => {
  roundTrip('catan', () => { global.catanStep(1); });
});

t('flip7: a numeric round undoes back to zero', () => {
  roundTrip('flip7', () => {
    global.f7Select(0);
    global.f7SetMode('num');
    global.f7Num('8');
    global.f7Confirm();
  });
});

t('carcassonne: a final tally undoes to the empty start', () => {
  roundTrip('carcassonne', () => {
    const el = document.getElementById('cc-score-0');
    el.value = '12';
    global.ccInput(0, el, true);
  });
});

t('nertz: one confirmed round undoes to the opening totals', () => {
  roundTrip('nertz', () => {
    global.NertzLogic.nzSetDraftDelta(g(), 0, 6);
    global.nzConfirmRound();
    global.nzConfirmRound();
    global.nzConfirmRound();
  });
});

t('rummikub: one confirmed round undoes to the opening totals', () => {
  roundTrip('rummikub', () => {
    global.RummikubLogic.rkSetDraftDelta(g(), 0, 8);
    global.rkConfirmRound();
    global.rkConfirmRound();
    global.rkConfirmRound();
  });
});

t('7wonders: one category step undoes that score only', () => {
  roundTrip('7wonders', () => { global.swStep(0, 1); });
});

t('hearts: one recorded hand undoes to zero', () => {
  roundTrip('hearts', () => {
    global.HeartsUI.toggleQueen(0);
    for (let i = 0; i < 13; i++) global.HeartsUI.stepHearts(0, 1);
    global.HeartsUI.recordHand();
  });
});

t('ohhell: one scored round undoes to zero', () => {
  roundTrip('ohhell', () => {
    const game = g();
    game.ohDraft = [{ bid: 2, tricksWon: 2 }, { bid: 4, tricksWon: 4 }, { bid: 5, tricksWon: 4 }];
    game.ohDraftRound = game.rounds.length;
    global.OhHellUI.scoreRound();
  });
});

t('qwirkle: one turn undoes to the opening scores', () => {
  roundTrip('qwirkle', () => {
    global.QwirkleUI.addPoints(5);
    global.QwirkleUI.addTurn();
  });
});

t('spoons: one undo reverses exactly one knock-out and there is one undo function', () => {
  const src = fs.readFileSync(path.join(ROOT, 'spoons.js'), 'utf8');
  assert.strictEqual((src.match(/function undo\s*\(/g) || []).length, 1);
  assert.ok(!/sp-btn-undo[\s\S]{0,80}addEventListener/.test(src));
  begin('spoons');
  const st = () => global.TallyItSpoons.getState();
  assert.strictEqual(D.canUndo('spoons'), false);
  global.SpoonsUI.knockOut('p2');
  const afterOne = JSON.parse(JSON.stringify(st()));
  assert.strictEqual(afterOne.history.length, 1);
  assert.strictEqual(D.canUndo('spoons'), true);
  global.SpoonsUI.knockOut('p0');
  assert.strictEqual(st().history.length, 2);
  assert.strictEqual(D.undo('spoons'), true);
  assert.strictEqual(st().history.length, 1);
  assert.deepStrictEqual(st().history.map((h) => h.outPlayerId), afterOne.history.map((h) => h.outPlayerId));
  assert.strictEqual(st().isGameOver, false);
  assert.strictEqual(D.canUndo('spoons'), true);
  assert.strictEqual(D.undo('spoons'), true);
  assert.strictEqual(st().history.length, 0);
  assert.strictEqual(D.canUndo('spoons'), false);
  assert.strictEqual(D.undo('spoons'), false);
  assert.strictEqual(D.canUndo('spoons-top'), false);
});

t('custom: undo a score edit and a player add before round 1', () => {
  begin('other');
  assert.strictEqual(g().rounds.length, 0);
  assert.strictEqual(D.canUndo('other'), false);
  const before = scored();
  assert.strictEqual(global.customSetScore(0, 9), true);
  assert.strictEqual(g().rounds.length, 0, 'score edit does not commit a round');
  assert.strictEqual(g().players[0].score, 9);
  assert.strictEqual(D.canUndo('other'), true);
  assert.strictEqual(D.undo('other'), true);
  assert.deepStrictEqual(scored(), before);
  assert.strictEqual(D.canUndo('other'), false);
  const names = g().players.map((p) => p.name);
  assert.strictEqual(global.customAddPlayer('Dee'), true);
  assert.strictEqual(g().rounds.length, 0);
  assert.ok(g().players.some((p) => p.name === 'Dee'));
  assert.strictEqual(D.canUndo('other'), true);
  assert.strictEqual(D.undo('other'), true);
  assert.deepStrictEqual(g().players.map((p) => p.name), names);
  assert.strictEqual(D.canUndo('other'), false);
  assert.strictEqual(D.undo('other'), false);
});

t('notify fires tally:undo-change with the game type and canUndo', () => {
  events.length = 0;
  begin('catan');
  global.catanStep(1);
  const up = events.filter((e) => e.game === 'catan' && e.canUndo === true);
  assert.ok(up.length >= 1, 'canUndo true event');
  events.length = 0;
  assert.strictEqual(D.undo('catan'), true);
  const down = events.filter((e) => e.game === 'catan' && e.canUndo === false);
  assert.ok(down.length >= 1, 'canUndo false event');
  assert.ok(events.every((e) => e && typeof e.canUndo === 'boolean' && typeof e.game === 'string'));
});

function stripRecord(rec) {
  const c = JSON.parse(JSON.stringify(rec));
  delete c.id; delete c.startTime; delete c.endTime; delete c.customUndo; delete c.sessionId;
  (c.rounds || []).forEach((r) => { delete r.ts; });
  (c.players || []).forEach((p) => { delete p.customUndo; });
  return c;
}
function playLogFixture() {
  begin('other');
  global.openPad(0);
  document.getElementById('simple-pts').value = '4';
  global.commitSimplePoints();
  assert.strictEqual(g().players[0].score, 4);
  assert.strictEqual(g().rounds.length, 1);
}

t('Keep playing leaves the open game deep-equal to before', () => {
  begin('other');
  global.customSetScore(1, 3);
  global.openEndGameModal();
  const before = JSON.parse(JSON.stringify(ST.getState()));
  assert.strictEqual(global.TallyLogSheet.keepPlaying(), true);
  const after = JSON.parse(JSON.stringify(ST.getState()));
  assert.deepStrictEqual(after, before);
  assert.strictEqual(g().players[1].score, 3);
  assert.strictEqual(g().rounds.length, 0);
  assert.strictEqual(ST.getState().history.length, before.history.length);
});

t('Log game matches endGame on the same fixture', () => {
  const histBefore = ST.getState().history.length;
  playLogFixture();
  const viaEnd = stripRecord(global.endGame());
  playLogFixture();
  const viaLog = stripRecord(global.TallyLogSheet.logGame());
  assert.deepStrictEqual(viaLog, viaEnd);
  assert.strictEqual(viaLog.type, 'other');
  assert.strictEqual(viaLog.players[0].score, 4);
  assert.strictEqual(viaLog.rounds.length, 1);
  assert.strictEqual(viaLog.rounds[0].deltas[0], 4);
  assert.ok(!Object.prototype.hasOwnProperty.call(viaLog, 'customUndo'));
  assert.strictEqual(ST.getState().history.length, histBefore + 2);
});

t('Qwirkle Went Out opens the log sheet; Keep playing does not roll the turn back', () => {
  begin('qwirkle');
  let opens = 0;
  const orig = global.openEndGameModal;
  global.openEndGameModal = function () { opens++; return orig.apply(this, arguments); };
  global.QwirkleUI.addPoints(6);
  global.QwirkleUI.toggleWentOut();
  const res = global.QwirkleUI.addTurn();
  global.openEndGameModal = orig;
  assert.strictEqual(opens, 1);
  assert.ok(res && res.ok);
  assert.strictEqual(g().qw.isGameOver, true);
  const before = scored();
  const hist = ST.getState().history.length;
  global.TallyLogSheet.keepPlaying();
  assert.deepStrictEqual(scored(), before);
  assert.strictEqual(ST.getState().history.length, hist);
  assert.strictEqual(g().qw.isGameOver, true);
});

t('aeonsend start uses setup picks and refuses a missing table', () => {
  require(path.join(ROOT, 'aeonsend_logic.js'));
  global.selectGame('aeonsend');
  ['Ann', 'Bo'].forEach((n) => {
    document.getElementById('new-player-name').value = n;
    global.addPlayer();
  });
  global.AeonsEndUI = { pending() { return { mages: {}, nemesis: null, difficulty: 'Normal' }; } };
  let msg = '';
  const prev = global.alert;
  global.alert = (m) => { msg = String(m); };
  assert.strictEqual(global.startGame(), null);
  global.alert = prev;
  assert.match(msg, /mage|nemesis/i);
  const ids = ['core-brama', 'core-jian', 'core-kadir', 'core-lash'];
  const mages = {};
  (ST.getState().players || []).forEach((name, i) => { mages[name] = ids[i % ids.length]; });
  global.AeonsEndUI = { pending() { return { mages: mages, nemesis: 'rageborne', difficulty: 'Normal' }; } };
  global.alert = (m) => { msg = String(m); };
  const game = global.startGame();
  global.alert = prev;
  if (!game) throw new Error('start failed: ' + msg);
  assert.ok(game);
  assert.strictEqual(game.aeonsend.mages[0].name, 'Brama');
  assert.strictEqual(game.aeonsend.mages.length, game.players.length);
  assert.ok(!game.aeonsend.mages.some((m) => m.name === 'Adelheim'));
  assert.strictEqual(game.aeonsend.nemesis.name, 'Rageborne');
  assert.strictEqual(game.phase, 'turn');
});

t('tickettoride: one claimed route undoes to the opening ledger', () => {
  roundTrip('tickettoride', () => {
    const game = g();
    const r = global.TallyItTicketToRide.claimRoute(game.ttr, 0, 3);
    assert.ok(r && r.ok, r && r.error);
    global.TicketToRideEngineSync(r.state);
  });
});

t('terraformingmars: one greenery step undoes to the opening ledger', () => {
  roundTrip('terraformingmars', () => {
    const game = g();
    const r = global.TerraformingMarsLogic.setGreeneries(game.tm, 0, 3);
    assert.ok(r && r.ok, r && r.error);
    global.TerraformingMarsEngineSync(r.state);
  });
});

t('euchre: one made hand undoes to the opening table', () => {
  roundTrip('euchre', () => {
    const game = g();
    const r = global.EuchreLogic.scoreHand(game.eu, 0, 1);
    assert.ok(r && r.ok, r && r.error);
    global.EuchreEngineSync(r.state);
  });
});

t('wingspan: one Birds step undoes to the opening board', () => {
  roundTrip('wingspan', () => {
    const game = g();
    const r = global.WingspanLogic.adjustScore(game.ws, 0, 'birds', 1);
    assert.ok(r && r.ok, r && r.error);
    global.WingspanEngineSync(r.state);
  });
});

t('harmonies: one Trees step undoes to the opening board', () => {
  roundTrip('harmonies', () => {
    const game = g();
    const r = global.HarmoniesLogic.adjustScore(game.hm, 0, 'trees', 1);
    assert.ok(r && r.ok, r && r.error);
    global.HarmoniesEngineSync(r.state);
  });
});

t('cascadia: one Bear step undoes to the opening board', () => {
  roundTrip('cascadia', () => {
    const game = g();
    const r = global.CascadiaLogic.adjustScore(game.ca, 0, 'bear', 1);
    assert.ok(r && r.ok, r && r.error);
    global.CascadiaEngineSync(r.state);
  });
});

t('azul: one Tile Points step undoes to the opening board', () => {
  roundTrip('azul', () => {
    const game = g();
    const r = global.AzulLogic.adjustTilePoints(game.az, 0, 0, 1);
    assert.ok(r && r.ok, r && r.error);
    global.AzulEngineSync(r.state);
  });
});

t('yahtzee: one Aces score undoes to the opening card', () => {
  roundTrip('yahtzee', () => {
    const game = g();
    const r = global.YahtzeeLogic.setScore(game.yz, 0, 'aces', 3);
    assert.ok(r && r.ok, r && r.error);
    global.YahtzeeEngineSync(r.state);
  });
});

t("liarsdice: one -1 Die undoes to the opening table", () => {
  roundTrip('liarsdice', () => {
    const game = g();
    const r = global.LiarsDiceLogic.loseDie(game.ld, 0);
    assert.ok(r && r.ok, r && r.error);
    global.LiarsDiceEngineSync(r.state);
  });
});

t('betweentwocities: one Shops +1 undoes to the opening cities', () => {
  roundTrip('betweentwocities', () => {
    const game = g();
    const r = global.BetweenTwoCitiesLogic.adjustScore(game.b2c, 0, 'shops', 1);
    assert.ok(r && r.ok, r && r.error);
    global.BetweenTwoCitiesEngineSync(r.state);
  });
});

t('betweentwocastles: one Food score undoes to the opening castle', () => {
  roundTrip('betweentwocastles', () => {
    const game = g();
    const r = global.BetweenTwoCastlesLogic.setScore(game.btc, 0, 'food', 4);
    assert.ok(r && r.ok, r && r.error);
    global.BetweenTwoCastlesEngineSync(r.state);
  });
});

t('wyrmspan: one Dragon Guild point undoes to the opening pad', () => {
  roundTrip('wyrmspan', () => {
    const game = g();
    const r = global.WyrmspanLogic.adjustScore(game.wy, 0, 'guild', 1);
    assert.ok(r && r.ok, r && r.error);
    global.WyrmspanEngineSync(r.state);
  });
});

t('viticulture: one +5 VP undoes to the opening vineyard', () => {
  roundTrip('viticulture', () => {
    const game = g();
    const r = global.ViticultureLogic.bumpScore(game.vt, 0, 5);
    assert.ok(r && r.ok, r && r.error);
    global.ViticultureEngineSync(r.state);
  });
});

t('libertalia: one Voyage 1 score undoes to the opening ledger', () => {
  roundTrip('libertalia', () => {
    const game = g();
    const r = global.LibertaliaLogic.setScore(game.lb, 0, 0, 4);
    assert.ok(r && r.ok, r && r.error);
    global.LibertaliaEngineSync(r.state);
  });
});

t('registered keys are the tracker type ids', () => {
  const keys = ST.GAMES.map((game) => game.id);
  assert.deepStrictEqual(keys, ['flip7', '7wonders', 'carcassonne', 'catan', 'ohhell', 'hearts', 'nertz', 'rummikub', 'qwirkle', 'spoons', 'aeonsend', 'backgammon', 'tickettoride', 'terraformingmars', 'euchre', 'wingspan', 'harmonies', 'cascadia', 'azul', 'yahtzee', 'liarsdice', 'betweentwocastles', 'betweentwocities', 'wyrmspan', 'viticulture', 'libertalia', 'other']);
  keys.forEach((k) => {
    begin(k);
    assert.strictEqual(g().type, k);
    assert.strictEqual(D.canUndo(k), false);
  });
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

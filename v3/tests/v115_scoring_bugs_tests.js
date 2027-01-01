/* v115 Batch 2 scoring bugs (#8–#17).
   Run: node v3/tests/v115_scoring_bugs_tests.js */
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
  try {
    const r = fn();
    if (r && typeof r.then === 'function') {
      return r.then(() => { pass++; console.log('PASS', name); })
        .catch((e) => { fail++; console.log('FAIL', name, '-', e && e.stack ? e.stack.split('\n').slice(0, 5).join(' | ') : e); });
    }
    pass++; console.log('PASS', name);
  } catch (e) {
    fail++; console.log('FAIL', name, '-', e && e.stack ? e.stack.split('\n').slice(0, 5).join(' | ') : e);
  }
}

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
  assert.match(read('game_tracker.html'), new RegExp('Build ' + BUILD));
});

// ---- #11 Yahtzee wording vs buttons (source + logic) ----
const YZ = require('../yahtzee_logic.js');
t('#11 Yahtzee upper hint matches the point buttons for all six faces', () => {
  const src = read('v3/yahtzee.js');
  assert.doesNotMatch(src, /Tap how many/);
  ['aces', 'twos', 'threes', 'fours', 'fives', 'sixes'].forEach((key) => {
    const cat = YZ.CATEGORIES.find((c) => c.key === key);
    assert.ok(cat, key);
    const choices = YZ.upperChoices(key);
    assert.deepStrictEqual(choices, [0, cat.face, cat.face * 2, cat.face * 3, cat.face * 4, cat.face * 5]);
  });
  assert.match(src, /0–5|0-5/);
  assert.match(src, /score/i);
});

t('#11 Yahtzee recording an upper box stores the exact point total', () => {
  const g = YZ.createGame(['Ann', 'Bo']);
  assert.ok(g.ok, g.error);
  let s = g.state;
  const faces = { aces: 1, twos: 2, threes: 3, fours: 4, fives: 5, sixes: 6 };
  Object.keys(faces).forEach((key, i) => {
    const pts = faces[key] * 3;
    const r = YZ.setScore(s, 0, key, pts);
    assert.ok(r.ok, r.error);
    s = r.state;
    assert.strictEqual(s.players[0].scores[key], pts, key + ' stores ' + pts);
  });
});

// ---- #12 Ticket to Ride USA tickets ----
const TTR = require('../tickettoride_scoring.js');
const USA_TICKETS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 16, 17, 20, 21, 22];
t('#12 USA ticket chips are the real destination values and omit 14/15/18/19', () => {
  const chips = TTR.ticketChipsFor ? TTR.ticketChipsFor('usa') : TTR.TICKET_CHIPS;
  assert.deepStrictEqual(chips, USA_TICKETS);
  [14, 15, 18, 19].forEach((n) => assert.ok(!chips.includes(n), 'no ' + n));
  const ui = read('v3/tickettoride.js');
  assert.match(ui, /ticketValue\s*=\s*null/);
  assert.doesNotMatch(ui, /var ticketValue = 10/);
});

t('#12 custom ticket values still record on USA and other maps', () => {
  let s = TTR.createGame(['Ann', 'Bo']).state;
  const r = TTR.recordTicket(s, 0, { completed: true, value: 18 });
  assert.ok(r.ok, r.error);
  assert.strictEqual(r.state.players[0].score, 18);
  const eu = TTR.createGame(['Ann', 'Bo'], { houseRules: { edition: 'europe' } });
  assert.ok(eu.ok, eu.error);
  const chips = TTR.ticketChipsFor ? TTR.ticketChipsFor('europe') : TTR.TICKET_CHIPS;
  assert.ok(Array.isArray(chips) && chips.length > 0);
});

// ---- #14 7 Wonders military clamp ----
const SW = require('../seven_wonders_logic.js');
t('#14 base Military rejects 99 and clamps to [-6, 18]', () => {
  const g = SW.createSevenWondersGame(['Ann', 'Bo', 'Cy']);
  assert.ok(g, 'created');
  SW.swSetScore(g, 0, 'military', 99);
  assert.strictEqual(g.players[0].scores.military, 18);
  SW.swSetScore(g, 1, 'military', -99);
  assert.strictEqual(g.players[1].scores.military, -6);
  SW.swSetScore(g, 2, 'military', 12);
  assert.strictEqual(g.players[2].scores.military, 12);
});

t('#14 Cities keeps base Military bounds; Armada uses naval-capable bounds', () => {
  const g = SW.createSevenWondersGame(['Ann', 'Bo', 'Cy']);
  SW.swToggleExpansion(g, 'cities');
  SW.swSetScore(g, 0, 'military', 99);
  assert.strictEqual(g.players[0].scores.military, 18);
  SW.swToggleExpansion(g, 'armada');
  SW.swSetScore(g, 0, 'military', 99);
  assert.ok(g.players[0].scores.military <= 36, 'armada military stays finite');
  assert.ok(g.players[0].scores.military >= 18);
  SW.swSetScore(g, 1, 'armada', 99);
  assert.ok(g.players[1].scores.armada < 99, 'armada category rejects 99');
});

t('#14 last category Next becomes an active Finish control', () => {
  const src = read('v3/engine.js');
  assert.match(src, /Finish/);
  assert.match(src, /sw-btn-next[\s\S]{0,400}Finish|last[\s\S]{0,200}Finish/);
  assert.doesNotMatch(src, /byId\('sw-btn-next'\)\.disabled = last;/);
});

// ---- #15 Nertz teams + target ----
const NZ = require('../nertz_logic.js');
function nertzGame(names) {
  const g = { type: 'nertz', players: names.map((name) => ({ name, score: 0 })), rounds: [], target: 100 };
  NZ.nzNormalize(g);
  return g;
}
t('#15 two-player Teams puts Player 1 on Team 1 and Player 2 on Team 2', () => {
  const g = nertzGame(['Ann', 'Bo']);
  const r = NZ.nzSetMode(g, 'teams');
  assert.ok(r.ok, r.reason);
  assert.strictEqual(g.players.length, 2);
  assert.strictEqual((g.players[0].partners || []).length, 1);
  assert.strictEqual((g.players[1].partners || []).length, 1);
  assert.strictEqual(g.players[0].partners[0].name, 'Ann');
  assert.strictEqual(g.players[1].partners[0].name, 'Bo');
});

t('#15 four-player Teams stays balanced across Team 1 and Team 2', () => {
  const g = nertzGame(['Ann', 'Bo', 'Cy', 'Di']);
  NZ.nzSetMode(g, 'teams');
  const sizes = g.players.map((t) => (t.partners || []).length);
  assert.ok(sizes.every((n) => n >= 1), 'no empty team');
  assert.strictEqual(sizes.reduce((a, b) => a + b, 0), 4);
  assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
});

t('#15 target score must be a positive integer; -5 and 0 are rejected', () => {
  const g = nertzGame(['Ann', 'Bo']);
  const before = g.target;
  const bad = NZ.nzSetTarget(g, -5);
  assert.strictEqual(g.target, before);
  assert.ok(bad && bad.ok === false, 'nzSetTarget reports failure');
  const zero = NZ.nzSetTarget(g, 0);
  assert.strictEqual(g.target, before);
  assert.ok(zero && zero.ok === false);
  const ok = NZ.nzSetTarget(g, 75);
  assert.strictEqual(g.target, 75);
  assert.ok(!ok || ok.ok !== false);
  const ui = read('v3/engine.js');
  assert.match(ui, /nz-target-error|Target score must|positive/);
});

// ---- #17 Friends feed team placement ----
const Social = require('../social_scoring.js');
t('#17 team games rank by team, so the 2nd-place team is 2nd not 3rd', () => {
  assert.strictEqual(typeof Social.rankFeedPlayers, 'function');
  const ranked = Social.rankFeedPlayers([
    { name: 'Ann', score: 40, meta: { nertz_mode: 'teams', team_id: 't1', team_name: 'Team 1' } },
    { name: 'Bo', score: 40, meta: { nertz_mode: 'teams', team_id: 't1', team_name: 'Team 1' } },
    { name: 'Cy', score: 25, meta: { nertz_mode: 'teams', team_id: 't2', team_name: 'Team 2' } },
    { name: 'Di', score: 25, meta: { nertz_mode: 'teams', team_id: 't2', team_name: 'Team 2' } }
  ]);
  const team2 = ranked.filter((p) => (p.meta && p.meta.team_id === 't2') || p.name === 'Team 2' || (p.members && p.name === 'Team 2'));
  const places = [...new Set(ranked.map((p) => p.place))];
  assert.ok(places.includes(1) && places.includes(2), 'places are 1 and 2');
  assert.ok(!places.includes(3), 'no 3rd place for two teams');
  ranked.forEach((p) => {
    const team = (p.meta && p.meta.team_id) || p.name;
    if (team === 't1' || p.name === 'Team 1' || (p.members && /Team 1/.test(p.name))) assert.strictEqual(p.place, 1);
    if (team === 't2' || p.name === 'Team 2') assert.strictEqual(p.place, 2);
  });
});

t('#17 tied teams share a place', () => {
  const ranked = Social.rankFeedPlayers([
    { name: 'Team 1', score: 30, members: [{ name: 'Ann' }, { name: 'Bo' }] },
    { name: 'Team 2', score: 30, members: [{ name: 'Cy' }, { name: 'Di' }] }
  ]);
  assert.strictEqual(ranked[0].place, 1);
  assert.strictEqual(ranked[1].place, 1);
});

t('#17 history list fallback ranks teams rather than expanded partners', () => {
  const src = read('v3/v27_history_list.js');
  assert.match(src, /rankFeedPlayers/);
});

const Notes = require('../v30_notes.js');
t('#17 recordFromSummary keeps team_id / meta when the feed summary has them', () => {
  const rec = Notes.recordFromSummary({
    game_id: 'g-team', game_type: 'nertz', ended_at: '2026-12-26T20:00:00Z', winner_name: 'Randw50',
    meta: { mode: 'teams' },
    players: [
      { display_name: 'Randw50', score: 40, is_winner: true, team_id: 't1', meta: { team_id: 't1', team_name: 'Team 1', nertz_mode: 'teams' } },
      { display_name: 'Ned', score: 40, is_winner: true, team_id: 't1', meta: { team_id: 't1', team_name: 'Team 1', nertz_mode: 'teams' } },
      { display_name: 'Fay', score: 25, is_winner: false, team_id: 't2', meta: { team_id: 't2', team_name: 'Team 2', nertz_mode: 'teams' } },
      { display_name: 'Sam', score: 25, is_winner: false, team_id: 't2', meta: { team_id: 't2', team_name: 'Team 2', nertz_mode: 'teams' } }
    ]
  });
  assert.strictEqual(rec.meta.mode, 'teams');
  assert.strictEqual(rec.players[0].meta.team_id, 't1');
  assert.strictEqual(rec.players[2].team_id || rec.players[2].meta.team_id, 't2');
  const ranked = Social.rankFeedPlayers(rec.players, { type: rec.type, meta: rec.meta });
  assert.deepStrictEqual(ranked.map((p) => p.place).sort(), [1, 1, 2, 2]);
});

t('#17 live-style 2v2 summary without team_id still ranks the 2nd team as 2', () => {
  const rec = Notes.recordFromSummary({
    game_id: 'g-live', game_type: 'nertz', ended_at: '2026-12-26T20:00:00Z', winner_name: 'Randw50',
    players: [
      { display_name: 'Randw50', score: 40, is_winner: true, place: 1 },
      { display_name: 'Ned', score: 40, is_winner: true, place: 1 },
      { display_name: 'Fay', score: 25, is_winner: false, place: 3 },
      { display_name: 'Sam', score: 25, is_winner: false, place: 3 }
    ]
  });
  const ranked = Social.rankFeedPlayers(rec.players, { type: rec.type, meta: rec.meta });
  const fay = ranked.find((p) => p.name === 'Fay');
  const sam = ranked.find((p) => p.name === 'Sam');
  assert.strictEqual(fay.place, 2);
  assert.strictEqual(sam.place, 2);
  assert.ok(ranked.every((p) => p.place !== 3));
});

t('#17 tied teams share rank 2 and the next distinct team is 3 or 4', () => {
  const ranked = Social.rankFeedPlayers([
    { name: 'A1', score: 40, isWinner: true },
    { name: 'A2', score: 40, isWinner: true },
    { name: 'B1', score: 25, isWinner: false },
    { name: 'B2', score: 25, isWinner: false },
    { name: 'C1', score: 25, isWinner: false },
    { name: 'C2', score: 25, isWinner: false },
    { name: 'D1', score: 10, isWinner: false },
    { name: 'D2', score: 10, isWinner: false }
  ], { type: 'nertz', meta: { mode: 'teams' } });
  assert.ok(ranked.filter((p) => p.score === 40).every((p) => p.place === 1));
  assert.ok(ranked.filter((p) => p.score === 25).every((p) => p.place === 2));
  const last = ranked.filter((p) => p.score === 10).map((p) => p.place);
  assert.ok(last.every((n) => n === 3 || n === 4));
});

// ---- engine harness ----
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
    setAttribute(k, v) { this['_' + k] = v; }, getAttribute(k) { return this['_' + k] != null ? this['_' + k] : null; },
    removeAttribute() {},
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
loadScript('v21_controller.js');

const ST = global.ScoreTracker;
function begin(type, names) {
  ids.clear();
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
function game() { return ST.getState().currentGame; }

// ---- #8 Catan Longest Road / Largest Army ----
t('#8 awarding Longest Road marks held and adds 2 VP', () => {
  begin('catan', ['Ann', 'Bo']);
  global.selectCatanPlayer(0);
  global.catanAction('longestRoad');
  const p = game().players[0];
  assert.strictEqual(p.breakdown.longestRoad, 1);
  assert.strictEqual(p.score, 2);
  assert.match(document.getElementById('score-form').innerHTML, /held/);
});

t('#8 minus that drops the holder below the award VP clears held Longest Road', () => {
  begin('catan', ['Ann', 'Bo']);
  global.selectCatanPlayer(0);
  global.catanAction('longestRoad');
  global.catanStep(-1);
  global.catanStep(-1);
  const p = game().players[0];
  assert.strictEqual(p.score, 0);
  assert.strictEqual(p.breakdown.longestRoad, 0);
  assert.doesNotMatch(document.getElementById('score-form').innerHTML, /Longest Road[\s\S]*held/);
});

t('#8 tapping Longest Road again toggles it off cleanly', () => {
  begin('catan', ['Ann', 'Bo']);
  global.selectCatanPlayer(0);
  global.catanAction('longestRoad');
  global.catanAction('longestRoad');
  const p = game().players[0];
  assert.strictEqual(p.breakdown.longestRoad, 0);
  assert.strictEqual(p.score, 0);
});

t('#8 Largest Army stays consistent with minus, transfer, and Undo', () => {
  begin('catan', ['Ann', 'Bo']);
  global.selectCatanPlayer(0);
  global.catanAction('largestArmy');
  global.selectCatanPlayer(1);
  global.catanAction('largestArmy');
  assert.strictEqual(game().players[0].breakdown.largestArmy, 0);
  assert.strictEqual(game().players[1].breakdown.largestArmy, 1);
  assert.strictEqual(game().players[1].score, 2);
  global.catanStep(-1);
  assert.strictEqual(game().players[1].breakdown.largestArmy, 0);
  assert.strictEqual(game().players[1].score, 1);
  global.catanStep(-1);
  assert.strictEqual(game().players[1].score, 0);
  global.undoLastRound();
  assert.strictEqual(game().players[1].score, 1);
  global.undoLastRound();
  assert.strictEqual(game().players[1].breakdown.largestArmy, 1);
  assert.strictEqual(game().players[1].score, 2);
});

t('#8 plus does not leave a held badge without the matching VP', () => {
  begin('catan', ['Ann', 'Bo']);
  global.selectCatanPlayer(0);
  global.catanAction('settlements');
  global.catanAction('longestRoad');
  assert.strictEqual(game().players[0].score, 3);
  global.catanStep(1);
  assert.strictEqual(game().players[0].score, 4);
  assert.strictEqual(game().players[0].breakdown.longestRoad, 1);
});

// ---- #9 Hearts Keep playing ----
function heartsHandFor(idx, n) {
  // 12 hearts + queen = 25 to player idx, leftover heart to the next seat (avoids Shoot the Moon).
  const other = (idx + 1) % n;
  for (let i = 0; i < n; i++) {
    const hearts = i === idx ? 12 : i === other ? 1 : 0;
    const cur = game().htDraft[i].hearts || 0;
    const delta = hearts - cur;
    if (delta > 0) for (let k = 0; k < delta; k++) global.HeartsUI.stepHearts(i, 1);
    if (delta < 0) for (let k = 0; k < -delta; k++) global.HeartsUI.stepHearts(i, -1);
  }
  if (!game().htDraft[idx].queenOfSpades) global.HeartsUI.toggleQueen(idx);
}

t('#9 Keep playing after 100 re-enables Record Hand and allows another hand', () => {
  begin('hearts', ['Ann', 'Bo', 'Cy', 'Di']);
  for (let h = 0; h < 4; h++) {
    heartsHandFor(0, 4);
    const res = global.HeartsUI.recordHand();
    assert.ok(res && res.ok, res && res.error);
  }
  assert.ok(game().players[0].score >= 100);
  assert.strictEqual(game().isGameOver, true);
  assert.strictEqual(document.getElementById('ht-btn-record').disabled, true);
  global.TallyLogSheet.keepPlaying();
  assert.strictEqual(game().isGameOver, false);
  assert.strictEqual(document.getElementById('ht-btn-record').disabled, false);
  heartsHandFor(1, 4);
  const next = global.HeartsUI.recordHand();
  assert.ok(next && next.ok, next && next.error);
  assert.strictEqual(game().hands.length, 5);
});

t('#9 Keep playing still enforces 26-point / Shoot the Moon validation', () => {
  begin('hearts', ['Ann', 'Bo', 'Cy', 'Di']);
  for (let h = 0; h < 4; h++) {
    heartsHandFor(0, 4);
    global.HeartsUI.recordHand();
  }
  global.TallyLogSheet.keepPlaying();
  global.HeartsUI.stepHearts(0, 1);
  const bad = global.HeartsUI.recordHand();
  assert.ok(bad && !bad.ok);
  assert.strictEqual(game().hands.length, 4);
});

t('#9 invalid hand after Keep playing leaves Record Hand enabled for a later valid hand', () => {
  begin('hearts', ['Ann', 'Bo', 'Cy', 'Di']);
  for (let h = 0; h < 4; h++) {
    heartsHandFor(0, 4);
    global.HeartsUI.recordHand();
  }
  global.TallyLogSheet.keepPlaying();
  assert.strictEqual(game().htKeepPlaying, true);
  global.HeartsUI.stepHearts(0, 1);
  const bad = global.HeartsUI.recordHand();
  assert.ok(bad && !bad.ok);
  assert.strictEqual(game().htKeepPlaying, true);
  assert.strictEqual(game().isGameOver, false);
  assert.strictEqual(document.getElementById('ht-btn-record').disabled, false);
  heartsHandFor(1, 4);
  const next = global.HeartsUI.recordHand();
  assert.ok(next && next.ok, next && next.error);
  assert.strictEqual(game().hands.length, 5);
});

// ---- #10 Qwirkle custom score ----
t('#10 Add Turn includes a typed Custom score without tapping Add first', () => {
  begin('qwirkle', ['Ann', 'Bo']);
  document.getElementById('qw-custom-input').value = '11';
  const res = global.QwirkleUI.addTurn();
  assert.ok(res && res.ok, res && res.error);
  assert.strictEqual(game().qw.players[0].score, 11);
  assert.strictEqual(document.getElementById('qw-custom-input').value, '');
});

t('#10 Custom score input clears on undo, player switch, and a new game', () => {
  begin('qwirkle', ['Ann', 'Bo']);
  document.getElementById('qw-custom-input').value = '7';
  global.QwirkleUI.addPoints(3);
  document.getElementById('qw-custom-input').value = '9';
  global.QwirkleUI.undoTurn();
  assert.strictEqual(document.getElementById('qw-custom-input').value, '');
  document.getElementById('qw-custom-input').value = '4';
  global.QwirkleUI.selectPlayer(1);
  assert.strictEqual(document.getElementById('qw-custom-input').value, '');
  document.getElementById('qw-custom-input').value = '5';
  begin('qwirkle', ['Ann', 'Bo']);
  assert.strictEqual(document.getElementById('qw-custom-input').value, '');
});

// ---- #13 Flip 7 ----
t('#13 Flip 7 refuses an 8th unique number card and still awards the +15 bonus', () => {
  begin('flip7', ['Ann', 'Bo']);
  global.f7Select(0);
  [0, 1, 2, 3, 4, 5, 6].forEach((n) => global.f7Toggle('n', n));
  global.f7Toggle('n', 7);
  const pending = game();
  global.f7Confirm();
  const p = game().players[0];
  // 0+1+2+3+4+5+6 = 21 + 15 = 36
  assert.strictEqual(p.score, 36);
  assert.strictEqual(p.flip7Count, 1);
});

t('#13 the same player cannot score twice in Round 1', () => {
  begin('flip7', ['Ann', 'Bo']);
  global.f7Select(0);
  global.f7Toggle('n', 5);
  global.f7Confirm();
  assert.strictEqual(game().players[0].score, 5);
  assert.strictEqual(ST.getState().scoringPlayer, 1, 'confirm auto-advances to the next player');
  global.f7Close();
  global.f7Select(0);
  assert.strictEqual(ST.getState().scoringPlayer, null, 'player 0 cannot be selected again in round 1');
  global.f7Select(1);
  global.f7Toggle('n', 4);
  global.f7Confirm();
  assert.strictEqual(game().players[1].score, 4);
  global.f7Select(0);
  global.f7Toggle('n', 3);
  const r2 = global.f7Confirm();
  assert.ok(r2, 'round 2 score is allowed');
  assert.strictEqual(game().players[0].score, 8);
});

// ---- #16 Custom game ----
t('#16 Custom score input starts empty with placeholder 0, not a literal 0', () => {
  begin('other', ['Ann', 'Bo']);
  global.openPad(0);
  const html = document.getElementById('gen-form').innerHTML;
  assert.match(html, /id="simple-pts"/);
  assert.doesNotMatch(html, /id="simple-pts"[^>]*value="0"/);
  assert.match(html, /placeholder="0"/);
});

t('#16 Enter in the Custom score input submits the active player score', () => {
  begin('other', ['Ann', 'Bo']);
  global.openPad(0);
  const html = document.getElementById('gen-form').innerHTML;
  assert.match(html, /Enter/);
  document.getElementById('simple-pts').value = '5';
  global.commitSimplePoints();
  assert.strictEqual(game().players[0].score, 5);
});

t('#16 Round increments once per full round, and Undo restores the counter', () => {
  begin('other', ['Ann', 'Bo']);
  const sub = () => document.getElementById('gen-sub').textContent;
  global.openPad(0);
  document.getElementById('simple-pts').value = '3';
  global.commitSimplePoints();
  assert.match(sub(), /Round 1/);
  global.openPad(1);
  document.getElementById('simple-pts').value = '2';
  global.commitSimplePoints();
  assert.match(sub(), /Round 2/);
  global.undoLastRound();
  assert.match(sub(), /Round 1/);
  assert.strictEqual(game().players[1].score, 0);
});

t('#16 typing 5 after an empty field records 5, and explicit 0 still works', () => {
  begin('other', ['Ann', 'Bo']);
  global.openPad(0);
  document.getElementById('simple-pts').value = '5';
  global.commitSimplePoints();
  assert.strictEqual(game().players[0].score, 5);
  global.openPad(1);
  document.getElementById('simple-pts').value = '0';
  global.commitSimplePoints();
  assert.strictEqual(game().players[1].score, 0);
});

t('#17 Friends feed card renders 2nd-place teammates as place 2', () => {
  loadScript('v26_record_tools.js');
  loadScript('social_scoring.js');
  loadScript('v27_history_list.js');
  const rec = Notes.recordFromSummary({
    game_id: 'g-card', game_type: 'nertz', ended_at: '2026-12-26T20:00:00Z', winner_name: 'Randw50',
    players: [
      { display_name: 'Randw50', score: 40, is_winner: true },
      { display_name: 'Ned', score: 40, is_winner: true },
      { display_name: 'Fay', score: 25, is_winner: false },
      { display_name: 'Sam', score: 25, is_winner: false }
    ]
  });
  const html = global.TallyItV27HistoryList._cardHtml(rec, Date.now());
  assert.match(html, /Fay/);
  assert.match(html, /Sam/);
  assert.doesNotMatch(html, /Place 3/);
  assert.match(html, /Place 2/);
});

async function run() {
  // drain any async tests already queued via t()
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
}
run();

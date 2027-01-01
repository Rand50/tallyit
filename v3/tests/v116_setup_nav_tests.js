/* v116 Batch 3 Setup & Navigation (#18–#24).
   Run: node v3/tests/v116_setup_nav_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const REPO = path.join(ROOT, '..');
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const BUILD = 'v126-nertz-signtoggle-2027-01-01';
const V116 = require('../v116_setup_nav.js');
const HR = require('../house_rules.js');
const UX = require('../core_ux.js');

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

t('#18 duplicate names match case-insensitively after trim', () => {
  assert.strictEqual(V116.findDuplicateName(['Rand', 'Audrey'], '  rand '), 'Rand');
  assert.strictEqual(V116.findDuplicateName(['Rand'], 'Ned'), '');
  const eng = read('v3/engine.js');
  assert.match(eng, /Already added/);
  assert.match(eng, /setDupNameHint/);
  assert.match(read('v3/shell.html'), /id="setup-dup-name-hint"/);
  assert.match(eng, /setDupNameHint\(false\)/);
});

t('#19 player-count copy is not duplicated in the Setup card alert', () => {
  const eng = read('v3/engine.js');
  assert.match(eng, /Player-count copy lives only in the sticky Start bar/);
  assert.match(eng, /el\.hidden = true/);
  assert.doesNotMatch(eng, /const msg = v21Step === 'setup' \? v21SetupAlertText\(\) : ''/);
});

t('#19 every catalog game has a true min/max and Setup blocks Start until it is met', () => {
  const ids = ['flip7', '7wonders', 'carcassonne', 'catan', 'ohhell', 'hearts', 'nertz', 'rummikub', 'qwirkle', 'spoons', 'aeonsend', 'backgammon', 'tickettoride', 'terraformingmars', 'euchre', 'wingspan', 'harmonies', 'cascadia', 'azul', 'yahtzee', 'liarsdice', 'betweentwocastles', 'betweentwocities', 'wyrmspan', 'viticulture', 'libertalia', 'skyjo', 'other'];
  assert.strictEqual(ids.length, 28);
  ids.forEach((id) => {
    const lim = V116.playerLimits({ id: id });
    assert.ok(lim.min >= 1, id + ' min');
  });
  assert.deepStrictEqual(V116.playerLimits({ id: 'euchre' }), { id: 'euchre', min: 4, max: 4, exact: 4 });
  assert.strictEqual(V116.playerLimits({ id: '7wonders' }).min, 3);
  assert.strictEqual(V116.playerLimits({ id: 'tickettoride' }).min, 2);
  assert.strictEqual(V116.playerLimits({ id: 'tickettoride' }).max, 5);
  const euchreShort = V116.setupReadiness({ id: 'euchre', name: 'Euchre' }, 2);
  assert.strictEqual(euchreShort.ready, false);
  assert.strictEqual(euchreShort.startEnabled, false);
  assert.strictEqual(euchreShort.label, 'Add 2 more players (needs 4)');
  const ttrShort = V116.setupReadiness({ id: 'tickettoride', name: 'Ticket to Ride' }, 1);
  assert.strictEqual(ttrShort.label, 'Add 1 more player (needs 2)');
  const ready = V116.setupReadiness({ id: 'tickettoride', name: 'Ticket to Ride' }, 2);
  assert.strictEqual(ready.ready, true);
  assert.strictEqual(ready.label, 'Ready to play');
  const eng = read('v3/engine.js');
  assert.match(eng, /setupGate/);
  assert.match(eng, /startBtn\.disabled = !gate\.startEnabled/);
  assert.match(read('v3/v21_flow_markup.html'), /id="v21-cta-label"/);
});

t('#20 Setup and History skip DOM replacement when the fingerprint is unchanged', () => {
  const eng = read('v3/engine.js');
  assert.match(eng, /setupDomSig/);
  assert.match(eng, /historyDomSig/);
  assert.match(eng, /if \(sig === setupDomSig && chipsEl\.innerHTML\)/);
  assert.match(eng, /if \(sig === historyDomSig && el && el\.innerHTML\) return/);
  const hist = read('v3/v27_history_list.js');
  assert.match(hist, /lastRenderSig/);
  assert.match(hist, /if \(sig === lastRenderSig && list\.innerHTML\) return true/);
});

t('#21 SPA history sends Back from a game or Setup to Play', () => {
  const eng = read('v3/engine.js');
  assert.match(eng, /history\.pushState/);
  assert.match(eng, /popstate/);
  assert.match(eng, /ttNav: 'game'/);
  assert.match(eng, /ttNav: 'setup'/);
  assert.match(eng, /ttNav: 'play'/);
  assert.deepStrictEqual(V116.navStateFor('active', 'choose', 'g1'), { ttNav: 'game', id: 'g1' });
  assert.deepStrictEqual(V116.navStateFor('new', 'setup', ''), { ttNav: 'setup' });
  assert.deepStrictEqual(V116.navStateFor('new', 'choose', ''), { ttNav: 'play' });
  assert.strictEqual(V116.navReplaceOnEnter({ ttNav: 'setup' }, { ttNav: 'game', id: 'g1' }), true);
  assert.strictEqual(V116.navReplaceOnEnter({ ttNav: 'play' }, { ttNav: 'setup' }), false);
  let stack = [{ ttNav: 'play' }];
  stack = V116.applyNavTransition(stack, { ttNav: 'setup' }, false);
  stack = V116.applyNavTransition(stack, { ttNav: 'game', id: 'g1' }, V116.navReplaceOnEnter(stack[stack.length - 1], { ttNav: 'game', id: 'g1' }));
  assert.deepStrictEqual(stack.map((s) => s.ttNav), ['play', 'game']);
  const afterBack = stack[stack.length - 2];
  assert.strictEqual(afterBack.ttNav, 'play');
  assert.match(eng, /navReplaceOnEnter/);
  assert.match(eng, /syncNavHistory\(replace\)/);
});

t('#22 in-progress rows show names and scores, and resume actions share the list axis', () => {
  assert.strictEqual(V116.scoreLine([{ name: 'Randw50', score: 8 }, { name: 'Audrey', score: 6 }]), 'Randw50 8 · Audrey 6');
  assert.strictEqual(V116.scoreLine([
    { name: 'Ivory', score: 40, members: [{ name: 'Randw50' }, { name: 'Ned' }] },
    { name: 'Obsidian', score: 25, members: [{ name: 'Fay' }] }
  ], { teams: true }), 'Randw50, Ned 40 vs Fay 25');
  const eng = read('v3/engine.js');
  assert.match(eng, /sessionScoreLine/);
  assert.match(eng, /v21-active-scores/);
  const resume = read('v3/v21_resume_card.html');
  assert.match(resume, /v21-active-actions/);
  assert.match(resume, /home-resume-scores/);
  const css = read('v3/v116_setup_nav.css');
  assert.match(css, /home-resume-row \.v21-active-actions/);
  assert.match(css, /height: 44px/);
  const row1 = V116.progressScoreLine({ snapshot: { players: [{ name: 'Randw50', score: 3 }, { name: 'Sam', score: 5 }, { name: 'Mia', score: 0 }] } });
  const row2 = V116.progressScoreLine({ snapshot: { players: [{ name: 'Randw50', score: 8 }, { name: 'Audrey', score: 6 }] } });
  assert.strictEqual(row1, 'Randw50 3 · Sam 5 · Mia 0');
  assert.strictEqual(row2, 'Randw50 8 · Audrey 6');
  const play = read('v3/v102_play_editorial.js');
  assert.match(play, /function progressScores/);
  assert.match(play, /progressScoreLine/);
  assert.match(play, /enhanceExtraCards/);
  assert.doesNotMatch(play, /meta\.textContent = \[n \? \(n \+ \(n === 1 \? ' player' : ' players'\)\) : '', when\]/);
  const extraBlock = play.slice(play.indexOf('function enhanceExtraCards'), play.indexOf('function syncProgress'));
  assert.match(extraBlock, /progressScores\(sess\)/);
  assert.match(extraBlock, /v21-active-scores/);
});

t('#21 Back to Play closes the already-in-progress confirm modal', () => {
  const eng = read('v3/engine.js');
  const playBlock = eng.slice(eng.indexOf("st.ttNav === 'play'"), eng.indexOf("st.ttNav === 'setup'"));
  assert.match(playBlock, /closePausedGamePrompt/);
});

t('#23 Play search matches number words, punctuation, and short aliases', () => {
  const games = [
    { id: '7wonders', name: '7 Wonders' },
    { id: 'flip7', name: 'Flip 7' },
    { id: 'liarsdice', name: "Liar's Dice" },
    { id: 'betweentwocities', name: 'Between Two Cities' },
    { id: 'betweentwocastles', name: 'Between Two Castles' },
    { id: 'tickettoride', name: 'Ticket to Ride' },
    { id: 'aeonsend', name: "Aeon's End" },
    { id: 'yahtzee', name: 'Yahtzee' },
    { id: 'rummikub', name: 'Rummikub' },
    { id: 'catan', name: 'Catan' }
  ];
  const ids = (q) => HR.filterGames(games, q).map((g) => g.id).sort();
  assert.deepStrictEqual(ids('seven wonders'), ['7wonders']);
  assert.deepStrictEqual(ids('flip seven'), ['flip7']);
  assert.deepStrictEqual(ids('liars dice'), ['liarsdice']);
  assert.deepStrictEqual(ids('between 2'), ['betweentwocastles', 'betweentwocities']);
  assert.deepStrictEqual(ids('ticket'), ['tickettoride']);
  assert.deepStrictEqual(ids('7w'), ['7wonders']);
  assert.deepStrictEqual(ids('ttr'), ['tickettoride']);
  assert.deepStrictEqual(ids('f7'), ['flip7']);
  assert.deepStrictEqual(ids('yatzy'), ['yahtzee']);
  assert.deepStrictEqual(ids('rummy'), ['rummikub']);
  assert.deepStrictEqual(ids('aeons end'), ['aeonsend']);
  assert.ok(V116.gameMatchesQuery({ id: '7wonders', name: '7 Wonders' }, 'seven wonders'));
});

t('#24 install sheet closes the account menu and uses browser-specific steps', () => {
  assert.strictEqual(V116.detectInstallEnv({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }), 'ios-safari');
  assert.strictEqual(V116.detectInstallEnv({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1' }), 'ios-other');
  assert.strictEqual(V116.detectInstallEnv({ ua: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36' }), 'android-chrome');
  assert.strictEqual(V116.detectInstallEnv({ ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36', canPrompt: true }), 'desktop-chromium-prompt');
  assert.strictEqual(V116.detectInstallEnv({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15' }), 'desktop-safari');
  assert.strictEqual(V116.detectInstallEnv({ ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0' }), 'firefox');
  assert.strictEqual(V116.detectInstallEnv({ standalone: true, ua: 'Mozilla/5.0' }), 'standalone');
  const safari = V116.installTipCopy({ env: 'ios-safari' });
  assert.ok(safari.steps.some((s) => /Safari/.test(s)));
  const chrome = V116.installTipCopy({ env: 'android-chrome' });
  assert.ok(chrome.steps.some((s) => /Chrome/.test(s)));
  assert.ok(!chrome.steps.some((s) => /Safari/.test(s)));
  const installed = V116.installTipCopy({ env: 'standalone' });
  assert.ok(installed.installedNote);
  assert.strictEqual(installed.steps.length, 0);
  const shell = read('v3/shell.html');
  assert.match(shell, /id="btn-menu-install"/);
  assert.match(shell, /Keep TallyIt on your Home Screen/);
  assert.match(shell, /closeHeaderMenu/);
  const tip = read('v3/install_tip.js');
  assert.match(tip, /function open\(/);
  assert.match(tip, /closeMenus/);
  assert.match(tip, /detectInstallEnv|currentCopy/);
  const iosLegacy = UX.installTipCopy({ ios: true, canPrompt: false });
  assert.strictEqual(iosLegacy.title, 'Keep TallyIt on your Home Screen');
});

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
    hidden: true, style: {}, dataset: {}, className: '', value: '', textContent: '', innerHTML: '',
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

t('#18/#19 engine addPlayer keeps the box and Start stays gated', () => {
  const ids = new Map();
  const documentStub = {
    hidden: false, readyState: 'complete', activeElement: null,
    body: makeEl(), documentElement: makeEl(),
    getElementById(id) { if (!ids.has(id)) { const el = makeEl(); el.id = id; ids.set(id, el); } return ids.get(id); },
    querySelector() { return null; }, querySelectorAll() { return []; },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    createElement() { return makeEl(); }, createElementNS() { return makeEl(); },
    createTextNode(text) { return { textContent: String(text == null ? '' : text) }; }
  };
  documentStub.body.classList = makeClassList();
  documentStub.documentElement.classList = makeClassList();
  documentStub.body.hidden = false;
  documentStub.documentElement.hidden = false;
  global.window = global;
  global.document = documentStub;
  global.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
  try { global.navigator = { vibrate() {}, onLine: true, userAgent: 'Mozilla/5.0' }; } catch (_) {
    Object.defineProperty(global, 'navigator', { value: { vibrate() {}, onLine: true, userAgent: 'Mozilla/5.0' }, configurable: true });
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
  global.history = { state: null, pushState(s) { this.state = s; }, replaceState(s) { this.state = s; }, back() {} };
  global.TallyItV116 = V116;
  vm.runInThisContext(read('v3/engine.js'), { filename: 'engine.js' });
  global.selectGame('euchre');
  const input = document.getElementById('new-player-name');
  input.value = 'Rand';
  global.addPlayer();
  input.value = ' rand ';
  global.addPlayer();
  assert.strictEqual(input.value, ' rand ');
  const hint = document.getElementById('setup-dup-name-hint');
  assert.strictEqual(hint.hidden, false);
  const start = document.getElementById('btn-v21-start-scoring');
  assert.strictEqual(start.disabled, true);
  const label = document.getElementById('v21-cta-label');
  assert.match(String(label.textContent || ''), /needs 4|Add/);
  const alertEl = document.getElementById('v21-setup-alert');
  assert.ok(!alertEl.textContent, 'setup card should not repeat the sticky player-count message');
  assert.notStrictEqual(alertEl.hidden, false);
});

t('#21 Play -> Setup -> Start Game -> Back lands on Play', () => {
  const stack = [];
  const listeners = [];
  const ids = new Map();
  const documentStub = {
    hidden: false, readyState: 'complete', activeElement: null,
    body: makeEl(), documentElement: makeEl(),
    getElementById(id) { if (!ids.has(id)) { const el = makeEl(); el.id = id; ids.set(id, el); } return ids.get(id); },
    querySelector() { return null; }, querySelectorAll() { return []; },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    createElement() { return makeEl(); }, createElementNS() { return makeEl(); },
    createTextNode(text) { return { textContent: String(text == null ? '' : text) }; }
  };
  documentStub.body.classList = makeClassList();
  documentStub.documentElement.classList = makeClassList();
  documentStub.body.hidden = false;
  documentStub.documentElement.hidden = false;
  global.window = global;
  global.document = documentStub;
  global.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
  try { global.navigator = { vibrate() {}, onLine: true, userAgent: 'Mozilla/5.0' }; } catch (_) {
    Object.defineProperty(global, 'navigator', { value: { vibrate() {}, onLine: true, userAgent: 'Mozilla/5.0' }, configurable: true });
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
  global.addEventListener = (type, fn) => { if (type === 'popstate') listeners.push(fn); };
  global.removeEventListener = () => {};
  global.history = {
    state: null,
    pushState(s) { stack.push(s); this.state = s; },
    replaceState(s) { if (!stack.length) stack.push(s); else stack[stack.length - 1] = s; this.state = s; },
    back() {
      if (stack.length > 1) stack.pop();
      this.state = stack[stack.length - 1] || null;
      listeners.forEach((fn) => fn({ state: this.state }));
    }
  };
  global.TallyItV116 = V116;
  vm.runInThisContext(read('v3/engine.js'), { filename: 'engine.js' });
  global.showView('new');
  global.selectGame('catan');
  assert.strictEqual(global.history.state && global.history.state.ttNav, 'setup');
  const input = document.getElementById('new-player-name');
  input.value = 'Ann'; global.addPlayer();
  input.value = 'Bo'; global.addPlayer();
  const game = global.startGame();
  assert.ok(game, 'catan started');
  assert.strictEqual(global.history.state && global.history.state.ttNav, 'game');
  assert.deepStrictEqual(stack.map((s) => s && s.ttNav), ['play', 'game']);
  global.history.back();
  const st = global.ScoreTracker.getState();
  assert.strictEqual(st.currentView, 'new');
  assert.strictEqual(global.ScoreTracker.getSetup().step, 'choose');
  assert.notStrictEqual(global.history.state && global.history.state.ttNav, 'setup');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);

// Sign-in guard: showView refuses app views until TallyAuthGuard.setVerified(true).
// Usage: node v3/tests/auth_guard_tests.js
const assert = require('assert');

let pass = 0, fail = 0;
const pending = [];
function t(name, fn) { pending.push([name, fn]); }

function classList() {
  const s = new Set();
  return {
    add() { for (const c of arguments) if (c) s.add(c); },
    remove() { for (const c of arguments) s.delete(c); },
    toggle(c, on) {
      const has = s.has(c);
      const next = on === undefined ? !has : !!on;
      if (next) s.add(c); else s.delete(c);
      return next;
    },
    contains(c) { return s.has(c); },
    [Symbol.iterator]() { return s[Symbol.iterator](); }
  };
}
function makeEl(id) {
  return {
    id, hidden: false, textContent: '', innerHTML: '', value: '', isConnected: true,
    classList: classList(),
    style: { display: '', setProperty(k, v) { this[k] = v; } },
    dataset: {},
    _a: {},
    setAttribute(k, v) { this._a[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this._a, k) ? this._a[k] : null; },
    removeAttribute(k) { delete this._a[k]; },
    addEventListener() {}, removeEventListener() {}, appendChild() {}, removeChild() {},
    focus() {}, blur() {}, click() {},
    querySelector() { return null; }, querySelectorAll() { return []; }, closest() { return null; },
    getBoundingClientRect() { return { width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 }; }
  };
}

const VIEW_IDS = ['view-new', 'view-active', 'view-history', 'view-social', 'admin-screen'];
function installDom() {
  const els = new Map();
  function el(id) {
    if (!els.has(id)) {
      const node = makeEl(id);
      if (VIEW_IDS.includes(id)) node.classList.add('view');
      els.set(id, node);
    }
    return els.get(id);
  }
  const document = {
    readyState: 'complete',
    hidden: false,
    visibilityState: 'visible',
    title: 'test',
    activeElement: null,
    body: el('body'),
    getElementById(id) {
      if (String(id).startsWith('view-') && !VIEW_IDS.includes(id)) return null;
      return el(id);
    },
    querySelector(sel) {
      if (sel === 'meta[name="theme-color"]') return el('meta-theme');
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '#app-shell .view') return VIEW_IDS.map(el);
      if (sel === '.bottom-nav button') return ['nav-new', 'nav-active', 'nav-social', 'nav-history'].map(el);
      return [];
    },
    documentElement: null,
    addEventListener() {}, removeEventListener() {},
    createElement() { return makeEl('el'); }
  };
  document.documentElement = el('html');
  const store = {};
  global.document = document;
  global.window = global;
  global.localStorage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
    removeItem(k) { delete store[k]; }
  };
  global.sessionStorage = global.localStorage;
  global.location = { hash: '', search: '', pathname: '/game_tracker.html', href: 'http://localhost/game_tracker.html', origin: 'http://localhost' };
  global.navigator = { onLine: true };
  global.addEventListener = function () {};
  global.removeEventListener = function () {};
  global.scrollTo = function () {};
  global.alert = function () {};
  global.confirm = function () { return false; };
  global.history = { replaceState() {}, pushState() {} };
  return { el, document };
}

installDom();
const G = require('../auth_guard.js');

function shell() {
  const login = document.getElementById('login-view');
  const app = document.getElementById('app-shell');
  const active = VIEW_IDS.filter((id) => document.getElementById(id).classList.contains('active'));
  return {
    loginHidden: !!(login.hidden || login.classList.contains('auth-hidden')),
    appHidden: !!(app.hidden || app.classList.contains('auth-hidden') || app.classList.contains('hidden')),
    active
  };
}
function onSignIn() {
  const s = shell();
  assert.strictEqual(s.loginHidden, false, 'sign-in view visible');
  assert.strictEqual(s.appHidden, true, 'app shell hidden');
  assert.deepStrictEqual(s.active, [], 'no app view active: ' + s.active.join(','));
}
function onApp(id) {
  const s = shell();
  assert.strictEqual(s.loginHidden, true, 'sign-in hidden while ' + id);
  assert.strictEqual(s.appHidden, false, 'app shell visible while ' + id);
  assert.ok(s.active.includes(id), id + ' active, got ' + s.active.join(','));
}

t('flag defaults to false', () => {
  assert.strictEqual(G.isVerified(), false);
  assert.strictEqual(global.TallyAuthGuard, G);
});

t('onChange fires the new flag and unsubscribe stops it', () => {
  const seen = [];
  const off = G.onChange((v) => seen.push(v));
  G.setVerified(true);
  G.setVerified(false);
  off();
  G.setVerified(true);
  G.setVerified(false);
  assert.deepStrictEqual(seen, [true, false]);
});

t('sign-in and callback names are allowed while signed out', () => {
  for (const name of ['login-view', 'login', 'signin', 'sign-in', 'auth', 'callback', 'magic-link', 'magiclink', 'oauth', 'recovery', 'password-reset', 'reset', 'reset-password']) {
    const d = G.gate(name);
    assert.strictEqual(d.allow, true, name);
    assert.strictEqual(d.auth, true, name);
    assert.strictEqual(d.view, 'login-view', name);
    assert.strictEqual(G.permit(name), true, name);
  }
});

t('every guarded view is refused while signed out and remembered as pending', () => {
  const cases = [
    ['new', 'new'], ['home', 'new'], ['play', 'new'], ['setup', 'new'],
    ['active', 'active'], ['tracker', 'active'], ['scoring', 'active'],
    ['history', 'history'],
    ['social', 'social'], ['friends', 'social'], ['feed', 'social'],
    ['admin', 'admin']
  ];
  for (const [name, canon] of cases) {
    G.setVerified(false);
    const d = G.gate(name);
    assert.strictEqual(d.allow, false, name);
    assert.strictEqual(d.view, 'login-view', name);
    assert.strictEqual(d.unknown, false, name);
    assert.strictEqual(G.pending(), canon, name);
    assert.strictEqual(G.permit(name), false, name);
  }
});

t('an unknown view is refused and is not stored as pending', () => {
  G.setVerified(false);
  G.takePending();
  for (const name of ['nope', '', null, 'view-new', 'not-a-screen']) {
    const before = G.pending();
    const d = G.gate(name);
    assert.strictEqual(d.allow, false, String(name));
    assert.strictEqual(d.unknown, true, String(name));
    assert.strictEqual(d.view, 'login-view', String(name));
    assert.strictEqual(G.pending(), before, 'pending unchanged for ' + name);
    assert.strictEqual(G.permit(name), false, String(name));
  }
});

t('guarded views are allowed once verified; unknown stays refused', () => {
  G.setVerified(false);
  G.takePending();
  G.setVerified(true);
  for (const name of ['new', 'home', 'active', 'history', 'social', 'friends', 'feed', 'admin']) {
    const d = G.gate(name);
    assert.strictEqual(d.allow, true, name);
    assert.strictEqual(d.auth, false, name);
    assert.strictEqual(G.permit(name), true, name);
  }
  const unk = G.gate('no-such-view');
  assert.strictEqual(unk.allow, false);
  assert.strictEqual(unk.unknown, true);
  assert.strictEqual(unk.stay, true);
  assert.strictEqual(G.permit('no-such-view'), false);
  G.setVerified(false);
});

t('auth urls are not view requests; hash and ?view= deep links are', () => {
  assert.strictEqual(G.viewFromLocation({ search: '', hash: '#access_token=abc&type=recovery' }), null);
  assert.strictEqual(G.viewFromLocation({ search: '?code=oauth', hash: '' }), null);
  assert.strictEqual(G.viewFromLocation({ search: '', hash: '#error=access_denied&error_description=no' }), null);
  assert.strictEqual(G.viewFromLocation({ search: '?type=magiclink', hash: '' }), null);
  assert.strictEqual(G.viewFromLocation({ search: '?type=signup', hash: '' }), null);
  assert.strictEqual(G.viewFromLocation({ search: '?claim=ABC', hash: '' }), null);
  assert.strictEqual(G.viewFromLocation({ search: '?addFriend=xyz', hash: '' }), null);
  assert.strictEqual(G.viewFromLocation({ search: '?view=history&game=catan', hash: '' }), 'history');
  assert.strictEqual(G.viewFromLocation({ search: '?view=friends', hash: '' }), 'social');
  assert.strictEqual(G.viewFromLocation({ search: '', hash: '#active' }), 'active');
  assert.strictEqual(G.viewFromLocation({ search: '', hash: '#social' }), 'social');
  assert.strictEqual(G.viewFromLocation({ search: '', hash: '#home' }), 'new');
  assert.strictEqual(G.viewFromLocation({ search: '', hash: '#admin' }), 'admin');
  assert.strictEqual(G.viewFromLocation({ search: '?view=', hash: '' }), null);
  assert.strictEqual(G.viewFromLocation({ search: '', hash: '#callback' }), null);
  assert.strictEqual(G.viewFromLocation(null), null);
});

t('setVerified(true) on the sign-in screen resumes the pending view; false returns to sign-in', () => {
  const routed = [];
  G.bind((v) => routed.push(v));
  G.setVerified(false);
  G.takePending();
  G.gate('history');
  assert.strictEqual(G.pending(), 'history');
  routed.length = 0;
  G.setVerified(true);
  assert.deepStrictEqual(routed, ['history']);
  assert.strictEqual(G.pending(), null);
  routed.length = 0;
  G.setVerified(false);
  assert.deepStrictEqual(routed, ['login-view']);
  assert.strictEqual(G.isVerified(), false);
});

t('setVerified(true) with nothing pending does not navigate', () => {
  const routed = [];
  G.bind((v) => routed.push(v));
  G.setVerified(false);
  G.takePending();
  G.gate('login-view');
  routed.length = 0;
  G.setVerified(true);
  assert.deepStrictEqual(routed, []);
  G.setVerified(false);
});

// ---- real showView (engine.js) ----
G.setVerified(false);
G.takePending();
G.bind(null);
require('../engine.js');
const showView = global.showView;
function useEngineRouter() { G.bind((v) => showView(v)); }

t('showView refuses every guarded view and routes to #login-view when unverified', () => {
  useEngineRouter();
  G.setVerified(false);
  const names = ['new', 'home', 'play', 'setup', 'active', 'tracker', 'scoring', 'history', 'social', 'friends', 'feed', 'admin'];
  for (const name of names) {
    showView(name);
    onSignIn();
    assert.strictEqual(global.ScoreTracker.getState().currentView, 'login-view', name);
  }
  assert.strictEqual(G.pending(), 'admin');
});

t('showView allows guarded views when verified', () => {
  useEngineRouter();
  G.setVerified(false);
  G.takePending();
  G.setVerified(true);
  const expect = [
    ['new', 'view-new'], ['home', 'view-new'], ['play', 'view-new'], ['setup', 'view-new'],
    ['active', 'view-active'], ['tracker', 'view-active'],
    ['history', 'view-history'],
    ['social', 'view-social'], ['friends', 'view-social'], ['feed', 'view-social'],
    ['admin', 'admin-screen']
  ];
  for (const [name, id] of expect) {
    showView(name);
    onApp(id);
    const cur = global.ScoreTracker.getState().currentView;
    if (id === 'admin-screen') assert.strictEqual(cur, 'admin');
    else if (name === 'home' || name === 'play' || name === 'setup') assert.strictEqual(cur, 'new');
    else if (name === 'friends' || name === 'feed') assert.strictEqual(cur, 'social');
    else if (name === 'tracker') assert.strictEqual(cur, 'active');
    else assert.strictEqual(cur, name);
  }
});

t('showView always allows the sign-in view and callback names', () => {
  useEngineRouter();
  G.setVerified(true);
  showView('new');
  for (const name of ['login-view', 'login', 'sign-in', 'callback', 'magic-link', 'oauth', 'recovery', 'password-reset']) {
    showView(name);
    onSignIn();
  }
  G.setVerified(false);
  showView('callback');
  onSignIn();
  showView('recovery');
  onSignIn();
  assert.strictEqual(G.isVerified(), false);
});

t('pending view resumes through showView after setVerified(true)', () => {
  useEngineRouter();
  G.setVerified(false);
  G.takePending();
  showView('history');
  onSignIn();
  assert.strictEqual(G.pending(), 'history');
  G.setVerified(true);
  onApp('view-history');
  assert.strictEqual(G.pending(), null);
  assert.strictEqual(global.ScoreTracker.getState().currentView, 'history');
});

t('setVerified(false) sends the open app view back to sign-in', () => {
  useEngineRouter();
  G.setVerified(true);
  showView('social');
  onApp('view-social');
  G.setVerified(false);
  onSignIn();
  assert.strictEqual(G.isVerified(), false);
  assert.strictEqual(G.pending(), null, 'sign-out does not resume the previous app view');
  G.setVerified(true);
  assert.strictEqual(global.ScoreTracker.getState().currentView, 'login-view');
  onSignIn();
});

t('showView refuses an unknown view', () => {
  useEngineRouter();
  G.setVerified(false);
  G.takePending();
  showView('not-a-view');
  onSignIn();
  assert.strictEqual(G.pending(), null);
  assert.ok(!document.getElementById('view-new').classList.contains('active'));
  G.setVerified(true);
  showView('history');
  onApp('view-history');
  showView('still-not-a-view');
  onApp('view-history');
  assert.strictEqual(global.ScoreTracker.getState().currentView, 'history');
});

t('boot of a hash or ?view= deep link is refused until verified, then resumed', () => {
  useEngineRouter();
  G.setVerified(false);
  G.takePending();
  showView('login-view');
  assert.strictEqual(G.boot({ search: '', hash: '#social' }), 'social');
  onSignIn();
  assert.strictEqual(G.pending(), 'social');
  assert.strictEqual(G.boot({ search: '?code=abc', hash: '#access_token=zzz&type=magiclink' }), null);
  assert.strictEqual(G.pending(), 'social', 'auth callback does not replace the pending view');
  G.setVerified(true);
  onApp('view-social');
});

t('openAdminScreen is refused while unverified', () => {
  useEngineRouter();
  require('../v20_controller.js');
  G.setVerified(false);
  G.takePending();
  global.openAdminScreen();
  onSignIn();
  assert.strictEqual(G.pending(), 'admin');
  assert.strictEqual(document.getElementById('admin-screen').classList.contains('active'), false);
  G.setVerified(true);
  assert.strictEqual(G.pending(), null);
  assert.strictEqual(G.permit('admin'), true);
  assert.strictEqual(document.getElementById('admin-screen').classList.contains('active'), false, 'verified non-admin still does not open Admin');
});

(async () => {
  for (const [name, fn] of pending) {
    try { await fn(); pass++; console.log('PASS', name); }
    catch (e) { fail++; console.log('FAIL', name, '-', e && e.stack ? e.stack : e); }
  }
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();

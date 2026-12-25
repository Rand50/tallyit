// ?join= auth-gate exception vs the normal signed-in rule.
// Run: node v3/tests/live_table_auth_gate_tests.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

function loadGate(href) {
  const store = {};
  const localStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    key: (i) => Object.keys(store)[i] || null,
    get length() { return Object.keys(store).length; }
  };
  const sandbox = {
    console,
    URL,
    localStorage,
    location: { href: href || 'https://tallyit.fun/game_tracker.html' },
    document: { getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, querySelector() { return { textContent: '', focus() {} }; }, addEventListener() {} }), body: { appendChild() {} } }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'auth_gate.js'), 'utf8'), sandbox);
  return sandbox.TallyItAuthGate;
}

t('normal visit has no live join code', () => {
  const G = loadGate('https://tallyit.fun/game_tracker.html');
  assert.strictEqual(G.hasLiveJoin(), false);
  assert.strictEqual(G.liveJoinCode(), null);
});

t('?join=K7MP2Q is detected and normalized', () => {
  const G = loadGate('https://tallyit.fun/game_tracker.html?join=k7mp2q');
  assert.strictEqual(G.hasLiveJoin(), true);
  assert.strictEqual(G.liveJoinCode(), 'K7MP2Q');
});

t('?claim= and ?addFriend= stay gated', () => {
  const claim = loadGate('https://tallyit.fun/game_tracker.html?claim=abc');
  const friend = loadGate('https://tallyit.fun/game_tracker.html?addFriend=xyz');
  assert.strictEqual(claim.hasLiveJoin(), false);
  assert.strictEqual(friend.hasLiveJoin(), false);
});

t('empty ?join= still counts as the guest exception so the error state can show', () => {
  const G = loadGate('https://tallyit.fun/game_tracker.html?join=');
  assert.strictEqual(G.hasLiveJoin(), true);
});

console.log(fail ? fail + ' FAILED' : 'ALL PASSED', '(' + pass + ' passed)');
process.exit(fail ? 1 : 0);

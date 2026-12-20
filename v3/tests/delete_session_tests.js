/* Run: node v3/tests/delete_session_tests.js
   Regression: starting a game that persistActive()s during setup must not
   leave a second open session, and discard must remove every alias of that game. */
const assert = require('assert');
const Sessions = require('../multi_session.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.stack ? e.stack : e); }
}

function mem() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); }
  };
}

function fresh() {
  const storage = mem();
  Sessions.configure({ storage });
  Sessions.clearAllSessions();
  return storage;
}

function ttrState(id) {
  return {
    id,
    type: 'tickettoride',
    version: 'USA',
    startTime: '2026-12-20T15:00:00.000Z',
    players: [{ name: 'Rand', score: 0 }, { name: 'Alex', score: 0 }],
    rounds: []
  };
}

t('createSession after saveCurrentSession keeps a single open Ticket to Ride session', () => {
  fresh();
  const state = ttrState('tickettoride_start_1');
  Sessions.saveCurrentSession(state);
  assert.strictEqual(Sessions.listActiveSessions().length, 1);
  Sessions.createSession(state);
  const open = Sessions.listActiveSessions();
  assert.strictEqual(open.length, 1, 'duplicate session created: ' + open.map((s) => s.id).join(','));
  assert.strictEqual(state.id, open[0].id);
  assert.strictEqual(Sessions.getFocusedSessionId(), open[0].id);
});

t('createSession after saveCurrentSession keeps a single open Backgammon session', () => {
  fresh();
  const state = {
    id: 'backgammon_start_1',
    type: 'backgammon',
    version: 'Match to 5',
    startTime: '2026-12-20T15:01:00.000Z',
    players: [{ name: 'Rand', score: 0 }, { name: 'Alex', score: 0 }],
    rounds: []
  };
  Sessions.saveCurrentSession(state);
  Sessions.createSession(state);
  assert.strictEqual(Sessions.listActiveSessions().length, 1);
});

t('finishSession removes a session matched by snapshot.sessionId', () => {
  const storage = fresh();
  const env = Sessions.createSession(ttrState('tickettoride_alias_1'));
  const raw = JSON.parse(storage.getItem(Sessions.STORAGE_KEY_SESSIONS));
  raw[0].snapshot.sessionId = 'alias-session-id';
  storage.setItem(Sessions.STORAGE_KEY_SESSIONS, JSON.stringify(raw));
  const result = Sessions.finishSession('alias-session-id', { record: false });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(Sessions.listActiveSessions().length, 0);
  assert.strictEqual(Sessions.getFocusedSessionId(), null);
  assert.ok(env && env.id);
});

t('finishSession of the focused game also drops a leftover clone with the same startTime', () => {
  const storage = fresh();
  const first = ttrState('tickettoride_clone_a');
  Sessions.saveCurrentSession(first);
  const clone = ttrState('tickettoride_clone_b');
  clone.startTime = first.startTime;
  Sessions.createSession(clone);
  assert.ok(Sessions.listActiveSessions().length >= 1);
  // Seed a leftover clone the way the start-order bug did.
  const raw = JSON.parse(storage.getItem(Sessions.STORAGE_KEY_SESSIONS) || '[]');
  if (!raw.some((s) => s.id === 'tickettoride_clone_a')) {
    raw.push({
      id: 'tickettoride_clone_a',
      gameKey: 'tickettoride',
      gameName: 'Ticket to Ride',
      startedAt: first.startTime,
      updatedAt: first.startTime,
      snapshot: { ...first, id: 'tickettoride_clone_a', sessionId: 'tickettoride_clone_a' }
    });
    storage.setItem(Sessions.STORAGE_KEY_SESSIONS, JSON.stringify(raw));
  }
  const focused = Sessions.getFocusedSessionId();
  Sessions.finishSession(focused, { record: false });
  assert.strictEqual(Sessions.listActiveSessions().length, 0, JSON.stringify(Sessions.listActiveSessions().map((s) => s.id)));
});

t('legacy gst_active is not remigrated after discard clears it', () => {
  const storage = fresh();
  Sessions.createSession(ttrState('tickettoride_legacy_1'));
  storage.setItem(Sessions.LEGACY_ACTIVE_KEY, JSON.stringify(ttrState('tickettoride_legacy_1')));
  Sessions.finishSession('tickettoride_legacy_1', { record: false });
  Sessions.migrateLegacyIfNeeded();
  assert.strictEqual(storage.getItem(Sessions.LEGACY_ACTIVE_KEY), null);
  assert.strictEqual(Sessions.listActiveSessions().length, 0);
});

if (fail) {
  console.log(fail + ' failed, ' + pass + ' passed');
  process.exit(1);
}
console.log(pass + ' passed');

// Optional game timer: wall-clock elapsed, pause/resume/reset, persistence, auto-stop on Log, duration formatting, payload serialization.
// Run: node v3/tests/game_timer_tests.js
const assert = require('assert');
const T = require('../game_timer.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, e && e.message); }
}

T.setStorage(T.memoryStorage());
let clock = 1_000_000;
T.setNow(() => clock);

t('idle state is unused and elapsed 0', () => {
  const s = T.emptyState();
  assert.strictEqual(T.elapsedMs(s, clock), 0);
  assert.strictEqual(s.running, false);
  assert.strictEqual(s.used, false);
});

t('start then wall-clock elapsed advances without ticks', () => {
  clock = 5_000;
  let s = T.start(T.emptyState(), clock);
  assert.strictEqual(s.running, true);
  assert.strictEqual(s.startedAtMs, 5_000);
  clock = 5_000 + 12_400;
  assert.strictEqual(T.elapsedMs(s, clock), 12_400);
  assert.strictEqual(T.elapsedSeconds(s, clock), 12);
  assert.strictEqual(T.formatLive(T.elapsedMs(s, clock)), '0:12');
});

t('pause freezes elapsed; resume continues from frozen value', () => {
  clock = 10_000;
  let s = T.start(T.emptyState(), clock);
  clock = 25_000;
  s = T.pause(s, clock);
  assert.strictEqual(s.running, false);
  assert.strictEqual(s.elapsedMs, 15_000);
  clock = 80_000; // backgrounded while paused: no drift
  assert.strictEqual(T.elapsedMs(s, clock), 15_000);
  s = T.start(s, clock);
  clock = 83_500;
  assert.strictEqual(T.elapsedMs(s, clock), 18_500);
});

t('reset returns to idle', () => {
  let s = T.start(T.emptyState(), 1);
  s = T.pause(s, 4_000);
  s = T.reset();
  assert.deepStrictEqual(s, T.emptyState());
});

t('reload persistence keeps running wall-clock time', () => {
  T.setStorage(T.memoryStorage());
  clock = 100_000;
  const sid = 'catan_1';
  T.putState(sid, T.start(T.emptyState(), clock));
  clock = 100_000 + 65_000;
  const restored = T.getState(sid);
  assert.strictEqual(restored.running, true);
  assert.strictEqual(T.elapsedMs(restored, clock), 65_000);
  assert.strictEqual(T.formatLive(T.elapsedMs(restored, clock)), '1:05');
});

t('reload persistence keeps paused elapsed', () => {
  T.setStorage(T.memoryStorage());
  clock = 200_000;
  const sid = 'flip7_1';
  let s = T.start(T.emptyState(), clock);
  clock = 230_000;
  T.putState(sid, T.pause(s, clock));
  clock = 900_000;
  const restored = T.getState(sid);
  assert.strictEqual(restored.running, false);
  assert.strictEqual(T.elapsedMs(restored, clock), 30_000);
});

t('Leave/park pause stops a running timer', () => {
  clock = 300_000;
  let s = T.start(T.emptyState(), clock);
  clock = 340_000;
  s = T.pause(s, clock);
  clock = 999_000;
  assert.strictEqual(T.elapsedSeconds(s, clock), 40);
});

t('auto-stop on Log freezes elapsed and marks frozen', () => {
  clock = 400_000;
  let s = T.start(T.emptyState(), clock);
  clock = 442_000;
  s = T.freezeForLog(s, clock);
  assert.strictEqual(s.running, false);
  assert.strictEqual(s.frozen, true);
  assert.strictEqual(T.elapsedSeconds(s, clock), 42);
  clock = 500_000;
  assert.strictEqual(T.elapsedSeconds(s, clock), 42);
});

t('Keep playing after Log freeze stays paused so the player can resume', () => {
  clock = 600_000;
  let s = T.freezeForLog(T.start(T.emptyState(), clock), clock + 10_000);
  clock = 620_000;
  assert.strictEqual(s.running, false);
  s = T.start(s, clock);
  clock = 625_000;
  assert.strictEqual(T.elapsedSeconds(s, clock), 15);
});

t('duration formatting: < 1m, 42m, 1h 14m, 1h', () => {
  assert.strictEqual(T.formatDuration(0), '');
  assert.strictEqual(T.formatDuration(1), '< 1m');
  assert.strictEqual(T.formatDuration(59), '< 1m');
  assert.strictEqual(T.formatDuration(60), '1m');
  assert.strictEqual(T.formatDuration(42 * 60), '42m');
  assert.strictEqual(T.formatDuration(3600), '1h');
  assert.strictEqual(T.formatDuration(3600 + 14 * 60), '1h 14m');
});

t('live clock formatting: 0:00, 12:34, 1:05:22', () => {
  assert.strictEqual(T.formatLive(0), '0:00');
  assert.strictEqual(T.formatLive(12 * 60 * 1000 + 34 * 1000), '12:34');
  assert.strictEqual(T.formatLive((1 * 3600 + 5 * 60 + 22) * 1000), '1:05:22');
});

t('payload serialization writes duration_seconds on the record and meta', () => {
  const rec = { type: 'catan', meta: { diceStats: { totalRolls: 2 } } };
  T.attachDuration(rec, 42 * 60);
  assert.strictEqual(rec.duration_seconds, 2520);
  assert.strictEqual(rec.meta.duration_seconds, 2520);
  assert.strictEqual(rec.meta.diceStats.totalRolls, 2);
  const packed = T.serializePayload(rec);
  assert.strictEqual(packed.duration_seconds, 2520);
  assert.strictEqual(packed.meta.duration_seconds, 2520);
  assert.strictEqual(T.readDuration(rec), 2520);
  assert.strictEqual(T.readDuration({ payload: { duration_seconds: 90 } }), 90);
  assert.strictEqual(T.readDuration({ meta: { duration_seconds: 75 } }), 75);
});

t('zero duration is omitted from the record', () => {
  const rec = { type: 'other', duration_seconds: 12, meta: { duration_seconds: 12 } };
  T.attachDuration(rec, 0);
  assert.strictEqual(rec.duration_seconds, undefined);
  assert.strictEqual(rec.meta.duration_seconds, undefined);
  assert.strictEqual(T.readDuration(rec), 0);
});

t('clearSession drops persisted timer state', () => {
  T.setStorage(T.memoryStorage());
  T.putState('sess-a', T.start(T.emptyState(), 1));
  T.clearSession('sess-a');
  assert.strictEqual(T.getState('sess-a').used, false);
});

t('hours live format uses tabular clock, not duration words', () => {
  assert.strictEqual(T.formatLive(3661000), '1:01:01');
});

console.log(fail ? fail + ' FAILED' : 'ALL PASSED', '(' + pass + ' passed)');
process.exit(fail ? 1 : 0);

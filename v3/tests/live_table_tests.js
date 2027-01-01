// Live Table Scoreboard: snapshot sanitization, describeRecord coverage, code normalize, join URL.
// Run: node v3/tests/live_table_tests.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const LT = require('../live_table.js');
const RT = require('../v26_record_tools.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

const GAMES = [
  'flip7', '7wonders', 'carcassonne', 'catan', 'ohhell', 'hearts', 'nertz', 'rummikub', 'qwirkle', 'spoons',
  'aeonsend', 'backgammon', 'tickettoride', 'terraformingmars', 'euchre', 'wingspan', 'harmonies', 'cascadia',
  'azul', 'yahtzee', 'liarsdice', 'betweentwocities', 'betweentwocastles', 'wyrmspan', 'viticulture', 'libertalia', 'skyjo', 'other'
];

function rec(type, extra) {
  return Object.assign({
    type,
    gameName: type,
    players: [
      { name: 'Rand', score: 12, userId: 'uid-rand', email: 'rand@example.com', note: 'secret' },
      { name: 'Audrey', score: 7, user_id: 'uid-audrey', photo: 'x.webp' }
    ],
    notes: 'do not publish',
    photo_path: 'games/x.webp',
    undoStack: [{ players: [] }],
    customUndo: [{ players: [] }],
    created_by: 'uid-rand'
  }, extra || {});
}

t('normalizeCode trims, uppercases, and strips punctuation', () => {
  assert.strictEqual(LT.normalizeCode('  k7mp2q '), 'K7MP2Q');
  assert.strictEqual(LT.normalizeCode('k7-mp 2q'), 'K7MP2Q');
  assert.strictEqual(LT.isValidCode('K7MP2Q'), true);
  assert.strictEqual(LT.isValidCode('K7MP2O'), false); // O is a lookalike and not in the alphabet
  assert.strictEqual(LT.isValidCode('ABC'), false);
  assert.ok(LT.ALPHABET.indexOf('O') < 0 && LT.ALPHABET.indexOf('I') < 0 && LT.ALPHABET.indexOf('0') < 0 && LT.ALPHABET.indexOf('1') < 0);
});

t('join URL helpers read ?join= and keep the guest exception narrow', () => {
  assert.strictEqual(LT.hasJoinParam('https://tallyit.fun/?join=K7MP2Q'), true);
  assert.strictEqual(LT.joinCodeFromUrl('https://tallyit.fun/game_tracker.html?join=k7mp2q'), 'K7MP2Q');
  assert.strictEqual(LT.hasJoinParam('https://tallyit.fun/'), false);
  assert.strictEqual(LT.hasJoinParam('https://tallyit.fun/?claim=abc'), false);
  assert.strictEqual(LT.joinUrl('k7mp2q'), 'https://tallyit.fun/?join=K7MP2Q');
  assert.strictEqual(LT.displayCode('k7mp2q'), 'K 7 M P 2 Q');
  assert.strictEqual(LT.displayLink('k7mp2q'), 'tallyit.fun/?join=K7MP2Q');
  assert.strictEqual(LT.channelName('room-1'), 'live-table-room-1');
});

t('sanitizeSnapshot drops PII, notes, photos, and undo history', () => {
  const dirty = {
    gameTitle: 'Catan',
    gameType: 'catan',
    roundLabel: 'Turn 3',
    status: 'open',
    updatedAt: '2026-12-25T00:00:00.000Z',
    userId: 'uid-rand',
    email: 'rand@example.com',
    notes: 'private',
    photo_path: 'x.webp',
    undoStack: [1],
    players: [
      { name: 'Rand', score: 8, place: 1, isWinner: true, userId: 'uid-rand', email: 'rand@example.com', note: 'n' },
      { name: 'Audrey', score: 5, place: 2, isWinner: false, members: [{ name: 'A', userId: 'x' }] }
    ]
  };
  const clean = LT.sanitizeSnapshot(dirty);
  assert.strictEqual(LT.snapshotHasPii(clean), false);
  assert.deepStrictEqual(Object.keys(clean).sort(), ['gameTitle', 'gameType', 'players', 'roundLabel', 'status', 'updatedAt']);
  clean.players.forEach((p) => {
    assert.deepStrictEqual(Object.keys(p).sort(), ['isWinner', 'name', 'place', 'score', 'status']);
  });
  const json = JSON.stringify(clean);
  assert.ok(!/uid-rand|example\.com|private|x\.webp|undo/i.test(json));
});

t('buildSnapshot uses describeRecord and never copies user IDs or emails', () => {
  GAMES.forEach((type) => {
    const snap = LT.buildSnapshot(rec(type), RT.describeRecord);
    assert.strictEqual(snap.gameType, type, type);
    assert.ok(snap.gameTitle, type + ' title');
    assert.ok(Array.isArray(snap.players) && snap.players.length === 2, type + ' players');
    assert.strictEqual(LT.snapshotHasPii(snap), false, type + ' pii');
    const json = JSON.stringify(snap);
    assert.ok(!/uid-rand|uid-audrey|example\.com|secret|do not publish|x\.webp/i.test(json), type + ' leaked');
    snap.players.forEach((p) => {
      assert.ok(p.name);
      assert.ok(typeof p.score === 'number');
      assert.ok(typeof p.place === 'number');
      assert.strictEqual(typeof p.isWinner, 'boolean');
    });
  });
});

t('low-score-wins Hearts ranks the lowest score first', () => {
  const snap = LT.buildSnapshot(rec('hearts', {
    players: [{ name: 'Rand', score: 20 }, { name: 'Audrey', score: 8 }]
  }), RT.describeRecord);
  assert.strictEqual(snap.players[0].name, 'Audrey');
  assert.strictEqual(snap.players[0].place, 1);
  assert.strictEqual(snap.players[0].isWinner, true);
});

t('Spoons snapshot keeps elimination ranking from describeRecord', () => {
  const snap = LT.buildSnapshot({
    type: 'spoons',
    players: [{ name: 'Rand', score: 0 }, { name: 'Audrey', score: 0 }, { name: 'Sam', score: 0 }],
    meta: { spoons: { eliminations: [{ player: 'Sam', round: 1 }, { player: 'Audrey', round: 2 }] } },
    spoonsEliminations: [{ player: 'Sam', round: 1 }, { player: 'Audrey', round: 2 }]
  }, RT.describeRecord);
  assert.strictEqual(snap.gameType, 'spoons');
  assert.strictEqual(LT.snapshotHasPii(snap), false);
  const winner = snap.players.find((p) => p.isWinner);
  assert.ok(winner, 'spoons winner');
  assert.strictEqual(winner.name, 'Rand');
});

t("Aeon's End co-op snapshot marks every seat a winner when the players win", () => {
  const snap = LT.buildSnapshot({
    type: 'aeonsend',
    players: [{ name: 'Rand', score: 1, userId: 'u1' }, { name: 'Audrey', score: 1, userId: 'u2' }],
    meta: { result: 'players' }
  }, RT.describeRecord);
  assert.strictEqual(snap.gameType, 'aeonsend');
  assert.ok(snap.players.every((p) => p.isWinner));
  assert.strictEqual(LT.snapshotHasPii(snap), false);
});

t('team games keep display names only', () => {
  ['euchre', 'betweentwocities', 'betweentwocastles'].forEach((type) => {
    const snap = LT.buildSnapshot(rec(type, {
      players: [
        { name: 'Rand & Audrey', score: 10, members: [{ name: 'Rand', userId: 'u1' }, { name: 'Audrey', userId: 'u2' }] },
        { name: 'Sam & Mia', score: 6, members: [{ name: 'Sam', userId: 'u3' }, { name: 'Mia', userId: 'u4' }] }
      ]
    }), RT.describeRecord);
    assert.strictEqual(LT.snapshotHasPii(snap), false, type);
    assert.ok(!JSON.stringify(snap).includes('u1'));
  });
});

t('host sheet source wraps live controls and exposes a retry error state', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'live_table.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'live_table.css'), 'utf8');
  assert.match(src, /id="lt-host-live"/);
  assert.match(src, /id="lt-host-error"/);
  assert.match(src, /id="lt-host-loading"/);
  assert.match(src, /data-lt="retry"/);
  assert.match(src, /Try Again/);
  assert.match(src, /setHostMode\('loading'\)/);
  assert.match(src, /setHostMode\('error'\)/);
  assert.match(css, /\.lt-host-live\[hidden\]/);
  assert.match(css, /\.lt-host-error\[hidden\]/);
});

t('themeKey maps known games and falls back to Warm Editorial other', () => {
  assert.strictEqual(LT.themeKey('catan'), 'catan');
  assert.strictEqual(LT.themeKey('Nertz'), 'nertz');
  assert.strictEqual(LT.themeKey('liars-dice'), 'liarsdice');
  assert.strictEqual(LT.themeKey('custom'), 'other');
  assert.strictEqual(LT.themeKey(''), 'other');
  assert.strictEqual(LT.themeKey('not-a-game'), 'other');
  const src = fs.readFileSync(path.join(__dirname, '..', 'live_table.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'live_table.css'), 'utf8');
  assert.match(src, /applyLiveTheme/);
  assert.match(src, /payload\.game_type/);
  assert.match(css, /data-game="catan"/);
  assert.match(css, /data-game="nertz"/);
  assert.match(css, /data-game="flip7"/);
  assert.match(css, /data-game="azul"/);
  assert.match(css, /data-game="euchre"/);
  assert.match(css, /data-game="other"/);
  assert.match(css, /--lt-page:\s*#F6F2EA/);
  assert.match(css, /Fraunces/);
  assert.match(css, /--lt-qr:\s*#0f1b2d/);
  assert.match(css, /\.lt-sheet\.lt-has-art \.lt-sheet-card/);
  assert.match(css, /\.lt-sheet\.lt-has-art \.lt-sheet-card::before/);
  assert.match(src, /--lt-qr/);
  assert.match(src, /lt-has-art/);
  assert.doesNotMatch(css, /box-art|box_art|_tile\.webp/);
});

t('historyRecordFromSnapshot writes a local History row without PII', () => {
  const snap = LT.buildSnapshot(rec('catan'), RT.describeRecord);
  const row = LT.historyRecordFromSnapshot(snap, 'K7MP2Q');
  assert.strictEqual(row.type, 'catan');
  assert.strictEqual(row.liveTableCode, 'K7MP2Q');
  assert.ok(!JSON.stringify(row).includes('uid-rand'));
});

console.log(fail ? fail + ' FAILED' : 'ALL PASSED', '(' + pass + ' passed)');
process.exit(fail ? 1 : 0);

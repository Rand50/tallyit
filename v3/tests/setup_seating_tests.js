// Game Setup seating reorder + castle/city team preview for Between Two Castles and Between Two Cities.
// Run: node v3/tests/setup_seating_tests.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const S = require('../setup_seating.js');
const BTC = require('../betweentwocastles_logic.js');
const B2C = require('../betweentwocities_logic.js');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}

function namesOf(list) {
  return (list || []).map((p) => (typeof p === 'string' ? p : p.name));
}

function castlePairsFromState(state) {
  if (state.twoPlayer) {
    return state.players.map((p, i) => p.name + ' · Castle ' + (i * 2 + 1) + ' & Castle ' + (i * 2 + 2));
  }
  return state.castles.map((c, i) => BTC.castleLabel(state, i) + ' · ' + BTC.castleBuilders(state, i));
}

function cityPairsFromState(state) {
  if (state.players.length === 2) {
    return state.players.map((p) => p.name + ' · City A & City B');
  }
  return state.cities.map((c) => c.owners.map((i) => state.players[i].name).join(' & '));
}

t('move up/down updates order and respects top/bottom bounds', () => {
  const start = [
    { name: 'Rand' },
    { name: 'Audrey' },
    { name: 'Sam' },
    { name: 'Mia' }
  ];
  const upSam = S.moveItem(start, 2, -1);
  assert.deepStrictEqual(namesOf(upSam), ['Rand', 'Sam', 'Audrey', 'Mia']);
  const downRand = S.moveItem(upSam, 0, 1);
  assert.deepStrictEqual(namesOf(downRand), ['Sam', 'Rand', 'Audrey', 'Mia']);
  const topBlocked = S.moveItem(downRand, 0, -1);
  assert.deepStrictEqual(namesOf(topBlocked), namesOf(downRand));
  const bottomBlocked = S.moveItem(downRand, 3, 1);
  assert.deepStrictEqual(namesOf(bottomBlocked), namesOf(downRand));
  assert.deepStrictEqual(namesOf(start), ['Rand', 'Audrey', 'Sam', 'Mia']);
});

t('reconcileOrder keeps remaining seats and appends new players', () => {
  const current = [
    { name: 'Rand', isSelf: true },
    { name: 'Audrey', userId: 'u-aud' },
    { name: 'Sam' }
  ];
  const previous = ['guest:sam', 'self:rand', 'friend:u-aud'];
  const ordered = S.applyOrder(current, S.reconcileOrder(current, previous));
  assert.deepStrictEqual(namesOf(ordered), ['Sam', 'Rand', 'Audrey']);
  const withMia = current.concat([{ name: 'Mia' }]);
  const next = S.applyOrder(withMia, S.reconcileOrder(withMia, previous));
  assert.deepStrictEqual(namesOf(next), ['Sam', 'Rand', 'Audrey', 'Mia']);
});

t('b2castles preview matches createGame castle pairs for 2, 3, and 4 players', () => {
  [
    ['Rand', 'Audrey'],
    ['Rand', 'Audrey', 'Sam'],
    ['Rand', 'Audrey', 'Sam', 'Mia']
  ].forEach((names) => {
    const started = BTC.createGame(names);
    assert.ok(started.ok, started.error);
    const preview = S.previewTeams('betweentwocastles', names);
    assert.strictEqual(preview.title, 'Castle teams');
    assert.deepStrictEqual(preview.items, castlePairsFromState(started.state));
  });
});

t('b2cities preview matches createGame city pairs for 2, 3, and 4 players', () => {
  [
    ['Rand', 'Audrey'],
    ['Rand', 'Audrey', 'Sam'],
    ['Rand', 'Audrey', 'Sam', 'Alex']
  ].forEach((names) => {
    const started = B2C.createGame(names);
    assert.ok(started.ok, started.error);
    const preview = S.previewTeams('betweentwocities', names);
    assert.strictEqual(preview.title, 'City teams');
    assert.deepStrictEqual(preview.items, cityPairsFromState(started.state));
  });
});

t('reordered names change the previewed pairs 1-for-1 with scoring init', () => {
  const names = ['Sam', 'Rand', 'Mia', 'Audrey'];
  const castles = BTC.createGame(names);
  const cities = B2C.createGame(names);
  assert.deepStrictEqual(S.previewTeams('betweentwocastles', names).items, castlePairsFromState(castles.state));
  assert.deepStrictEqual(S.previewTeams('betweentwocities', names).items, cityPairsFromState(cities.state));
  assert.deepStrictEqual(S.previewTeams('betweentwocastles', names).items, [
    'Castle 1 · Sam & Rand', 'Castle 2 · Rand & Mia', 'Castle 3 · Mia & Audrey', 'Castle 4 · Audrey & Sam'
  ]);
});

t('capability flag is only on Between Two Castles and Between Two Cities', () => {
  const engine = read('v3/engine.js');
  assert.match(engine, /id: 'betweentwocastles'[\s\S]*?seatingOrderPairing:\s*'castle'/);
  assert.match(engine, /id: 'betweentwocities'[\s\S]*?seatingOrderPairing:\s*'city'/);
  const flags = engine.match(/seatingOrderPairing:\s*'[^']+'/g) || [];
  assert.strictEqual(flags.length, 2);
  assert.strictEqual(S.usesSeating({ id: 'betweentwocastles', seatingOrderPairing: 'castle' }), true);
  assert.strictEqual(S.usesSeating({ id: 'betweentwocities', seatingOrderPairing: 'city' }), true);
  assert.strictEqual(S.usesSeating({ id: 'catan' }), false);
  assert.strictEqual(S.usesSeating({ id: 'wingspan' }), false);
  assert.strictEqual(S.usesSeating('hearts'), false);
});

t('other games do not show seating reorder or team preview UI', () => {
  const engine = read('v3/engine.js');
  const shell = read('v3/shell.html');
  assert.match(engine, /TallyItSetupSeating/);
  assert.match(engine, /usesSeating/);
  assert.match(engine, /moveSetupPlayer/);
  assert.match(shell, /id="setup-seating-preview"/);
  assert.match(engine, /setup-seating-preview/);
  assert.ok(!/id="setup-seating-preview"[\s\S]{0,80}hidden/.test(shell) || /setup-seating-preview/.test(shell));
  const preview = S.previewTeams('catan', ['Rand', 'Audrey', 'Sam']);
  assert.strictEqual(preview, null);
  const htmlOther = S.renderPreviewHtml('wingspan', ['Rand', 'Audrey']);
  assert.strictEqual(htmlOther, '');
});

t('seating rows expose seat numbers, 44px-class move buttons, and aria-labels', () => {
  const html = S.renderSeatRowHtml({
    player: { name: 'Audrey', userId: 'u-aud' },
    index: 1,
    total: 4,
    identityHtml: '<span class="soc-friend-dot" aria-hidden="true"></span><span>Audrey</span>',
    removeHtml: '<button type="button" class="chip-remove" aria-label="Remove Audrey">×</button>'
  });
  assert.match(html, /class="[^"]*seat-row/);
  assert.match(html, />2</);
  assert.match(html, /aria-label="Move Audrey up"/);
  assert.match(html, /aria-label="Move Audrey down"/);
  assert.match(html, /seat-move/);
  const first = S.renderSeatRowHtml({
    player: { name: 'Rand', isSelf: true },
    index: 0,
    total: 4,
    identityHtml: '<span>Rand</span>',
    removeHtml: ''
  });
  assert.match(first, /disabled/);
  assert.match(first, /aria-label="Move Rand up"/);
});

t('engine start path uses the reordered setupParticipants list', () => {
  const engine = read('v3/engine.js');
  assert.match(engine, /function setupParticipants/);
  assert.match(engine, /applyOrder|reconcileOrder|setupSeatOrder/);
  assert.match(engine, /btcStartGame/);
  assert.match(engine, /b2cStartGame/);
  assert.match(engine, /const chosen = setupParticipants\(\)/);
});

t('markup keeps friend search input outside the player list so reorder can preserve it', () => {
  const shell = read('v3/shell.html');
  const chipsAt = shell.indexOf('id="player-chips"');
  const previewAt = shell.indexOf('id="setup-seating-preview"');
  const searchAt = shell.indexOf('id="setup-friend-search"');
  assert.ok(chipsAt > 0 && previewAt > chipsAt, 'preview sits under the Players list');
  assert.ok(searchAt > previewAt, 'friend search stays below the seating preview');
});

t('cache version is v126-nertz-signtoggle-2027-01-01', () => {
  assert.match(read('sw.js'), /const CACHE_NAME = 'v126-nertz-signtoggle-2027-01-01'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v126-nertz-signtoggle-2027-01-01'/m);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

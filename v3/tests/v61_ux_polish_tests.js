/* v61 UX polish: Wingspan player switch + Nectar, Log sheet, Setup, chips, Pause dock.
   Run: node v3/tests/v61_ux_polish_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const WS = require('../wingspan_logic.js');
const S = require('../v42_sharing.js');

const ROOT = path.join(__dirname, '..', '..');
const V3 = path.join(__dirname, '..');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function must(r) { assert.ok(r && r.ok, r && r.error); return r.state; }

t('selectPlayer persists the active Wingspan seat and scoring stays on that player', () => {
  let s = must(WS.createGame(['Rand', 'Audrey', 'Sam']));
  assert.strictEqual(s.selected, 0);
  s = must(WS.selectPlayer(s, 1));
  assert.strictEqual(s.selected, 1);
  s = must(WS.adjustScore(s, s.selected, 'birds', 4));
  assert.strictEqual(s.players[1].birds, 4);
  assert.strictEqual(s.players[0].birds, 0);
  s = must(WS.selectPlayer(s, 2));
  s = must(WS.setScore(s, s.selected, 'eggs', 7));
  assert.strictEqual(s.players[2].eggs, 7);
  assert.strictEqual(s.players[1].eggs, 0);
  assert.strictEqual(s.selected, 2);
  assert.ok(!WS.selectPlayer(s, 9).ok);
});

t('Wingspan UI writes the tapped seat through selectPlayer before re-render', () => {
  const ui = read('v3/wingspan.js');
  assert.ok(/selectPlayer/.test(ui), 'player tap must persist selected onto game state');
  assert.ok(/WingspanEngineSync/.test(ui), 'selection must sync through the engine');
  assert.ok(!/btn\.addEventListener\('click', function \(\) \{ selected = i; editing = null; render\(\); \}\)/.test(ui),
    'tap handler must not only flip a local selected flag');
});

t('Oceania Nectar has no duplicate setup pill and pending reads version plus house rules', () => {
  const ui = read('v3/wingspan.js');
  assert.ok(!/Oceania Nectar off/.test(ui), 'hidden Oceania Nectar off pill must be gone');
  assert.ok(!/ws-setup-pill/.test(ui), 'duplicate nectar pill class must be gone');
  assert.ok(/oceaniaNectar/.test(ui));
  const eng = read('v3/engine.js');
  assert.ok(/oceania/i.test(eng));
});

t('createGame enables Nectar from version or house rules and Base Game stays nectar-off', () => {
  const base = must(WS.createGame(['Rand', 'Audrey'], { version: 'Base Game' }));
  assert.strictEqual(base.oceaniaNectar, false);
  assert.strictEqual(base.version, 'Base Game');
  const fromVer = must(WS.createGame(['Rand', 'Audrey'], { version: 'Oceania Nectar', oceaniaNectar: true }));
  assert.strictEqual(fromVer.oceaniaNectar, true);
  const fromHr = must(WS.createGame(['Rand', 'Audrey'], { houseRules: { oceaniaNectar: true } }));
  assert.strictEqual(fromHr.oceaniaNectar, true);
  let s = fromHr;
  s = must(WS.setScore(s, 0, 'nectar', 5));
  assert.strictEqual(WS.playerTotal(s, 0), 5);
});

t('Log sheet source uses Save to History and an optional Also share with friends control', () => {
  const notes = read('v3/v30_notes.js');
  const sheet = read('v3/v21_flow_markup.html');
  assert.ok(/Save to History/.test(notes) || /Save to History/.test(sheet), 'primary save label missing');
  assert.ok(/Also share with friends/.test(notes), 'share toggle copy missing');
  assert.ok(!/Share with friends<\/span><\/button>/.test(notes), 'old Share with friends button must be gone');
  assert.ok(!/title\.textContent = live \? 'Players only'/.test(notes), 'Players only must not be the save button');
  assert.strictEqual(S.LOG_SAVE, 'Save to History');
  assert.strictEqual(S.LOG_SHARE, 'Also share with friends');
});

t('Setup markup puts Players above a collapsed Game options row', () => {
  const shell = read('v3/shell.html');
  const playersAt = shell.indexOf('id="setup-players-section"');
  const optionsAt = shell.indexOf('id="v61-game-options"');
  const versionAt = shell.indexOf('id="version-select"');
  assert.ok(playersAt > 0 && optionsAt > 0 && versionAt > 0);
  assert.ok(playersAt < optionsAt, 'Players must come before Game options');
  assert.ok(optionsAt < versionAt, 'Version selector must live inside Game options');
  assert.ok(/Game options/.test(shell));
  assert.ok(/<details[^>]*id="v61-game-options"/.test(shell));
  assert.ok(!/<details[^>]*id="v61-game-options"[^>]*\sopen/.test(shell), 'Game options starts collapsed');
});

t('Setup player chips have no checkbox and remove only through the × button', () => {
  const eng = read('v3/engine.js');
  assert.ok(!/input type="checkbox" data-player=/.test(eng), 'guest chips must not include a checkbox');
  assert.ok(/chip-remove/.test(eng));
  assert.ok(/removePlayer\(/.test(eng));
});

t('Dock label is Pause on every game', () => {
  const dock = read('v3/v262_controls_markup.html');
  assert.ok(/<span class="v262-lbl">Pause<\/span>/.test(dock));
  assert.ok(!/<span class="v262-lbl">Leave<\/span>/.test(dock));
});

t('service worker cache matches BUILD (v67 7 wonders option A)', () => {
  const sw = read('sw.js');
  const build = read('v3/build.py');
  assert.ok(/const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/.test(sw));
  assert.ok(/^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m.test(build));
  assert.ok(/const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/.test(sw));
  assert.ok(/^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m.test(build));
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

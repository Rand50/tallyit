/* v126: Nertz round scoring drops the −/+ sign toggle; typed values and quick
   steppers still produce signed points. Rummikub keeps its own sign toggle.
   Run: node v3/tests/v126_nertz_sign_toggle_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const BUILD = 'v126-nertz-signtoggle-2027-01-01';

const NZ = require('../nertz_logic.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

function solo(names) {
  const g = { type: 'nertz', nertzMode: 'solo', players: (names || ['Ann', 'Bo']).map((name) => ({ name })) };
  NZ.nzNormalize(g);
  return g;
}

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
  assert.match(read('game_tracker.html'), new RegExp('Build ' + BUILD));
});

t('Nertz markup keeps the score input, six quick steppers, and Got Nertz, and drops the −/+ toggle', () => {
  const markup = read('v3/nertz_markup.html');
  const html = read('game_tracker.html');
  for (const src of [markup, html]) {
    assert.doesNotMatch(src, /nz-sign-toggle/);
    assert.doesNotMatch(src, /id="nz-sign-minus"/);
    assert.doesNotMatch(src, /id="nz-sign-plus"/);
    assert.match(src, /id="nz-net-input"/);
    assert.match(src, /nzStepNet && nzStepNet\(-10\)/);
    assert.match(src, /nzStepNet && nzStepNet\(-5\)/);
    assert.match(src, /nzStepNet && nzStepNet\(-1\)/);
    assert.match(src, /nzStepNet && nzStepNet\(1\)/);
    assert.match(src, /nzStepNet && nzStepNet\(5\)/);
    assert.match(src, /nzStepNet && nzStepNet\(10\)/);
    assert.match(src, /id="nz-got-nertz-btn"/);
  }
});

t('Nertz CSS drops the sign-toggle rules and lets the score input fill the row', () => {
  const css = read('v3/nertz.css');
  assert.doesNotMatch(css, /nz-sign-toggle/);
  assert.doesNotMatch(css, /nz-sign-btn/);
  assert.match(css, /body\.theme-nertz \.nz-net-input \{[\s\S]*?flex:\s*1/);
  assert.match(css, /body\.theme-nertz \.nz-delta-row \{/);
});

t('Nertz scorer render no longer reads the removed sign buttons', () => {
  const eng = read('v3/engine.js');
  const html = read('game_tracker.html');
  for (const src of [eng, html]) {
    assert.doesNotMatch(src, /nz-sign-minus/);
    assert.doesNotMatch(src, /nz-sign-plus/);
    assert.doesNotMatch(src, /byId\('nz-sign-'/);
  }
  assert.match(eng, /nzSyncPreview/);
  assert.match(eng, /nzStepNet/);
});

t('typed minus and quick steppers still produce signed round points', () => {
  const g = solo(['Ann', 'Bo']);
  NZ.nzSetDraftDelta(g, 0, -14);
  NZ.nzSetDraftDelta(g, 1, 9);
  assert.strictEqual(g.nertzDraft[0].delta, -14);
  assert.strictEqual(g.nertzDraft[1].delta, 9);
  NZ.nzStepDraftDelta(g, 1, -5);
  assert.strictEqual(g.nertzDraft[1].delta, 4);
  NZ.nzStepDraftDelta(g, 1, -10);
  assert.strictEqual(g.nertzDraft[1].delta, -6);
  const round = NZ.nzApplyRound(g);
  assert.ok(round);
  assert.deepStrictEqual(g.players.map((p) => p.score), [-14, -6]);
});

t('Rummikub keeps its own Classic −/+ sign toggle', () => {
  const markup = read('v3/rummikub_markup.html');
  const css = read('v3/rummikub.css');
  const html = read('game_tracker.html');
  assert.match(markup, /rk-sign-toggle/);
  assert.match(css, /body\.theme-rummikub \.rk-sign-toggle/);
  assert.match(html, /rk-sign-toggle/);
  assert.match(html, /id="rk-sign-minus"|rk-sign-minus/);
});

console.log(fail ? fail + ' FAILED' : 'ALL PASSED', '(' + pass + ' passed)');
process.exit(fail ? 1 : 0);

/* v122: phone scoring buttons clear the dock; build stamp; no fixed bars.
   Run: node v3/tests/v122_spacing_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const BUILD = 'v126-nertz-signtoggle-2027-01-01';

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
  assert.match(read('game_tracker.html'), new RegExp('Build ' + BUILD));
});

t('v122 spacing CSS is injected and stays phone-only', () => {
  const css = read('v3/v122_spacing.css');
  assert.match(css, /@media \(max-width: 699px\)/);
  assert.match(read('v3/build.py'), /v122_spacing\.css/);
  assert.match(read('game_tracker.html'), /id="v122-spacing-css"/);
  assert.match(css, /theme-ohhell/);
  assert.match(css, /theme-hearts/);
  assert.match(css, /theme-nertz/);
  assert.match(css, /theme-qwirkle/);
  assert.match(css, /theme-catan/);
  assert.match(css, /theme-flip7/);
  assert.match(css, /theme-spoons/);
  assert.match(css, /theme-backgammon/);
});

t('scoring CTAs stay in normal flow and decorative art stays', () => {
  const css = read('v3/ohhell.css') + read('v3/hearts.css') + read('v3/qwirkle.css') + read('v3/v122_spacing.css');
  assert.doesNotMatch(css, /oh-cta-wrap[\s\S]{0,180}position:\s*(fixed|sticky)/);
  assert.doesNotMatch(css, /ht-cta-wrap[\s\S]{0,180}position:\s*(fixed|sticky)/);
  assert.doesNotMatch(css, /qw-cta-wrap[\s\S]{0,180}position:\s*(fixed|sticky)/);
  assert.doesNotMatch(read('v3/v122_spacing.css'), /oh-ornament-rule[\s\S]{0,80}display:\s*none/);
  assert.doesNotMatch(read('v3/v122_spacing.css'), /ht-card-emblem[\s\S]{0,80}display:\s*none/);
  assert.doesNotMatch(read('v3/v122_spacing.css'), /nz-fan-wrap[\s\S]{0,40}display:\s*none/);
  assert.doesNotMatch(read('v3/v122_spacing.css'), /qw-tile-strip[\s\S]{0,40}display:\s*none/);
  assert.doesNotMatch(read('v3/v122_spacing.css'), /oh-card-emblem[\s\S]{0,40}display:\s*none/);
  assert.doesNotMatch(read('v3/v122_spacing.css'), /sp-fan[\s\S]{0,40}display:\s*none/);
  assert.doesNotMatch(read('v3/v122_spacing.css'), /bg-board-art[\s\S]{0,40}display:\s*none/);
  assert.doesNotMatch(read('v3/v122_spacing.css'), /f7-rank[\s\S]{0,40}display:\s*none/);
});

t('device262 exemptions stay narrow', () => {
  const src = read('pwtest/device262.js');
  assert.doesNotMatch(src, /e\.closest\('\.app-header, \.app-header-actions, #btn-extras, #tt-extras-menu'\)/);
  assert.doesNotMatch(src, /const heartsPick = \(x\) => \/ht-row-pick\/\.test\(x\);/);
  assert.doesNotMatch(src, /\/\^img covered by \//);
  assert.match(src, /ht-row-pick/);
  assert.match(src, /btn-extras/);
  assert.doesNotMatch(src, /headerArt = \(x\) => \/\^img covered by \/\.test\(x\) \|\| \/tt-install-scrim\//);
});

t('Spoons assertion names the fixed-element cover check', () => {
  assert.match(read('pwtest/v121_flow_round_edit.js'), /no fixed element covers scoring controls: Spoons/);
  assert.doesNotMatch(read('pwtest/v121_flow_round_edit.js'), /Spoons scoring rows on screen/);
});

t('Group 3 fold check covers the five games plus Flip 7, Spoons, and Backgammon', () => {
  const src = read('pwtest/v121_flow_round_edit.js');
  assert.match(src, /Group 3 scoring button clears dock/);
  for (const g of ['ohhell', 'hearts', 'nertz', 'qwirkle', 'catan', 'flip7', 'spoons', 'backgammon']) {
    assert.match(src, new RegExp(g));
  }
  assert.match(src, /for \(const pc of \[3, 4\]\)/);
  assert.match(src, /fit\.clear >= need/);
  assert.match(src, /\? 7 : 8/);
  assert.match(src, /webkit/);
  assert.match(src, /GROUP3_4P_SCROLL/);
  assert.match(src, /short scroll accepted/);
  assert.match(src, /GROUP3_3P_SCROLL/);
});

t('phone spacing keeps Bid/Won, rule copy, and the Nertz fan visible', () => {
  const css = read('v3/v122_spacing.css');
  assert.doesNotMatch(css, /oh-stepper-lbl\s*\{\s*display:\s*none/);
  assert.doesNotMatch(css, /oh-sp-sub\s*\{\s*display:\s*none/);
  assert.doesNotMatch(css, /ht-sp-sub\s*\{\s*display:\s*none/);
  assert.doesNotMatch(css, /font-size\s*:/);
  assert.doesNotMatch(css, /oh-stepper-lbl[\s\S]{0,80}clip:\s*rect/);
  assert.match(css, /nz-fan-svg \{ width: 164px; height: 37px; \}/);
  assert.match(css, /nz-roster \{\s*display: flex;/);
  assert.match(read('pwtest/test3.js'), /Nertz · \$\{nzT\.n\} teams/);
  assert.match(read('v3/v102_play_editorial.js'), /nertzMode === 'teams'/);
});

console.log(fail ? `\n${fail} failed, ${pass} passed` : `\n${pass} passed`);
process.exit(fail ? 1 : 0);

// iPhone keyboard: reclaim the cream band reserved for hidden bottom bars
// so scoring scrollers fill down to the keyboard. Restore spacing when it closes.
// Run: node v3/tests/ios_kb_fill_space_tests.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}

function mediaBlock(css) {
  const start = css.search(/@media\s*\(\s*max-width:\s*600px\s*\)/);
  assert.ok(start >= 0, 'phone keyboard rules must live in @media (max-width: 600px)');
  return css.slice(start);
}

t('cache version is v105-play-menu-favorites-safearea-2026-12-25', () => {
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
  assert.match(read('game_tracker.html'), /content="v105-play-menu-favorites-safearea-2026-12-25"/);
});

t('phone keyboard-open CSS lets #view-active fill the viewport instead of --tt-gt-view-max', () => {
  const block = mediaBlock(read('v3/ios_keyboard.css'));
  assert.match(block, /body\.tt-kb-open[\s\S]*#view-active\.view\.active[\s\S]*max-height:\s*none\s*!important/);
  assert.match(block, /body\.tt-kb-open[\s\S]*#view-active\.view\.active[\s\S]*min-height:\s*100svh/);
});

t('phone keyboard-open CSS grows the Castles shell to 100svh and drops the timer pad', () => {
  const block = mediaBlock(read('v3/ios_keyboard.css'));
  assert.match(block, /body\.tt-kb-open[\s\S]*#btc-shell[\s\S]*height:\s*100svh\s*!important/);
  assert.match(block, /body\.tt-kb-open[\s\S]*\.btc-body[\s\S]*padding-bottom:\s*12px\s*!important/);
});

t('phone keyboard-open CSS grows the Viticulture shell the same way', () => {
  const block = mediaBlock(read('v3/ios_keyboard.css'));
  assert.match(block, /body\.tt-kb-open[\s\S]*#vt-shell[\s\S]*height:\s*100svh\s*!important/);
});

t('phone keyboard-open CSS reclaims dock padding on shared game shells', () => {
  const block = mediaBlock(read('v3/ios_keyboard.css'));
  assert.match(block, /body\.tt-kb-open[\s\S]*#b2c-shell[\s\S]*padding-bottom:\s*12px\s*!important/);
  assert.match(block, /body\.tt-kb-open[\s\S]*#ws-shell[\s\S]*padding-bottom:\s*12px\s*!important/);
  assert.match(block, /body\.tt-kb-open[\s\S]*padding-bottom:\s*0\s*!important/);
});

t('closed-keyboard Castles layout still reserves timer and dock clearance', () => {
  const css = read('v3/betweentwocastles.css');
  assert.match(css, /#btc-shell \{[\s\S]*?height:\s*var\(--tt-gt-view-max/);
  assert.match(css, /\.btc-body \{[\s\S]*?padding:[^;]*var\(--tt-gt-pad/);
  const kb = read('v3/ios_keyboard.css');
  const outside = kb.replace(/@media[\s\S]*$/, '');
  assert.ok(!/tt-kb-open[\s\S]*#btc-shell[\s\S]*height:\s*100svh/.test(outside), 'shell fill must stay inside the phone media query');
});

t('iPad and desktop are not given the keyboard fill-space overrides', () => {
  const css = read('v3/ios_keyboard.css');
  assert.ok(!/min-width:\s*601px/.test(css) || !/tt-kb-open[\s\S]*#btc-shell[\s\S]*100svh/.test(css.replace(/@media\s*\(\s*max-width:\s*600px\s*\)[\s\S]*/, '')));
  const outside = css.replace(/@media\s*\(\s*max-width:\s*600px\s*\)\s*\{[\s\S]*\}\s*$/, '');
  assert.ok(!/#btc-shell/.test(outside), 'Castles fill rules must not apply outside max-width 600px');
  assert.ok(!/pointer:\s*coarse/.test(css), 'iPad must keep chrome while typing');
});

t('built page ships the fill-space keyboard CSS', () => {
  const html = read('game_tracker.html');
  assert.match(html, /id="ios-keyboard-css"/);
  assert.match(html, /body\.tt-kb-open[\s\S]*#btc-shell[\s\S]*height:\s*100svh\s*!important/);
  assert.match(html, /body\.tt-kb-open[\s\S]*\.btc-body[\s\S]*padding-bottom:\s*12px\s*!important/);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

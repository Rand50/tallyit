/* Inner-body scroll keeps Azul, Between Two Cities, and Libertalia scoring
   controls from sliding under the floating header buttons.
   Run: node v3/tests/v90_header_scroll_tests.js */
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

t('cache version is v105-play-menu-favorites-safearea-2026-12-25', () => {
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
  assert.match(read('game_tracker.html'), /content="v105-play-menu-favorites-safearea-2026-12-25"/);
});

t('Azul locks the view and scrolls .az-body below the hero', () => {
  const css = read('v3/azul.css');
  const markup = read('v3/azul_markup.html');
  assert.match(css, /#view-active\.view\.active \{[\s\S]*overflow-y:\s*hidden\s*!important/);
  assert.match(css, /#az-shell \{[\s\S]*height:\s*var\(--tt-gt-view-max/);
  assert.match(css, /#az-shell \{[\s\S]*overflow:\s*hidden/);
  assert.match(css, /\.az-body \{[\s\S]*overflow-y:\s*auto/);
  assert.match(css, /\.az-body > \* \{ flex:\s*0 0 auto; \}/);
  assert.match(css, /\.az-hero \{[\s\S]*min-height:\s*calc\(47\.1875vw \+ var\(--tt-sat, 0px\)\)/);
  assert.match(css, /\.az-hero \{[\s\S]*padding:\s*calc\(4px \+ var\(--tt-sat, 0px\)\)/);
  assert.match(css, /\.az-brand \{[\s\S]*margin:\s*13vw 0 0;/);
  assert.ok(!/\.az-brand \{[\s\S]*margin:\s*calc\(13vw - var\(--tt-sat/.test(css), 'Azul wordmark must not pull back up into the PWA header buttons');
  assert.match(markup, /<div class="az-body">/);
  assert.ok(markup.indexOf('az-hero') < markup.indexOf('az-body'));
  assert.ok(markup.indexOf('az-body') < markup.indexOf('az-floor-pills'));
});

t('Between Two Cities locks the view and scrolls .b2c-body below the hero', () => {
  const css = read('v3/betweentwocities.css');
  const markup = read('v3/betweentwocities_markup.html');
  assert.match(css, /#view-active\.view\.active \{[\s\S]*overflow-y:\s*hidden\s*!important/);
  assert.match(css, /#b2c-shell \{[\s\S]*height:\s*var\(--tt-gt-view-max/);
  assert.match(css, /\.b2c-body \{[\s\S]*overflow-y:\s*auto/);
  assert.match(css, /\.b2c-body > \* \{ flex:\s*0 0 auto; \}/);
  assert.match(markup, /<div class="b2c-body">/);
  assert.ok(markup.indexOf('b2c-hero') < markup.indexOf('b2c-body'));
  assert.ok(markup.indexOf('b2c-body') < markup.indexOf('b2c-rows'));
});

t('Libertalia locks the view and scrolls .lb-body below the hero', () => {
  const css = read('v3/libertalia.css');
  const markup = read('v3/libertalia_markup.html');
  assert.match(css, /#view-active\.view\.active \{[\s\S]*overflow-y:\s*hidden\s*!important/);
  assert.match(css, /#lb-shell \{[\s\S]*height:\s*var\(--tt-gt-view-max/);
  assert.match(css, /\.lb-body \{[\s\S]*overflow-y:\s*auto/);
  assert.match(css, /\.lb-body > \* \{ flex:\s*0 0 auto; \}/);
  assert.match(markup, /class="lb-body"/);
});

t('keyboard fill-space grows the three inner-scroll shells to 100svh', () => {
  const css = read('v3/ios_keyboard.css');
  assert.match(css, /body\.tt-kb-open[\s\S]*#az-shell[\s\S]*height:\s*100svh\s*!important/);
  assert.match(css, /body\.tt-kb-open[\s\S]*#b2c-shell[\s\S]*height:\s*100svh\s*!important/);
  assert.match(css, /body\.tt-kb-open[\s\S]*#lb-shell[\s\S]*height:\s*100svh\s*!important/);
  assert.match(css, /body\.tt-kb-open[\s\S]*\.az-body[\s\S]*padding-bottom:\s*12px\s*!important/);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

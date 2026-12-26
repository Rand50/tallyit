/* v106 shared-tab editorial theme: stamp, wiring, and Setup/Scoring guard. */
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

const BUILD = 'v108-play-longpress-favorites-2026-12-25';

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
  assert.match(read('game_tracker.html'), new RegExp('Build ' + BUILD));
});

t('v106 CSS and JS are wired after Play editorial', () => {
  const html = read('game_tracker.html');
  const play = html.indexOf('id="v102-play-editorial-css"');
  const tabs = html.indexOf('id="v106-tabs-editorial-css"');
  assert.ok(play > 0 && tabs > play, 'v106 CSS follows v102 Play CSS');
  assert.ok(html.includes('id="v106-tabs-editorial"'));
  assert.ok(read('v3/build.py').includes("V/'v106_tabs_editorial.css'"));
});

t('v106 class is limited to shared tabs and never game Setup/Scoring', () => {
  const js = read('v3/v106_tabs_editorial.js');
  assert.match(js, /v106-editorial-tab/);
  assert.match(js, /view === 'history' \|\| view === 'social'/);
  assert.match(js, /view === 'active'/);
  assert.match(js, /!st\.currentGame/);
  assert.match(js, /playChooseOn/);
});

t('v106 CSS uses the warm editorial canvas and PWA safe-area max()', () => {
  const css = read('v3/v106_tabs_editorial.css');
  assert.match(css, /#F6F2EA/);
  assert.match(css, /body\.v106-editorial-tab/);
  assert.match(css, /max\(var\(--tt-sat, 0px\), env\(safe-area-inset-top, 0px\)\)/);
  assert.doesNotMatch(css, /theme-catan|theme-flip7|theme-wingspan/);
  const build = read('v3/build.py');
  assert.match(build, /Keep env\(safe-area-inset-top\) in the shared-tab header/);
  assert.doesNotMatch(build, /_v106_css_out = re\.sub\(r'env\\\(safe-area-inset-top/);
  const html = read('game_tracker.html');
  const cssStart = html.indexOf('id="v106-tabs-editorial-css"');
  assert.ok(cssStart > 0 && html.slice(cssStart, cssStart + 4000).includes('env(safe-area-inset-top'));
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

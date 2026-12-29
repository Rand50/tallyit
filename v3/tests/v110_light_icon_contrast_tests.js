/* v110 light Setup icon contrast: stamp, wiring, and Scoring guard. */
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

const BUILD = 'v117-nertz-counter-team-edit-2026-12-28';

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
  assert.match(read('game_tracker.html'), new RegExp('Build ' + BUILD));
});

t('v110 CSS and JS are wired after Admin editorial', () => {
  const html = read('game_tracker.html');
  const admin = html.indexOf('id="v109-admin-stats-editorial-css"');
  const contrast = html.indexOf('id="v110-light-icon-contrast-css"');
  assert.ok(admin > 0 && contrast > admin, 'v110 CSS follows v109 Admin CSS');
  assert.ok(html.includes('id="v110-light-icon-contrast"'));
  assert.ok(read('v3/build.py').includes("V/'v110_light_icon_contrast.css'"));
});

t('Setup brand mark uses cream strokes on an ink badge', () => {
  const css = read('v3/v110_light_icon_contrast.css');
  assert.match(css, /app-brand-mark/);
  assert.match(css, /#1A1816/);
  assert.match(css, /#FBF8F3/);
  assert.match(css, /v21-setup-step:not\(\[hidden\]\)/);
});

t('Light Setup headers restyle utility icons to ink on cream', () => {
  const css = read('v3/v110_light_icon_contrast.css');
  assert.match(css, /v110-light-setup/);
  assert.match(css, /setup-theme-betweentwocastles/);
  assert.match(css, /#btn-activity/);
  assert.match(css, /#btn-header-menu/);
  assert.match(css, /stroke:\s*#1A1816/);
  assert.match(css, /v110-setup:not\(\.v110-light-setup\)/);
  assert.match(css, /stroke:\s*#FBF8F3/);
});

t('Light Setup card icons keep enabled ink and visible disabled arrows', () => {
  const css = read('v3/v110_light_icon_contrast.css');
  assert.match(css, /data-tt-setup-tone="light"/);
  assert.match(css, /\.seat-move/);
  assert.match(css, /\.seat-move:disabled/);
  assert.match(css, /#5E564B/);
  assert.match(css, /\.chip-remove/);
  assert.match(css, /\.tt-recent-forget/);
  assert.match(css, /\.v21-change-game-btn/);
  assert.match(css, /tt-fb-chip/);
});

t('v110 classes stay on Setup and never target Scoring themes', () => {
  const js = read('v3/v110_light_icon_contrast.js');
  const css = read('v3/v110_light_icon_contrast.css');
  assert.match(js, /v110-setup/);
  assert.match(js, /v110-light-setup/);
  assert.match(js, /v21-setup-step/);
  assert.doesNotMatch(css, /body\.theme-betweentwocastles/);
  assert.doesNotMatch(css, /body\.theme-catan/);
  assert.doesNotMatch(css, /body\.theme-flip7/);
  assert.doesNotMatch(css, /backdrop-filter\s*:\s*(?!none)|blur\(/);
});

t('v110 CSS does not rewrite PWA safe-area or keyboard clearance', () => {
  const css = read('v3/v110_light_icon_contrast.css');
  assert.doesNotMatch(css, /--tt-sat/);
  assert.doesNotMatch(css, /TallyItKbClearance/);
  assert.doesNotMatch(css, /padding-top/);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

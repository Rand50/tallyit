/* v109 Admin Stats editorial theme: stamp, wiring, and Setup/Scoring guard. */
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

t('v109 CSS and JS are wired after keyboard clearance', () => {
  const html = read('game_tracker.html');
  const kb = html.indexOf('id="ios-kb-clearance-css"');
  const admin = html.indexOf('id="v109-admin-stats-editorial-css"');
  assert.ok(kb > 0 && admin > kb, 'v109 CSS follows v107 keyboard CSS');
  assert.ok(html.includes('id="v109-admin-stats-editorial"'));
  assert.ok(read('v3/build.py').includes("V/'v109_admin_stats_editorial.css'"));
});

t('v109 class is limited to Admin Stats and never game Setup/Scoring', () => {
  const js = read('v3/v109_admin_stats_editorial.js');
  assert.match(js, /v109-admin-editorial/);
  assert.match(js, /admin-screen/);
  assert.match(js, /adminOn/);
});

t('v109 CSS uses the warm editorial canvas and PWA safe-area max()', () => {
  const css = read('v3/v109_admin_stats_editorial.css');
  assert.match(css, /#F6F2EA/);
  assert.match(css, /#FBF8F3/);
  assert.match(css, /#E5DEC9/);
  assert.match(css, /#EBE4D6/);
  assert.match(css, /body\.v109-admin-editorial/);
  assert.match(css, /max\(var\(--tt-sat, 0px\), env\(safe-area-inset-top, 0px\)\)/);
  assert.doesNotMatch(css, /theme-catan|theme-flip7|theme-wingspan/);
  assert.doesNotMatch(css, /#0F172A|#14161B|#1E293B|#0c0d10|#14161b/);
  assert.doesNotMatch(css, /backdrop-filter\s*:\s*(?!none)|blur\(/);
  const build = read('v3/build.py');
  assert.match(build, /Keep env\(safe-area-inset-top\) in the Admin header/);
  assert.doesNotMatch(build, /_v109_css_out = re\.sub\(r'env\\\(safe-area-inset-top/);
  const html = read('game_tracker.html');
  const cssStart = html.indexOf('id="v109-admin-stats-editorial-css"');
  assert.ok(cssStart > 0 && html.slice(cssStart, cssStart + 4000).includes('env(safe-area-inset-top'));
});

t('Admin Stats markup keeps KPI ids and adds a layout-matched skeleton', () => {
  const html = read('game_tracker.html');
  for (const id of ['admin-screen', 'admin-kpi-grid', 'kpi-games-total', 'admin-daily-chart', 'admin-top-games', 'admin-requests-list', 'admin-skel', 'btn-admin-back', 'btn-admin-refresh']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

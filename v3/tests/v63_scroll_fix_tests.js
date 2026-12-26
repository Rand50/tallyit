/* v63 iPhone scoring scroll: shell min-height override, Flip 7 drawer reveal,
   7 Wonders category tabs. No scrollIntoView jumps.
   Run: node v3/tests/v63_scroll_fix_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.stack || e.message); }
}
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

function extractFunction(src, name) {
  const needle = 'function ' + name + '(';
  const start = src.indexOf(needle);
  assert.ok(start >= 0, 'missing ' + name);
  let i = src.indexOf('{', start);
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const ch = src[j];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return src.slice(start, j + 1);
    }
  }
  throw new Error('unclosed ' + name);
}

const SHELL_RULE = 'html.tt-gt-on #view-active.view.active > :is(#ws-shell, #ttr-shell, #tm-shell, #eu-shell)';

t('service worker cache and BUILD are v105-play-menu-favorites-safearea-2026-12-25', () => {
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
  assert.match(read('game_tracker.html'), /content="v105-play-menu-favorites-safearea-2026-12-25"/);
  assert.match(read('game_tracker.html'), /Build v105-play-menu-favorites-safearea-2026-12-25/);
});

t('timer css caps the four shells only while the timer scrollport is on', () => {
  const css = read('v3/game_timer.css');
  assert.ok(css.includes(SHELL_RULE), 'override missing from game_timer.css');
  assert.match(css, /html\.tt-gt-on #view-active\.view\.active > :is\(#ws-shell, #ttr-shell, #tm-shell, #eu-shell\) \{\s*min-height: var\(--tt-gt-view-max, 0px\) !important;\s*padding-bottom: 12px !important;\s*\}/);
  assert.ok(!/min-height:\s*100%/.test(css.slice(css.indexOf(SHELL_RULE), css.indexOf(SHELL_RULE) + 400)), 'percentage min-height does not resolve on a max-height scrollport');
  const html = read('game_tracker.html');
  const block = html.slice(html.indexOf('<style id="game-timer-css">'), html.indexOf('</style>', html.indexOf('<style id="game-timer-css">')));
  assert.ok(block.includes(SHELL_RULE), 'override missing from the built timer style');
  assert.match(block, /min-height: var\(--tt-gt-view-max, 0px\) !important;/);
  assert.match(block, /padding-bottom: 12px !important;/);
});

t('Flip 7 and 7 Wonders no longer call scrollIntoView for scoring', () => {
  const eng = read('v3/engine.js');
  const f7 = extractFunction(eng, 'f7Select') + '\n' + extractFunction(eng, 'f7RevealDrawer');
  const sw = extractFunction(eng, 'swScrollCard');
  assert.ok(!/scrollIntoView/.test(f7), 'Flip 7 still uses scrollIntoView');
  assert.ok(!/scrollIntoView/.test(sw), '7 Wonders still uses scrollIntoView');
  assert.match(f7, /requestAnimationFrame\(f7RevealDrawer\)/);
  assert.match(f7, /dr\.bottom <= vr\.bottom/);
  assert.match(f7, /margin = 12/);
  assert.match(sw, /cr\.bottom >= vr\.top && cr\.top <= vr\.bottom/);
  assert.match(sw, /margin = 8/);
  const html = read('game_tracker.html');
  assert.ok(html.includes('requestAnimationFrame(f7RevealDrawer)'));
  assert.ok(!/function swScrollCard\(\) \{ const c = byId\('sw-cat-tabs'\); if \(c && c\.getBoundingClientRect\(\)\.top < 0\)/.test(html));
});

function runFn(name, ids) {
  const src = extractFunction(read('v3/engine.js'), name);
  const context = {
    byId(id) { return ids[id] || null; },
    Math,
  };
  vm.runInNewContext(src + '\nthis.' + name + ' = ' + name + ';', context);
  context[name]();
  return ids;
}

function rect(top, bottom) {
  return { top, bottom, left: 0, right: 100, width: 100, height: bottom - top };
}
function el(r, scrollTop) {
  return {
    scrollTop: scrollTop || 0,
    getBoundingClientRect() { return r; },
  };
}

t('Flip 7 does not scroll when the drawer bottom is already inside #view-active', () => {
  const view = el(rect(80, 700), 40);
  const drawer = el(rect(420, 690));
  runFn('f7RevealDrawer', { 'f7-drawer': drawer, 'view-active': view });
  assert.strictEqual(view.scrollTop, 40);
});

t('Flip 7 scrolls #view-active by the clipped amount plus 12px', () => {
  const view = el(rect(80, 700), 10);
  const drawer = el(rect(560, 860));
  runFn('f7RevealDrawer', { 'f7-drawer': drawer, 'view-active': view });
  assert.strictEqual(view.scrollTop, 10 + (860 - 700) + 12);
});

t('Flip 7 leaves scroll alone when the drawer or the view is missing', () => {
  const view = el(rect(0, 400), 5);
  runFn('f7RevealDrawer', { 'view-active': view });
  assert.strictEqual(view.scrollTop, 5);
});

t('7 Wonders does not scroll when the category tabs intersect #view-active', () => {
  const view = el(rect(70, 676), 24);
  const tabs = el(rect(70, 118));
  runFn('swScrollCard', { 'sw-cat-tabs': tabs, 'view-active': view });
  assert.strictEqual(view.scrollTop, 24);
});

t('7 Wonders scrolls up only enough to bring tabs that are above the view back in', () => {
  const view = el(rect(80, 700), 200);
  const tabs = el(rect(-40, 8));
  runFn('swScrollCard', { 'sw-cat-tabs': tabs, 'view-active': view });
  assert.strictEqual(view.scrollTop, 200 - ((80 - -40) + 8));
});

t('7 Wonders scrolls down only enough when the tabs are below the view', () => {
  const view = el(rect(80, 700), 0);
  const tabs = el(rect(740, 788));
  runFn('swScrollCard', { 'sw-cat-tabs': tabs, 'view-active': view });
  assert.strictEqual(view.scrollTop, (788 - 700) + 8);
});

t('7 Wonders does not scroll past zero', () => {
  const view = el(rect(80, 700), 4);
  const tabs = el(rect(-200, -152));
  runFn('swScrollCard', { 'sw-cat-tabs': tabs, 'view-active': view });
  assert.strictEqual(view.scrollTop, 0);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

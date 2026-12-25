/* v97 iPhone horizontal scroll lock: html clips sideways overflow without
   turning body into a scroll container, 100vw is gone, inputs stay 16px.
   Run: node v3/tests/ios_horizontal_scroll_lock_tests.js */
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

const BUILD = 'v97-ios-scroll-lock-2026-12-25';

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
});

t('shell and built app lock html sideways overflow with clip, not a body scroll container', () => {
  const shell = read('v3/shell.html');
  const html = read('game_tracker.html');
  for (const [name, src] of [['shell', shell], ['built', html]]) {
    assert.match(src, /html\s*\{[^}]*overflow-x:\s*clip/, name + ' html overflow-x clip');
    assert.match(src, /html\s*\{[^}]*overflow-y:\s*auto/, name + ' html overflow-y auto so clip does not pair with visible');
    assert.match(src, /html\s*\{[^}]*overscroll-behavior-x:\s*none/, name + ' html overscroll-behavior-x none');
    assert.match(src, /html\s*\{[^}]*max-width:\s*100%/, name + ' html max-width 100%');
    assert.ok(!/html\s*,\s*body\s*\{[^}]*overflow-x:\s*hidden/.test(src), name + ' must not set overflow-x hidden on html, body');
    assert.ok(!/(?:^|})\s*body\s*\{[^}]*overflow-x:\s*(?:hidden|clip)/.test(src), name + ' body must not become a scroll container');
    assert.match(src, /@supports not \(overflow:\s*clip\)\s*\{[^}]*html\s*\{[^}]*overflow-x:\s*hidden/, name + ' iOS fallback overflow-x hidden');
  }
});

t('viewport meta keeps device-width, cover, and no accidental zoom path', () => {
  const shell = read('v3/shell.html');
  const built = read('game_tracker.html');
  const index = read('index.html');
  for (const src of [shell, built]) {
    assert.match(src, /name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover"/);
  }
  assert.match(index, /name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover"/);
  assert.match(built, /input, select, textarea, #login-view \.auth-input \{ font-size: 16px !important; \}/);
});

t('viewport-relative 100vw widths are gone from app sources', () => {
  const files = [
    'v3/shell.html', 'v3/v21_flow.css', 'v3/extras_menu.css', 'v3/v20_features.css', 'v3/v28_sweep.css',
    'v3/build.py', 'game_tracker.html'
  ];
  for (const f of files) {
    assert.ok(!/100vw/.test(read(f)), f + ' still uses 100vw');
  }
  assert.match(read('v3/build.py'), /\.v20-hmenu \{[^}]*width:\s*min\(264px,\s*calc\(100dvw - 24px\)\)/);
  assert.match(read('game_tracker.html'), /\.v20-hmenu \{[^}]*width:\s*min\(264px,\s*calc\(100dvw - 24px\)\)/);
});

t('internal horizontal strips keep overflow-x auto', () => {
  const html = read('game_tracker.html');
  assert.match(html, /\.v27-hl-scroll[\s\S]{0,180}overflow-x:\s*auto|\.v27-hl-filters[\s\S]{0,220}overflow-x:\s*auto|overflow-x:\s*auto/);
  assert.match(read('v3/v27_history_list.css'), /overflow-x:\s*auto/);
  assert.match(read('v3/seven_wonders.css'), /overflow-x:\s*auto/);
});

console.log('ios horizontal scroll lock: ' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);

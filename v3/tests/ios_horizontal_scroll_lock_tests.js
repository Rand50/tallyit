/* v98 iPhone horizontal scroll lock: html and body clip sideways overflow,
   Aeon's End Setup mage cards cannot widen the page, 100vw is gone.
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

const BUILD = 'v105-play-menu-favorites-safearea-2026-12-25';

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
});

t('shell and built app lock html and body sideways overflow with clip', () => {
  const shell = read('v3/shell.html');
  const html = read('game_tracker.html');
  for (const [name, src] of [['shell', shell], ['built', html]]) {
    assert.match(src, /html,\s*body\s*\{[^}]*overflow-x:\s*clip/, name + ' html and body overflow-x clip');
    assert.match(src, /html\s*\{\s*overflow-y:\s*auto/, name + ' html overflow-y auto');
    assert.match(src, /html,\s*body\s*\{[^}]*overscroll-behavior-x:\s*none/, name + ' html and body overscroll-behavior-x none');
    assert.match(src, /html,\s*body\s*\{[^}]*max-width:\s*100%/, name + ' html and body max-width 100%');
    assert.match(src, /html,\s*body\s*\{[^}]*touch-action:\s*pan-y/, name + ' html and body touch-action pan-y');
    assert.match(src, /@supports not \(overflow:\s*clip\)\s*\{[\s\S]*overflow-x:\s*hidden/, name + ' iOS fallback overflow-x hidden');
  }
});

t('Aeon\'s End Setup mage cards cannot widen the page', () => {
  const css = read('v3/aeonsend.css');
  assert.match(css, /\.ae-mgrid \{[^}]*min-width:\s*0/);
  assert.match(css, /\.ae-mcard \{[^}]*min-width:\s*0/);
  assert.match(css, /\.ae-mcard \{[^}]*overflow:\s*hidden/);
  assert.match(css, /\.ae-mcard b \{[^}]*white-space:\s*nowrap/);
  assert.match(css, /\.ae-mcard b \{[^}]*text-overflow:\s*ellipsis/);
  assert.ok(!/\.ae-mcard b \{[^}]*overflow-wrap:\s*anywhere/.test(css), 'mage names must not wrap mid-word');
  assert.match(read('game_tracker.html'), /\.ae-mcard \{[^}]*overflow:\s*hidden/);
  assert.match(read('game_tracker.html'), /\.ae-mcard b \{[^}]*white-space:\s*nowrap/);
});

t('intentional horizontal strips keep pan-x pan-y', () => {
  const html = read('game_tracker.html');
  assert.match(html, /touch-action:\s*pan-x pan-y/);
  assert.match(read('v3/v27_history_list.css'), /overflow-x:\s*auto/);
  assert.match(read('v3/seven_wonders.css'), /overflow-x:\s*auto/);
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
});

console.log('ios horizontal scroll lock: ' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);

// iPhone keyboard: hide fixed bottom chrome while a text field is focused,
// restore it after blur, and keep Between Two Castles score entry on the selected row.
// Run: node v3/tests/ios_kb_fixed_bars_tests.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0, fail = 0;
const pending = [];
function t(name, fn) {
  pending.push(Promise.resolve().then(fn).then(
    () => { pass++; console.log('PASS', name); },
    (e) => { fail++; console.log('FAIL', name, '-', e.message); }
  ));
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function fakeField(tag, type) {
  return { tagName: String(tag || 'INPUT').toUpperCase(), type: type || 'text', isContentEditable: false };
}

function makeDoc() {
  const listeners = { focusin: [], focusout: [] };
  const classes = new Set();
  const body = {
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      contains(c) { return classes.has(c); },
      toggle(c, on) { if (on) classes.add(c); else classes.delete(c); }
    }
  };
  const doc = {
    body,
    activeElement: null,
    addEventListener(type, fn) { (listeners[type] || (listeners[type] = [])).push(fn); },
    fire(type, target) {
      (listeners[type] || []).forEach((fn) => fn({ type, target }));
    }
  };
  return doc;
}

t('cache version is v87-ios-kb-fixed-bars-2026-12-24', () => {
  assert.match(read('sw.js'), /const CACHE_NAME = 'v87-ios-kb-fixed-bars-2026-12-24'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v87-ios-kb-fixed-bars-2026-12-24'/m);
  assert.match(read('game_tracker.html'), /content="v87-ios-kb-fixed-bars-2026-12-24"/);
});

t('keyboard module treats text, search, and number fields as keyboard fields', () => {
  const kb = require('../ios_keyboard.js');
  assert.strictEqual(kb.isKeyboardField(fakeField('INPUT', 'text')), true);
  assert.strictEqual(kb.isKeyboardField(fakeField('INPUT', 'search')), true);
  assert.strictEqual(kb.isKeyboardField(fakeField('INPUT', 'number')), true);
  assert.strictEqual(kb.isKeyboardField(fakeField('TEXTAREA', '')), true);
  assert.strictEqual(kb.isKeyboardField(fakeField('INPUT', 'checkbox')), false);
  assert.strictEqual(kb.isKeyboardField(fakeField('INPUT', 'button')), false);
  assert.strictEqual(kb.isKeyboardField(fakeField('BUTTON', '')), false);
  assert.strictEqual(kb.BLUR_MS, 120);
});

t('focusin on a search field sets body.tt-kb-open', () => {
  const kb = require('../ios_keyboard.js');
  const doc = makeDoc();
  kb.attach(doc);
  const input = fakeField('INPUT', 'search');
  doc.activeElement = input;
  doc.fire('focusin', input);
  assert.ok(doc.body.classList.contains('tt-kb-open'));
});

t('switching from one text field to another keeps tt-kb-open without a flicker', async () => {
  const kb = require('../ios_keyboard.js');
  const doc = makeDoc();
  kb.attach(doc);
  const a = fakeField('INPUT', 'search');
  const b = fakeField('INPUT', 'text');
  doc.activeElement = a;
  doc.fire('focusin', a);
  doc.fire('focusout', a);
  doc.activeElement = b;
  doc.fire('focusin', b);
  await sleep(160);
  assert.ok(doc.body.classList.contains('tt-kb-open'), 'class dropped while moving between inputs');
});

t('blur restore waits about 120ms, then clears tt-kb-open', async () => {
  const kb = require('../ios_keyboard.js');
  const doc = makeDoc();
  kb.attach(doc);
  const input = fakeField('INPUT', 'number');
  doc.activeElement = input;
  doc.fire('focusin', input);
  doc.activeElement = fakeField('BUTTON', '');
  doc.fire('focusout', input);
  assert.ok(doc.body.classList.contains('tt-kb-open'), 'cleared before the debounce');
  await sleep(160);
  assert.ok(!doc.body.classList.contains('tt-kb-open'), 'tt-kb-open stayed after blur');
});

t('checkbox focus does not open the keyboard class', () => {
  const kb = require('../ios_keyboard.js');
  const doc = makeDoc();
  kb.attach(doc);
  const box = fakeField('INPUT', 'checkbox');
  doc.activeElement = box;
  doc.fire('focusin', box);
  assert.ok(!doc.body.classList.contains('tt-kb-open'));
});

t('mobile CSS hides the fixed dock, action bar, and timer, and un-fixes Start Scoring', () => {
  const css = read('v3/ios_keyboard.css');
  assert.match(css, /@media[^{]*(max-width:\s*900px|pointer:\s*coarse)/);
  assert.match(css, /body\.tt-kb-open[\s\S]*\.bottom-nav[\s\S]*display:\s*none\s*!important/);
  assert.match(css, /body\.tt-kb-open[\s\S]*#v262-ctl[\s\S]*display:\s*none\s*!important/);
  assert.match(css, /body\.tt-kb-open[\s\S]*\.tt-gt[\s\S]*display:\s*none\s*!important/);
  assert.match(css, /body\.tt-kb-open[\s\S]*#v21-sticky-cta[\s\S]*position:\s*static\s*!important/);
  assert.match(css, /100svh/);
});

t('desktop layout is not given a blanket hide of the bottom dock', () => {
  const css = read('v3/ios_keyboard.css');
  const desktopHide = /@media\s*\(\s*min-width:\s*901px\s*\)[\s\S]*body\.tt-kb-open[\s\S]*\.bottom-nav[\s\S]*display:\s*none/;
  assert.ok(!desktopHide.test(css), 'desktop must keep the bottom dock while a field is focused');
  const outside = css.replace(/@media[^{]+\{[\s\S]*?\n\}/g, '');
  assert.ok(!/body\.tt-kb-open[^{]*\.bottom-nav[^{]*\{[^}]*display:\s*none/.test(outside), 'dock hide must stay inside the mobile/touch media query');
});

t('Between Two Castles scorepad sits on the selected category row', () => {
  const markup = read('v3/betweentwocastles_markup.html');
  const ui = read('v3/betweentwocastles.js');
  const css = read('v3/betweentwocastles.css');
  const minus = markup.indexOf('id="btc-minus"');
  const input = markup.indexOf('id="btc-direct"');
  const plus = markup.indexOf('id="btc-plus"');
  assert.ok(minus >= 0 && input > minus && plus > input, 'scorepad order must be -1, input, +1');
  assert.match(ui, /function placeEntry\(/);
  assert.match(ui, /btc-entry/);
  assert.match(ui, /\.btc-row\.is-pick|is-pick/);
  assert.match(css, /\.btc-body \{[\s\S]*?padding:[^;]*var\(--tt-gt-pad/);
  assert.ok(!/position:\s*(fixed|sticky)/.test(css.match(/\.btc-entry \{[^}]+\}/)[0]), 'inline scorepad must stay in normal flow');
});

t('built page includes the keyboard module after the shared chrome', () => {
  const html = read('game_tracker.html');
  assert.match(html, /id="ios-keyboard-css"/);
  assert.match(html, /id="ios-keyboard"/);
  assert.match(html, /TallyItIosKeyboard/);
  assert.ok(html.indexOf('id="ios-keyboard-css"') > html.indexOf('id="v28-sweep-css"') || html.indexOf('id="ios-keyboard-css"') > html.lastIndexOf('v28_sweep'), 'keyboard CSS must load after the dock rules');
});

t('root shells prefer 100svh over 100dvh so the keyboard does not resize the page', () => {
  const files = [
    'v3/shell.html',
    'v3/wingspan.css',
    'v3/tickettoride.css',
    'v3/terraformingmars.css',
    'v3/libertalia.css',
    'v3/v23_setup_themes.css',
    'v3/seven_wonders.css'
  ];
  files.forEach((rel) => {
    const src = read(rel);
    assert.ok(!/100dvh/.test(src), rel + ' still uses 100dvh');
  });
});

Promise.all(pending).then(() => {
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
});

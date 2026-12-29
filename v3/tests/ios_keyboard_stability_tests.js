// iPhone keyboard stability: chrome sync must not rewrite unchanged DOM, score/search
// inputs must keep their node identity while typing, and mobile inputs stay >= 16px.
// Run: node v3/tests/ios_keyboard_stability_tests.js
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

t('cache version is v117-nertz-counter-team-edit-2026-12-28', () => {
  assert.match(read('sw.js'), /const CACHE_NAME = 'v117-nertz-counter-team-edit-2026-12-28'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v117-nertz-counter-team-edit-2026-12-28'/m);
});

t('game timer keeps the floating pill hidden and skips unchanged hidden writes', () => {
  const js = read('v3/game_timer.js');
  assert.match(js, /function setHidden\(el, hide\) \{ if \(el && el\.hidden !== !!hide\) el\.hidden = !!hide; \}/);
  assert.match(js, /function setText\(el, text\) \{ if \(el && el\.textContent !== text\) el\.textContent = text; \}/);
  assert.match(js, /setHidden\(wrap, true\)/);
  assert.match(js, /clearReserve\(\)/);
  assert.match(js, /if \(typingNow\(\) && root\.style\.getPropertyValue\('--tt-gt-view-max'\)\)/);
  assert.match(js, /if \(typingNow\(\)\) return;/);
  assert.match(js, /function trayReady\(/);
  assert.ok(!/if \(watch\) watch\.innerHTML = STOPWATCH;/.test(js), 'idle timer must not rewrite the SVG on every sync');
  assert.ok(!/if \(lbl\) lbl\.textContent = 'Timer';/.test(js), 'idle timer must not rewrite the label on every sync');
  const extras = read('v3/extras_menu.js');
  assert.match(extras, /data-ex="timer-toggle"/);
  assert.match(extras, /data-ex="timer-reset"/);
});

t('dock, undo, copy, and feedback menu skip unchanged attribute writes', () => {
  const v262 = read('v3/v262_controls.js');
  const v28 = read('v3/v28_sweep.js');
  const v38 = read('v3/v38_feedback.js');
  assert.match(v262, /if \(bar\.hidden !== !on\) bar\.hidden = !on;/);
  assert.match(v262, /if \(bar\.getAttribute\('data-game'\) !== gk\) bar\.setAttribute\('data-game', gk\);/);
  assert.match(v28, /if \(b\.disabled !== dis\) b\.disabled = dis;/);
  assert.match(v28, /if \(c\.getAttribute\('aria-label'\) !== 'Copy friend code'\)/);
  assert.match(v38, /if \(b && b\.hidden !== !on\(\)\) b\.hidden = !on\(\);/);
  assert.match(v38, /if \(el\.style\.getPropertyValue\(k\) !== vars\[k\]\)/);
});

t('Between Two Castles typing keeps the score input and updates totals in place', () => {
  const ui = read('v3/betweentwocastles.js');
  assert.match(ui, /function typingDirect\(/);
  assert.match(ui, /function focusedScoreInput\(/);
  assert.match(ui, /function paintRowValues\(/);
  assert.match(ui, /function sameActiveRows\(/);
  assert.match(ui, /if \(sameActiveRows\(host, s, A\)\)/);
  assert.match(ui, /paintRowValues\(s, A\)/);
  assert.match(ui, /addEventListener\('input'/);
  assert.match(ui, /paintLiveEntry\(s, A\)/);
  assert.match(ui, /if \(!input \|\| input === focused\) return;/);
});

t('Between Two Castles live input syncs standings and leading zeros', () => {
  const ui = read('v3/betweentwocastles.js');
  assert.match(ui, /function paintStandings\(/);
  assert.match(ui, /function previewState\(/);
  assert.match(ui, /setText\(li\.querySelector\('\.btc-pair'\), r\.lowerCastle \+ ' \/ ' \+ r\.higherCastle\)/);
  assert.match(ui, /setText\(li\.querySelector\('\.btc-low'\), String\(r\.lowerCastle\)\)/);
  assert.match(ui, /if \(li\.classList\.contains\('is-lead'\) !== lead\) li\.classList\.toggle\('is-lead', lead\);/);
  assert.match(ui, /function normalizeDirectValue\(raw\)/);
  assert.match(ui, /if \(!\/\^0\\d\/\.test\(text\)\) return text;/);
  assert.match(ui, /addEventListener\('focusin'|addEventListener\('focus'/);
  assert.match(ui, /input\.select\(\)|focused\.select\(\)/);
  assert.match(ui, /if \(normalized !== '' && input\.value !== normalized\)/);
  assert.match(ui, /value === '0'|value === \"0\"/);
});

t('normalizeDirectValue turns 08 into 8 and leaves an empty edit alone', () => {
  const src = read('v3/betweentwocastles.js');
  const start = src.indexOf('function normalizeDirectValue');
  assert.ok(start >= 0);
  const end = src.indexOf('function typedScore', start);
  const fn = src.slice(start, end);
  const normalizeDirectValue = new Function(fn + '; return normalizeDirectValue;')();
  assert.strictEqual(normalizeDirectValue('08'), '8');
  assert.strictEqual(normalizeDirectValue('0'), '0');
  assert.strictEqual(normalizeDirectValue(''), '');
  assert.strictEqual(normalizeDirectValue('12'), '12');
  assert.strictEqual(normalizeDirectValue('00'), '0');
});

t('other score-input games keep a focused field instead of wiping its host', () => {
  assert.match(read('v3/betweentwocities.js'), /focused\.classList\.contains\('b2c-val'\) && host\.contains\(focused\)/);
  assert.match(read('v3/wingspan.js'), /editingInputFocused\('#ws-habitats'\)/);
  assert.match(read('v3/wyrmspan.js'), /editing && active && active\.tagName === 'INPUT' && host\.contains\(active\)/);
  assert.match(read('v3/harmonies.js'), /foot\.contains\(active\)/);
  assert.match(read('v3/cascadia.js'), /wild\.contains\(active\) \|\| hab\.contains\(active\) \|\| tok\.contains\(active\)/);
  assert.match(read('v3/libertalia.js'), /lb-tie-input/);
  assert.match(read('v3/viticulture.js'), /rows\.contains\(active\)/);
});

t('Game Setup friend search does not rewrite the focused field or chips under the caret', () => {
  const search = read('v3/setup_friend_search.js');
  const engine = read('v3/engine.js');
  assert.match(search, /doc\.activeElement !== input/);
  assert.match(search, /data-sfs-html/);
  assert.match(search, /function keepScroll\(/);
  assert.match(engine, /function setupSearchFocused\(/);
  assert.match(engine, /if \(setupSearchFocused\(\)\) \{ syncSetupFriendSearch\(\); return; \}/);
});

t('every shipped input stays at 16px so iOS Safari does not zoom', () => {
  const shell = read('v3/shell.html');
  assert.match(shell, /input, select, textarea, #login-view \.auth-input \{ font-size: 16px !important; \}/);
  assert.match(shell, /name="viewport" content="width=device-width, initial-scale=1\.0, maximum-scale=1\.0, user-scalable=no, viewport-fit=cover"/);
  const built = read('game_tracker.html');
  assert.match(built, /input, select, textarea, #login-view \.auth-input \{ font-size: 16px !important; \}/);
});

t('Between Two Castles PWA header uses --tt-sat-c while panorama still bleeds with --tt-sat', () => {
  const css = read('v3/betweentwocastles.css');
  assert.match(css, /body\.theme-betweentwocastles \.app-header \{[\s\S]*?--tt-sat-c/);
  assert.match(css, /var\(--tt-sat, 0px\)/);
  assert.match(css, /\.btc-panorama \{[\s\S]*?top:\s*0/);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

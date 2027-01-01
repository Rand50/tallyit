/* v118 Batch 4 Look, Accessibility & Checks (#25–#29, C1–C3).
   Run: node v3/tests/v118_look_a11y_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const REPO = path.join(ROOT, '..');
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const BUILD = 'v126-nertz-signtoggle-2027-01-01';
const V118 = require('../v118_look_a11y.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try {
    const r = fn();
    if (r && typeof r.then === 'function') {
      return r.then(() => { pass++; console.log('PASS', name); })
        .catch((e) => { fail++; console.log('FAIL', name, '-', e && e.stack ? e.stack.split('\n').slice(0, 6).join(' | ') : e); });
    }
    pass++; console.log('PASS', name);
  } catch (e) {
    fail++; console.log('FAIL', name, '-', e && e.stack ? e.stack.split('\n').slice(0, 6).join(' | ') : e);
  }
}

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
  assert.match(read('game_tracker.html'), new RegExp('Build ' + BUILD));
});

t('#25 Catan name column is flexible and Libertalia name is not capped at 26%', () => {
  const catan = read('v3/catan.css') + read('v3/v118_look_a11y.css');
  assert.match(catan, /grid-template-columns:\s*44px minmax\(0,\s*1fr\) auto 40px/);
  assert.doesNotMatch(read('v3/v118_look_a11y.css'), /grid-template-columns:\s*44px 74px 1fr 40px/);
  const lb = read('v3/libertalia.css') + read('v3/v118_look_a11y.css');
  assert.match(lb, /table-layout:\s*fixed/);
  assert.match(lb, /\.lb-name \{[\s\S]*min-width:\s*0/);
  assert.match(lb, /text-overflow:\s*ellipsis/);
  assert.match(lb, /width:\s*3\.7rem/);
  assert.match(lb, /\.lb-total-cell \{ width:\s*3\.25rem/);
  assert.doesNotMatch(lb, /nth-child\(n\+2\)[^{]*\{[^}]*width:\s*1%/);
  const v118 = read('v3/v118_look_a11y.css');
  assert.match(v118, /@media \(max-width:\s*699px\)[\s\S]*width:\s*3\.7rem/);
  assert.doesNotMatch(v118.replace(/@media \(max-width:\s*699px\)\s*\{[\s\S]*?\n\}/, ''), /width:\s*3\.7rem/);
  assert.match(v118, /@media \(min-width:\s*700px\)[\s\S]*max-width:\s*260px/);
  assert.match(read('v3/libertalia.css'), /@media \(min-width:\s*700px\)[\s\S]*max-width:\s*260px/);
});

t('#26 Catan/Nertz History and Azul/Cascadia/Libertalia use loaded fonts', () => {
  const hist = read('v3/v27_history_list_themes.css');
  assert.match(hist, /data-game="catan"[^}]*Marcellus/);
  assert.match(hist, /data-game="nertz"[^}]*Cinzel/);
  assert.match(hist, /data-game="azul"[^}]*Fraunces/);
  assert.match(hist, /data-game="cascadia"[^}]*Fraunces/);
  assert.match(hist, /data-game="libertalia"[^}]*Fraunces/);
  assert.match(read('v3/azul.css'), /--az-serif:\s*"Fraunces", Georgia/);
  assert.match(read('v3/azul.css'), /Figtree/);
  assert.match(read('v3/cascadia.css'), /--ca-serif:\s*"Fraunces", Georgia/);
  assert.match(read('v3/cascadia.css'), /Figtree/);
  assert.match(read('v3/libertalia.css'), /--lb-serif:\s*"Fraunces", Georgia/);
  assert.match(read('v3/libertalia.css'), /Figtree/);
  assert.doesNotMatch(read('v3/azul.css') + read('v3/cascadia.css') + read('v3/libertalia.css'), /Georgia,\s*"Fraunces"/);
  const setup = read('v3/v23_setup_themes.css');
  assert.match(setup, /setup-theme-azul[\s\S]*"Fraunces", Georgia/);
  assert.match(setup, /setup-theme-cascadia[\s\S]*"Fraunces", Georgia/);
  assert.match(setup, /setup-theme-libertalia[\s\S]*"Fraunces", Georgia/);
  assert.doesNotMatch(setup, /Georgia,\s*"Fraunces"/);
  const fonts = read('v3/shell.html');
  assert.match(fonts, /family=Fraunces:[^"']*700/);
  assert.match(fonts, /family=Figtree/);
  assert.match(fonts, /family=Marcellus/);
  assert.match(fonts, /family=Cinzel/);
});

t('#27 Flip 7 warn uses darker ink; score colors stay the main Flip 7 blue and berry', () => {
  const css = read('v3/v118_look_a11y.css');
  const flip = read('v3/flip7.css');
  assert.match(css, /\.v21-log-zero-warn[\s\S]*color:\s*#223266/);
  assert.doesNotMatch(css, /#155a9e|#9a146c/);
  assert.match(flip, /--f7-berry:\s*#d9269e/);
  assert.match(flip, /--f7-blue:\s*#1875d1/);
  assert.match(css, /\.bg-over[\s\S]*color:\s*#f6ead4/);
});

t('#28 top buttons get no scrolled backing; Cascadia content still starts below the buttons', () => {
  const css = read('v3/v118_look_a11y.css');
  const js = read('v3/v118_look_a11y.js');
  assert.doesNotMatch(css, /tt-hdr-scrolled/);
  assert.doesNotMatch(js, /tt-hdr-scrolled/);
  assert.doesNotMatch(css, /app-header-actions/);
  assert.match(css, /theme-cascadia \.ca-hero[\s\S]*--tt-sat-c/);
  assert.match(read('v3/cascadia.css'), /\.ca-panorama \{[\s\S]*?top:\s*0;/);
});

t('#29 Yahtzee sheet helper closes on Escape and traps Tab', () => {
  const keys = [];
  const sheet = {
    hidden: false,
    ownerDocument: { activeElement: null },
    querySelectorAll: () => nodes
  };
  const mk = (id) => ({
    id, disabled: false, hidden: false, offsetParent: {},
    closest: () => null,
    focus() { sheet.ownerDocument.activeElement = this; keys.push('focus:' + id); }
  });
  const nodes = [mk('close'), mk('chip'), mk('clear')];
  sheet.ownerDocument.activeElement = nodes[0];
  let closed = 0;
  const esc = { key: 'Escape', preventDefault() { this._p = true; } };
  assert.strictEqual(V118.sheetKeydown(esc, sheet, () => { closed++; }), true);
  assert.strictEqual(closed, 1);
  sheet.ownerDocument.activeElement = nodes[2];
  const tab = { key: 'Tab', shiftKey: false, preventDefault() { this._p = true; } };
  assert.strictEqual(V118.trapTab(tab, sheet), true);
  assert.strictEqual(sheet.ownerDocument.activeElement, nodes[0]);
  sheet.ownerDocument.activeElement = nodes[0];
  const stab = { key: 'Tab', shiftKey: true, preventDefault() { this._p = true; } };
  assert.strictEqual(V118.trapTab(stab, sheet), true);
  assert.strictEqual(sheet.ownerDocument.activeElement, nodes[2]);
  assert.match(read('v3/yahtzee.js'), /Escape/);
  assert.match(read('v3/yahtzee.js'), /sheetFocus|prevFocus|returnFocus/);
});

t('#29 Hearts rows and Feed cards have no nested interactive parents', () => {
  const engine = read('v3/engine.js');
  assert.match(engine, /ht-row-pick/);
  assert.doesNotMatch(engine, /class="ht-row[^"]*"[^>]*role="button"/);
  const hearts = read('v3/hearts.css') + read('v3/v118_look_a11y.css');
  assert.match(hearts, /\.ht-row \{[\s\S]*grid-template-columns:\s*1fr auto/);
  assert.match(hearts, /grid-template-columns:\s*subgrid/);
  assert.match(hearts, /\.ht-row-pick \.ht-row-right \{[\s\S]*align-self:\s*center/);
  assert.match(hearts, /\.ht-controls \{[\s\S]*grid-column:\s*1/);
  const feed = read('v3/v30_feed.js');
  assert.match(feed, /v30-fd-open/);
  assert.match(feed, /removeAttribute\('role'\)/);
});

t('C1 delete-account visibility: normal users yes, admin and signed-out no', () => {
  assert.strictEqual(V118.deleteAccountVisible({ signedIn: true, access: 'allowed' }), true);
  assert.strictEqual(V118.deleteAccountVisible({ signedIn: true, access: 'unknown' }), true);
  assert.strictEqual(V118.deleteAccountVisible({ signedIn: true, access: 'check_failed' }), true);
  assert.strictEqual(V118.deleteAccountVisible({ signedIn: true, access: 'admin' }), false);
  assert.strictEqual(V118.deleteAccountVisible({ signedIn: false, access: 'signed_out' }), false);
  assert.strictEqual(V118.deleteAccountVisible({ signedIn: true, reason: 'admin' }), false);
  assert.match(read('v3/shell.html'), /id="ad-entry-menu"[\s\S]*Delete account/);
  assert.match(read('v3/account_deletion_ui.js'), /deleteAccountVisible|TallyItV118/);
});

t('C2 user-visible Local demo mode and Score Tracker strings are gone', () => {
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '');
  const visible = [
    'v3/friends_qr_markup.html', 'v3/shell.html', 'v3/catan_markup.html', 'v3/engine.js',
    'v3/wingspan_markup.html', 'v3/harmonies_markup.html', 'v3/euchre_markup.html', 'v3/euchre.js',
    'auth.html'
  ].map((f) => strip(read(f))).join('\n');
  assert.doesNotMatch(visible, /Local demo mode/);
  assert.doesNotMatch(visible, /until the Supabase social migration is applied/);
  assert.doesNotMatch(visible, /Score Tracker/);
  assert.match(read('v3/engine.js'), /catan-title'\)\.textContent = 'Catan'/);
  assert.match(read('v3/wingspan_markup.html'), /Wingspan/);
  assert.doesNotMatch(read('v3/wingspan_markup.html'), /Wingspan Score Tracker/);
});

t('C3 v42 sharing probe does not run signed out', () => {
  const src = read('v3/v42_sharing.js');
  assert.match(src, /if \(!user\(\)\)/);
  assert.match(src, /probe\(\)/);
});

const pending = [];
console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);

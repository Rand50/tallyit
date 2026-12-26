/* v62 beginner polish: plain-English sign-in, Catan phone spacing, Wingspan tap-to-type,
   Delete account in the menu, multiplayer 1-player nudge, warmer empty Activity.
   Run: node v3/tests/v62_beginner_polish_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const V62 = require('../v62_beginner.js');
const ACT = require('../activity_inbox.js');

const ROOT = path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

const SIGNIN_OK = 'Check your email and tap the sign-in link — no password needed.';
const EMPTY_ACT = 'No activity yet — friend requests, shared game recaps, and game-night updates will show up here.';

t('service worker cache and BUILD are v105-play-menu-favorites-safearea-2026-12-25', () => {
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
});

t('sign-in screen uses plain English instead of magic-link jargon', () => {
  const shell = read('v3/shell.html');
  const auth = read('auth.html');
  assert.match(shell, /<label class="auth-label" for="email">Sign in by email<\/label>/);
  assert.match(shell, /id="btn-email-signin"[^>]*>Email me a sign-in link<\/button>/);
  assert.match(auth, />Sign in by email<\/label>/);
  assert.match(auth, />\s*Email me a sign-in link\s*</);
  assert.ok(auth.includes(SIGNIN_OK), 'success confirmation missing');
  assert.ok(!/Sending magic link/.test(auth), 'sending status still says magic link');
  assert.ok(!/Could not send magic link/.test(auth), 'error still says magic link');
  assert.ok(!/Send magic link/.test(shell) && !/Email magic link/.test(shell));
  assert.ok(!/Send magic link/.test(auth) && !/Email magic link/.test(auth));
  assert.match(shell, /id="btn-google-signin"/);
  assert.match(shell, /id="magic-link-form"/);
});

t('Wingspan numerals carry a tap-to-type cue and still open direct entry', () => {
  const css = read('v3/wingspan.css');
  const ui = read('v3/wingspan.js');
  const markup = read('v3/wingspan_markup.html');
  assert.match(markup, /Tap any number to type/);
  assert.match(css, /body\.theme-wingspan \.ws-val[\s\S]*dashed/);
  assert.match(ui, /num\.className = 'ws-val'/);
  assert.match(ui, /editing = cat\.key/);
  assert.match(ui, /tap to type a score/);
});

t('Delete account is only in the header menu, with the same confirm sheet', () => {
  const friends = read('v3/friends_qr_markup.html');
  const shell = read('v3/shell.html');
  const ui = read('v3/account_deletion_ui.js');
  const build = read('v3/build.py');
  assert.ok(!/id="ad-entry-profile"/.test(friends), 'profile card still has Delete account');
  assert.match(shell, /id="ad-entry-menu"[\s\S]*Delete account/);
  assert.match(shell, /id="ad-confirm"[\s\S]*Delete account/);
  assert.match(ui, /ad-entry-menu/);
  assert.ok(!/ad-entry-profile/.test(ui), 'deletion UI still wires the profile-card button');
  assert.match(ui, /input\.value === 'DELETE'/);
  assert.ok(!/id="ad-entry-profile" in html/.test(build), 'build still requires the profile-card button');
});

t('privacy copy points at the menu and not the Friends profile card', () => {
  const md = read('v3/site/privacy-policy.md');
  assert.match(md, /open the menu and tap \*\*Delete account\*\*/);
  assert.ok(!/profile card/.test(md), 'privacy still mentions the profile card button');
});

t('one player on a multiplayer game gets a hint and a confirm; solo games do not', () => {
  const multi = ['flip7', 'catan', 'euchre', 'hearts', 'ohhell', '7wonders', 'carcassonne', 'rummikub', 'qwirkle', 'nertz', 'spoons', 'backgammon', 'tickettoride'];
  multi.forEach((id) => {
    const hint = V62.hintText({ id, minPlayers: id === '7wonders' ? 3 : id === 'euchre' ? 4 : 2 }, 1);
    assert.strictEqual(hint, V62.HINT, id);
    assert.ok(/multiplayer game/.test(hint), id);
  });
  ['wingspan', 'aeonsend', 'terraformingmars', 'harmonies', 'cascadia', 'other'].forEach((id) => {
    const min = id === 'other' ? undefined : 1;
    assert.strictEqual(V62.hintText({ id, minPlayers: min }, 1), '', id);
  });
  assert.strictEqual(V62.hintText({ id: 'catan', minPlayers: 2 }, 2), '');
  assert.strictEqual(V62.hintText({ id: 'catan', minPlayers: 2 }, 0), '');
  assert.ok(V62.confirmText({ id: 'flip7', minPlayers: 2 }, 1));
  assert.strictEqual(V62.confirmText({ id: 'wingspan', minPlayers: 1 }, 1), '');
});

t('catalog marks multiplayer games at minPlayers >= 2 and leaves solo games at 1', () => {
  const eng = read('v3/engine.js');
  function minOf(id) {
    const block = eng.slice(eng.indexOf("id: '" + id + "'"), eng.indexOf("id: '" + id + "'") + 400);
    const m = /minPlayers:\s*(\d+)/.exec(block);
    return m ? Number(m[1]) : 0;
  }
  ['flip7', 'catan', 'carcassonne', 'hearts', 'ohhell', 'nertz', 'rummikub', 'qwirkle', 'spoons', 'backgammon', 'tickettoride'].forEach((id) => {
    assert.ok(minOf(id) >= 2, id + ' minPlayers ' + minOf(id));
  });
  assert.strictEqual(minOf('euchre'), 4);
  assert.strictEqual(minOf('7wonders'), 3);
  ['wingspan', 'aeonsend', 'terraformingmars', 'harmonies', 'cascadia'].forEach((id) => assert.strictEqual(minOf(id), 1, id));
});

t('setup shows the hint and confirms before starting a 1-player multiplayer game', () => {
  const shell = read('v3/shell.html');
  const eng = read('v3/engine.js');
  assert.match(shell, /id="v62-solo-hint"/);
  assert.match(eng, /TallyItV62/);
  assert.match(eng, /hintText/);
  assert.match(eng, /confirmText/);
  assert.ok(eng.indexOf('needs at least') < eng.indexOf('confirmText'), 'hard minimum still runs before the solo confirm');
});

t('empty Activity inbox explains what will show up', () => {
  assert.strictEqual(ACT.EMPTY, EMPTY_ACT);
  const src = read('v3/activity_inbox.js');
  assert.ok(src.includes(EMPTY_ACT));
  assert.ok(!/No recent activity yet/.test(src));
});

t('Catan phone layout tightens spacing and keeps 44px category taps', () => {
  const css = read('v3/catan.css');
  assert.match(css, /@media \(max-width: 699px\)/);
  const phone = css.slice(css.indexOf('@media (max-width: 699px)'));
  assert.match(phone, /body\.theme-catan #catan-board \.cg-act[\s\S]*?height:\s*44px/);
  assert.match(phone, /body\.theme-catan #catan-board \.cg-row[\s\S]*?min-height:\s*44px/);
  assert.match(phone, /body\.theme-catan #catan-board \.cg-header-card/);
  assert.match(css, /body\.theme-catan #catan-board \.cg-header-card \{ padding: 9px 12px 8px/);
  assert.ok(css.indexOf('padding: 9px 12px 8px') < css.indexOf('@media (max-width: 699px)'), 'desktop header padding stays outside the phone query');
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

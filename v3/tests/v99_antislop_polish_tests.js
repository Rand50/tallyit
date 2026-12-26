/* v99 anti-slop polish: badges for exceptions, no nested History overlays,
   full-row In Progress tap, layout-matched skeletons, Flip 7 inline reset.
   Run: node v3/tests/v99_antislop_polish_tests.js */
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
  assert.match(read('game_tracker.html'), new RegExp('Build ' + BUILD));
});

t('iOS horizontal scroll lock CSS stays intact', () => {
  const shell = read('v3/shell.html');
  const html = read('game_tracker.html');
  for (const src of [shell, html]) {
    assert.match(src, /html,\s*body\s*\{[^}]*overflow-x:\s*clip/);
    assert.match(src, /html,\s*body\s*\{[^}]*overscroll-behavior-x:\s*none/);
    assert.match(src, /html,\s*body\s*\{[^}]*touch-action:\s*pan-y/);
  }
});

t('Rule 21: Synced is a normal state and is not written into the header badge', () => {
  const engine = read('v3/engine.js');
  const ctrl = read('v3/v20_controller.js');
  const html = read('game_tracker.html');
  assert.match(engine, /function syncStatus\(/);
  assert.ok(!/syncStatus\('Synced'/.test(engine), 'engine still paints Synced as a badge');
  assert.match(ctrl, /v20-hmenu-sync/);
  assert.match(ctrl, /Offline|exception|normal|Synced/);
  assert.match(html, /#sync-status:empty/);
  assert.match(html, /#sync-status:empty, #sync-status\[hidden\] \{ display: none; \}/);
});

t('Rule 22: History Share Recap closes the detail sheet before opening recap', () => {
  const recap = read('v3/share_recap.js');
  assert.match(recap, /v26-hist-sheet/);
  assert.match(recap, /TallyItV26History/);
  assert.match(recap, /\.close\(/);
  assert.match(recap, /openSheet/);
});

t('Rule 22: History Delete uses inline confirmation, not a stacked confirm dialog', () => {
  const detail = read('v3/v26_history_detail.js');
  const engine = read('v3/engine.js');
  assert.match(detail, /Delete this game from history\?/);
  assert.match(detail, /data-act="delete-cancel"|data-act="cancel-delete"/);
  assert.match(detail, /data-act="delete-confirm"|data-act="confirm-delete"/);
  assert.match(engine, /skipConfirm/);
  assert.match(detail, /skipConfirm/);
});

t('Rule 24: In Progress rows are full-row resume targets with independent trash', () => {
  const engine = read('v3/engine.js');
  const css = read('v3/v21_flow.css');
  assert.match(engine, /v21-active-card"[^>]*role="button"/);
  assert.match(engine, /tabindex="0"/);
  assert.match(engine, /stopPropagation/);
  assert.match(engine, /v21-active-chevron|v21-btn-resume/);
  assert.match(css, /\.v21-active-card[^{]*\{[^}]*cursor:\s*pointer/);
});

t('Rule 25: Friends loading uses row skeletons instead of empty or banner copy', () => {
  const markup = read('v3/friends_qr_markup.html');
  const engine = read('v3/engine.js');
  const css = read('v3/friends_qr.css') + read('v3/social.css');
  assert.match(markup, /soc-skel/);
  assert.ok(!/No friends yet/.test(markup), 'initial Friends markup still flashes the empty state');
  assert.match(engine, /soc-skel|friendSkeleton|friendsSkeleton/);
  assert.match(css, /soc-skel/);
  assert.match(css, /prefers-reduced-motion/);
});

t('Rule 25: Live Table guest board paints score-row skeletons while joining', () => {
  const js = read('v3/live_table.js');
  const css = read('v3/live_table.css');
  assert.match(js, /lt-skel|guestBoardSkeleton/);
  assert.match(css, /lt-skel/);
  assert.match(css, /prefers-reduced-motion/);
});

t('Rule 25: History, friend games, and Activity loading use layout-matched skeletons', () => {
  const hist = read('v3/v26_history_detail.js');
  const notes = read('v3/v30_notes.js');
  const act = read('v3/activity_inbox.js');
  assert.ok(!/Loading game\.\.\./.test(hist), 'History detail still uses plain Loading game text');
  assert.ok(!/Loading games\\u2026|Loading games…/.test(notes), 'Friend games still uses plain Loading games text');
  assert.ok(!/Loading activity\.\.\./.test(act), 'Activity still uses plain Loading activity text');
  assert.match(hist, /skel/);
  assert.match(notes, /skel/);
  assert.match(act, /skel/);
});

t('Rule 22: Flip 7 Reset Scores confirms inline inside #f7-sheet', () => {
  const engine = read('v3/engine.js');
  assert.ok(!/confirm\('Reset every player to 0\? \(You can Undo this\.\)'\)/.test(engine), 'Flip 7 still stacks confirm over #f7-sheet');
  assert.match(engine, /Reset every player to 0\? \(You can Undo this\.\)/);
  assert.match(engine, /Reset to 0/);
  assert.match(engine, /f7-sheet/);
});

console.log('v99 antislop polish: ' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);

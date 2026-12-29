/* First-time user simplicity helpers: paused-game prompt, Log sheet scores, room labels.
   Run: node v3/tests/ftu_simplicity_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const F = require('../ftu_simplicity.js');

const ROOT = path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

t('paused-game lookup finds the newest open session of that exact game', () => {
  const sessions = [
    { id: 'old-catan', gameKey: 'catan', updatedAt: '2026-12-20T10:00:00.000Z', snapshot: { type: 'catan' } },
    { id: 'btc', gameKey: 'betweentwocastles', updatedAt: '2026-12-24T12:00:00.000Z', snapshot: { type: 'betweentwocastles' } },
    { id: 'new-catan', gameKey: 'catan', updatedAt: '2026-12-24T18:00:00.000Z', snapshot: { type: 'catan' } }
  ];
  const hit = F.findOpenSessionForGame(sessions, 'catan');
  assert.ok(hit);
  assert.strictEqual(hit.id, 'new-catan');
  assert.strictEqual(F.findOpenSessionForGame(sessions, 'wingspan'), null);
  assert.strictEqual(F.findOpenSessionForGame([], 'catan'), null);
  assert.strictEqual(F.findOpenSessionForGame(null, 'catan'), null);
});

t('paused-game prompt copy names the game and the three actions', () => {
  const copy = F.pausedGamePromptCopy('Catan');
  assert.strictEqual(copy.title, 'You already have a Catan game in progress');
  assert.strictEqual(copy.resume, 'Resume game');
  assert.strictEqual(copy.startNew, 'Start new game');
  assert.strictEqual(copy.cancel, 'Cancel');
  const btc = F.pausedGamePromptCopy('Between Two Castles');
  assert.strictEqual(btc.title, 'You already have a Between Two Castles game in progress');
});

t('Log sheet lists each player final score from the live game', () => {
  const rows = F.playerScoreRows({
    type: 'catan',
    players: [{ name: 'Rand', score: 10 }, { name: 'Audrey', score: 7 }, { name: 'Sam', score: 4 }]
  });
  assert.deepStrictEqual(rows, [
    { name: 'Rand', score: 10 },
    { name: 'Audrey', score: 7 },
    { name: 'Sam', score: 4 }
  ]);
  assert.strictEqual(F.allPlayerScoresZero(rows), false);
});

t('Log sheet zero-score check is true only when every player is still at 0', () => {
  const zeros = F.playerScoreRows({
    players: [{ name: 'Rand', score: 0 }, { name: 'Audrey', score: 0 }]
  });
  assert.strictEqual(F.allPlayerScoresZero(zeros), true);
  assert.strictEqual(F.ZERO_SCORE_WARN, 'No scores entered yet — are you sure you want to save this game?');
  const mixed = F.playerScoreRows({
    players: [{ name: 'Rand', score: 0 }, { name: 'Audrey', score: 2 }]
  });
  assert.strictEqual(F.allPlayerScoresZero(mixed), false);
  assert.strictEqual(F.allPlayerScoresZero([]), false);
  assert.strictEqual(F.allPlayerScoresZero(null), false);
});

t('Log sheet prefers nested game scores when the top-level player score is stale', () => {
  const rows = F.playerScoreRows({
    type: 'betweentwocastles',
    players: [{ name: 'Rand', score: 0 }, { name: 'Audrey', score: 0 }],
    btc: { players: [{ name: 'Rand', score: 12 }, { name: 'Audrey', score: 9 }] }
  });
  assert.deepStrictEqual(rows, [
    { name: 'Rand', score: 12 },
    { name: 'Audrey', score: 9 }
  ]);
});

t('Scan Castle tile chips use friendly room labels instead of internal keys', () => {
  assert.strictEqual(F.roomDisplayLabel('throneRoom'), 'Throne Room');
  assert.strictEqual(F.roomDisplayLabel('food'), 'Food');
  assert.strictEqual(F.roomDisplayLabel('sleeping'), 'Sleeping');
  assert.strictEqual(F.roomDisplayLabel('living'), 'Living');
  assert.strictEqual(F.roomDisplayLabel('grandFoyers'), 'Grand Foyers');
  assert.strictEqual(F.roomDisplayLabel('throneRoom', 'Throne Room'), 'Throne Room');
  assert.strictEqual(F.roomDisplayLabel('throneRoom', 'throneRoom'), 'Throne Room');
  assert.ok(!/throneRoom/.test(F.scanTileChipText({ category: 'throneRoom', name: 'Throne Room' })));
  assert.strictEqual(F.scanTileChipText({ category: 'throneRoom', name: 'Throne Room' }), 'Throne Room');
  assert.strictEqual(F.scanTileChipText({ category: 'food' }), 'Food');
});

t('approved first-time copy is present in source markup', () => {
  const shell = read('v3/shell.html');
  const auth = read('auth.html');
  assert.ok(shell.includes("We'll email you a link — no password needed."));
  assert.ok(auth.includes("We'll email you a link — no password needed."));
  assert.match(shell, /Add a player/);
  assert.match(shell, /Type each player's name and tap \+/);
  assert.match(shell, /placeholder="Player name"/);
  assert.ok(!/Add Casual Guest/.test(shell));
  assert.ok(!/placeholder="Type each player's name and tap \+"/.test(shell));
  const log = read('v3/v21_flow_markup.html');
  assert.match(log, /id="v21-log-scores"/);
  assert.match(log, /id="v21-log-zero-warn"/);
  const paused = read('v3/shell.html') + read('v3/v21_flow_markup.html');
  assert.match(paused, /id="ftu-paused-game-modal"/);
});

t('Between Two Castles card no longer hosts Scan Castle, and rows are 44px tap targets', () => {
  const markup = read('v3/betweentwocastles_markup.html');
  const css = read('v3/betweentwocastles.css');
  const ui = read('v3/betweentwocastles.js');
  assert.ok(!/btc-scan-btn/.test(markup), 'Scan Castle button must leave the castle card');
  assert.match(markup, /id="btc-scan-file"/);
  assert.match(markup, /id="btc-scan-sheet"/);
  assert.match(css, /\.btc-row \{[\s\S]*?min-height:\s*44px/);
  assert.ok(!/tt-44-exempt/.test(ui));
  assert.match(ui, /placeholder.*tap|tap.*placeholder|'tap'|"tap"/);
  assert.match(ui, /scanTileChipText|roomDisplayLabel/);
});

t('Catan scoring screen hides the duplicate Dice and Board buttons', () => {
  const css = read('v3/catan.css') + read('v3/shell.html');
  assert.match(css, /body\.theme-catan #dice-open-btn/);
  assert.match(css, /body\.theme-catan #v27-cb-board-btn|body\.theme-catan #catan-dice-slot/);
  const extras = F && require('../extras_menu.js');
  const tools = extras.getGameExtras('catan').map((t) => t.id);
  assert.ok(tools.indexOf('catan-board') >= 0, 'Board lives in Catan Extras');
});

t('Game Setup helper and empty-name hint use readable contrast colors', () => {
  const social = read('v3/social.css');
  const setup = read('v3/v23_setup_themes.css');
  assert.match(social, /\.setup-player-hint \{[\s\S]*?color:\s*#d5d8e0/);
  assert.match(social, /\.setup-empty-name-hint \{[\s\S]*?color:\s*#ffb4a8/);
  assert.match(setup, /#setup-screen\[class\*="setup-theme-"\] \.setup-player-hint \{[\s\S]*?color:\s*var\(--st-text\)/);
  assert.match(setup, /#setup-screen\[class\*="setup-theme-"\] \.setup-empty-name-hint \{[\s\S]*?color:\s*#7a1a12/);
});

t('Between Two Castles iPad and desktop scoring keep Castle Total above the dock', () => {
  const css = read('v3/betweentwocastles.css');
  assert.match(css, /@media \(min-width: 700px\) \{[\s\S]*?\.btc-body \{[\s\S]*?padding:\s*10px 0 calc\(var\(--v262-dock-h, 78px\) \+ 20px \+ var\(--tt-gt-pad, 0px\)\)/);
  assert.match(css, /@media \(min-width: 1024px\) \{[\s\S]*?\.btc-body \{ padding-bottom:\s*calc\(var\(--v262-dock-h, 78px\) \+ 20px \+ var\(--tt-gt-pad, 0px\)\); \}/);
});

t('Catan board sheet points players to Extras Board', () => {
  const markup = read('v3/v27_catan_board_markup.html');
  assert.match(markup, /Extras → Board brings the same island back/);
  assert.ok(!/The Board button on the tracker/.test(markup));
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

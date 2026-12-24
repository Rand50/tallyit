// Game Setup friend search + multi-select: filter, persist picks, skip duplicates, cap at maxPlayers.
// Run: node v3/tests/setup_friend_search_tests.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const S = require('../setup_friend_search.js');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}

const FRIENDS = [
  { userId: 'u-aud', displayName: 'Audrey K', username: 'audreyk', friendCode: 'AUDR-1001' },
  { userId: 'u-scr', displayName: 'Scripps', handle: 'scripps', friendCode: 'SCRI-2002' },
  { userId: 'u-kit', displayName: 'Kit', fullName: 'Kit Morgan', friendCode: 'KITX-3003' },
  { userId: 'u-mo', displayName: 'Mo', name: 'Mo Chen', friendCode: 'MOMO-4004' },
  { userId: 'u-zach', displayName: 'Zach Hennessey', username: 'zhenn', friendCode: 'ZACH-5005' },
  { userId: 'u-dee', displayName: 'Dee', friendCode: 'DEEE-6006' }
];

t('filter: empty query returns every friend', () => {
  assert.deepStrictEqual(S.filterFriends(FRIENDS, '').map((f) => f.userId), FRIENDS.map((f) => f.userId));
  assert.deepStrictEqual(S.filterFriends(FRIENDS, '   ').map((f) => f.userId), FRIENDS.map((f) => f.userId));
});

t('filter: case-insensitive substring on display name', () => {
  assert.deepStrictEqual(S.filterFriends(FRIENDS, 'aud').map((f) => f.displayName), ['Audrey K']);
  assert.deepStrictEqual(S.filterFriends(FRIENDS, 'SCRIPPS').map((f) => f.displayName), ['Scripps']);
  assert.deepStrictEqual(S.filterFriends(FRIENDS, 'hennessey').map((f) => f.displayName), ['Zach Hennessey']);
});

t('filter: matches full name, username, and handle', () => {
  assert.deepStrictEqual(S.filterFriends(FRIENDS, 'morgan').map((f) => f.userId), ['u-kit']);
  assert.deepStrictEqual(S.filterFriends(FRIENDS, 'AUDREYK').map((f) => f.userId), ['u-aud']);
  assert.deepStrictEqual(S.filterFriends(FRIENDS, 'scripps').map((f) => f.userId), ['u-scr']);
  assert.deepStrictEqual(S.filterFriends(FRIENDS, 'zhenn').map((f) => f.userId), ['u-zach']);
  assert.deepStrictEqual(S.filterFriends(FRIENDS, 'chen').map((f) => f.userId), ['u-mo']);
});

t('filter: no match returns an empty list', () => {
  assert.deepStrictEqual(S.filterFriends(FRIENDS, 'nobody-here'), []);
});

t('multi-select: toggle on and off', () => {
  let selected = [];
  selected = S.togglePick(selected, 'u-aud', { addedIds: [], rosterCount: 1, maxPlayers: 6 });
  assert.deepStrictEqual(selected, ['u-aud']);
  selected = S.togglePick(selected, 'u-scr', { addedIds: [], rosterCount: 1, maxPlayers: 6 });
  assert.deepStrictEqual(selected, ['u-aud', 'u-scr']);
  selected = S.togglePick(selected, 'u-aud', { addedIds: [], rosterCount: 1, maxPlayers: 6 });
  assert.deepStrictEqual(selected, ['u-scr']);
});

t('multi-select: selection persists across query changes', () => {
  let selected = [];
  const audreyHits = S.filterFriends(FRIENDS, 'Audrey');
  selected = S.togglePick(selected, audreyHits[0].userId, { addedIds: [], rosterCount: 1, maxPlayers: 8 });
  const scrippsHits = S.filterFriends(FRIENDS, 'Scripps');
  selected = S.togglePick(selected, scrippsHits[0].userId, { addedIds: [], rosterCount: 1, maxPlayers: 8 });
  assert.strictEqual(selected.length, 2);
  assert.ok(selected.includes('u-aud') && selected.includes('u-scr'));
  const still = S.filterFriends(FRIENDS, 'zzz');
  assert.deepStrictEqual(still, []);
  assert.deepStrictEqual(selected, ['u-aud', 'u-scr']);
});

t('duplicates: already-added friends cannot be selected', () => {
  const selected = S.togglePick([], 'u-scr', { addedIds: ['u-scr'], rosterCount: 2, maxPlayers: 6 });
  assert.deepStrictEqual(selected, []);
  const row = S.rowState(FRIENDS[1], { selectedIds: [], addedIds: ['u-scr'], rosterCount: 2, maxPlayers: 6 });
  assert.strictEqual(row.added, true);
  assert.strictEqual(row.disabled, true);
  assert.strictEqual(row.label, 'Added');
});

t('maxPlayers: further selections disable when the cap would be exceeded', () => {
  let selected = [];
  const opts = { addedIds: [], rosterCount: 3, maxPlayers: 4 };
  selected = S.togglePick(selected, 'u-aud', opts);
  assert.deepStrictEqual(selected, ['u-aud']);
  selected = S.togglePick(selected, 'u-kit', opts);
  assert.deepStrictEqual(selected, ['u-aud']);
  const blocked = S.rowState(FRIENDS[2], { selectedIds: selected, addedIds: [], rosterCount: 3, maxPlayers: 4 });
  assert.strictEqual(blocked.disabled, true);
  assert.strictEqual(blocked.capped, true);
  assert.strictEqual(S.capNote(4), 'Max 4 players for this game');
});

t('batch-add: selected friends join the roster and respect maxPlayers', () => {
  const plan = S.planBatchAdd({
    friends: FRIENDS,
    selectedIds: ['u-aud', 'u-scr', 'u-kit'],
    addedIds: ['u-dee'],
    rosterCount: 2,
    maxPlayers: 4
  });
  assert.deepStrictEqual(plan.add.map((f) => f.userId), ['u-aud', 'u-scr']);
  assert.strictEqual(plan.skippedDup, 0);
  assert.strictEqual(plan.capped, true);
});

t('batch-add: already-added friends are skipped', () => {
  const plan = S.planBatchAdd({
    friends: FRIENDS,
    selectedIds: ['u-scr', 'u-aud'],
    addedIds: ['u-scr'],
    rosterCount: 2,
    maxPlayers: 8
  });
  assert.deepStrictEqual(plan.add.map((f) => f.userId), ['u-aud']);
  assert.strictEqual(plan.skippedDup, 1);
  assert.strictEqual(plan.capped, false);
});

t('cta label: Add 1 friend / Add N friends', () => {
  assert.strictEqual(S.addLabel(1), 'Add 1 friend');
  assert.strictEqual(S.addLabel(2), 'Add 2 friends');
});

t('markup: QUICK-ADD FRIENDS has search, All friends sheet, and existing chips host', () => {
  const shell = read('v3/shell.html');
  assert.match(shell, /id="setup-friend-search"/);
  assert.match(shell, /placeholder="Search friends\.\.\."/);
  assert.match(shell, /id="setup-friend-picks"/);
  assert.match(shell, /id="setup-all-friends-sheet"/);
  assert.match(shell, /id="setup-all-friends-search"/);
  assert.match(shell, /openSetupAllFriends/);
});

t('engine wires search sync and batch add without changing chip 1-tap ids', () => {
  const engine = read('v3/engine.js');
  assert.match(engine, /TallyItSetupFriendSearch/);
  assert.match(engine, /addSetupFriendsBatch/);
  assert.match(engine, /toggleSetupFriend/);
  assert.match(engine, /setup-friend-picks/);
});

t('cache version is v86-ios-keyboard-stability-2026-12-24', () => {
  assert.match(read('sw.js'), /const CACHE_NAME = 'v86-ios-keyboard-stability-2026-12-24'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v86-ios-keyboard-stability-2026-12-24'/m);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

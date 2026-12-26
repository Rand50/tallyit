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

t('markup: both search wrappers keep the left magnifying glass icon', () => {
  const shell = read('v3/shell.html');
  const inline = shell.match(/id="setup-friend-search-wrap"[\s\S]*?<\/div>/);
  const sheet = shell.match(/id="setup-all-friends-sheet"[\s\S]*?id="setup-all-friends-search"/);
  assert.ok(inline && /class="sfs-search-ico"/.test(inline[0]) && /<circle cx="11" cy="11"/.test(inline[0]));
  assert.ok(sheet && /class="sfs-search-ico"/.test(sheet[0]) && /<circle cx="11" cy="11"/.test(sheet[0]));
});

t('engine wires search sync and batch add without changing chip 1-tap ids', () => {
  const engine = read('v3/engine.js');
  assert.match(engine, /TallyItSetupFriendSearch/);
  assert.match(engine, /addSetupFriendsBatch/);
  assert.match(engine, /toggleSetupFriend/);
  assert.match(engine, /setup-friend-picks/);
});

t('cache version is v105-play-menu-favorites-safearea-2026-12-25', () => {
  assert.match(read('sw.js'), /const CACHE_NAME = 'v105-play-menu-favorites-safearea-2026-12-25'/);
  assert.match(read('v3/build.py'), /^BUILD = 'v105-play-menu-favorites-safearea-2026-12-25'/m);
});

function makeClassList() {
  const set = new Set();
  return {
    toggle(name, force) {
      if (force === true) set.add(name);
      else if (force === false) set.delete(name);
      else if (set.has(name)) set.delete(name);
      else set.add(name);
    },
    contains(name) { return set.has(name); },
    add(name) { set.add(name); }
  };
}

function makeEl(id, tag) {
  const el = {
    id: id || '',
    tagName: String(tag || 'div').toUpperCase(),
    hidden: false,
    value: '',
    disabled: false,
    textContent: '',
    className: '',
    classList: makeClassList(),
    attributes: {},
    _listeners: {},
    _html: '',
    innerHTMLWrites: 0,
    setAttribute(k, v) { this.attributes[k] = String(v); },
    getAttribute(k) { return this.attributes[k]; },
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k); },
    addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); },
    dispatch(type) {
      const ev = { target: this, key: '', preventDefault() {} };
      (this._listeners[type] || []).forEach((fn) => fn(ev));
      (fakeDoc._listeners[type] || []).forEach((fn) => fn(ev));
    },
    focus() { fakeDoc.activeElement = this; },
    closest() { return null; }
  };
  Object.defineProperty(el, 'innerHTML', {
    get() { return el._html; },
    set(v) { el._html = String(v); el.innerHTMLWrites += 1; }
  });
  return el;
}

const fakeIds = [
  'setup-friend-search', 'setup-friend-search-clear', 'setup-friend-search-wrap',
  'setup-friend-picks', 'setup-friend-search-results', 'setup-friend-cta',
  'setup-friend-add', 'setup-friend-clear', 'setup-friend-cap',
  'setup-all-friends-sheet', 'setup-all-friends-search', 'setup-all-friends-search-clear',
  'setup-all-friends-results', 'setup-all-friends-cta', 'setup-all-friends-add',
  'setup-all-friends-clear', 'setup-all-friends-cap'
];
const fakeNodes = {};
fakeIds.forEach((id) => {
  fakeNodes[id] = makeEl(id, id.indexOf('search') !== -1 && id.indexOf('results') === -1 && id.indexOf('wrap') === -1 && id.indexOf('clear') === -1 ? 'input' : 'div');
});
const fakeDoc = {
  readyState: 'complete',
  activeElement: null,
  _listeners: {},
  getElementById(id) { return fakeNodes[id] || null; },
  addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); }
};

function loadSearchUi() {
  global.document = fakeDoc;
  global.window = global;
  global.setupFriendSearchContext = () => ({
    friends: FRIENDS,
    addedIds: [],
    rosterCount: 1,
    maxPlayers: 8
  });
  const resolved = require.resolve('../setup_friend_search.js');
  delete require.cache[resolved];
  return require('../setup_friend_search.js');
}

t('inline QUICK-ADD FRIENDS search keeps the same input node while typing', () => {
  const ui = loadSearchUi();
  ui._reset();
  ui.sync(global.setupFriendSearchContext());
  const input = fakeDoc.getElementById('setup-friend-search');
  const wrap = fakeDoc.getElementById('setup-friend-search-wrap');
  const results = fakeDoc.getElementById('setup-friend-search-results');
  input.focus();
  const wrapWrites = wrap.innerHTMLWrites;
  ['a', 'au', 'aud', 'audr'].forEach((q) => {
    input.value = q;
    input.dispatch('input');
    assert.strictEqual(fakeDoc.getElementById('setup-friend-search'), input);
    assert.strictEqual(fakeDoc.activeElement, input);
    assert.strictEqual(wrap.innerHTMLWrites, wrapWrites);
    assert.strictEqual(input.value, q);
  });
  assert.ok(results.innerHTMLWrites >= 1);
  assert.match(results.innerHTML, /Audrey K/);
});

t('All friends sheet search keeps the same input node while typing', () => {
  const ui = loadSearchUi();
  ui._reset();
  ui.openSheet();
  const input = fakeDoc.getElementById('setup-all-friends-search');
  const results = fakeDoc.getElementById('setup-all-friends-results');
  input.focus();
  ['a', 'au', 'aud', 'audr'].forEach((q) => {
    input.value = q;
    input.dispatch('input');
    assert.strictEqual(fakeDoc.getElementById('setup-all-friends-search'), input);
    assert.strictEqual(fakeDoc.activeElement, input);
    assert.strictEqual(input.value, q);
  });
  assert.match(results.innerHTML, /Audrey K/);
  assert.ok(results.innerHTMLWrites >= 1);
  assert.match(results.innerHTML, /Audrey K/);
});

t('css: both friend search inputs specify font-size >= 16px on mobile', () => {
  const css = read('v3/social.css');
  const shared = css.match(/\.sfs-search-input[\s\S]{0,180}\{[^}]+\}/);
  assert.ok(shared, 'missing .sfs-search-input rule');
  const sharedSize = shared[0].match(/font-size:\s*(\d+(?:\.\d+)?)px/);
  assert.ok(sharedSize && Number(sharedSize[1]) >= 16, 'shared search input font-size must be >= 16px');
  assert.match(css, /#setup-friend-search[\s\S]{0,240}font-size:\s*16px/);
  assert.match(css, /#setup-all-friends-search[\s\S]{0,240}font-size:\s*16px/);
  assert.match(css, /@media[^{]*(max-width:\s*1023px|pointer:\s*coarse)[\s\S]*?(#setup-friend-search|#setup-all-friends-search|\.sfs-search-input)[\s\S]{0,240}font-size:\s*16px/);
});

t('css: friend search results stay capped and do not anchor-scroll while filtering', () => {
  const css = read('v3/social.css');
  const block = css.match(/#setup-friend-search-results\s*\{[^}]+\}/);
  assert.ok(block, 'missing inline results rule');
  assert.match(block[0], /max-height:\s*220px/);
  assert.match(block[0], /overflow-anchor:\s*none/);
  assert.match(css, /@media \(min-width: 1024px\)[\s\S]*#setup-friend-search-results\s*\{[^}]*max-height:\s*100px/);
  const sheet = css.match(/#setup-all-friends-results\s*\{[^}]+\}/);
  assert.ok(sheet, 'missing All friends results rule');
  assert.match(sheet[0], /overflow-anchor:\s*none/);
  const ico = css.match(/\.sfs-search-ico\s*\{[^}]+\}/);
  assert.ok(ico, 'missing search icon rule');
  assert.match(ico[0], /z-index:\s*1/);
  assert.doesNotMatch(css, /#setup-friend-search,\s*#setup-all-friends-search\s*\{[^}]*transform:/);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

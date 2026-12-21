// Edit Name: validation, trim/40-char cap, signed-in save, server errors, local/signed-out saves,
// and immediate default-player propagation. Run: node v3/tests/display_name_tests.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let pass = 0, fail = 0;
const pending = [];
function t(name, fn) { pending.push([name, fn]); }

function memoryStorage() {
  const store = {};
  return {
    store,
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };
}

function loadSocial(opts) {
  opts = opts || {};
  const localStorage = memoryStorage();
  const calls = [];
  const user = opts.user === undefined ? { id: 'user-1', email: 'rand@example.com' } : opts.user;
  const sb = opts.noClient ? null : {
    auth: {
      getSession: async () => ({ data: { session: user ? { user } : null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
    },
    from: (table) => {
      const api = {
        update(vals) { api._vals = vals; calls.push({ table, vals }); return api; },
        eq() { return api; },
        select() { return api; },
        single: async () => {
          if (typeof opts.update === 'function') return opts.update(api._vals);
          return opts.update || { data: { id: user && user.id, display_name: api._vals.display_name, friend_code: 'RAND-4821', email: user && user.email }, error: null };
        }
      };
      return api;
    },
    rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } })
  };
  const win = {
    sb,
    localStorage,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
    setTimeout,
    clearTimeout,
    console,
    CustomEvent: function () {},
    document: { addEventListener() {}, readyState: 'complete' },
    navigator: {},
    location: { href: 'https://tallyit.fun/game_tracker.html', origin: 'https://tallyit.fun', pathname: '/game_tracker.html', search: '', hash: '' }
  };
  if (user) win.ScoreAuth = { getUser: async () => user };
  win.window = win;
  const ctx = vm.createContext(Object.assign({ window: win, console, setTimeout, clearTimeout, Promise, Date, Math, JSON, URL }, win));
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../social_auth.js'), 'utf8'), ctx);
  return { S: win.SocialAPI, calls, localStorage };
}

function loadUi() {
  const win = { document: { readyState: 'complete', getElementById() { return null; }, querySelector() { return null; }, addEventListener() {} } };
  win.window = win;
  const ctx = vm.createContext({ window: win, document: win.document, console });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../display_name.js'), 'utf8'), ctx);
  return win.TallyItDisplayName;
}

t('clean: trims and caps at 40', () => {
  const { S } = loadSocial();
  assert.strictEqual(S.cleanDisplayName('  Ada Lovelace  '), 'Ada Lovelace');
  assert.strictEqual(S.cleanDisplayName('x'.repeat(45)).length, 40);
  assert.strictEqual(S.cleanDisplayName('   '), '');
});

t('ui: empty name is rejected, hint appears near 40', () => {
  const U = loadUi();
  assert.strictEqual(U.validate('   '), 'Enter a name.');
  assert.strictEqual(U.validate(' Rand '), null);
  assert.strictEqual(U.clean('  Rand  '), 'Rand');
  assert.strictEqual(U.hintText('x'.repeat(31)), '');
  assert.strictEqual(U.hintText('x'.repeat(32)), '8 left');
  assert.strictEqual(U.hintText('x'.repeat(40)), '0 left');
});

t('signed-in save writes the trimmed name and updates the default player at once', async () => {
  const { S, calls } = loadSocial();
  const r = await S.updateDisplayName('  Rand W  ');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.local, false);
  assert.strictEqual(r.profile.display_name, 'Rand W');
  assert.strictEqual(calls[0].vals.display_name, 'Rand W');
  assert.strictEqual(S.getCachedProfile().display_name, 'Rand W');
  assert.strictEqual(S.getDefaultPlayer().name, 'Rand W');
});

t('signed-in save caps a long name at 40 before the server write', async () => {
  const { S, calls } = loadSocial();
  const r = await S.updateDisplayName('A'.repeat(50));
  assert.strictEqual(r.ok, true);
  assert.strictEqual(calls[0].vals.display_name.length, 40);
  assert.strictEqual(S.getDefaultPlayer().name.length, 40);
});

t('empty name is rejected and does not change the default player', async () => {
  const { S } = loadSocial();
  await S.updateDisplayName('Rand');
  const r = await S.updateDisplayName('   ');
  assert.strictEqual(r.ok, false);
  assert.match(r.error, /empty/i);
  assert.strictEqual(S.getDefaultPlayer().name, 'Rand');
});

t('server error is not reported as success and leaves the previous name', async () => {
  let mode = 'ok';
  const { S } = loadSocial({
    update: (vals) => mode === 'ok'
      ? { data: { id: 'user-1', display_name: vals.display_name, friend_code: 'RAND-4821' }, error: null }
      : { data: null, error: { code: '42501', message: 'permission denied for table profiles' } }
  });
  await S.updateDisplayName('Rand');
  mode = 'fail';
  const r = await S.updateDisplayName('Other');
  assert.strictEqual(r.ok, false);
  assert.match(r.error, /server/i);
  assert.match(r.warning, /permission denied/);
  assert.strictEqual(S.getDefaultPlayer().name, 'Rand');
});

t('network failure is not reported as a clean save', async () => {
  const { S } = loadSocial({
    update: () => { throw new Error('Failed to fetch'); }
  });
  const r = await S.updateDisplayName('Rand');
  assert.strictEqual(r.ok, false);
  assert.match(r.warning, /Failed to fetch/);
  assert.strictEqual(S.getDefaultPlayer(), null);
});

t('missing migration saves locally and updates the default player', async () => {
  const { S } = loadSocial({
    update: () => ({ data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.profiles' in the schema cache" } })
  });
  const r = await S.updateDisplayName('Local Rand');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.local, true);
  assert.strictEqual(r.isFallback, true);
  assert.strictEqual(S.getDefaultPlayer().name, 'Local Rand');
});

t('signed out saves a local display name and the default player updates at once', async () => {
  const { S, localStorage } = loadSocial({ user: null });
  const r = await S.updateDisplayName('  Pat  ');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.local, true);
  assert.strictEqual(r.profile.display_name, 'Pat');
  assert.strictEqual(S.getDefaultPlayer().name, 'Pat');
  assert.strictEqual(S.getLocalDisplayName(), 'Pat');
  const saved = JSON.parse(localStorage.getItem('gst_social_v1_anon_profile'));
  assert.strictEqual(saved.display_name, 'Pat');
});

t('sources: no emoji, 16px input, Save Name, Edit Name', () => {
  const js = fs.readFileSync(path.join(__dirname, '../display_name.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '../display_name.css'), 'utf8');
  const shell = fs.readFileSync(path.join(__dirname, '../shell.html'), 'utf8');
  const friends = fs.readFileSync(path.join(__dirname, '../friends_qr_markup.html'), 'utf8');
  const emoji = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
  assert.ok(!emoji.test(js) && !emoji.test(css) && !emoji.test(friends));
  assert.match(css, /#soc-display-name[\s\S]*font-size:\s*16px/);
  assert.match(friends, /Save Name/);
  assert.match(friends, /id="btn-edit-display-name"/);
  assert.match(shell, /Edit Name/);
  assert.ok(!/backdrop-filter\s*:\s*(?!none)/.test(css));
});

(async () => {
  for (const [name, fn] of pending) {
    try { await fn(); pass++; console.log('PASS', name); }
    catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
  }
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();

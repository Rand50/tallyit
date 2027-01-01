// v38 game feedback (UI): pure logic of v3/v38_feedback.js + the SocialAPI adapter in v3/social_auth.js (contract: docs/briefs/v38-game-feedback.md).
// Run: node v3/tests/v38_feedback_tests.js
const assert = require('assert'); const fs = require('fs'); const path = require('path'); const vm = require('vm');
const F = require('../v38_feedback.js');
let pass = 0, fail = 0; const pending = [];
function t(name, fn) { pending.push([name, fn]); }
const GAMES = ['flip7', '7wonders', 'carcassonne', 'catan', 'ohhell', 'hearts', 'nertz', 'rummikub', 'qwirkle', 'spoons', 'aeonsend', 'backgammon', 'tickettoride', 'terraformingmars', 'euchre', 'wingspan', 'harmonies', 'cascadia', 'azul', 'yahtzee', 'liarsdice', 'betweentwocities', 'betweentwocastles', 'wyrmspan', 'viticulture', 'libertalia', 'skyjo', 'other'];
const TABLES = { aeonsend: '#0e0c0a', backgammon: '#1a0e0a', tickettoride: '#120b08', terraformingmars: '#120b08', nertz: '#0c1d36' };
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(n >> 16 & 255) + 0.7152 * f(n >> 8 & 255) + 0.0722 * f(n & 255); };
const cr = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };

t('registry: all 25 games have a name and a full palette (surf, ink, muted, line, field, acc, accInk, head font)', () => {
  for (const g of GAMES) { const p = F.palette(g); assert.strictEqual(p.length, 9, g); assert.ok(F.gameName(g) && F.gameName(g) !== g, g); }
  assert.strictEqual(F.gameName('app'), 'TallyIt'); assert.strictEqual(F.gameName('catan'), 'Catan');
  assert.strictEqual(F.gameName('aeonsend'), "Aeon's End"); assert.strictEqual(F.gameName('backgammon'), 'Backgammon'); assert.strictEqual(F.gameName('tickettoride'), 'Ticket to Ride');
  assert.strictEqual(F.gameName('terraformingmars'), 'Terraforming Mars');
  assert.strictEqual(F.gameName('euchre'), 'Euchre');
  assert.strictEqual(F.gameName('wingspan'), 'Wingspan');
  assert.strictEqual(F.gameName('harmonies'), 'Harmonies');
  assert.strictEqual(F.gameName('cascadia'), 'Cascadia');
  assert.strictEqual(F.gameName('azul'), 'Azul');
  assert.strictEqual(F.gameName('yahtzee'), 'Yahtzee');
  assert.strictEqual(F.gameName('liarsdice'), "Liar's Dice");
  assert.strictEqual(F.gameName('betweentwocastles'), 'Between Two Castles');
  assert.strictEqual(F.gameName('betweentwocities'), 'Between Two Cities');
  assert.strictEqual(F.gameName('wyrmspan'), 'Wyrmspan');
  assert.strictEqual(F.gameName('viticulture'), 'Viticulture');
  assert.strictEqual(F.gameName('libertalia'), 'Libertalia');
});
t('registry: unknown keys fall back to the neutral app palette, never crash', () => {
  assert.deepStrictEqual(F.palette('notagame'), F.APP); assert.strictEqual(F.gameName('notagame'), 'notagame');
});
t('theme: icon accent >= 3:1 and label ink >= 4.5:1 on the button surface, every game and the app', () => {
  for (const g of GAMES.concat(['app'])) { const p = F.palette(g); const surf = p[1];
    if (/^#/.test(p[6]) && /^#/.test(surf)) assert.ok(cr(p[6], surf) >= 3, g + ' icon ' + cr(p[6], surf).toFixed(2));
    if (/^#/.test(p[2]) && /^#/.test(surf)) assert.ok(cr(p[2], surf) >= 4.5, g + ' ink ' + cr(p[2], surf).toFixed(2)); }
});
t('theme: dark tabletop games keep a visible chip edge (border or accent >= 3:1 against the table)', () => {
  for (const [g, table] of Object.entries(TABLES)) {
    const p = F.palette(g); const edge = /^#/.test(p[4]) ? p[4] : p[6];
    assert.ok(cr(edge, table) >= 3, g + ' edge ' + cr(edge, table).toFixed(2) + ' vs ' + table);
    assert.ok(cr(p[6], table) >= 3, g + ' accent ' + cr(p[6], table).toFixed(2) + ' vs ' + table);
  }
});
t('theme: chipVars / lsVars map the palette onto --fb-* and --ls-* tokens', () => {
  const c = F.chipVars('catan'), l = F.lsVars('catan'), p = F.palette('catan');
  assert.strictEqual(c['--fb-surf'], p[1]); assert.strictEqual(c['--fb-acc'], p[6]); assert.strictEqual(l['--ls-acc'], p[6]); assert.strictEqual(l['--ls-surf'], p[1]);
});
t('message: counts code points (emoji = 1), clamps at 500, counter copy', () => {
  assert.strictEqual(F.cpLen('ab🎲'), 3); assert.strictEqual(F.cpLen('x'.repeat(500) + '🎲'), 501);
  assert.strictEqual(F.cpLen(F.clampMsg('🎲'.repeat(600))), 500); assert.strictEqual(F.clampMsg('short'), 'short');
  assert.strictEqual(F.leftText(''), '500 characters left'); assert.strictEqual(F.leftText('x'.repeat(499)), '1 character left'); assert.strictEqual(F.leftText('x'.repeat(500)), '0 characters left');
});
t('payload: contract argument names, trimmed, key lower-cased, rating only 1-5 integers, game_id string or null', () => {
  const p = F.payload({ gameKey: ' Catan ', message: '  hi  ', rating: 4, build: 'v36', device: { w: 1 }, gameId: 12 });
  assert.deepStrictEqual(p, { p_game_key: 'catan', p_message: 'hi', p_rating: 4, p_build: 'v36', p_device: { w: 1 }, p_game_id: '12' });
  for (const r of [0, 6, 2.5, null, undefined, 'x']) assert.strictEqual(F.payload({ gameKey: 'catan', message: 'm', rating: r }).p_rating, null, String(r));
  assert.strictEqual(F.payload({ gameKey: 'app', message: 'm' }).p_game_id, null);
  assert.strictEqual(F.payload({ gameKey: 'app', message: 'm', build: 'b'.repeat(100) }).p_build.length, 80);
});
t('validate: mirrors the server (invalid_game_key, message_required, message_too_long)', () => {
  assert.strictEqual(F.validate({ gameKey: 'catan', message: 'ok' }), null); assert.strictEqual(F.validate({ gameKey: 'app', message: 'ok' }), null);
  assert.strictEqual(F.validate({ gameKey: '', message: 'ok' }), 'invalid_game_key'); assert.strictEqual(F.validate({ gameKey: 'Bad Key!', message: 'ok' }), 'invalid_game_key');
  assert.strictEqual(F.validate({ gameKey: 'catan', message: '   ' }), 'message_required');
  assert.strictEqual(F.validate({ gameKey: 'catan', message: '🎲'.repeat(501) }), 'message_too_long'); assert.strictEqual(F.validate({ gameKey: 'catan', message: '🎲'.repeat(500) }), null);
});
t('device: ua capped at 200, rounded sizes, dpr, standalone, lang; nothing else', () => {
  const d = F.device({ navigator: { userAgent: 'u'.repeat(300), language: 'en-US', standalone: true }, innerWidth: 402.4, innerHeight: 873.6, devicePixelRatio: 3, matchMedia: () => ({ matches: false }) });
  assert.deepStrictEqual(Object.keys(d).sort(), ['dpr', 'h', 'lang', 'standalone', 'ua', 'w']); assert.strictEqual(d.ua.length, 200); assert.strictEqual(d.w, 402); assert.strictEqual(d.h, 874); assert.strictEqual(d.standalone, true);
});
t('rate limit copy: retry_after_seconds -> "N h M min" / "N min" / "later today"', () => {
  assert.strictEqual(F.waitText(0), 'later today'); assert.strictEqual(F.waitText(59), '1 min'); assert.strictEqual(F.waitText(3600), '1 h'); assert.strictEqual(F.waitText(3700), '1 h 2 min'); assert.strictEqual(F.waitText(7199), '2 h');
});
t('first use: the hint flag is per user (and "anon" without one)', () => {
  assert.strictEqual(F.hintKey('u1'), 'tt-fb-hint-v1:u1'); assert.notStrictEqual(F.hintKey('u1'), F.hintKey('u2')); assert.strictEqual(F.hintKey(null), 'tt-fb-hint-v1:anon'); assert.strictEqual(F.HINT_MS, 4000);
});
t('place: right edge on the anchor right edge, 8px above its top', () => {
  assert.deepStrictEqual(F.place({ right: 390, top: 714 }, 402, 874), { right: 12, bottom: 168 }); assert.deepStrictEqual(F.place({ right: 500, top: 0 }, 402, 874), { right: 0, bottom: 882 });
});
t('needPad: room so the lowest row clears the button by the gap; 0 when it already clears; grow-only', () => {
  // vh 874, button top 662: the page must reach lb + 8 + 212
  assert.strictEqual(F.needPad({ lb: 600, gap: 8, vh: 874, chipTop: 662, docH: 874, cur: 0 }), 0); // short page, already clear (Carcassonne)
  assert.strictEqual(F.needPad({ lb: 1500, gap: 8, vh: 874, chipTop: 662, docH: 1600, cur: 0 }), 120); // long page: 1720 - 1600
  assert.strictEqual(F.needPad({ lb: 1500, gap: 8, vh: 874, chipTop: 662, docH: 1720, cur: 120 }), 120); // already applied: stays
  assert.strictEqual(F.needPad({ lb: 1400, gap: 8, vh: 874, chipTop: 662, docH: 1720, cur: 120 }), 120); // content shrank: no shrink inside one screen
});
t('probe classify: live answer / PGRST202 or 42883 = not migrated / network = unknown', () => {
  assert.strictEqual(F.classify({ data: { ok: false, error: 'invalid_game_key' }, error: null }), true);
  assert.strictEqual(F.classify({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }), false);
  assert.strictEqual(F.classify({ data: null, error: { code: '42883', message: 'function does not exist' } }), false);
  assert.strictEqual(F.classify({ data: null, error: { code: '', message: 'Failed to fetch' } }), null); assert.strictEqual(F.classify(null), null);
});
t('inbox copy: relative time and readable device line', () => {
  const now = Date.parse('2026-12-05T20:00:00Z');
  assert.strictEqual(F.relTime('2026-12-05T19:59:40Z', now), 'just now'); assert.strictEqual(F.relTime('2026-12-05T19:00:00Z', now), '1 h ago'); assert.strictEqual(F.relTime('2026-12-04T20:00:00Z', now), 'yesterday');
  assert.strictEqual(F.deviceText({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari', w: 402, h: 874, dpr: 3, standalone: true, lang: 'en-US' }), 'iPhone, Home Screen app, 402 \u00d7 874 @3x, en-US');
  assert.strictEqual(F.deviceText(null), 'Not sent');
});
t('copy: no emoji in any user-facing string the module builds', () => {
  const src = fs.readFileSync(path.join(__dirname, '../v38_feedback.js'), 'utf8');
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(src), 'emoji in v38_feedback.js');
});
// ---- SocialAPI adapter (social_auth.js), loaded in a sandbox with a fake Supabase client ----
function loadSocial(rpc) {
  const calls = []; const sb = { rpc: async (fn, args) => { calls.push({ fn, args: JSON.parse(JSON.stringify(args)) }); return rpc(fn, args); }, auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), getSession: async () => ({ data: { session: null } }) }, from: () => ({}) };
  const win = { sb, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setTimeout, clearTimeout, console, CustomEvent: function () {}, document: { addEventListener() {}, readyState: 'complete' }, navigator: {}, location: { href: '', origin: '', pathname: '' } };
  win.window = win; win.supabase = { createClient: () => sb };
  const ctx = vm.createContext(Object.assign({ window: win, console, setTimeout, clearTimeout, Promise, Date, Math, JSON }, win));
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../social_auth.js'), 'utf8'), ctx);
  return { S: win.SocialAPI, calls };
}
t('adapter: submitGameFeedback sends the contract args and returns the RPC answer', async () => {
  const { S, calls } = loadSocial(() => ({ data: { ok: true, id: 'x', created_at: 't', game_linked: false }, error: null }));
  const r = await S.submitGameFeedback({ gameKey: 'catan', message: 'm', rating: 4, build: 'b', device: { w: 1 }, gameId: null });
  assert.strictEqual(r.ok, true); assert.strictEqual(calls[0].fn, 'submit_game_feedback');
  assert.deepStrictEqual(calls[0].args, { p_game_key: 'catan', p_message: 'm', p_rating: 4, p_build: 'b', p_device: { w: 1 }, p_game_id: null });
});
t('adapter: PGRST202 -> {unavailable:true}; network -> {retry:true}; thrown -> {retry:true}; never throws', async () => {
  let mode = 'gone';
  const { S } = loadSocial(() => { if (mode === 'throw') throw new Error('boom'); return mode === 'gone' ? { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.admin_list_feedback' } } : { data: null, error: { code: '', message: 'Failed to fetch' } }; });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(await S.adminListFeedback({}))), { ok: false, unavailable: true }); // sandbox objects: compare by value
  mode = 'net'; const n = await S.adminUpdateFeedback('id', { status: 'read' }); assert.strictEqual(n.ok, false); assert.strictEqual(n.retry, true);
  mode = 'throw'; const th = await S.submitGameFeedback({ gameKey: 'app', message: 'm' }); assert.strictEqual(th.ok, false); assert.strictEqual(th.retry, true);
});
t('adapter: admin list / update argument names and defaults', async () => {
  const { S, calls } = loadSocial(() => ({ data: { ok: true }, error: null }));
  await S.adminListFeedback({ gameKey: 'catan', status: 'new' }); await S.adminUpdateFeedback('id1', { note: 'n' });
  assert.deepStrictEqual(calls[0].args, { p_game_key: 'catan', p_status: 'new', p_limit: 50, p_cursor: null });
  assert.deepStrictEqual(calls[1].args, { p_id: 'id1', p_status: null, p_admin_note: 'n' });
});

(async () => {
  for (const [name, fn] of pending) { try { await fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '-', e.message); } }
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();

// Auth gate suite (UI, Dec 5 2026). Real supabase-js from the CDN; every Supabase call goes to an in-test mock (nothing reaches production).
// Covers: fake / revoked / expired tokens, offline with and without a prior server verification, expired + offline (card, not blank),
// a 401 from a data call, A/B account swap, legacy unowned games (Keep / Not mine), pre-gate own games, ?claim= and ?addFriend= surviving sign-in.
// Run: cd pwtest && node auth_gate.js     (ROOT, PORT, CHROME_PATH, SHOTS=<dir> to also save the card / Keep-games shots)
const { chromium } = require('playwright-core');
const chromePath = require('./chrome_path');
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = process.env.ROOT || path.join(__dirname, '..'), PORT = +(process.env.PORT || 54411), SHOTS = process.env.SHOTS || '';
const REF = 'lezfdnqqfejqyxqwlcfg', SBKEY = `sb-${REF}-auth-token`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  const t = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp' }[path.extname(f)] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': t }); res.end(fs.readFileSync(f));
}).listen(PORT);

let pass = 0, fail = 0; const fails = [];
function ok(name, cond, extra) { if (cond) { pass++; console.log('  ok  ' + name); } else { fail++; fails.push(name); console.log('  FAIL ' + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } }

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const now = () => Math.floor(Date.now() / 1000);
const USERS = { A: { id: '11111111-1111-4111-8111-111111111111', email: 'a@example.com' }, B: { id: '22222222-2222-4222-8222-222222222222', email: 'b@example.com' }, X: { id: '99999999-9999-4999-8999-999999999999', email: 'fake@example.com' } };
const jwt = (who, exp, tag) => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: USERS[who].id, exp, role: 'authenticated', aud: 'authenticated', email: USERS[who].email, t: tag || '' }) + '.c2ln' + (tag || '');
const userJson = (who) => ({ id: USERS[who].id, aud: 'authenticated', role: 'authenticated', email: USERS[who].email, app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-11-01T00:00:00Z' });
function session(who, exp, tag) { return { access_token: jwt(who, exp, tag), refresh_token: 'ref-' + who + '-' + (tag || 'x'), token_type: 'bearer', expires_in: 3600, expires_at: exp, user: userJson(who) }; }

function mockServer() { return { valid: new Map(), refresh: new Map(), revoked: new Set(), offline: false, restRevoked: false, log: [] }; }
async function context(b, srv, vp = { width: 402, height: 874, s: 3 }, { offline = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.s, isMobile: vp.width < 1000, hasTouch: vp.width < 1000, serviceWorkers: 'block' });
  if (offline) await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => false }); });
  await ctx.route(`https://${REF}.supabase.co/**`, async (r) => {
    const q = r.request(), u = new URL(q.url()), auth = (await q.headerValue('authorization')) || '', tok = auth.replace(/^Bearer\s+/i, '');
    const body = q.postData() || '';
    srv.log.push(q.method() + ' ' + u.pathname + ' @' + (srv.valid.get(tok) || (tok.split('.').length === 3 ? 'jwt?' : 'anon')) + (body ? ' ' + body.slice(0, 160) : ''));
    if (srv.offline) return r.abort('internetdisconnected');
    const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const J = (status, obj) => r.fulfill({ status, contentType: 'application/json', headers: H, body: JSON.stringify(obj) });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: H, body: '' });
    if (u.pathname === '/auth/v1/user') {
      if (srv.revoked.has(tok)) return J(403, { code: 403, error_code: 'session_not_found', msg: 'Session from session_id claim in JWT does not exist' });
      const who = srv.valid.get(tok); return who ? J(200, userJson(who)) : J(403, { code: 403, error_code: 'bad_jwt', msg: 'invalid JWT: unable to parse or verify signature, token signature is invalid' });
    }
    if (u.pathname === '/auth/v1/token') {
      let rt = ''; try { rt = JSON.parse(body).refresh_token; } catch (_) {}
      const who = srv.refresh.get(rt);
      if (!who) return J(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' });
      const s = session(who, now() + 3600, 'r' + Date.now()); srv.valid.set(s.access_token, who); srv.refresh.set(s.refresh_token, who); return J(200, s);
    }
    if (u.pathname === '/auth/v1/logout') return r.fulfill({ status: 204, headers: H, body: '' });
    const known = srv.valid.has(tok) && !srv.revoked.has(tok) && !srv.restRevoked;
    if (!known && tok.split('.').length === 3) return J(401, { code: 'PGRST301', message: 'JWSInvalidSignature' });
    // v39 lockdown: preview_participant_claim is revoked from anon; only a signed-in user may preview a claim.
    if (u.pathname === '/rest/v1/rpc/preview_participant_claim' && !srv.valid.has(tok)) { srv.anonPreview = (srv.anonPreview || 0) + 1; return J(401, { code: '42501', message: 'permission denied for function preview_participant_claim' }); }
    if (u.pathname === '/rest/v1/rpc/preview_participant_claim') return J(200, { ok: true, status: 'open', participant_name: 'Sam', game_type: 'catan', version: 'Standard', ended_at: '2026-12-01T20:00:00Z', creator_name: 'Rand', expires_at: '2026-12-31T00:00:00Z' });
    if (u.pathname === '/rest/v1/rpc/suggest_my_unlinked_games') return J(200, []);
    if (/claim/.test(u.pathname)) return J(200, { ok: true, games: [], items: [] });
    if (u.pathname.startsWith('/rest/v1/rpc/')) return J(404, { code: 'PGRST202', message: 'Could not find the function (mock)' });
    if (q.method() === 'GET') return J(200, []);
    return J(201, []);
  });
  const P = await ctx.newPage(); const errs = []; P.on('pageerror', (e) => errs.push(e.message)); P.on('dialog', (d) => d.accept());
  return { ctx, P, errs };
}
const seedInit = (ctx, items) => ctx.addInitScript((items) => { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1'); for (const [k, v] of Object.entries(items)) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } }, items);
const vis = (P, sel) => P.evaluate((s) => { const e = document.querySelector(s); return !!(e && e.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) && e.getBoundingClientRect().height > 1); }, sel);
async function screen(P) {
  return P.evaluate(() => {
    const v = (s) => { const e = document.querySelector(s); return !!(e && e.checkVisibility({ checkVisibilityCSS: true }) && e.getBoundingClientRect().height > 1); };
    return { card: v('#login-view'), app: v('#app-shell'), keep: v('#ag-keep'), msg: (document.getElementById('login-msg') || {}).textContent || '', blank: !v('#login-view') && !v('#app-shell') && !v('#ag-keep'),
      sessionsVisible: window.TallyItSessions ? window.TallyItSessions.listActiveSessions().length : -1, token: Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)),
      guard: window.TallyAuthGuard ? window.TallyAuthGuard.isVerified() : null, view: (document.querySelector('#app-shell .view.active') || {}).id || '',
      home: (document.getElementById('view-new') || {}).innerText ? document.getElementById('view-new').innerText.slice(0, 120).replace(/\s+/g, ' ') : '' };
  });
}
const guardViol = []; let guardChecks = 0;
function guardInv(s) { guardChecks++; if ((s.app && s.guard !== true) || ((s.card || s.keep) && !s.app && s.guard !== false)) guardViol.push(s); return s; }
async function waitSettled(P, ms = 9000) { const t0 = Date.now(); let s; while (Date.now() - t0 < ms) { s = await screen(P); if ((s.card && !/Checking/.test(s.msg)) || s.app || s.keep) return guardInv(s); await sleep(200); } return s; }
const TRACKER = (p = '') => `http://localhost:${PORT}/game_tracker.html${p}`;
async function startCustomGame(P) {
  const before = await P.evaluate(() => window.TallyItSessions.listActiveSessions().map((x) => x.id));
  await P.evaluate(() => { showView('new'); quickStart('other'); }); await sleep(400);
  await P.evaluate(() => startGame()); await sleep(900);
  await P.evaluate(() => { try { customSetScore(0, 7); } catch (_) {} showView('new'); }); await sleep(600);
  const after = await P.evaluate(() => window.TallyItSessions.listActiveSessions().map((x) => x.id));
  return after.find((id) => !before.includes(id)) || null;
}
async function shot(P, name) { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await P.screenshot({ path: path.join(SHOTS, name + '.png') }); }
const SHOT_VPS = [{ n: 'phone402', width: 402, height: 874, s: 3 }, { n: 'ipadP', width: 820, height: 1180, s: 2 }, { n: 'desk', width: 1440, height: 900, s: 1 }];
const legacySeed = () => {
  const t = '2026-11-20T19:00:00.000Z';
  return {
    tallyit_active_sessions_v1: JSON.stringify([{ id: 'sess_legacy1', gameKey: 'other', gameName: 'Custom', startedAt: t, updatedAt: t, playersSummary: 'Gary, Pat', leaderText: 'Gary 9', roundLabel: 'Round 2',
      snapshot: { id: 'sess_legacy1', sessionId: 'sess_legacy1', type: 'other', version: 'Standard', players: [{ name: 'Gary', score: 9 }, { name: 'Pat', score: 4 }], rounds: [], startTime: t } }]),
    tallyit_focused_session_id_v1: 'sess_legacy1',
    gst_cache: JSON.stringify({ userId: null, players: ['Gary', 'Pat'], history: [{ id: 'guest-old-1', type: 'other', version: 'Standard', players: [{ name: 'Gary', score: 12 }, { name: 'Pat', score: 3 }], winner: 'Gary', startTime: '2026-11-01T19:00:00Z', endTime: '2026-11-01T20:00:00Z' }], pendingSync: false })
  };
};
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const want = (n) => !ONLY || ONLY.has(String(n));

(async () => {
  const b = await chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox'] });
  if (want(1)) { console.log('1. fake / revoked / expired tokens (online)');
  { const srv = mockServer(); const { ctx, P } = await context(b, srv);
    await seedInit(ctx, { ...legacySeed(), [SBKEY]: session('X', now() + 7200, 'fake') });
    await P.goto(TRACKER()); const s = await waitSettled(P);
    ok('fake unexpired token: sign-in card, app hidden', s.card && !s.app, s); ok('fake token: "sign-in has ended" message', /sign-in has ended/.test(s.msg), s.msg);
    ok('fake token: removed from this browser', !s.token); ok('fake token: no local game visible', s.sessionsVisible === 0, s.sessionsVisible);
    ok('fake token: server was asked (/auth/v1/user)', srv.log.some((l) => l.startsWith('GET /auth/v1/user')));
    // v26_backend.js has its own onAuthStateChange listener (favorites refresh on SIGNED_IN); it is rejected by the server (401) and draws nothing.
    ok('fake token: no data call before the verdict except the favorites adapter\'s own listener', !srv.log.some((l) => /\/rest\/v1\//.test(l) && !/rpc\/get_my_favorites/.test(l)), srv.log);
    await shot(P, 'card-session-ended-phone402'); await ctx.close(); }
  { const srv = mockServer(); const s0 = session('A', now() + 7200, 'rev'); srv.valid.set(s0.access_token, 'A'); srv.revoked.add(s0.access_token);
    const { ctx, P } = await context(b, srv); await seedInit(ctx, { [SBKEY]: s0, tallyit_auth_verified_v1: { userId: USERS.A.id, at: Date.now() - 3600e3 } });
    await P.goto(TRACKER()); const s = await waitSettled(P);
    ok('revoked token: card, app hidden', s.card && !s.app, s); ok('revoked token: message + token cleared', /sign-in has ended/.test(s.msg) && !s.token, s);
    ok('revoked token: offline-grace marker cleared', await P.evaluate(() => !localStorage.getItem('tallyit_auth_verified_v1'))); await ctx.close(); }
  { const srv = mockServer(); const { ctx, P } = await context(b, srv); await seedInit(ctx, { [SBKEY]: session('A', now() - 7200, 'exp') });
    await P.goto(TRACKER()); const s = await waitSettled(P);
    ok('expired token, refresh refused: card, not blank', s.card && !s.app && !s.blank, s); await ctx.close(); }
  { const srv = mockServer(); const s0 = session('A', now() - 7200, 'exp2'); srv.refresh.set(s0.refresh_token, 'A');
    const { ctx, P } = await context(b, srv); await seedInit(ctx, { [SBKEY]: s0 });
    await P.goto(TRACKER()); const s = await waitSettled(P);
    ok('expired token, refresh accepted: app opens', s.app && !s.card, s);
    ok('verified marker stored for the user', await P.evaluate((id) => (JSON.parse(localStorage.getItem('tallyit_auth_verified_v1') || '{}').userId === id), USERS.A.id)); await ctx.close(); } }

  if (want(2)) { console.log('2. valid session online, then a 401 from a data call');
  { const srv = mockServer(); const s0 = session('A', now() + 7200, 'ok'); srv.valid.set(s0.access_token, 'A');
    const { ctx, P } = await context(b, srv); await seedInit(ctx, { [SBKEY]: s0 });
    await P.goto(TRACKER()); let s = await waitSettled(P);
    ok('valid session: app opens', s.app && !s.card, s);
    srv.revoked.add(s0.access_token);
    await P.evaluate(() => { showView('social'); try { refreshSocial(true); } catch (_) {} }); await sleep(3500); s = await screen(P);
    ok('401 from a data call + server confirms: signed out locally, card shows', s.card && !s.app && !s.token, s);
    ok('after 401 sign-out: "sign-in has ended"', /sign-in has ended/.test(s.msg), s.msg); await ctx.close(); }
  { const srv = mockServer(); const s0 = session('A', now() + 7200, 'ok401'); srv.valid.set(s0.access_token, 'A');
    const { ctx, P } = await context(b, srv); await seedInit(ctx, { [SBKEY]: s0 });
    await P.goto(TRACKER()); await waitSettled(P); srv.restRevoked = true;
    await P.evaluate(() => { showView('social'); try { refreshSocial(true); } catch (_) {} }); await sleep(3000); const s = await screen(P);
    ok('401 from a data call but the server still accepts the user: stays signed in', s.app && !s.card, s); await ctx.close(); } }

  if (want(3)) { console.log('3. offline');
  { const srv = mockServer(); srv.offline = true; const { ctx, P } = await context(b, srv, undefined, { offline: true });
    await seedInit(ctx, { [SBKEY]: session('A', now() + 7200, 'off1'), tallyit_auth_verified_v1: { userId: USERS.A.id, at: Date.now() - 5 * 86400e3 } });
    await P.goto(TRACKER()); const s = await waitSettled(P);
    ok('offline + verified on this device 5 days ago: app opens (grace)', s.app && !s.card, s); await ctx.close(); }
  { const srv = mockServer(); srv.offline = true; const { ctx, P } = await context(b, srv, undefined, { offline: true });
    await seedInit(ctx, { ...legacySeed(), [SBKEY]: session('A', now() + 7200, 'off2') });
    await P.goto(TRACKER()); const s = await waitSettled(P);
    ok('offline, never verified here: card with offline message', s.card && !s.app && /offline/i.test(s.msg), s);
    ok('offline, never verified: token kept for when the network is back', s.token); ok('offline card: no local game visible', s.sessionsVisible === 0);
    await shot(P, 'card-offline-phone402'); await ctx.close(); }
  { const srv = mockServer(); srv.offline = true; const { ctx, P } = await context(b, srv, undefined, { offline: true });
    await seedInit(ctx, { [SBKEY]: session('A', now() + 7200, 'off3'), tallyit_auth_verified_v1: { userId: USERS.A.id, at: Date.now() - 31 * 86400e3 } });
    await P.goto(TRACKER()); const s = await waitSettled(P);
    ok('offline, verified 31 days ago: card (grace expired)', s.card && !s.app, s); await ctx.close(); }
  { const srv = mockServer(); srv.offline = true; const { ctx, P } = await context(b, srv, undefined, { offline: true });
    await seedInit(ctx, { [SBKEY]: session('A', now() + 7200, 'off4'), tallyit_auth_verified_v1: { userId: USERS.B.id, at: Date.now() - 3600e3 } });
    await P.goto(TRACKER()); const s = await waitSettled(P);
    ok('offline, verified marker is another account: card', s.card && !s.app, s); await ctx.close(); }
  { const srv = mockServer(); srv.offline = true; const { ctx, P } = await context(b, srv, undefined, { offline: true });
    await seedInit(ctx, { [SBKEY]: session('A', now() - 7200, 'off5') });
    const t0 = Date.now(); await P.goto(TRACKER()); const s = await waitSettled(P);
    ok('expired + offline (navigator offline), never verified: card, not blank', s.card && !s.blank && !s.app && /offline/i.test(s.msg), s);
    ok('expired + offline: card within 2.5s', Date.now() - t0 < 2500, Date.now() - t0); await ctx.close(); }
  { const srv = mockServer(); srv.offline = true; const { ctx, P } = await context(b, srv);
    await seedInit(ctx, { [SBKEY]: session('A', now() - 7200, 'off6') });
    await P.goto(TRACKER()); await sleep(1500); const mid = await screen(P);
    ok('expired + network down: "Checking your sign-in…" card while it waits (not blank)', mid.card && !mid.blank, mid);
    const s = await waitSettled(P, 10000);
    ok('expired + network down, never verified: card with a message within the 6s budget', s.card && !s.app && /couldn.t check|offline/i.test(s.msg), s); await ctx.close(); }
  { const srv = mockServer(); srv.offline = true; const { ctx, P } = await context(b, srv, undefined, { offline: true });
    await seedInit(ctx, { [SBKEY]: session('A', now() - 7200, 'off7'), tallyit_auth_verified_v1: { userId: USERS.A.id, at: Date.now() - 2 * 86400e3 } });
    await P.goto(TRACKER()); const s = await waitSettled(P);
    ok('expired + offline, verified 2 days ago: app opens (offline grace)', s.app && !s.card, s); await ctx.close(); } }

  if (want(4)) { console.log('4. A/B account swap on one device');
  { const srv = mockServer(); const sa = session('A', now() + 7200, 'swA'), sbb = session('B', now() + 7200, 'swB'); srv.valid.set(sa.access_token, 'A'); srv.valid.set(sbb.access_token, 'B');
    const { ctx, P } = await context(b, srv); await seedInit(ctx, { [SBKEY]: sa });
    await P.goto(TRACKER()); await waitSettled(P); const idA = await startCustomGame(P);
    let s = await screen(P); ok('A: own game in progress', s.sessionsVisible === 1 && /IN PROGRESS/i.test(s.home), s);
    await P.evaluate(() => signOut()); await sleep(1500); s = await screen(P);
    ok('A signed out: card, no local game visible', s.card && !s.app && s.sessionsVisible === 0, s);
    ok('A signed out: A\'s game still stored on the device', !!idA && await P.evaluate((id) => (localStorage.getItem('tallyit_active_sessions_v1') || '').includes(id), idA));
    await P.evaluate(([k, v]) => localStorage.setItem(k, v), [SBKEY, JSON.stringify(sbb)]); await P.reload(); await waitSettled(P); await sleep(800); s = await screen(P);
    ok('B signs in: app opens, A\'s game hidden', s.app && s.sessionsVisible === 0 && !/IN PROGRESS/i.test(s.home), s);
    ok('B: A\'s game namespaced, not deleted', await P.evaluate((a) => (localStorage.getItem('tallyit_local_stash_v1:' + a[0]) || '').includes(a[1]), [USERS.A.id, idA]));
    ok('B: no Keep-games prompt for another account\'s games', !s.keep);
    const idB = await startCustomGame(P); s = await screen(P); ok('B: own game only', s.sessionsVisible === 1, s.sessionsVisible);
    await P.evaluate(() => signOut()); await sleep(1200);
    await P.evaluate(([k, v]) => localStorage.setItem(k, v), [SBKEY, JSON.stringify(sa)]); await P.reload(); await waitSettled(P); await sleep(800); s = await screen(P);
    const ids = await P.evaluate(() => window.TallyItSessions.listActiveSessions().map((x) => x.id));
    ok('A signs back in: A\'s game is back, B\'s hidden', s.app && ids.length === 1 && ids[0] === idA && idA !== idB, { ids, idA, idB });
    ok('every visible session is tagged with its owner', await P.evaluate((id) => window.TallyItSessions.listActiveSessions().every((x) => x.ownerId === id), USERS.A.id));
    ok('A\'s cache tagged with A', await P.evaluate((id) => JSON.parse(localStorage.getItem('gst_cache') || '{}').userId === id, USERS.A.id));
    ok('B\'s game namespaced under B', !!idB && await P.evaluate((a) => (localStorage.getItem('tallyit_local_stash_v1:' + a[0]) || '').includes(a[1]), [USERS.B.id, idB]));
    await ctx.close(); } }

  if (want(5)) { console.log('5. legacy unowned games (pre-gate guest data)');
  for (const choice of ['keep', 'dismiss']) {
    const srv = mockServer(); const s0 = session('A', now() + 7200, 'lg' + choice); srv.valid.set(s0.access_token, 'A');
    const { ctx, P } = await context(b, srv); await seedInit(ctx, { ...legacySeed(), [SBKEY]: s0 });
    await P.goto(TRACKER()); let s = await waitSettled(P);
    ok(`[${choice}] Keep-games card shows before the app`, s.keep && !s.app && !s.card, s);
    const txt = await P.evaluate(() => (document.getElementById('ag-keep') || {}).innerText || '');
    ok(`[${choice}] card copy names 2 games (1 in progress, 1 finished)`, /Keep these 2 games\?/.test(txt) && /1 game in progress and 1 finished game/.test(txt.replace(/\s+/g, ' ')), txt);
    ok(`[${choice}] card is a dialog (role=dialog aria-modal)`, await P.evaluate(() => { const e = document.getElementById('ag-keep'); return !!e && e.getAttribute('role') === 'dialog' && e.getAttribute('aria-modal') === 'true'; }));
    ok(`[${choice}] card buttons >= 44px`, await P.evaluate(() => { const bs = [...document.querySelectorAll('#ag-keep button')]; return bs.length === 2 && bs.every((x) => x.getBoundingClientRect().height >= 44); }));
    if (choice === 'keep') await shot(P, 'keep-games-phone402');
    await P.click(`#ag-keep [data-ag="${choice}"]`).catch(() => {}); await sleep(1800); s = await screen(P);
    ok(`[${choice}] app opens after the choice`, s.app && !s.keep, s);
    if (choice === 'keep') {
      ok('[keep] legacy in-progress game now visible to A', s.sessionsVisible === 1 && /IN PROGRESS/i.test(s.home), s);
      const c = await P.evaluate(() => JSON.parse(localStorage.getItem('gst_cache') || '{}'));
      ok('[keep] legacy finished game in A\'s cache', c.userId === USERS.A.id && (c.history || []).some((g) => g.id === 'guest-old-1'), { u: c.userId, n: (c.history || []).length, p: c.pendingSync });
      ok('[keep] History sync sent it (score_history upsert)', srv.log.some((l) => /POST \/rest\/v1\/score_history/.test(l) && /guest-old-1/.test(l)), srv.log.filter((l) => /score_history/.test(l)));
      ok('[keep] unowned stash removed', await P.evaluate(() => !localStorage.getItem('tallyit_local_stash_v1:__unowned')));
    } else {
      ok('[dismiss] legacy games stay hidden from A', s.sessionsVisible === 0 && !/IN PROGRESS/i.test(s.home), s);
      ok('[dismiss] legacy games kept on the device (unowned stash)', await P.evaluate(() => (localStorage.getItem('tallyit_local_stash_v1:__unowned') || '').includes('guest-old-1')));
      await P.reload(); s = await waitSettled(P); ok('[dismiss] not asked again after reload', s.app && !s.keep, s);
    }
    await ctx.close();
  }
  { const srv = mockServer(); const s0 = session('A', now() + 7200, 'own'); srv.valid.set(s0.access_token, 'A');
    const seed = legacySeed(); const c = JSON.parse(seed.gst_cache); c.userId = USERS.A.id; seed.gst_cache = JSON.stringify(c);
    const { ctx, P } = await context(b, srv); await seedInit(ctx, { ...seed, [SBKEY]: s0 });
    await P.goto(TRACKER()); const s = await waitSettled(P); await sleep(600); const s2 = await screen(P);
    ok('pre-gate games of the same account: no prompt, games visible', s.app && !s.keep && s2.sessionsVisible === 1, s2); await ctx.close(); }
  { const srv = mockServer(); const { ctx, P } = await context(b, srv); await seedInit(ctx, legacySeed());
    await P.goto(TRACKER()); const s = await waitSettled(P);
    ok('signed out with legacy games: only the card, no game visible', s.card && !s.app && !s.keep && s.sessionsVisible === 0, s); await ctx.close(); } }

  if (want(6)) { console.log('6. claim and friend links survive sign-in');
  { const srv = mockServer(); const { ctx, P } = await context(b, srv);
    await P.goto(`http://localhost:${PORT}/index.html?claim=Clm7xQ2pLr9sT4vW8yZ1aB`); let s = await waitSettled(P);
    ok('?claim= signed out: card only', s.card && !s.app, s);
    await sleep(800);
    ok('claim (v39): signed out, no preview_participant_claim request is sent', !srv.log.some((l) => /preview_participant_claim/.test(l)) && !srv.anonPreview, srv.log.filter((l) => /rpc/.test(l)));
    ok('claim (v39): signed out, the token waits in gst_v24_pending_claim', await P.evaluate(() => (localStorage.getItem('gst_v24_pending_claim') || sessionStorage.getItem('gst_v24_pending_claim') || '').includes('Clm7xQ2pLr9sT4vW8yZ1aB')));
    const s0 = session('A', now() + 7200, 'clm'); srv.valid.set(s0.access_token, 'A');
    await P.goto('about:blank'); await P.goto(TRACKER(`#access_token=${s0.access_token}&refresh_token=${s0.refresh_token}&expires_in=3600&expires_at=${s0.expires_at}&token_type=bearer`)); await waitSettled(P); await sleep(2500);
    ok('claim: signed in via the auth redirect, app opens', (await screen(P)).app);
    ok('claim: code survives sign-in (preview_participant_claim called with it)', srv.log.some((l) => /preview_participant_claim/.test(l) && /Clm7xQ2pLr9sT4vW8yZ1aB/.test(l)), srv.log.filter((l) => /rpc/.test(l)).slice(0, 8));
    { const iUser = srv.log.findIndex((l) => /\/auth\/v1\/user @A/.test(l)), iPrev = srv.log.findIndex((l) => /preview_participant_claim/.test(l));
      ok('claim (v39): sequence is sign-in, server-verified (getUser), THEN preview with the user token', iUser >= 0 && iPrev > iUser && / @A /.test(srv.log[iPrev]) && !srv.anonPreview, { iUser, iPrev, prev: srv.log[iPrev] }); }
    ok('claim: claim sheet opens', await vis(P, '#v24-claim-sheet'));
    ok('claim: auth tokens stripped from the URL', !/access_token/.test(await P.evaluate(() => location.href))); await ctx.close(); }
  { const srv = mockServer(); const { ctx, P } = await context(b, srv);
    await P.goto(TRACKER('#history')); const s = await waitSettled(P);
    ok('guard: #history signed out shows only the card, guard false', s.card && !s.app && s.guard === false, s);
    const s0 = session('A', now() + 7200, 'dl'); await P.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [SBKEY, s0]);
    srv.valid.set(s0.access_token, 'A'); await P.reload(); const s1 = await waitSettled(P); await sleep(1500); const s2 = await screen(P);
    ok('guard: after server verify, setVerified(true) and the #history deep link opens', s1.app && s2.guard === true && s2.view === 'view-history', s2);
    await P.evaluate(() => window.signOut()); await sleep(1200); const s3 = await screen(P);
    ok('guard: sign-out sets the guard false and shows the card', s3.card && !s3.app && s3.guard === false, s3); await ctx.close(); }
  { const srv = mockServer(); const { ctx, P } = await context(b, srv);
    await P.goto(TRACKER('?addFriend=TESTCODE')); const s = await waitSettled(P);
    ok('?addFriend= signed out: card only', s.card && !s.app, s);
    const s0 = session('B', now() + 7200, 'frd'); srv.valid.set(s0.access_token, 'B');
    await P.goto('about:blank'); await P.goto(TRACKER(`#access_token=${s0.access_token}&refresh_token=${s0.refresh_token}&expires_in=3600&expires_at=${s0.expires_at}&token_type=bearer`)); await waitSettled(P); await sleep(3000);
    ok('friend: invite survives sign-in (friend lookup sent with the code)', srv.log.some((l) => /rpc\/(lookup_profile|send_friend_request)/.test(l) && /TESTCODE/.test(l)), srv.log.filter((l) => /rpc/.test(l)).slice(0, 10));
    ok('friend: pending invite consumed', await P.evaluate(() => !localStorage.getItem('gst_pending_add_friend_v1'))); await ctx.close(); } }

  if (want(7) && SHOTS) { console.log('7. shots (card states + Keep-games) at phone402, iPad, desk');
  for (const vp of SHOT_VPS) {
    { const srv = mockServer(); srv.offline = true; const { ctx, P } = await context(b, srv, vp, { offline: true }); await seedInit(ctx, { [SBKEY]: session('A', now() + 7200, 'so') });
      await P.goto(TRACKER()); await waitSettled(P); await shot(P, `card-offline-${vp.n}`); ok(`shot offline ${vp.n}: no sideways scroll`, await P.evaluate(() => document.documentElement.scrollWidth === innerWidth)); await ctx.close(); }
    { const srv = mockServer(); const { ctx, P } = await context(b, srv, vp); await seedInit(ctx, { [SBKEY]: session('X', now() + 7200, 'se') });
      await P.goto(TRACKER()); await waitSettled(P); await shot(P, `card-session-expired-${vp.n}`); ok(`shot session ended ${vp.n}: card + message`, /sign-in has ended/.test((await screen(P)).msg)); await ctx.close(); }
    { const srv = mockServer(); const s0 = session('A', now() + 7200, 'sk'); srv.valid.set(s0.access_token, 'A'); const { ctx, P } = await context(b, srv, vp); await seedInit(ctx, { ...legacySeed(), [SBKEY]: s0 });
      await P.goto(TRACKER()); await waitSettled(P); await shot(P, `keep-games-${vp.n}`); ok(`shot keep ${vp.n}: no sideways scroll`, await P.evaluate(() => document.documentElement.scrollWidth === innerWidth)); await ctx.close(); }
  } }
  ok(`guard: TallyAuthGuard.isVerified() matches the screen in every settled state (${guardChecks} checks)`, guardChecks > 0 && guardViol.length === 0, guardViol.slice(0, 3));
  await b.close();
  console.log(fail ? `${fail} FAILED (${pass} passed): ${fails.join(' | ')}` : `ALL PASSED (${pass})`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

// v57 Rematch + Activity Inbox visual check.
// Usage: cd pwtest && node v57_rematch_activity.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const T = require('./v30_seed.js');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = +(process.env.PORT || 54657);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

const MOCK_SOCIAL = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');
const MOCK_FEED = MOCK_SOCIAL + '\n' + fs.readFileSync(path.join(__dirname, 'mock-v30.js'), 'utf8');

const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push(`${c ? 'PASS' : 'FAIL'} ${n}${!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 800) : ''}`);
  if (!c) failed++;
  console.log((c ? 'PASS' : 'FAIL') + ' ' + n);
};

const VPS = [
  { n: 'iphone402', file: 'iphone402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipad820', file: 'ipad820', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desktop1440', file: 'desktop1440', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 },
];

const ME = T.ME, AUD = 'aaaaaaaa-2222-4000-8000-000000000002', ZED = 'aaaaaaaa-3333-4000-8000-000000000003';
const CHRISTIAN = 'aaaaaaaa-5555-4000-8000-000000000005';

function activitySeed() {
  const s = T.feedSeed();
  const d = s.sdb;
  d.profiles.push({ id: CHRISTIAN, display_name: 'Christian', email: 'christian@example.com', friend_code: 'CHR-2201' });
  d.friendships.push({ id: 'f-c', requester_id: ME, addressee_id: CHRISTIAN, status: 'accepted', created_at: T.iso ? T.iso(80) : new Date(Date.now() - 80 * 3600e3).toISOString(), updated_at: new Date().toISOString() });
  const now = Date.now();
  const iso = (ms) => new Date(now - ms).toISOString();
  const catan = d.games.find((g) => g.created_by === ME && g.game_type === 'catan' && g.is_posted);
  const nertzId = 'bbbbbbbb-0000-4000-8000-000000000057';
  d.games.push({
    id: nertzId, client_game_id: 'cg-57-nertz', created_by: ME, game_type: 'nertz', version: 'Standard (to 100)',
    winner: 'Rand', started_at: iso(3 * 3600e3), ended_at: iso(2.2 * 3600e3), created_at: iso(2.2 * 3600e3),
    is_posted: true, posted_at: iso(2.1 * 3600e3), has_note: false, has_photo: false,
    payload: { players: [{ name: 'Rand', score: 104 }, { name: 'Christian', score: 97 }], rounds: [] }
  });
  d.game_participants.push(
    { id: 'p-57-n0', game_id: nertzId, user_id: ME, display_name: 'Rand', score: 104, is_winner: true, seat_order: 0 },
    { id: 'p-57-n1', game_id: nertzId, user_id: CHRISTIAN, display_name: 'Christian', score: 97, is_winner: false, seat_order: 1 }
  );
  if (catan) {
    catan.posted_at = iso(20 * 60e3);
    catan.ended_at = iso(25 * 60e3);
  }
  const qwirkle = d.games.find((g) => g.game_type === 'qwirkle' && g.created_by === AUD);
  if (qwirkle) {
    qwirkle.posted_at = iso(26 * 3600e3);
    qwirkle.ended_at = iso(27 * 3600e3);
  }
  const v40 = {
    reactions: catan ? [{ game_id: catan.id, user_id: AUD, reaction: 'trophy', created_at: iso(12 * 60e3) }] : [],
    comments: [{ id: 'c-57-1', game_id: nertzId, user_id: CHRISTIAN, body: 'Wild comeback', created_at: iso(2 * 3600e3) }]
  };
  return { s, v40 };
}

async function overflow(P) {
  return P.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

async function openRematch(browser, vp) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: vp.m, hasTouch: vp.m });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK_SOCIAL }));
  const P = await ctx.newPage();
  const errs = [];
  P.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  P.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  P.on('dialog', (d) => d.accept());
  const cdp = await ctx.newCDPSession(P);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top || 0, bottom: vp.bottom || 0, left: 0, right: 0 } });
  await P.goto('http://localhost:' + PORT + '/game_tracker.html', { waitUntil: 'networkidle' });
  await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
  await L.sleep(1400);
  return { ctx, P, errs };
}

async function openActivity(browser, vp, seed) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: vp.m, hasTouch: vp.m });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK_FEED }));
  await ctx.addInitScript(T.init, [seed.s, true, true]);
  await ctx.addInitScript((db) => {
    sessionStorage.setItem('__v40', 'on');
    sessionStorage.setItem('__v40db', JSON.stringify(db));
    localStorage.removeItem('tally_activity_seen_at');
  }, seed.v40);
  const P = await ctx.newPage();
  const errs = [];
  P.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  P.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  P.on('dialog', (d) => d.accept());
  const cdp = await ctx.newCDPSession(P);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top || 0, bottom: vp.bottom || 0, left: 0, right: 0 } });
  await P.goto('http://localhost:' + PORT + '/game_tracker.html', { waitUntil: 'networkidle' });
  await P.evaluate((u) => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: u, email: 'rand@example.com' } }), ME);
  await L.sleep(1800);
  return { ctx, P, errs };
}

(async () => {
  const server = L.serve(ROOT, PORT);
  const browser = await chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });

  for (const vp of VPS) {
    const { ctx, P, errs } = await openRematch(browser, vp);
    await P.evaluate(() => {
      window.showView('new');
      window.quickStart('catan');
    });
    await L.sleep(400);
    await P.evaluate(() => {
      const names = ['Audrey', 'Kit'];
      names.forEach((nm) => {
        const chips = [...document.querySelectorAll('#player-chips .player-chip')];
        if (chips.some((c) => c.textContent.includes(nm))) return;
        const i = document.getElementById('new-player-name');
        if (i) { i.value = nm; window.addPlayer(); }
      });
      const sel = document.getElementById('version-select');
      if (sel) { sel.value = 'Cities & Knights (to 13 VP)'; sel.dispatchEvent(new Event('change')); }
    });
    await L.sleep(200);
    await P.evaluate(() => window.startGame());
    await L.sleep(500);
    await P.evaluate(() => window.TallyLogSheet && TallyLogSheet.logGame());
    await L.sleep(800);
    await P.evaluate(() => window.showView('history'));
    await L.sleep(500);
    await P.click('#history-list .v27-hl-card');
    await P.waitForSelector('#v26-hist-sheet:not([hidden]) [data-tt-rematch]', { timeout: 8000 });
    await L.sleep(450);
    const rematch = await P.evaluate(() => {
      const btn = document.querySelector('#v26-hist-sheet [data-tt-rematch]');
      const r = btn ? btn.getBoundingClientRect() : null;
      return {
        text: btn ? btn.textContent.trim() : '',
        h: r ? Math.round(r.height) : 0,
        w: r ? Math.round(r.width) : 0,
        overflow: document.documentElement.scrollWidth - window.innerWidth
      };
    });
    check(vp.n + ' History detail shows Rematch', rematch.text === 'Rematch' && rematch.h >= 44 && rematch.overflow <= 0, rematch);
    await P.screenshot({ path: path.join(OUT, 'v57_rematch_' + vp.file + '.png'), fullPage: false });

    await P.click('#v26-hist-sheet [data-tt-rematch]');
    await L.sleep(700);
    const started = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      return g ? {
        type: g.type,
        version: g.version,
        scores: (g.players || []).map((p) => p.score),
        names: (g.players || []).map((p) => p.name),
        rounds: (g.rounds || []).length,
        board: !!(g.meta && g.meta.catanBoard),
        dice: !!(g.meta && g.meta.diceStats)
      } : null;
    });
    check(vp.n + ' Rematch starts a fresh Catan C&K game', !!(started && started.type === 'catan' && /Cities/.test(started.version || '') && started.scores.every((n) => n === 0) && started.rounds === 0 && started.dice === false), started);
    check(vp.n + ' rematch flow has no page errors', errs.length === 0, errs);
    await ctx.close();
  }

  const seed = activitySeed();
  for (const vp of VPS) {
    const { ctx, P, errs } = await openActivity(browser, vp, seed);
    await P.waitForSelector('#btn-activity', { timeout: 8000 });
    const bell = await P.evaluate(() => {
      const b = document.getElementById('btn-activity');
      const r = b.getBoundingClientRect();
      const menu = document.getElementById('btn-header-menu').getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), leftOfMenu: r.right <= menu.left + 1, overflow: document.documentElement.scrollWidth - window.innerWidth };
    });
    check(vp.n + ' activity button is 44px and sits before Account', bell.w >= 44 && bell.h >= 44 && bell.leftOfMenu && bell.overflow <= 0, bell);
    await P.click('#btn-activity');
    await P.waitForSelector('#tt-act-sheet:not([hidden]) .tt-act-item', { timeout: 10000 });
    await L.sleep(400);
    const inbox = await P.evaluate(() => {
      const lines = [...document.querySelectorAll('#tt-act-sheet .tt-act-line')].map((e) => e.textContent.replace(/\s+/g, ' ').trim());
      const sheet = document.getElementById('tt-act-sheet');
      return {
        lines,
        hidden: !sheet || sheet.hidden,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        empty: !!document.querySelector('#tt-act-sheet .tt-act-empty')
      };
    });
    const joined = inbox.lines.join(' | ');
    check(vp.n + ' Activity lists reaction, comment, and logged-with-you', /Audrey reacted Trophy/.test(joined) && /commented on your Nertz/.test(joined) && /logged Qwirkle with you/.test(joined) && inbox.overflow <= 0, inbox);
    await P.screenshot({ path: path.join(OUT, 'v57_activity_' + vp.file + '.png'), fullPage: false });
    check(vp.n + ' activity flow has no page errors', errs.filter((e) => !/favicon|404/.test(e)).length === 0, errs);
    await ctx.close();
  }

  await browser.close();
  server.close();
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

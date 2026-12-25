// Live Table Scoreboard QA: host Extras sheet + guest ?join= view at 4 sizes.
// ROOT=<repo> PORT=<port> OUT=<shots> node live_table_qa.js
const { chromium } = require('playwright-core');
const chromePath = require('./chrome_path');
const fs = require('fs'), path = require('path'), http = require('http');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54796);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: 'phone402', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 0 },
  { n: 'phone402-pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipad', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const ROOM = {
  room_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  code: 'K7MP2Q',
  status: 'open',
  version: 1,
  expires_at: '2026-12-26T04:00:00.000Z',
  game_type: 'catan',
  updated_at: '2026-12-25T16:00:00.000Z',
  snapshot: {
    gameTitle: 'Catan',
    gameType: 'catan',
    roundLabel: 'Turn 2',
    status: 'open',
    updatedAt: '2026-12-25T16:00:00.000Z',
    players: [
      { name: 'Rand', score: 6, place: 1, isWinner: true, status: 'winner' },
      { name: 'Audrey', score: 4, place: 2, isWinner: false, status: 'playing' }
    ]
  }
};

let pass = 0, fail = 0;
const fails = [];
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  ok  ' + name); }
  else { fail++; fails.push(name); console.log('  FAIL ' + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra).slice(0, 500) : '')); }
}

http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  const t = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': t });
  res.end(fs.readFileSync(f));
}).listen(PORT);

const MOCK = `
(function(){
  const listeners = [];
  const ROOM = ${JSON.stringify(ROOM)};
  window.__liveJoinCalls = 0;
  window.__liveMode = 'open';
  function sess(){ try { return JSON.parse(sessionStorage.getItem('__mock_session')); } catch(_) { return null; } }
  function setSess(s){ if (s) sessionStorage.setItem('__mock_session', JSON.stringify(s)); else sessionStorage.removeItem('__mock_session'); }
  function tallyTestAuth(on) {
    try { if (window.TallyAuthGuard && window.TallyAuthGuard.setVerified) window.TallyAuthGuard.setVerified(!!on); } catch (_) {}
  }
  window.__fireAuth = function(evt, s){
    tallyTestAuth(!(evt === 'SIGNED_OUT' || !s));
    setSess(s);
    listeners.forEach(cb => cb(evt, s));
  };
  (function armGuard() {
    var n = 0, t = setInterval(function () {
      n++;
      if (window.TallyAuthGuard && window.TallyAuthGuard.setVerified) {
        if (!window.TallyAuthGuard.__testArmed) {
          window.TallyAuthGuard.__testArmed = 1;
          var join = /[?&]join=/.test(location.search);
          window.TallyAuthGuard.setVerified(!join);
        }
        clearInterval(t);
      } else if (n > 200) clearInterval(t);
    }, 0);
  })();
  function channel() {
    const api = {
      on(){ return api; },
      subscribe(cb){ if (cb) setTimeout(() => cb('SUBSCRIBED'), 0); return api; },
      track(){ return Promise.resolve('ok'); },
      send(){ return Promise.resolve('ok'); },
      presenceState(){ return {}; }
    };
    return api;
  }
  window.supabase = {
    createClient() {
      return {
        auth: {
          getSession: async () => ({ data: { session: sess() }, error: null }),
          getUser: async () => ({ data: { user: sess() && sess().user }, error: sess() ? null : { message: 'no' } }),
          onAuthStateChange(cb){ listeners.push(cb); setTimeout(() => cb('INITIAL_SESSION', sess()), 0); return { data: { subscription: { unsubscribe(){} } } }; },
          signOut: async () => { setSess(null); listeners.forEach(cb => cb('SIGNED_OUT', null)); return { error: null }; },
          signInWithOAuth: async () => ({ error: null }),
          signInWithOtp: async () => ({ error: null })
        },
        rpc: async (name, args) => {
          window.__rpcCalls = (window.__rpcCalls || []).concat([{ name, args }]);
          if (name === 'live_table_create') return { data: { room_id: ROOM.room_id, code: ROOM.code, status: 'open', version: 1, expires_at: ROOM.expires_at }, error: null };
          if (name === 'live_table_publish') return { data: { room_id: ROOM.room_id, code: ROOM.code, status: 'open', version: 2, expires_at: ROOM.expires_at }, error: null };
          if (name === 'live_table_end') return { data: { room_id: ROOM.room_id, code: ROOM.code, status: 'ended', version: 3, expires_at: ROOM.expires_at }, error: null };
          if (name === 'live_table_join') {
            window.__liveJoinCalls++;
            const code = String((args && args.p_code) || '').toUpperCase();
            if (window.__liveMode === 'missing' || code !== 'K7MP2Q') return { data: null, error: { message: 'not_found', code: 'P0002' } };
            const ended = window.__liveMode === 'ended';
            const snap = Object.assign({}, ROOM.snapshot, { status: ended ? 'ended' : 'open', roundLabel: ended ? 'Final' : ROOM.snapshot.roundLabel });
            if (window.__liveMode === 'updated') snap.players = [{ name: 'Rand', score: 8, place: 1, isWinner: true, status: 'winner' }, { name: 'Audrey', score: 4, place: 2, isWinner: false, status: 'playing' }];
            return { data: { room_id: ROOM.room_id, code: ROOM.code, game_type: 'catan', snapshot: snap, status: ended ? 'ended' : 'open', version: ROOM.version, updated_at: ROOM.updated_at }, error: null };
          }
          return { data: null, error: { code: 'PGRST202', message: 'Could not find the function (mock)' } };
        },
        from(){ const api = { select(){return api;}, insert(){return api;}, update(){return api;}, upsert(){return api;}, delete(){return api;}, eq(){return api;}, neq(){return api;}, in(){return api;}, or(){return api;}, order(){return api;}, limit(){return api;}, single(){return api;}, maybeSingle(){return api;}, then(res){ return Promise.resolve({ data: [], error: null }).then(res); } }; return api; },
        channel,
        removeChannel(){}
      };
    }
  };
})();
`;

function relLuminance(rgb) {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}
function parseRgb(s) {
  const m = String(s).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
function contrast(a, b) {
  const L1 = relLuminance(a), L2 = relLuminance(b);
  const hi = Math.max(L1, L2), lo = Math.min(L1, L2);
  return (hi + 0.05) / (lo + 0.05);
}

async function contrastOf(P, sel) {
  return P.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { color: cs.color, bg: cs.backgroundColor, text: (el.textContent || '').trim().slice(0, 40) };
  }, sel);
}

async function openPage(b, vp, url) {
  const ctx = await b.newContext({
    viewport: { width: vp.w, height: vp.h },
    deviceScaleFactor: vp.s,
    isMobile: vp.m,
    hasTouch: vp.m,
    serviceWorkers: 'block'
  });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
  const P = await ctx.newPage();
  const errs = [];
  P.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  P.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const cdp = await ctx.newCDPSession(P);
  const inset = async () => { await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top || 0, bottom: vp.bottom || 0, left: 0, right: 0 } }); };
  await inset();
  await P.goto(url, { waitUntil: 'domcontentloaded' });
  await inset();
  if (vp.top === 62) {
    await P.evaluate(() => { document.documentElement.style.setProperty('--tt-sat', '62px'); });
  }
  return { ctx, P, errs, cdp };
}

async function overflow(P) {
  return P.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1
  }));
}

async function startCatan(P) {
  await P.evaluate(() => {
    if (window.discardGame) window.discardGame();
    window.showView('new');
  });
  await P.waitForTimeout(250);
  await P.evaluate(() => { if (window.selectGame) window.selectGame('catan'); });
  await P.waitForTimeout(300);
  for (const name of ['Rand', 'Audrey', 'Sam']) {
    const has = await P.evaluate((nm) => [...document.querySelectorAll('#player-chips .player-chip')].some((c) => c.textContent.includes(nm)), name);
    if (!has) {
      await P.fill('#new-player-name', name);
      await P.click('#btn-add-player');
      await P.waitForTimeout(80);
    }
  }
  await P.evaluate(() => {
    const btn = document.getElementById('btn-v21-start-scoring');
    if (btn && !btn.disabled) btn.click();
    else if (window.startGame) window.startGame();
  });
  await P.waitForTimeout(800);
}

(async () => {
  const b = await chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox'] });
  try {
    for (const vp of VPS) {
      console.log('== host', vp.n);
      const host = await openPage(b, vp, `http://localhost:${PORT}/game_tracker.html`);
      await host.P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
      await host.P.waitForTimeout(1200);
      await startCatan(host.P);
      const extrasVis = await host.P.evaluate(() => {
        const btn = document.getElementById('btn-extras');
        return !!(btn && btn.offsetParent !== null);
      });
      check(vp.n + ' extras button visible', extrasVis);
      await host.P.click('#btn-extras');
      await host.P.waitForTimeout(200);
      const liveItem = await host.P.evaluate(() => {
        const menu = document.getElementById('tt-extras-menu');
        const btn = menu && menu.querySelector('[data-ex="live-table"]');
        return { text: menu ? menu.textContent : '', has: !!btn, floating: !!document.querySelector('#view-active .lt-fab, .lt-float') };
      });
      check(vp.n + ' Extras contains Live Table', liveItem.has && /Live Table/.test(liveItem.text), liveItem);
      check(vp.n + ' no floating Live Table button', !liveItem.floating);
      await host.P.click('[data-ex="live-table"]');
      await host.P.waitForTimeout(500);
      const sheet = await host.P.evaluate(() => {
        const el = document.getElementById('lt-host-sheet');
        const card = document.querySelector('.lt-sheet-card');
        const qr = document.getElementById('lt-host-qr');
        const code = document.getElementById('lt-host-code');
        const copy = el && [...el.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Copy');
        const share = el && [...el.querySelectorAll('button')].some((b) => /share link/i.test(b.textContent));
        const svg = qr && qr.querySelector('path');
        const r = el && !el.hidden ? el.getBoundingClientRect() : null;
        const bg = card ? getComputedStyle(card).backgroundColor : '';
        return {
          open: !!(el && !el.hidden),
          code: code ? code.textContent.trim() : '',
          qr: !!(qr && qr.querySelector('svg')),
          qrNavy: !!(svg && /#12233d/i.test(svg.getAttribute('fill') || '')),
          copy, share,
          cream: /253,\s*248,\s*236/.test(bg),
          help: !!(el && /No account needed/.test(el.textContent || '')),
          box: r ? { l: r.left, r: r.right, w: r.width } : null
        };
      });
      check(vp.n + ' host sheet open with QR and K7MP2Q', sheet.open && sheet.qr && sheet.qrNavy && /K\s*7\s*M\s*P\s*2\s*Q/.test(sheet.code) && sheet.copy && sheet.share && sheet.cream && sheet.help, sheet);
      const ov = await overflow(host.P);
      check(vp.n + ' host sheet 0 overflow', !ov.overflow, ov);
      const codeC = await contrastOf(host.P, '#lt-host-code');
      const codeRgb = codeC && parseRgb(codeC.color);
      const cardBg = await host.P.evaluate(() => getComputedStyle(document.querySelector('.lt-sheet-card')).backgroundColor);
      const bgRgb = parseRgb(cardBg);
      check(vp.n + ' host code contrast >= 4.5', !!(codeRgb && bgRgb && contrast(codeRgb, bgRgb) >= 4.5), { codeC, cardBg, ratio: codeRgb && bgRgb ? contrast(codeRgb, bgRgb) : null });
      try { await host.P.screenshot({ path: path.join(OUT, 'live_table_host_' + vp.n + '.png'), fullPage: false }); } catch (e) { console.warn('shot host', vp.n, e.message); }
      await host.P.click('[data-lt="copy"]');
      await host.P.waitForTimeout(150);
      const copied = await host.P.evaluate(() => (document.getElementById('lt-host-fine') || {}).textContent || '');
      check(vp.n + ' copy shows Link copied', /Link copied/.test(copied), copied);
      await host.P.click('[data-lt="close"]');
      await host.P.waitForTimeout(150);
      await host.P.click('#btn-extras');
      await host.P.waitForTimeout(150);
      await host.P.click('[data-ex="live-table"]');
      await host.P.waitForTimeout(400);
      const reset = await host.P.evaluate(() => (document.getElementById('lt-host-fine') || {}).textContent || '');
      check(vp.n + ' copy state resets when sheet reopens', reset === '', reset);
      await host.P.click('[data-lt="end"]');
      await host.P.waitForTimeout(250);
      const endedHost = await host.P.evaluate(() => {
        const endBtn = document.getElementById('lt-host-end');
        const doneBtn = document.getElementById('lt-host-done');
        const status = (document.getElementById('lt-host-status') || {}).textContent || '';
        const vis = (e) => !!(e && !e.hidden && getComputedStyle(e).display !== 'none');
        return { endHidden: !vis(endBtn), done: vis(doneBtn), status };
      });
      check(vp.n + ' End Live Table swaps to Done', endedHost.endHidden && endedHost.done && /Final/.test(endedHost.status), endedHost);
      check(vp.n + ' host 0 console/page errors', host.errs.length === 0, host.errs);
      await host.ctx.close();

      console.log('== guest live', vp.n);
      const guest = await openPage(b, vp, `http://localhost:${PORT}/game_tracker.html?join=K7MP2Q`);
      await guest.P.waitForTimeout(900);
      const g1 = await guest.P.evaluate(() => {
        const login = document.getElementById('login-view');
        const guestEl = document.getElementById('lt-guest');
        const vis = (e) => !!(e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 1);
        const bg = guestEl ? getComputedStyle(guestEl).backgroundColor : '';
        return {
          login: vis(login),
          guest: vis(guestEl),
          game: (document.getElementById('lt-guest-kicker') || {}).textContent || '',
          hero: (document.getElementById('lt-guest-hero') || {}).textContent || '',
          code: (document.getElementById('lt-guest-code') || {}).textContent || '',
          pill: (document.getElementById('lt-guest-pill') || {}).textContent || '',
          rows: document.querySelectorAll('#lt-guest-board .lt-row').length,
          lead: !!document.querySelector('#lt-guest-board .lt-row.is-lead'),
          save: !!document.querySelector('[data-ltg="save"]'),
          teal: /47,\s*179,\s*172/.test(bg),
          cream: /253,\s*248,\s*236/.test(getComputedStyle(document.querySelector('#lt-guest-board .lt-row') || document.body).backgroundColor)
        };
      });
      check(vp.n + ' unauthenticated ?join= bypasses sign-in', g1.guest && !g1.login, g1);
      check(vp.n + ' live scoreboard renders', /Catan/.test(g1.game) && /K7MP2Q/.test(g1.code) && /LIVE/.test(g1.pill) && /Live Scores/i.test(g1.hero) && g1.rows === 2 && g1.lead && g1.save && g1.teal && g1.cream, g1);
      const ovg = await overflow(guest.P);
      check(vp.n + ' guest live 0 overflow', !ovg.overflow, ovg);
      const nameC = await contrastOf(guest.P, '#lt-guest-board .lt-name');
      const rowBg = await guest.P.evaluate(() => getComputedStyle(document.querySelector('#lt-guest-board .lt-row')).backgroundColor);
      check(vp.n + ' guest name contrast >= 4.5', !!(nameC && parseRgb(nameC.color) && parseRgb(rowBg) && contrast(parseRgb(nameC.color), parseRgb(rowBg)) >= 4.5), { nameC, rowBg });
      const scoreC = await contrastOf(guest.P, '#lt-guest-board .lt-row.is-lead .lt-score');
      check(vp.n + ' leader score contrast >= 4.5', !!(scoreC && parseRgb(scoreC.color) && parseRgb(rowBg) && contrast(parseRgb(scoreC.color), parseRgb(rowBg)) >= 4.5), { scoreC, rowBg });
      const heroC = await contrastOf(guest.P, '#lt-guest-hero');
      const tealBg = await guest.P.evaluate(() => getComputedStyle(document.getElementById('lt-guest')).backgroundColor);
      check(vp.n + ' guest hero contrast >= 4.5 on teal', !!(heroC && parseRgb(heroC.color) && parseRgb(tealBg) && contrast(parseRgb(heroC.color), parseRgb(tealBg)) >= 4.5), { heroC, tealBg });
      try { await guest.P.screenshot({ path: path.join(OUT, 'live_table_guest_' + vp.n + '.png'), fullPage: false }); } catch (e) { console.warn('shot guest', vp.n, e.message); }

      await guest.P.evaluate(() => { window.__liveMode = 'updated'; });
      await guest.P.waitForTimeout(5200);
      const updated = await guest.P.evaluate(() => (document.querySelector('#lt-guest-board .lt-score') || {}).textContent || '');
      check(vp.n + ' guest poll updates score', updated === '8', updated);

      await guest.P.evaluate(() => { window.__liveMode = 'ended'; });
      await guest.P.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await guest.P.waitForTimeout(400);
      const fin = await guest.P.evaluate(() => ({
        pill: (document.getElementById('lt-guest-pill') || {}).textContent || '',
        hero: (document.getElementById('lt-guest-hero') || {}).textContent || '',
        save: !!(document.querySelector('[data-ltg="save"]') && !document.querySelector('[data-ltg="save"]').disabled),
        saveText: ((document.querySelector('[data-ltg="save"]') || {}).textContent || '')
      }));
      check(vp.n + ' final state shows Save to my History', /FINAL/.test(fin.pill) && /Final Scores/i.test(fin.hero) && fin.save && /Save to my History/i.test(fin.saveText), fin);
      try { await guest.P.screenshot({ path: path.join(OUT, 'live_table_guest_final_' + vp.n + '.png'), fullPage: false }); } catch (e) { console.warn('shot final', vp.n, e.message); }
      check(vp.n + ' guest 0 console/page errors', guest.errs.filter((e) => !/PGRST202|not_found/.test(e)).length === 0, guest.errs);
      await guest.ctx.close();

      console.log('== guest missing', vp.n);
      const miss = await openPage(b, vp, `http://localhost:${PORT}/game_tracker.html?join=ZZZZZZ`);
      await miss.P.evaluate(() => { window.__liveMode = 'missing'; });
      await miss.P.waitForTimeout(800);
      const err = await miss.P.evaluate(() => {
        const e = document.getElementById('lt-guest-error');
        const login = document.getElementById('login-view');
        const vis = (el) => !!(el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 1);
        const guestEl = document.getElementById('lt-guest');
        const bg = guestEl ? getComputedStyle(guestEl).backgroundColor : '';
        return { err: vis(e), text: e ? e.textContent : '', login: vis(login), btn: !!(e && e.querySelector('a')), teal: /47,\s*179,\s*172/.test(bg) };
      });
      check(vp.n + ' invalid code friendly state', err.err && /ended or wasn't found/.test(err.text) && err.btn && !err.login && err.teal, err);
      const ovm = await overflow(miss.P);
      check(vp.n + ' missing 0 overflow', !ovm.overflow, ovm);
      try { await miss.P.screenshot({ path: path.join(OUT, 'live_table_missing_' + vp.n + '.png'), fullPage: false }); } catch (e) { console.warn('shot missing', vp.n, e.message); }
      await miss.ctx.close();
    }

    console.log('== normal signed-out visit');
    const gate = await openPage(b, VPS[0], `http://localhost:${PORT}/game_tracker.html`);
    await gate.P.waitForTimeout(1200);
    const gs = await gate.P.evaluate(() => {
      const login = document.getElementById('login-view');
      const app = document.getElementById('app-shell');
      const vis = (el) => !!(el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 1);
      return { login: vis(login), app: vis(app), guest: vis(document.getElementById('lt-guest')) };
    });
    check('unauthenticated / still shows sign-in gate', gs.login && !gs.app && !gs.guest, gs);
    try { await gate.P.screenshot({ path: path.join(OUT, 'live_table_signin_gate.png'), fullPage: false }); } catch (e) { console.warn('shot gate', e.message); }
    await gate.ctx.close();
  } finally {
    await b.close();
  }
  console.log(fail ? fail + ' FAILED' : 'ALL PASSED', '(' + pass + ' passed)');
  if (fails.length) console.log(fails.join('\n'));
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

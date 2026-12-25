// Live Table host sheet error UI: failed live_table_create must hide blank QR/live
// controls and offer Try Again. Chromium + WebKit at iPhone PWA, iPad, Desktop.
// ROOT=<repo> PORT=<port> OUT=<shots> node live_table_error_ui.js
'use strict';
const { chromium, webkit } = require('playwright-core');
const chromePath = require('./chrome_path');
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54811);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: 'iphone-pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipad', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const ROOM = {
  room_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  code: 'K7MP2Q',
  status: 'open',
  version: 1,
  expires_at: '2026-12-26T04:00:00.000Z'
};

let pass = 0, fail = 0;
const fails = [];
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  ok  ' + name); }
  else { fail++; fails.push(name); console.log('  FAIL ' + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra).slice(0, 700) : '')); }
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
  window.__liveCreateFail = true;
  window.__liveCreateDelay = 280;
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
          window.TallyAuthGuard.setVerified(true);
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
          if (name === 'live_table_create') {
            await new Promise((r) => setTimeout(r, window.__liveCreateDelay || 0));
            if (window.__liveCreateFail) return { data: null, error: { message: 'function gen_random_bytes(integer) does not exist', code: '42883' } };
            return { data: { room_id: ROOM.room_id, code: ROOM.code, status: 'open', version: 1, expires_at: ROOM.expires_at }, error: null };
          }
          if (name === 'live_table_publish') return { data: { room_id: ROOM.room_id, code: ROOM.code, status: 'open', version: 2, expires_at: ROOM.expires_at }, error: null };
          if (name === 'live_table_end') return { data: { room_id: ROOM.room_id, code: ROOM.code, status: 'ended', version: 3, expires_at: ROOM.expires_at }, error: null };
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


async function openPage(browser, engine, vp, url) {
  const ctx = await browser.newContext({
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
  if (engine === 'chromium') {
    try {
      const cdp = await ctx.newCDPSession(P);
      const inset = async () => { await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top || 0, bottom: vp.bottom || 0, left: 0, right: 0 } }); };
      await inset();
      await P.goto(url, { waitUntil: 'domcontentloaded' });
      await inset();
    } catch (_) {
      await P.goto(url, { waitUntil: 'domcontentloaded' });
    }
  } else {
    await P.goto(url, { waitUntil: 'domcontentloaded' });
  }
  if (vp.top === 62) {
    await P.evaluate(() => { document.documentElement.style.setProperty('--tt-sat', '62px'); });
  }
  return { ctx, P, errs };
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

async function hostState(P) {
  return P.evaluate(() => {
    const vis = (el) => !!(el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 1 && el.getBoundingClientRect().width > 1);
    const sheet = document.getElementById('lt-host-sheet');
    const live = document.getElementById('lt-host-live');
    const err = document.getElementById('lt-host-error');
    const loading = document.getElementById('lt-host-loading');
    const qr = document.getElementById('lt-host-qr');
    const status = document.getElementById('lt-host-status');
    const endBtn = document.getElementById('lt-host-end');
    const retry = document.querySelector('[data-lt="retry"]');
    const code = document.getElementById('lt-host-code');
    const link = document.getElementById('lt-host-link');
    const liveText = ((status && status.textContent) || '') + ' ' + ((sheet && sheet.textContent) || '');
    return {
      sheetOpen: vis(sheet),
      sheetLock: document.documentElement.classList.contains('tt-sheet-open'),
      live: vis(live),
      error: vis(err),
      loading: vis(loading),
      retry: vis(retry) && /Try Again/i.test((retry && retry.textContent) || ''),
      qrVisible: vis(qr),
      qrBox: qr ? qr.getBoundingClientRect() : null,
      statusVisible: vis(status),
      statusText: (status && status.textContent) || '',
      liveDot: vis(status) && /LIVE/i.test((status && status.textContent) || ''),
      endVisible: vis(endBtn),
      code: (code && code.textContent) || '',
      link: (link && link.textContent) || '',
      qrSvg: !!(qr && qr.querySelector('svg')),
      liveText
    };
  });
}

async function launchEngine(engine) {
  if (engine === 'chromium') {
    return chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox'] });
  }
  return webkit.launch();
}

(async () => {
  try {
    for (const engine of ['chromium', 'webkit']) {
      const browser = await launchEngine(engine);
      try {
        for (const vp of VPS) {
          const tag = engine + ' ' + vp.n;
          console.log('==', tag);
          const host = await openPage(browser, engine, vp, `http://localhost:${PORT}/game_tracker.html`);
          await host.P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
          await host.P.waitForTimeout(1200);
          await startCatan(host.P);
          await host.P.evaluate(() => { window.__liveCreateFail = true; window.__liveCreateDelay = 320; });
          await host.P.click('#btn-extras');
          await host.P.waitForTimeout(200);
          await host.P.click('[data-ex="live-table"]');
          await host.P.waitForTimeout(80);
          const loading = await hostState(host.P);
          check(tag + ' loading hides blank QR and live status', loading.sheetOpen && loading.loading && !loading.live && !loading.qrVisible && !loading.liveDot && !loading.endVisible, loading);
          await host.P.waitForTimeout(500);
          const err = await hostState(host.P);
          check(tag + ' create failure shows error + Try Again', err.sheetOpen && err.error && err.retry && err.sheetLock, err);
          check(tag + ' create failure hides live controls', !err.live && !err.qrVisible && !err.liveDot && !err.endVisible && !err.statusVisible, err);
          check(tag + ' create failure has zero blank QR box', !(err.qrBox && err.qrVisible && err.qrBox.height > 8 && err.qrBox.width > 8), err.qrBox);
          try { await host.P.screenshot({ path: path.join(OUT, 'live_table_error_' + engine + '_' + vp.n + '.png'), fullPage: false }); } catch (e) { console.warn('shot error', tag, e.message); }

          await host.P.click('[data-lt="close"]');
          await host.P.waitForTimeout(150);
          const closedErr = await host.P.evaluate(() => ({
            hidden: !!(document.getElementById('lt-host-sheet') && document.getElementById('lt-host-sheet').hidden),
            lock: document.documentElement.classList.contains('tt-sheet-open')
          }));
          check(tag + ' close from error clears sheet lock', closedErr.hidden && !closedErr.lock, closedErr);

          await host.P.evaluate(() => { window.__liveCreateFail = true; });
          await host.P.click('#btn-extras');
          await host.P.waitForTimeout(150);
          await host.P.click('[data-ex="live-table"]');
          await host.P.waitForTimeout(500);
          const errAgain = await hostState(host.P);
          check(tag + ' error reopens with Try Again', errAgain.error && errAgain.retry && !errAgain.live, errAgain);

          await host.P.evaluate(() => { window.__liveCreateFail = false; window.__liveCreateDelay = 80; });
          await host.P.click('[data-lt="retry"]');
          await host.P.waitForTimeout(400);
          const live = await hostState(host.P);
          check(tag + ' Try Again reveals live QR, code, link, status', live.sheetOpen && live.live && !live.error && live.qrSvg && /K\s*7\s*M\s*P\s*2\s*Q/.test(live.code) && /tallyit\.fun\/\?join=K7MP2Q/.test(live.link) && /Live/i.test(live.statusText) && live.endVisible && live.sheetLock, live);
          try { await host.P.screenshot({ path: path.join(OUT, 'live_table_retry_ok_' + engine + '_' + vp.n + '.png'), fullPage: false }); } catch (e) { console.warn('shot live', tag, e.message); }

          await host.P.click('[data-lt="close"]');
          await host.P.waitForTimeout(150);
          const closedLive = await host.P.evaluate(() => ({
            hidden: !!(document.getElementById('lt-host-sheet') && document.getElementById('lt-host-sheet').hidden),
            lock: document.documentElement.classList.contains('tt-sheet-open')
          }));
          check(tag + ' close from live clears sheet lock', closedLive.hidden && !closedLive.lock, closedLive);
          check(tag + ' 0 page errors', host.errs.filter((e) => !/PGRST202|42883|gen_random_bytes/.test(e)).length === 0, host.errs);
          await host.ctx.close();
        }
      } finally {
        await browser.close();
      }
    }
  } finally {
    process.exitCode = fail ? 1 : 0;
  }
  console.log(fail ? fail + ' FAILED' : 'ALL PASSED', '(' + pass + ' passed)');
  if (fails.length) console.log(fails.join('\n'));
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

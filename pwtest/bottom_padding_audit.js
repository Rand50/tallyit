// Bottom padding audit: Play, Setup, Friends, History, Live Table guest, representative scoring.
// ROOT=<repo> PORT=<port> node bottom_padding_audit.js
'use strict';
const { chromium, webkit } = require('playwright-core');
const chromePath = require('./chrome_path');
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 55021);
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');

const SETUPS = ['catan', 'flip7', 'carcassonne', 'aeonsend', '7wonders', 'tickettoride', 'betweentwocastles', 'other'];
const SCORES = [
  { id: 'catan', n: 3 }, { id: 'flip7', n: 2 }, { id: 'carcassonne', n: 2 }, { id: 'rummikub', n: 2 },
  { id: 'nertz', n: 2 }, { id: 'aeonsend', n: 2, ae: true }, { id: 'betweentwocastles', n: 4 },
  { id: 'hearts', n: 2 }, { id: 'ohhell', n: 2 }, { id: 'terraformingmars', n: 2 }, { id: 'harmonies', n: 2 },
  { id: 'backgammon', n: 2 }, { id: 'wingspan', n: 2 }
];

const VPS = [
  { n: 'iphone-safari', w: 402, h: 874, s: 3, m: true, sat: 0, sab: 0 },
  { n: 'iphone-pwa', w: 402, h: 874, s: 3, m: true, sat: 62, sab: 34 },
  { n: 'ipad', w: 768, h: 1024, s: 2, m: true, sat: 24, sab: 20 },
  { n: 'desktop', w: 1440, h: 900, s: 1, m: false, sat: 0, sab: 0 }
];

let pass = 0, fail = 0;
const fails = [];
function check(name, cond, extra) {
  if (cond) { pass++; console.log('PASS', name); }
  else { fail++; fails.push(name); console.log('FAIL', name, extra !== undefined ? ':: ' + JSON.stringify(extra).slice(0, 900) : ''); }
}

function serve() {
  return http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    const t = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': t });
    res.end(fs.readFileSync(f));
  }).listen(PORT);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const GUEST_MOCK = `
(function(){
  const listeners = [];
  function sess(){ try { return JSON.parse(sessionStorage.getItem('__mock_session')); } catch(_) { return null; } }
  function setSess(s){ if (s) sessionStorage.setItem('__mock_session', JSON.stringify(s)); else sessionStorage.removeItem('__mock_session'); }
  window.__fireAuth = function(evt, s){ setSess(s); listeners.forEach(cb => cb(evt, s)); };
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
  window.supabase = { createClient() { return {
    auth: {
      getSession: async () => ({ data: { session: sess() }, error: null }),
      getUser: async () => ({ data: { user: sess() && sess().user }, error: sess() ? null : { message: 'no' } }),
      onAuthStateChange(cb){ listeners.push(cb); setTimeout(() => cb('INITIAL_SESSION', sess()), 0); return { data: { subscription: { unsubscribe(){} } } }; },
      signOut: async () => ({ error: null }), signInWithOAuth: async () => ({ error: null }), signInWithOtp: async () => ({ error: null })
    },
    rpc: async (name, args) => {
      const code = String((args && args.p_code) || '').toUpperCase();
      if (name === 'live_table_join') {
        if (code !== 'K7MP2Q') return { data: null, error: { message: 'not_found', code: 'P0002' } };
        return { data: { room_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', code: 'K7MP2Q', game_type: 'catan', status: 'open', version: 1, updated_at: '2026-12-25T16:00:00.000Z',
          snapshot: { gameTitle: 'Catan', gameType: 'catan', roundLabel: 'Turn 2', status: 'open',
            players: [{ name: 'Rand', score: 6, place: 1, isWinner: true, status: 'winner' }, { name: 'Audrey', score: 4, place: 2, isWinner: false, status: 'playing' }] } }, error: null };
      }
      return { data: null, error: { code: 'PGRST202', message: 'missing' } };
    },
    from(){ const api = { select(){return api;}, insert(){return api;}, update(){return api;}, upsert(){return api;}, delete(){return api;}, eq(){return api;}, neq(){return api;}, in(){return api;}, or(){return api;}, order(){return api;}, limit(){return api;}, single(){return api;}, maybeSingle(){return api;}, then(res){ return Promise.resolve({ data: [], error: null }).then(res); } }; return api; },
    channel(){ const api = { on(){ return api; }, subscribe(cb){ if (cb) setTimeout(() => cb('SUBSCRIBED'), 0); return api; }, track(){ return Promise.resolve('ok'); }, send(){ return Promise.resolve('ok'); }, presenceState(){ return {}; } }; return api; },
    removeChannel(){}
  }; } };
})();`;

function scanBottom() {
  const vh = window.innerHeight;
  const html = document.documentElement;
  const body = document.body;
  const desc = (e) => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '')).slice(0, 80);

  window.scrollTo(0, 0);
  html.scrollTop = 0;
  body.scrollTop = 0;

  const scrollers = [html, body, ...document.querySelectorAll('body *')].filter((e) => {
    if (e === html || e === body) return true;
    const cs = getComputedStyle(e);
    return (cs.overflowY === 'auto' || cs.overflowY === 'scroll') && e.scrollHeight > e.clientHeight + 2;
  });

  const vis = (e) => {
    if (!e || e.hidden) return false;
    const cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  const pinned = (e) => {
    for (let n = e; n && n !== html; n = n.parentElement) {
      const p = getComputedStyle(n).position;
      if (p === 'fixed' || p === 'sticky') return true;
    }
    return false;
  };

  const chromeEls = [];
  for (const sel of ['.bottom-nav', '#v21-sticky-cta', '#v262-ctl']) {
    document.querySelectorAll(sel).forEach((e) => {
      if (!vis(e)) return;
      const r = e.getBoundingClientRect();
      if (r.bottom < vh * 0.45) return;
      chromeEls.push({ sel: desc(e), top: r.top, bottom: r.bottom });
    });
  }
  const chromeTop = chromeEls.reduce((m, p) => Math.min(m, p.top), vh);

  const active = document.querySelector('#app-shell .view.active') || document.querySelector('.lt-guest') || document.body;
  const contentBottomNow = () => {
    let bottom = -1;
    const CTL0 = 'button,input:not([type=hidden]),select,textarea,a[href],[role=button],[role=option],[role=tab],summary,[tabindex]:not([tabindex="-1"])';
    for (const e of active.querySelectorAll('*')) {
      if (!e.checkVisibility || !e.getBoundingClientRect) continue;
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      if (e.closest('#v21-setup-spacer, .bottom-nav, #v21-sticky-cta, #v262-ctl, .tt-fb-chip, #tt-fb-chip, .app-header, header')) continue;
      let pinnedEl = false;
      for (let n = e; n && n !== html; n = n.parentElement) {
        const p = getComputedStyle(n).position;
        if (p === 'fixed' || p === 'sticky') { pinnedEl = true; break; }
      }
      if (pinnedEl) continue;
      const ownText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const isCtl = e.matches(CTL0);
      if (!ownText && !isCtl && e.tagName !== 'IMG') continue;
      const r = e.getBoundingClientRect();
      if (r.height < 4 || r.width < 8) continue;
      if (r.bottom > bottom) bottom = r.bottom;
    }
    return bottom;
  };
  const lastAtTop = contentBottomNow();
  const fitsAboveDockAtTop = lastAtTop > 0 && lastAtTop <= chromeTop - 8;
  const smaxAtTop = Math.max(0, html.scrollHeight - vh, body.scrollHeight - vh);

  html.scrollTop = html.scrollHeight;
  body.scrollTop = body.scrollHeight;
  window.scrollTo(0, Math.max(html.scrollHeight, body.scrollHeight));
  for (const el of scrollers) {
    if (el === html || el === body) continue;
    el.scrollTop = el.scrollHeight;
  }

  const skipEl = (e) => {
    if (!vis(e) || pinned(e)) return true;
    if (e.id === 'v21-setup-spacer' || e.closest('#v21-setup-spacer, .bottom-nav, #v21-sticky-cta, #v262-ctl, .tt-fb-chip, #tt-fb-chip, .app-header, header')) return true;
    if (e.id === 'setup-screen' || e.id === 'view-new' || e.id === 'view-active' || e.id === 'view-social' || e.id === 'view-history' || e.id === 'app-shell') return true;
    const details = e.closest('details');
    if (details && !details.open && e !== details && !details.querySelector('summary')?.contains(e) && e.tagName !== 'SUMMARY') return true;
    return false;
  };

  const CTL = 'button,input:not([type=hidden]),select,textarea,a[href],[role=button],[role=option],[role=tab],summary,[tabindex]:not([tabindex="-1"])';
  let lastCtl = null, lastCtlBottom = -1, lastCtlWho = '';
  for (const e of active.querySelectorAll(CTL)) {
    if (skipEl(e) || getComputedStyle(e).pointerEvents === 'none') continue;
    const r = e.getBoundingClientRect();
    if (r.height < 8 || r.width < 8) continue;
    if (r.bottom > lastCtlBottom) { lastCtlBottom = r.bottom; lastCtl = e; lastCtlWho = desc(e); }
  }

  let lastBlockBottom = -1, lastBlockWho = '';
  for (const e of active.querySelectorAll('*')) {
    if (skipEl(e)) continue;
    const ownText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const cls = typeof e.className === 'string' ? e.className : '';
    const isCard = e.classList && (e.classList.contains('card') || e.classList.contains('v23-setup-card') || e.classList.contains('game-card') || e.classList.contains('btc-standings') || e.classList.contains('btc-card') || /(?:^|\s)(?:ht|oh)-ledger-frame(?:\s|$)/.test(cls) || /(?:^|\s)[\w-]*(?:ledger-frame|setup-card|board-frame)(?:\s|$)/.test(cls));
    const isMedia = e.tagName === 'IMG' || (e.tagName.toLowerCase() === 'svg' && e.getBoundingClientRect().width >= 24 && e.getBoundingClientRect().height >= 24);
    const isCtl = e.matches(CTL);
    if (!ownText && !isCard && !isMedia && !isCtl) continue;
    const r = e.getBoundingClientRect();
    if (r.height < 4 || r.width < 8) continue;
    if (r.bottom > lastBlockBottom) { lastBlockBottom = r.bottom; lastBlockWho = desc(e); }
  }
  if (lastBlockBottom < 0 && lastCtlBottom > 0) { lastBlockBottom = lastCtlBottom; lastBlockWho = lastCtlWho; }

  const smax = Math.max(0, html.scrollHeight - vh, body.scrollHeight - vh);
  const innerScrollable = scrollers.some((e) => e !== html && e !== body && e.scrollHeight > e.clientHeight + 8);
  const scrollable = smax > 8 || innerScrollable;
  const gap = chromeTop - lastBlockBottom;
  const ctlGap = lastCtl ? chromeTop - lastCtlBottom : null;
  const occluded = [];
  for (const e of active.querySelectorAll(CTL)) {
    if (skipEl(e) || getComputedStyle(e).pointerEvents === 'none') continue;
    const r = e.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= vh) continue;
    if (r.bottom > chromeTop + 0.5) occluded.push(desc(e) + ' bottom ' + r.bottom.toFixed(1) + ' > chrome ' + chromeTop.toFixed(1));
  }

  return {
    vh, smax: Math.round(smax * 10) / 10, smaxAtTop: Math.round(smaxAtTop * 10) / 10,
    fitsAboveDockAtTop, lastAtTop: Math.round(lastAtTop * 10) / 10,
    scrollable, chromeTop: Math.round(chromeTop * 10) / 10,
    lastBlockWho, lastBlockBottom: Math.round(lastBlockBottom * 10) / 10, gap: Math.round(gap * 10) / 10,
    lastCtlWho, lastCtlBottom: Math.round(lastCtlBottom * 10) / 10, ctlGap: ctlGap == null ? null : Math.round(ctlGap * 10) / 10,
    occluded: occluded.slice(0, 8), chromeEls,
    bodyPad: getComputedStyle(body).paddingBottom,
    setupPad: (document.getElementById('setup-screen') && getComputedStyle(document.getElementById('setup-screen')).paddingBottom) || '',
    spacerH: (() => { const s = document.getElementById('v21-setup-spacer'); return s && vis(s) ? Math.round(s.getBoundingClientRect().height) : 0; })()
  };
}

async function applyInsets(page, vp) {
  await page.evaluate(({ sat, sab }) => {
    const root = document.documentElement;
    if (sat) root.style.setProperty('--tt-sat', sat + 'px');
    if (sab) {
      root.style.setProperty('--tt-sab-fb', sab + 'px');
      root.style.setProperty('--tt-sab', sab + 'px');
    }
  }, { sat: vp.sat, sab: vp.sab });
}

async function open(browser, vp, mock, url) {
  const ctx = await browser.newContext({
    viewport: { width: vp.w, height: vp.h },
    deviceScaleFactor: vp.s,
    isMobile: vp.m,
    hasTouch: vp.m,
    serviceWorkers: 'block'
  });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: mock }));
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.goto(url, { waitUntil: 'networkidle' });
  await applyInsets(page, vp);
  return { ctx, page, errs };
}

async function signIn(page) {
  await page.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
  await sleep(800);
}

async function seed(page) {
  await page.evaluate(() => {
    localStorage.setItem('tt_install_tip_dismissed', '1');
    localStorage.setItem('gst_cache', JSON.stringify({
      userId: 'user-dev-1',
      players: ['Rand', 'Audrey', 'Mom', 'Dad'],
      history: [{
        id: 'ln-1', type: 'flip7', gameName: 'Flip 7', endTime: '2026-12-24T22:00:00.000Z', winner: 'Rand', createdBy: 'user-dev-1',
        players: [{ name: 'Rand', userId: 'user-dev-1', score: 120, isWinner: true }, { name: 'Audrey', score: 110 }, { name: 'Mom', score: 90 }, { name: 'Dad', score: 80 }]
      }],
      pendingSync: false
    }));
  });
  await page.reload({ waitUntil: 'networkidle' });
}

async function ensurePlayers(page, n) {
  await page.evaluate((need) => {
    const names = ['Rand', 'Audrey', 'Mom', 'Dad', 'Sam', 'Mia'];
    for (let i = 0; i < need; i++) {
      const chips = [...document.querySelectorAll('#player-chips .player-chip')];
      if (chips.some((c) => c.textContent.includes(names[i]))) continue;
      const inp = document.getElementById('new-player-name');
      if (inp) { inp.value = names[i]; window.addPlayer && window.addPlayer(); }
    }
  }, n);
}

async function startGame(page, game) {
  await page.evaluate(() => { if (window.discardGame) window.discardGame(); window.showView('new'); });
  await sleep(160);
  await page.evaluate((id) => window.selectGame(id), game.id);
  await sleep(200);
  await ensurePlayers(page, game.n);
  if (game.ae) {
    await page.evaluate(() => {
      const click = (sel) => { const el = document.querySelector(sel); if (el) el.click(); };
      click('#ae-setup .ae-mcard[data-key="kadir"]');
      click('#ae-setup .ae-mcard[data-key="brama"]');
      click('#ae-setup .ae-ncard[data-key="rageborne"]');
    });
  }
  await page.evaluate(() => {
    const btn = document.getElementById('btn-v21-start-scoring');
    if (btn && !btn.disabled) btn.click();
    else if (window.startGame) window.startGame();
  });
  await sleep(450);
  await page.waitForFunction(() => {
    const v = document.querySelector('#app-shell .view.active');
    return v && v.id === 'view-active';
  }, { timeout: 4000 }).catch(() => {});
}

async function audit(page, vp, label) {
  await applyInsets(page, vp);
  await sleep(80);
  const m = await page.evaluate(scanBottom);
  check(label + ' no bottom control occluded', m.occluded.length === 0, m);
  if (m.lastCtlWho) {
    check(label + ' last control fully visible above chrome', m.ctlGap != null && m.ctlGap >= 8, m);
  }
  if (m.scrollable) {
    check(label + ' scrollable gap <= 48px', m.gap <= 48, m);
    check(label + ' no 150px+ dead void', m.gap < 150, m);
  }
  if (label.includes(' score wingspan')) {
    const needed = Math.max(0, (m.lastAtTop || 0) - (m.chromeTop - 16));
    const bogus = m.smaxAtTop - needed;
    check(label + ' no bogus scroll past the last scoring row', bogus <= 24, { ...m, needed, bogus });
    if (m.fitsAboveDockAtTop) {
      check(label + ' no bogus scroll when content already fits above the dock', m.smaxAtTop <= 8, m);
    }
  }
  return m;
}

(async () => {
  const srv = serve();
  const engines = [
    { name: 'webkit', browser: await webkit.launch() },
    { name: 'chromium', browser: await chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] }) }
  ];

  for (const eng of engines) {
    for (const vp of VPS) {
      const tag = eng.name + '/' + vp.n;
      const { ctx, page, errs } = await open(eng.browser, vp, MOCK, `http://localhost:${PORT}/game_tracker.html`);
      await signIn(page);
      await seed(page);
      await applyInsets(page, vp);
      await signIn(page);

      await audit(page, vp, tag + ' play');

      for (const id of SETUPS) {
        await page.evaluate((gid) => { window.showView('new'); window.selectGame(gid); }, id);
        await sleep(280);
        if (id === 'aeonsend') {
          await page.evaluate(() => {
            const click = (sel) => { const el = document.querySelector(sel); if (el) el.click(); };
            click('#ae-setup .ae-mcard[data-key="kadir"]');
            click('#ae-setup .ae-mcard[data-key="brama"]');
            click('#ae-setup .ae-ncard[data-key="rageborne"]');
          });
          await sleep(120);
        }
        await ensurePlayers(page, id === 'betweentwocastles' ? 4 : 2);
        await sleep(80);
        await audit(page, vp, tag + ' setup ' + id);
      }

      await page.evaluate(() => window.showView('friends'));
      await sleep(240);
      await audit(page, vp, tag + ' friends');

      await page.evaluate(() => window.showView('history'));
      await sleep(240);
      await audit(page, vp, tag + ' history');

      for (const game of SCORES) {
        await startGame(page, game);
        await audit(page, vp, tag + ' score ' + game.id);
      }

      check(tag + ' signed-in flow no console/page errors', errs.filter((e) => !/favicon|Failed to load resource/.test(e)).length === 0, errs);
      await ctx.close();

      const gctx = await eng.browser.newContext({
        viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: vp.m, hasTouch: vp.m, serviceWorkers: 'block'
      });
      await gctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: GUEST_MOCK }));
      const gp = await gctx.newPage();
      const gerrs = [];
      gp.on('pageerror', (e) => gerrs.push(e.message));
      gp.on('console', (m) => { if (m.type() === 'error') gerrs.push(m.text()); });
      await gp.goto(`http://localhost:${PORT}/game_tracker.html?join=K7MP2Q`, { waitUntil: 'networkidle' });
      await applyInsets(gp, vp);
      await sleep(600);
      await audit(gp, vp, tag + ' live table guest');
      check(tag + ' guest no console/page errors', gerrs.filter((e) => !/favicon|Failed to load resource/.test(e)).length === 0, gerrs);
      await gctx.close();
    }
    await eng.browser.close();
  }

  srv.close();
  console.log('bottom padding audit: ' + pass + ' passed, ' + fail + ' failed');
  if (fail) {
    console.log('failed checks:\n' + fails.join('\n'));
    process.exit(1);
  }
})().catch((e) => { console.error(e); process.exit(1); });

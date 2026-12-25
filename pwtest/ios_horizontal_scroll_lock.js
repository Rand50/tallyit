// iPhone horizontal scroll lock: Play, Setup, Friends, History, Live Table, all 27 games.
// ROOT=<repo> PORT=<port> node ios_horizontal_scroll_lock.js
'use strict';
const { chromium, webkit } = require('playwright-core');
const chromePath = require('./chrome_path');
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54997);
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');

const GAMES = [
  { id: 'flip7', n: 2 }, { id: '7wonders', n: 3 }, { id: 'carcassonne', n: 2 }, { id: 'catan', n: 3 },
  { id: 'ohhell', n: 2 }, { id: 'hearts', n: 2 }, { id: 'nertz', n: 2 }, { id: 'rummikub', n: 2 },
  { id: 'qwirkle', n: 2 }, { id: 'spoons', n: 2 }, { id: 'aeonsend', n: 2, ae: true }, { id: 'backgammon', n: 2 },
  { id: 'tickettoride', n: 2 }, { id: 'terraformingmars', n: 2 }, { id: 'euchre', n: 4 }, { id: 'wingspan', n: 2 },
  { id: 'harmonies', n: 2 }, { id: 'cascadia', n: 2 }, { id: 'azul', n: 2 }, { id: 'yahtzee', n: 2 },
  { id: 'liarsdice', n: 2 }, { id: 'betweentwocastles', n: 4 }, { id: 'betweentwocities', n: 4 },
  { id: 'wyrmspan', n: 2 }, { id: 'viticulture', n: 2 }, { id: 'libertalia', n: 2 }, { id: 'other', n: 2 }
];

const VPS = [
  { n: 'phone402', w: 402, h: 874, s: 3, m: true, sat: 0 },
  { n: 'phone390', w: 390, h: 844, s: 3, m: true, sat: 0 },
  { n: 'pwa402', w: 402, h: 874, s: 3, m: true, sat: 62 },
  { n: 'ipad', w: 768, h: 1024, s: 2, m: true, sat: 24 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, sat: 0 }
];

let pass = 0, fail = 0;
const fails = [];
function check(name, cond, extra) {
  if (cond) { pass++; console.log('PASS', name); }
  else { fail++; fails.push(name); console.log('FAIL', name, extra !== undefined ? ':: ' + JSON.stringify(extra).slice(0, 700) : ''); }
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
      const mode = window.__liveMode || 'open';
      if (name === 'live_table_join') {
        if (mode === 'missing' || code !== 'K7MP2Q') return { data: null, error: { message: 'not_found', code: 'P0002' } };
        const ended = mode === 'ended';
        return { data: { room_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', code: 'K7MP2Q', game_type: 'catan', status: ended ? 'ended' : 'open', version: 1, updated_at: '2026-12-25T16:00:00.000Z',
          snapshot: { gameTitle: 'Catan', gameType: 'catan', roundLabel: ended ? 'Final' : 'Turn 2', status: ended ? 'ended' : 'open',
            players: [{ name: 'Rand', score: 6, place: 1, isWinner: true, status: 'winner' }, { name: 'Audrey', score: 4, place: 2, isWinner: false, status: 'playing' }] } }, error: null };
      }
      return { data: null, error: { code: 'PGRST202', message: 'missing' } };
    },
    from(){ const api = { select(){return api;}, insert(){return api;}, update(){return api;}, upsert(){return api;}, delete(){return api;}, eq(){return api;}, neq(){return api;}, in(){return api;}, or(){return api;}, order(){return api;}, limit(){return api;}, single(){return api;}, maybeSingle(){return api;}, then(res){ return Promise.resolve({ data: [], error: null }).then(res); } }; return api; },
    channel(){ const api = { on(){ return api; }, subscribe(cb){ if (cb) setTimeout(() => cb('SUBSCRIBED'), 0); return api; }, track(){ return Promise.resolve('ok'); }, send(){ return Promise.resolve('ok'); }, presenceState(){ return {}; } }; return api; },
    removeChannel(){}
  }; } };
})();`;

function scanPage() {
  const vw = window.innerWidth;
  const html = document.documentElement;
  const body = document.body;
  const hs = getComputedStyle(html);
  const desc = (e) => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '')).slice(0, 80);
  const clipped = (e) => {
    for (let n = e.parentElement; n && n !== html; n = n.parentElement) {
      const c = getComputedStyle(n);
      if (c.overflowX !== 'visible') {
        const q = n.getBoundingClientRect();
        const r = e.getBoundingClientRect();
        if (r.right > q.right + 0.5 || r.left < q.left - 0.5) return true;
      }
    }
    return false;
  };
  const offenders = [];
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if ((r.right > vw + 1 || r.left < -1) && !clipped(el)) offenders.push(desc(el) + ' ' + r.left.toFixed(1) + '..' + r.right.toFixed(1));
  }
  const small = [...document.querySelectorAll('input,textarea,select')].filter((el) => {
    if (['hidden', 'checkbox', 'radio', 'file'].includes(el.type)) return false;
    return parseFloat(getComputedStyle(el).fontSize) < 16;
  }).map((el) => desc(el) + ' ' + getComputedStyle(el).fontSize);
  window.scrollTo(80, window.scrollY);
  const forced = window.scrollX;
  window.scrollTo(0, window.scrollY);
  return {
    vw,
    htmlSW: html.scrollWidth,
    bodySW: body.scrollWidth,
    htmlOx: hs.overflowX,
    htmlObx: hs.overscrollBehaviorX,
    bodyOx: getComputedStyle(body).overflowX,
    offenders: offenders.slice(0, 8),
    offenderCount: offenders.length,
    small,
    forced,
    scrollX: window.scrollX
  };
}

async function swipeLock(page) {
  const vp = page.viewportSize();
  const y = Math.round(vp.height / 2);
  await page.mouse.move(vp.width - 16, y);
  await page.mouse.down();
  await page.mouse.move(16, y, { steps: 10 });
  await page.mouse.up();
  await sleep(60);
  const a = await page.evaluate(() => window.scrollX);
  await page.mouse.move(16, y);
  await page.mouse.down();
  await page.mouse.move(vp.width - 16, y, { steps: 10 });
  await page.mouse.up();
  await sleep(60);
  const b = await page.evaluate(() => window.scrollX);
  await page.evaluate(() => window.scrollTo(0, window.scrollY));
  return { a, b };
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
  if (vp.sat) {
    await page.evaluate((sat) => { document.documentElement.style.setProperty('--tt-sat', sat + 'px'); }, vp.sat);
  }
  return { ctx, page, errs };
}

async function signIn(page) {
  await page.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
  await sleep(800);
}

async function seed(page) {
  await page.evaluate(() => {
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
  await signIn(page);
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
  await sleep(400);
}

async function assertLocked(page, label) {
  const scan = await page.evaluate(scanPage);
  const sw = await swipeLock(page);
  const lockOk = (scan.htmlOx === 'clip' || scan.htmlOx === 'hidden') && (scan.bodyOx === 'clip' || scan.bodyOx === 'hidden') && (scan.htmlObx === 'none' || scan.htmlObx === 'contain');
  const sizeOk = scan.htmlSW <= scan.vw && scan.bodySW <= scan.vw;
  const panOk = scan.forced === 0 && sw.a === 0 && sw.b === 0 && scan.scrollX === 0;
  check(label + ' html overflow-x locked', lockOk, scan);
  check(label + ' scrollWidth <= innerWidth', sizeOk, scan);
  check(label + ' no sideways pan', panOk, { scan, sw });
  check(label + ' no visible overflow offenders', scan.offenderCount === 0, scan.offenders);
  check(label + ' mobile inputs >= 16px', scan.small.length === 0, scan.small);
  check(label + ' body overflow-x locked', scan.bodyOx === 'clip' || scan.bodyOx === 'hidden', scan.bodyOx);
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
      const full = vp.n === 'phone402' || vp.n === 'pwa402';

      {
        const { ctx, page, errs } = await open(eng.browser, vp, MOCK, `http://localhost:${PORT}/`);
        await assertLocked(page, tag + ' landing');
        check(tag + ' landing no console/page errors', errs.length === 0, errs);
        await ctx.close();
      }
      {
        const { ctx, page, errs } = await open(eng.browser, vp, MOCK, `http://localhost:${PORT}/game_tracker.html`);
        await assertLocked(page, tag + ' sign-in');
        check(tag + ' sign-in no console/page errors', errs.length === 0, errs);
        await ctx.close();
      }

      const { ctx, page, errs } = await open(eng.browser, vp, MOCK, `http://localhost:${PORT}/game_tracker.html`);
      await signIn(page);
      await seed(page);
      await assertLocked(page, tag + ' play');

      const menuBtn = await page.$('#btn-header-menu');
      if (menuBtn) {
        await menuBtn.click();
        await sleep(120);
        const menuW = await page.evaluate(() => {
          const m = document.querySelector('.v20-hmenu');
          return m && !m.hidden ? Math.round(m.getBoundingClientRect().width) : 0;
        });
        check(tag + ' header menu keeps its 264px width', menuW >= 240 && menuW <= 264, menuW);
        await assertLocked(page, tag + ' header menu');
        await page.keyboard.press('Escape');
        await page.evaluate(() => { const m = document.querySelector('.v20-hmenu'); if (m) m.hidden = true; });
      }

      await page.evaluate(() => {
        const s = document.getElementById('v22-game-search');
        if (s) { s.focus(); s.value = 'cat'; s.dispatchEvent(new Event('input', { bubbles: true })); }
      });
      await sleep(80);
      await assertLocked(page, tag + ' play search');

      for (const game of GAMES) {
        await page.evaluate((g) => {
          window.discardGame && window.discardGame();
          window.showView('new');
          window.selectGame(g.id);
          const names = ['Rand', 'Audrey', 'Mom', 'Dad'];
          for (let i = 0; i < g.n; i++) {
            const chips = [...document.querySelectorAll('#player-chips .player-chip')];
            if (chips.some((c) => c.textContent.includes(names[i]))) continue;
            const inp = document.getElementById('new-player-name');
            if (inp) { inp.value = names[i]; window.addPlayer && window.addPlayer(); }
          }
        }, game);
        await sleep(200);
        await assertLocked(page, tag + ' setup ' + game.id);
        if (game.id === 'aeonsend' && (vp.w === 390 || vp.w === 402)) {
          const mage = await page.evaluate(() => {
            const cards = [...document.querySelectorAll('#ae-setup .ae-mcard')];
            const names = cards.map((c) => {
              const b = c.querySelector('b');
              const br = b.getBoundingClientRect();
              return { name: b.textContent.trim(), h: br.height, truncated: b.scrollWidth > b.clientWidth + 0.5, cardH: c.getBoundingClientRect().height };
            });
            const heights = names.map((n) => n.cardH);
            return {
              names,
              oneLine: names.length === 8 && names.every((n) => n.h < 20 && !n.truncated),
              equalRows: heights.length === 8 && heights.every((h) => Math.abs(h - heights[0]) < 0.6),
              scrollOk: document.documentElement.scrollWidth === innerWidth && document.body.scrollWidth === innerWidth
            };
          });
          check(tag + ' Aeon\'s End Setup mage names stay one line', mage.oneLine && mage.equalRows && mage.scrollOk, mage);
        }
      }

      await page.evaluate(() => window.showView('friends'));
      await sleep(220);
      await assertLocked(page, tag + ' friends');
      await page.evaluate(() => window.showView('history'));
      await sleep(220);
      await assertLocked(page, tag + ' history');

      const strip = await page.evaluate(() => {
        const el = document.querySelector('.v27-hl-scroll, .v27-hl-filters, [class*="hl-"][class*="scroll"]');
        if (!el) return { found: false };
        const before = el.scrollLeft;
        el.scrollLeft = 40;
        const moved = el.scrollLeft;
        el.scrollLeft = before;
        return { found: true, canScroll: el.scrollWidth > el.clientWidth + 1, moved, ox: getComputedStyle(el).overflowX };
      });
      if (strip.found) check(tag + ' history strip keeps internal overflow-x', strip.ox === 'auto' || strip.ox === 'scroll', strip);

      for (const game of GAMES) {
        await startGame(page, game);
        await assertLocked(page, tag + ' game ' + game.id);
        if (full) {
          await page.evaluate(() => { const b = document.getElementById('btn-extras'); if (b) b.click(); });
          await sleep(140);
          await assertLocked(page, tag + ' extras ' + game.id);
          await page.keyboard.press('Escape');
          await sleep(60);
        }
      }

      if (full) {
        await startGame(page, { id: 'catan', n: 3 });
        await page.evaluate(() => { const b = document.getElementById('btn-extras'); if (b) b.click(); });
        await sleep(140);
        await page.evaluate(() => { const b = document.querySelector('[data-ex="live-table"]'); if (b) b.click(); });
        await sleep(350);
        await assertLocked(page, tag + ' live table host');
        await page.evaluate(() => {
          const x = document.querySelector('.lt-sheet .lt-icon-btn');
          if (x) x.click();
        });
        await sleep(80);
        await page.evaluate(() => {
          const g = window.ScoreTracker.getState().currentGame;
          if (g) g.players.forEach((p, i) => { p.score = 10 - i; });
        });
        const logBtn = await page.$('#v262-log');
        if (logBtn) {
          await logBtn.click();
          await sleep(200);
          const save = await page.$('#btn-v21-end-save');
          if (save) {
            await save.click();
            try {
              await page.waitForSelector('#v58-recap-sheet:not([hidden])', { timeout: 8000 });
              await sleep(200);
              await assertLocked(page, tag + ' game logged');
            } catch (e) {
              check(tag + ' game logged sheet opened', false, e.message);
            }
          }
        }
        const dock = await page.evaluate(() => {
          const d = document.getElementById('v262-ctl');
          if (!d) return { present: false };
          const cs = getComputedStyle(d);
          return { present: true, pos: cs.position, hidden: d.hidden };
        });
        check(tag + ' scoring dock stays position fixed', !dock.present || dock.pos === 'fixed', dock);
      }

      check(tag + ' signed-in flow no console/page errors', errs.filter((e) => !/favicon|Failed to load resource/.test(e)).length === 0, errs);
      await ctx.close();

      if (full) {
        for (const mode of ['open', 'ended', 'missing']) {
          const gctx = await eng.browser.newContext({
            viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: vp.m, hasTouch: vp.m, serviceWorkers: 'block'
          });
          await gctx.addInitScript((m) => { window.__liveMode = m; }, mode);
          await gctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: GUEST_MOCK }));
          const gp = await gctx.newPage();
          const gerrs = [];
          gp.on('pageerror', (e) => gerrs.push(e.message));
          gp.on('console', (m) => { if (m.type() === 'error') gerrs.push(m.text()); });
          await gp.goto(`http://localhost:${PORT}/game_tracker.html?join=${mode === 'missing' ? 'ZZZZZZ' : 'K7MP2Q'}`, { waitUntil: 'networkidle' });
          if (vp.sat) await gp.evaluate((sat) => { document.documentElement.style.setProperty('--tt-sat', sat + 'px'); }, vp.sat);
          await sleep(500);
          await assertLocked(gp, tag + ' guest ' + mode);
          check(tag + ' guest ' + mode + ' no console/page errors', gerrs.filter((e) => !/favicon|Failed to load resource/.test(e)).length === 0, gerrs);
          await gctx.close();
        }
      }
    }
    await eng.browser.close();
  }

  srv.close();
  console.log('ios horizontal scroll lock playwright: ' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });

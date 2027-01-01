// v126 Nertz QA: sign toggle removed from ROUND SCORING; typed minus + quick
// steppers still score signed points. Solo and Teams at the required viewports.
// ROOT=<repo> PORT=<port> OUT=<dir> BASE=<optional main checkout> node nertz126_qa.js
'use strict';
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 55126);
const BASE_PORT = Number(process.env.BASE_PORT || 55127);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
const BASE = process.env.BASE || '';
L.fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: '402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: '375', w: 375, h: 667, s: 3, m: true, top: 59, bottom: 34 },
  { n: 'ipad', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 500) : ''));
  if (!c) failed++;
  console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 400) : ''));
};

async function addPlayers(P, names) {
  for (const name of names) {
    const has = await P.evaluate((n) => [...document.querySelectorAll('#player-chips .player-chip')].some((c) => c.textContent.includes(n)), name);
    if (!has) {
      await P.fill('#new-player-name', name);
      await P.click('#btn-add-player');
      await L.sleep(80);
    }
  }
}

async function startNertz(P, names) {
  await P.evaluate(() => {
    try { if (window.discardGame) window.discardGame(); } catch (_) {}
    if (window.showView) showView('new');
  });
  await L.sleep(250);
  await P.evaluate(() => window.selectGame('nertz'));
  await L.sleep(300);
  await addPlayers(P, names);
  await P.click('#btn-v21-start-scoring');
  await L.sleep(600);
}

async function startRummikub(P) {
  await P.evaluate(() => {
    try { if (window.discardGame) window.discardGame(); } catch (_) {}
    if (window.showView) showView('new');
  });
  await L.sleep(250);
  await P.evaluate(() => window.selectGame('rummikub'));
  await L.sleep(300);
  await addPlayers(P, ['Ann', 'Bo']);
  await P.click('#btn-v21-start-scoring');
  await L.sleep(600);
}

function pngSize(file) {
  const buf = L.fs.readFileSync(file);
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

async function shot(P, name, scrollScorer) {
  if (scrollScorer) {
    await P.evaluate(() => {
      const el = document.getElementById('nz-scorer');
      if (!el) return;
      const dock = document.querySelector('.v262-bar, #v262-undo');
      const dockTop = dock ? dock.getBoundingClientRect().top : window.innerHeight - 90;
      const rect = el.getBoundingClientRect();
      const delta = rect.bottom - (dockTop - 8);
      if (delta > 0) window.scrollBy(0, delta);
    });
    await L.sleep(80);
  }
  const file = path.join(OUT, name);
  await P.screenshot({ path: file, fullPage: false });
  return file;
}

async function openPage(browser, vp, engine, port) {
  const ctx = await browser.newContext({
    viewport: { width: vp.w, height: vp.h },
    deviceScaleFactor: vp.s,
    isMobile: vp.m,
    hasTouch: vp.m
  });
  if (vp.m) {
    await ctx.addInitScript(() => {
      const mm = window.matchMedia.bind(window);
      window.matchMedia = (q) => /display-mode:\s*standalone/.test(q)
        ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }
        : mm(q);
      try { Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }); } catch (_) {}
    });
  }
  const MOCK = L.fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
  const P = await ctx.newPage();
  const errs = [];
  P.on('pageerror', (e) => errs.push(e.message));
  P.on('dialog', (d) => d.accept());
  if (engine === 'chromium') {
    const cdp = await ctx.newCDPSession(P);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top || 0, bottom: vp.bottom || 0, left: 0, right: 0 } });
  }
  await P.goto('http://localhost:' + port + '/game_tracker.html', { waitUntil: 'domcontentloaded' });
  await P.evaluate((inset) => {
    document.documentElement.style.setProperty('--tt-sat', inset.top + 'px');
    document.documentElement.style.setProperty('--tt-sab', inset.bottom + 'px');
    document.documentElement.style.setProperty('--tt-sat-c', (inset.top > 30 ? 100 : inset.top) + 'px');
  }, { top: vp.top || 0, bottom: vp.bottom || 0 });
  await P.waitForFunction(() => typeof window.__fireAuth === 'function');
  await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
  await L.sleep(1100);
  return { ctx, P, errs };
}

async function scorerState(P) {
  return P.evaluate(() => {
    const input = document.getElementById('nz-net-input');
    const row = document.querySelector('#nz-scorer .nz-delta-row');
    const wrap = document.getElementById('nz-delta-wrap');
    const ir = input.getBoundingClientRect();
    const rr = row.getBoundingClientRect();
    const wr = wrap.getBoundingClientRect();
    return {
      toggle: !!document.querySelector('#nz-scorer .nz-sign-toggle, #nz-sign-minus, #nz-sign-plus'),
      input: !!input && getComputedStyle(input).display !== 'none',
      steps: [...document.querySelectorAll('#nz-scorer .nz-quick-row .nz-net-step')].map((b) => b.textContent.trim()),
      nertz: !!document.getElementById('nz-got-nertz-btn'),
      dock: !!document.querySelector('.v262-dock, #v262-undo, #v262-log'),
      val: input.value,
      preview: (document.getElementById('nz-preview') || {}).textContent,
      neg: input.classList.contains('is-neg'),
      inputW: Math.round(ir.width),
      rowW: Math.round(rr.width),
      wrapW: Math.round(wr.width),
      fill: ir.width >= rr.width - 2,
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      headerBtns: [...document.querySelectorAll('.app-header button, .app-header a')].map((el) => (el.id || el.className || el.textContent || '').toString().trim()).slice(0, 12)
    };
  });
}

async function runViewport(browser, engine, vp) {
  const tag = engine + '-' + vp.n;
  const { ctx, P, errs } = await openPage(browser, vp, engine, PORT);

  await startNertz(P, ['Ann', 'Bo', 'Cy', 'Di']);
  await P.click('#nz-mode-teams');
  await L.sleep(300);
  await P.click('#nz-roster .nz-row[data-idx="0"]');
  await L.sleep(80);
  let st = await scorerState(P);
  check(tag + ' Teams: sign toggle gone', !st.toggle, st);
  check(tag + ' Teams: input, 6 steppers, Got Nertz, dock stay', st.input && st.steps.join() === '−10,−5,−1,+1,+5,+10' && st.nertz && st.dock, st);
  check(tag + ' Teams: input fills the freed row', st.fill && st.inputW > 0, st);
  check(tag + ' Teams: no sideways scroll', st.scrollW === st.innerW, st);
  await P.fill('#nz-net-input', '-8');
  await P.evaluate(() => window.nzSyncPreview && nzSyncPreview());
  st = await scorerState(P);
  check(tag + ' Teams: typed -8 is signed', st.val === '-8' && /^-8$/.test(String(st.preview).trim()) && st.neg, st);
  await P.click('#nz-scorer .nz-net-step:has-text("−5")');
  await L.sleep(80);
  st = await scorerState(P);
  check(tag + ' Teams: −5 stepper → −13', st.val === '-13' && /^-13$/.test(String(st.preview).trim()), st);
  await P.evaluate(() => window.scrollTo(0, 0));
  await L.sleep(80);
  const teamsShot = await shot(P, 'nertz126_teams_round_' + tag + '.png', vp.h <= 700);
  const teamsPng = pngSize(teamsShot);
  check(tag + ' Teams shot is ' + vp.s + 'x (' + (vp.w * vp.s) + 'x' + (vp.h * vp.s) + ')', teamsPng.w === vp.w * vp.s && teamsPng.h === vp.h * vp.s, teamsPng);

  await startNertz(P, ['Ann', 'Bo', 'Cy']);
  await P.click('#nz-roster .nz-row[data-idx="0"]');
  await L.sleep(80);
  st = await scorerState(P);
  check(tag + ' Solo: sign toggle gone', !st.toggle, st);
  check(tag + ' Solo: input, 6 steppers, Got Nertz, dock stay', st.input && st.steps.length === 6 && st.nertz && st.dock, st);
  check(tag + ' Solo: input fills the freed row', st.fill, st);
  check(tag + ' Solo: no sideways scroll', st.scrollW === st.innerW, st);
  await P.fill('#nz-net-input', '12');
  await P.evaluate(() => window.nzSyncPreview && nzSyncPreview());
  await P.click('#nz-scorer .nz-net-step:has-text("−10")');
  await L.sleep(80);
  st = await scorerState(P);
  check(tag + ' Solo: +12 then −10 → +2', st.val === '2' && /^\+?2$/.test(String(st.preview).trim().replace('+', '')), st);
  await P.click('#nz-scorer .nz-net-step:has-text("−5")');
  await L.sleep(80);
  st = await scorerState(P);
  check(tag + ' Solo: quick −5 from +2 → −3', st.val === '-3' && /^-3$/.test(String(st.preview).trim()) && st.neg, st);
  await P.evaluate(() => window.scrollTo(0, 0));
  await L.sleep(80);
  const soloShot = await shot(P, 'nertz126_solo_round_' + tag + '.png', vp.h <= 700);
  const soloPng = pngSize(soloShot);
  check(tag + ' Solo shot is ' + vp.s + 'x', soloPng.w === vp.w * vp.s && soloPng.h === vp.h * vp.s, soloPng);

  check(tag + ' no page errors', errs.length === 0, errs);
  await ctx.close();
}

async function rummikubShot(browser, vp, port, name) {
  const { ctx, P } = await openPage(browser, vp, 'chromium', port);
  await startRummikub(P);
  const classic = await P.$('#rk-mode-classic, #rk-shell [data-mode-btn="classic"], button:has-text("Classic")');
  if (classic) {
    try { await classic.click(); await L.sleep(200); } catch (_) {}
  }
  await P.evaluate(() => window.scrollTo(0, 0));
  await L.sleep(80);
  const file = await shot(P, name);
  const ui = await P.evaluate(() => ({
    toggle: !!document.querySelector('.rk-sign-toggle'),
    minus: !!document.getElementById('rk-sign-minus') || !!document.querySelector('.rk-sign-btn'),
    mode: (document.getElementById('rk-shell') || {}).getAttribute && document.getElementById('rk-shell').getAttribute('data-mode')
  }));
  await ctx.close();
  return { file, ui };
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  let baseSrv = null;
  if (BASE) baseSrv = L.serve(BASE, BASE_PORT);
  const ch = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });

  for (const vp of VPS) {
    try { await runViewport(ch, 'chromium', vp); }
    catch (e) {
      failed++;
      console.log('FAIL chromium', vp.n, e && e.stack ? e.stack.split('\n').slice(0, 8).join(' | ') : e);
    }
  }

  if (BASE) {
    const vp402 = VPS[0];
    const basePage = await openPage(ch, vp402, 'chromium', BASE_PORT);
    await startNertz(basePage.P, ['Ann', 'Bo', 'Cy', 'Di']);
    await basePage.P.click('#nz-mode-teams');
    await L.sleep(300);
    await basePage.P.click('#nz-roster .nz-row[data-idx="0"]');
    await L.sleep(80);
    await basePage.P.evaluate(() => window.scrollTo(0, 0));
    await shot(basePage.P, 'nertz126_base_teams_round_chromium-402.png');
    const baseToggle = await basePage.P.evaluate(() => !!document.querySelector('#nz-scorer .nz-sign-toggle'));
    check('base 402 Teams still shows the sign toggle', baseToggle);
    await basePage.ctx.close();

    const v126Page = await openPage(ch, vp402, 'chromium', PORT);
    await startNertz(v126Page.P, ['Ann', 'Bo', 'Cy', 'Di']);
    await v126Page.P.click('#nz-mode-teams');
    await L.sleep(300);
    await v126Page.P.click('#nz-roster .nz-row[data-idx="0"]');
    await L.sleep(80);
    await v126Page.P.evaluate(() => window.scrollTo(0, 0));
    await shot(v126Page.P, 'nertz126_v126_teams_round_chromium-402.png');
    await v126Page.ctx.close();

    const rkVp = VPS[0];
    const rkBase = await rummikubShot(ch, rkVp, BASE_PORT, 'nertz126_rummikub_base_chromium-402.png');
    const rkNew = await rummikubShot(ch, rkVp, PORT, 'nertz126_rummikub_v126_chromium-402.png');
    check('Rummikub Classic sign toggle remains on v126', rkNew.ui.toggle, rkNew.ui);
    L.fs.writeFileSync(path.join(OUT, 'nertz126_rummikub_ui.json'), JSON.stringify({ base: rkBase.ui, v126: rkNew.ui }, null, 2));
  }

  await ch.close();
  srv.close();
  if (baseSrv) baseSrv.close();
  L.fs.writeFileSync(path.join(OUT, 'nertz126_qa_results.txt'), results.join('\n') + '\nfailed=' + failed + '\n');
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

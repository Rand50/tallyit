// Backgammon Round History must sit fully inside #bg-board and above the dock.
// Scroll the page only; never scroll the clipped board.
// ROOT=<repo> PORT=<port> node v123_bg_history_clear.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const { webkit } = require('playwright-core');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54970);
const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 600) : ''));
  if (!c) failed++;
  console.log((c ? 'PASS ' : 'FAIL ') + n);
};

async function startBackgammon(P) {
  await P.evaluate(() => { try { if (window.discardGame) window.discardGame(); } catch (_) {} window.showView('new'); });
  await L.sleep(200);
  await P.evaluate(() => window.selectGame('backgammon'));
  await L.sleep(250);
  await P.evaluate(() => {
    const i = document.getElementById('new-player-name');
    if (i) { i.value = 'Bo'; window.addPlayer(); }
    window.startGame();
  });
  await L.sleep(400);
}

async function recordGames(P, n) {
  for (let i = 0; i < n; i++) {
    await P.evaluate(() => {
      const plaque = document.querySelector('#bg-plaques .bg-plaque');
      if (plaque) plaque.click();
    });
    await L.sleep(80);
    await P.evaluate(() => {
      const btn = document.querySelector('#bg-chips [data-win="single"]');
      if (btn) btn.click();
    });
    await L.sleep(160);
  }
}

async function measure(P) {
  await P.evaluate(() => {
    const board = document.querySelector('.bg-board');
    if (board) board.scrollTop = 0;
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await L.sleep(80);
  return P.evaluate(() => {
    const board = document.querySelector('.bg-board');
    const ledger = document.querySelector('.bg-ledger');
    const dock = document.getElementById('v262-ctl');
    const br = board.getBoundingClientRect();
    const lr = ledger.getBoundingClientRect();
    const dockTop = dock.getBoundingClientRect().top;
    return {
      boardScrollTop: board.scrollTop,
      boardOverflowY: getComputedStyle(board).overflowY,
      ledgerInside: lr.top >= br.top - 0.5 && lr.bottom <= br.bottom + 0.5,
      clipPx: Math.max(0, lr.bottom - br.bottom),
      dockClear: dockTop - lr.bottom,
      pageScrollY: window.scrollY,
      games: document.querySelectorAll('#bg-history li:not(.bg-ledger-empty)').length
    };
  });
}

async function runEngine(engine, launch, vp) {
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: true, hasTouch: true });
  const MOCK = L.fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
  const P = await ctx.newPage();
  P.on('dialog', (d) => d.accept());
  if (engine === 'chromium') {
    const cdp = await ctx.newCDPSession(P);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top, bottom: vp.bottom, left: 0, right: 0 } });
  }
  await P.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'domcontentloaded' });
  const safe = async () => {
    if (engine !== 'webkit') return;
    await P.evaluate((v) => {
      const r = document.documentElement;
      r.style.setProperty('--tt-sat', v.top + 'px');
      r.style.setProperty('--tt-sab', v.bottom + 'px');
      r.style.setProperty('--tt-sat-c', v.top > 30 ? '100px' : v.top + 'px');
    }, vp);
  };
  await safe();
  await P.waitForFunction(() => typeof window.__fireAuth === 'function', null, { timeout: 15000 });
  await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
  await L.sleep(1000);
  await safe();
  await P.evaluate(() => { const tip = document.getElementById('tt-install-tip'); if (tip) tip.hidden = true; });

  await startBackgammon(P);
  await safe();
  const empty = await measure(P);
  check(engine + ' ' + vp.n + ' empty Round History is inside the board and above the dock', empty.boardScrollTop === 0 && empty.ledgerInside && empty.dockClear >= 12, empty);

  await recordGames(P, 3);
  await safe();
  const three = await measure(P);
  check(engine + ' ' + vp.n + ' 3-game Round History is inside the board and above the dock', three.boardScrollTop === 0 && three.games >= 3 && three.ledgerInside && three.dockClear >= 12, three);

  await ctx.close();
  await b.close();
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const vps = [
    { n: '375', w: 375, h: 667, s: 2, top: 20, bottom: 0 },
    { n: '402', w: 402, h: 874, s: 3, top: 62, bottom: 34 }
  ];
  for (const vp of vps) {
    await runEngine('chromium', () => L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] }), vp);
    await runEngine('webkit', () => webkit.launch({ headless: true }), vp);
  }
  srv.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

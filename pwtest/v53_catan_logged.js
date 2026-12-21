// v53: logged Catan roll stats + generated board on History detail and Feed.
// Usage: cd pwtest && node v53_catan_logged.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const Board = require('../v3/catan_board.js');
const Logged = require('../v3/v53_catan_logged.js');
const T = require('./v30_seed.js');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = +(process.env.PORT || 54653);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push(`${c ? 'PASS' : 'FAIL'} ${n}${!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 700) : ''}`);
  if (!c) failed++;
  console.log((c ? 'PASS' : 'FAIL') + ' ' + n);
};

const VPS = [
  { n: 'phone402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipadP', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 },
];

function sampleMeta() {
  const board = Logged.compactBoard(Board.generateBoard({ size: '34', mode: 'balanced', seed: 42 }));
  const counts = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 6, 7: 5, 8: 7, 9: 4, 10: 3, 11: 2, 12: 1 };
  return {
    diceStats: Logged.enrichDiceStats({
      totalRolls: 38, digitalCount: 20, manualCount: 18, counts,
      eventDie: { total: 38, counts: { barbarian: 18, trade: 7, politics: 6, science: 7 } },
      config: { count: 2, sides: 6, robberSum: 7, label: '2d6' }
    }),
    catanBoard: board
  };
}

async function overflow(P) {
  return P.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

(async () => {
  const server = L.serve(ROOT, PORT);
  const browser = await chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });

  // ---- live log flow: generate board, roll, log, History detail ----
  for (const vp of VPS) {
    const { ctx, P, errs } = await L.open(browser, vp, PORT);
    await P.evaluate(() => window.showView('new'));
    await L.sleep(200);
    await P.click('#game-grid .game-card[data-game="catan"]');
    await L.sleep(300);
    await P.evaluate(() => {
      const names = ['Audrey', 'Kit'];
      names.forEach((nm) => {
        const chips = [...document.querySelectorAll('#player-chips .player-chip')];
        if (chips.some((c) => c.textContent.includes(nm))) return;
        const i = document.getElementById('new-player-name');
        if (i) { i.value = nm; window.addPlayer(); }
      });
    });
    await L.sleep(200);
    const gen = await P.$('#v27-cb-entry');
    check(vp.n + ' setup shows Generate board', !!(gen && await gen.isVisible()));
    if (gen) { await gen.click(); await L.sleep(400); }
    check(vp.n + ' board sheet opens', await P.evaluate(() => { const s = document.getElementById('v27-cb-sheet'); return !!(s && !s.hidden); }));
    await P.click('#v27-cb-close');
    await L.sleep(200);
    await P.click('#btn-v21-start-scoring');
    await L.sleep(400);
    const attached = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      return !!(g && g.meta && g.meta.catanBoard && g.meta.catanBoard.hexes && g.meta.catanBoard.hexes.length);
    });
    check(vp.n + ' starting Catan attaches the generated board for this game', attached);

    await P.click('#dice-open-btn');
    await L.sleep(200);
    for (const n of [8, 6, 8, 5, 9, 8, 4, 7, 6, 10]) {
      await P.click('.dice-phys-btn[data-sum="' + n + '"]');
      await L.sleep(40);
    }
    await P.click('#dice-close-btn');
    await L.sleep(150);
    await P.evaluate(() => { window.selectCatanPlayer(0); window.catanStep(1); window.catanStep(1); });
    await P.click('#v262-log');
    await L.sleep(200);
    await P.click('#btn-v21-end-save');
    await L.sleep(600);
    const saved = await P.evaluate(() => {
      const h = window.ScoreTracker.getState().history[0];
      return h && h.meta ? { rolls: h.meta.diceStats && h.meta.diceStats.totalRolls, board: !!(h.meta.catanBoard && h.meta.catanBoard.hexes), most: h.meta.diceStats && h.meta.diceStats.mostRolled } : null;
    });
    check(vp.n + ' logged game keeps diceStats and catanBoard', !!(saved && saved.rolls === 10 && saved.board), saved);

    await P.click('#history-list .v27-hl-card');
    await P.waitForSelector('#v26-hist-sheet:not([hidden]) .v53-cl-stats', { timeout: 8000 });
    await P.evaluate(() => { const el = document.querySelector('#v26-hist-sheet .v53-cl-stats'); if (el) el.scrollIntoView({ block: 'start' }); });
    await L.sleep(300);
    const detail = await P.evaluate(() => ({
      bars: document.querySelectorAll('#v26-hist-sheet .v53-cl-bar').length,
      red: document.querySelectorAll('#v26-hist-sheet .v53-cl-bar.is-red').length,
      board: !!document.querySelector('#v26-hist-sheet .v53-cl-board svg'),
      empty: !!document.querySelector('#v26-hist-sheet .v53-cl-empty'),
      overflow: document.documentElement.scrollWidth - window.innerWidth
    }));
    check(vp.n + ' History detail shows 2-12 histogram and generated board', detail.bars === 11 && detail.red === 2 && detail.board && detail.overflow <= 0, detail);
    await P.screenshot({ path: path.join(OUT, 'v53_' + vp.n + '_history_detail.png'), fullPage: false });
    const sheet = await P.$('#v26-hist-sheet .v26-hist-body');
    if (sheet) await sheet.screenshot({ path: path.join(OUT, 'v53_' + vp.n + '_history_detail_body.png') }).catch(() => {});
    check(vp.n + ' History detail has no page errors', errs.length === 0, errs);
    await ctx.close();
  }

  // ---- stale board: start without generating ----
  {
    const vp = VPS[0];
    const { ctx, P } = await L.open(browser, vp, PORT);
    await P.evaluate(() => {
      const b = window.TallyItCatanBoard.generateBoard({ size: '34', mode: 'balanced', seed: 99 });
      localStorage.setItem('tallyit_v27_catan_board', JSON.stringify({ mode: 'balanced', board: b }));
    });
    await P.reload({ waitUntil: 'networkidle' });
    await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
    await L.sleep(800);
    await P.evaluate(() => { window.showView('new'); window.quickStart('catan'); window.startGame(); });
    await L.sleep(500);
    const stale = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      return !!(g && g.meta && g.meta.catanBoard);
    });
    check('fresh Catan start does not attach a leftover stored board', stale === false, { stale });
    await P.evaluate(() => window.discardGame());
    await ctx.close();
  }

  // ---- Feed card + detail ----
  {
    const MOCK = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'mock-v30.js'), 'utf8');
    const meta = sampleMeta();
    for (const vp of VPS) {
      const data = T.feedSeed();
      data.sdb.games.forEach((g) => {
        if (g.game_type === 'catan' && g.is_posted) {
          g.payload = Object.assign({}, g.payload || {}, { meta: meta, players: (g.payload && g.payload.players) || [] });
        }
      });
      const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: vp.m, hasTouch: vp.m });
      await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
      await ctx.addInitScript(T.init, [data, true, true]);
      const P = await ctx.newPage();
      const errs = [];
      P.on('pageerror', (e) => errs.push(e.message));
      await P.goto('http://localhost:' + PORT + '/game_tracker.html', { waitUntil: 'networkidle' });
      await P.evaluate((u) => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: u, email: 'rand@example.com' } }), T.ME);
      await L.sleep(1600);
      await P.evaluate(() => window.showView('social'));
      await L.sleep(400);
      await P.click('#soc-tab-feed').catch(() => {});
      await L.sleep(1200);
      await P.waitForSelector('#soc-panel-feed .v30-fd-card[data-game="catan"]', { timeout: 10000 });
      await P.waitForSelector('#soc-panel-feed .v30-fd-card[data-game="catan"] .v53-cl-stats', { timeout: 10000 });
      const card = await P.evaluate(() => {
        const c = document.querySelector('#soc-panel-feed .v30-fd-card[data-game="catan"]');
        return {
          stats: !!(c && c.querySelector('.v53-cl-stats')),
          board: !!(c && c.querySelector('.v53-cl-board svg')),
          event: !!(c && c.querySelector('.v53-cl-event')),
          overflow: document.documentElement.scrollWidth - window.innerWidth
        };
      });
      check(vp.n + ' Feed Catan card shows roll stats and generated board', card.stats && card.board && card.event && card.overflow <= 0, card);
      const cardEl = await P.$('#soc-panel-feed .v30-fd-card[data-game="catan"]');
      if (cardEl) {
        await cardEl.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await L.sleep(200);
        await cardEl.screenshot({ path: path.join(OUT, 'v53_' + vp.n + '_feed_card.png') });
      }
      await P.screenshot({ path: path.join(OUT, 'v53_' + vp.n + '_feed.png') });
      await cardEl.click();
      await P.waitForSelector('#v26-hist-sheet:not([hidden]) .v53-cl-stats', { timeout: 8000 });
      await P.evaluate(() => { const el = document.querySelector('#v26-hist-sheet .v53-cl-stats'); if (el) el.scrollIntoView({ block: 'start' }); });
      await L.sleep(400);
      const fd = await P.evaluate(() => ({
        bars: document.querySelectorAll('#v26-hist-sheet .v53-cl-bar').length,
        board: !!document.querySelector('#v26-hist-sheet .v53-cl-board svg'),
        event: !!document.querySelector('#v26-hist-sheet .v53-cl-event'),
        overflow: document.documentElement.scrollWidth - window.innerWidth
      }));
      check(vp.n + ' Feed detail shows histogram, Event Die, and board', fd.bars === 11 && fd.board && fd.event && fd.overflow <= 0, fd);
      await P.screenshot({ path: path.join(OUT, 'v53_' + vp.n + '_feed_detail.png') });
      check(vp.n + ' Feed flow has no page errors', errs.length === 0, errs);
      await ctx.close();
    }
  }

  // ---- missing data stays hidden ----
  {
    const vp = VPS[0];
    const { ctx, P } = await L.open(browser, vp, PORT);
    await P.evaluate(() => { window.showView('new'); window.quickStart('catan'); window.startGame(); });
    await L.sleep(400);
    await P.click('#v262-log');
    await L.sleep(200);
    await P.click('#btn-v21-end-save');
    await L.sleep(500);
    await P.click('#history-list .v27-hl-card');
    await P.waitForSelector('#v26-hist-sheet:not([hidden]) .v26-hist-title', { timeout: 8000 });
    const hidden = await P.evaluate(() => ({
      stats: !!document.querySelector('#v26-hist-sheet .v53-cl-stats'),
      board: !!document.querySelector('#v26-hist-sheet .v53-cl-board')
    }));
    check('logged Catan with no rolls and no board shows neither section', !hidden.stats && !hidden.board, hidden);
    await ctx.close();
  }

  fs.writeFileSync(path.join(OUT, 'v53_catan_logged_results.txt'), results.join('\n'));
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED (' + results.length + ')');
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

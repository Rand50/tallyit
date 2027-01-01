const { chromium, serve, open, sleep } = require('./lib262.js');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = 54442;
const OUT = process.env.OUT || '/opt/cursor/artifacts';

const VPS = [
  { n: '402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: '375', w: 375, h: 667, s: 3, m: true, top: 59, bottom: 34 },
  { n: 'ipad', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 },
];

const ROOM = {
  room_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  code: 'K7MP2Q',
  status: 'open',
  version: 1,
  expires_at: '2027-01-02T04:00:00.000Z',
  game_type: 'skyjo',
  updated_at: '2027-01-01T16:00:00.000Z',
  snapshot: {
    gameTitle: 'Skyjo',
    gameType: 'skyjo',
    roundLabel: 'Round 2',
    status: 'open',
    updatedAt: '2027-01-01T16:00:00.000Z',
    players: [
      { name: 'Priya', score: -3, place: 1, isWinner: true, status: 'playing' },
      { name: 'Rand', score: 8, place: 2, isWinner: false, status: 'playing' },
      { name: 'Jules', score: 22, place: 3, isWinner: false, status: 'playing' },
      { name: 'Maya', score: 28, place: 4, isWinner: false, status: 'playing' }
    ]
  }
};

async function addPlayers(P, names) {
  await P.evaluate((list) => {
    const i = document.getElementById('new-player-name');
    list.forEach((n) => { i.value = n; window.addPlayer(); });
  }, names);
  await sleep(200);
}

async function revealTile(P) {
  await P.evaluate(() => window.showView && showView('new'));
  await sleep(300);
  await P.evaluate(() => {
    const card = document.querySelector('#game-grid .game-card[data-game="skyjo"], #v26-all-grid .game-card[data-game="skyjo"]');
    if (card) card.scrollIntoView({ block: 'center' });
  });
  await sleep(250);
}

async function startSkyjo(P) {
  await revealTile(P);
  await P.click('#game-grid .game-card[data-game="skyjo"]');
  await sleep(400);
  await addPlayers(P, ['Maya', 'Jules', 'Priya']);
  await P.click('#v21-sticky-cta button, button:has-text("Start Scoring")');
  await sleep(600);
}

async function enterRound(P, totals, wentOut) {
  await P.evaluate(({ totals, wentOut }) => {
    const g = window.ScoreTracker.getState().currentGame;
    let s = g.sj;
    totals.forEach((n, i) => { s = window.SkyjoLogic.setDraftTotal(s, i, n).state; });
    s = window.SkyjoLogic.setWentOut(s, wentOut).state;
    window.SkyjoEngineSync(s);
  }, { totals, wentOut });
  await sleep(200);
}

async function metrics(P) {
  return P.evaluate(() => {
    const save = document.getElementById('sj-save');
    const dock = document.querySelector('#v262-ctl .v262-ctl-in');
    const extras = document.getElementById('btn-extras');
    const extrasFace = extras ? getComputedStyle(extras, '::before') : null;
    return {
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      theme: document.body.classList.contains('theme-skyjo'),
      saveBottom: save ? Math.round(save.getBoundingClientRect().bottom) : null,
      dockTop: dock ? Math.round(dock.getBoundingClientRect().top) : null,
      extrasTop: extras ? Math.round(extras.getBoundingClientRect().top) : null,
      extrasBefore: extrasFace ? extrasFace.backgroundColor : null,
      x2: !!(document.querySelector('.sj-note') && /× 2|x2/.test(document.querySelector('.sj-note').textContent)),
      headerW: (() => {
        const sky = document.querySelector('.sj-sky');
        return sky ? Math.round(sky.getBoundingClientRect().width) : null;
      })(),
    };
  });
}

async function mockLive(P) {
  await P.evaluate((room) => {
    const client = window.supabase && window.__sb;
    const wrap = (sb) => {
      if (!sb || sb.__skyjoLive) return;
      const orig = typeof sb.rpc === 'function' ? sb.rpc.bind(sb) : async () => ({ data: null, error: { message: 'no rpc' } });
      sb.rpc = async (name, args) => {
        if (name === 'live_table_create') return { data: { room_id: room.room_id, code: room.code, status: 'open', version: 1, expires_at: room.expires_at }, error: null };
        if (name === 'live_table_publish') return { data: { room_id: room.room_id, code: room.code, status: 'open', version: 2, expires_at: room.expires_at }, error: null };
        if (name === 'live_table_end') return { data: { room_id: room.room_id, code: room.code, status: 'ended', version: 3, expires_at: room.expires_at }, error: null };
        if (name === 'live_table_join') {
          const code = String((args && args.p_code) || '').toUpperCase();
          if (code !== room.code) return { data: null, error: { message: 'not_found', code: 'P0002' } };
          return { data: { room_id: room.room_id, code: room.code, game_type: 'skyjo', snapshot: room.snapshot, status: 'open', version: 1, updated_at: room.updated_at }, error: null };
        }
        return orig(name, args);
      };
      sb.__skyjoLive = true;
    };
    wrap(window.sb);
    void client;
  }, ROOM);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = serve(ROOT, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/local/bin/google-chrome', args: ['--no-sandbox'] });
  const report = [];
  for (const vp of VPS) {
    const { ctx, P, errs } = await open(browser, vp, PORT);
    await revealTile(P);
    await P.screenshot({ path: path.join(OUT, `skyjo_play_${vp.n}.png`) });
    await P.click('#game-grid .game-card[data-game="skyjo"]');
    await sleep(400);
    await P.screenshot({ path: path.join(OUT, `skyjo_setup_${vp.n}.png`) });
    await addPlayers(P, ['Maya', 'Jules', 'Priya']);
    await P.click('#v21-sticky-cta button');
    await sleep(700);
    await enterRound(P, [8, 14, 22, -3], 1);
    const m = await metrics(P);
    await P.screenshot({ path: path.join(OUT, `skyjo_score_${vp.n}.png`) });
    await P.click('#sj-save');
    await sleep(300);
    await P.click('.sj-hist-row');
    await sleep(300);
    await P.screenshot({ path: path.join(OUT, `skyjo_edit_${vp.n}.png`) });
    await P.click('#sj-edit-cancel');
    await sleep(200);
    await P.click('#v262-log');
    await sleep(400);
    await P.screenshot({ path: path.join(OUT, `skyjo_finish_${vp.n}.png`) });
    const keep = await P.$('button:has-text("Keep playing")');
    if (keep) await keep.click();
    await sleep(300);
    report.push({
      vp: vp.n,
      ...m,
      clearsDock: m.saveBottom != null && m.dockTop != null && m.saveBottom <= m.dockTop - 4,
      noSideScroll: m.scrollW === m.innerW,
      errs: errs.slice(0, 4),
    });
    await ctx.close();
  }

  const vp = VPS[0];
  {
    const { ctx, P } = await open(browser, vp, PORT);
    await startSkyjo(P);
    await enterRound(P, [8, 14, 22, -3], 1);
    await P.click('#sj-save');
    await sleep(200);
    await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      let s = g.sj;
      for (let r = 0; r < 6; r++) {
        [20, 18, 22, 16].forEach((n, i) => { s = window.SkyjoLogic.setDraftTotal(s, i, n).state; });
        s = window.SkyjoLogic.setWentOut(s, 3).state;
        s = window.SkyjoLogic.commitRound(s).state;
      }
      window.SkyjoEngineSync(s);
    });
    await P.click('#v262-log');
    await sleep(400);
    await P.evaluate(() => window.TallyLogSheet && TallyLogSheet.logGame());
    await sleep(800);
    await P.evaluate(() => {
      const recap = document.querySelector('#v58-recap-sheet [data-v58="done"], #v58-recap-sheet [data-v58="close"], #v58-recap-sheet .v58-recap-x');
      if (recap) recap.click();
      const sheet = document.getElementById('v58-recap-sheet');
      if (sheet) sheet.hidden = true;
    });
    await sleep(300);
    await P.evaluate(() => window.showView && showView('history'));
    await sleep(500);
    const card = await P.$('#history-list .v27-hl-card, #history-list .history-item, #history-list button, #history-list [data-hid]');
    if (card) await card.click();
    await sleep(500);
    await P.evaluate(() => {
      const rounds = document.querySelector('#v26-hist-sheet, .v26-hist-rounds, #history-detail');
      if (rounds && rounds.scrollIntoView) rounds.scrollIntoView({ block: 'end' });
    });
    await sleep(200);
    await P.screenshot({ path: path.join(OUT, 'skyjo_history_402.png') });
    await P.evaluate(() => {
      const sheet = document.getElementById('v26-hist-sheet') || document.querySelector('.v26-hist-sheet, #history-detail, .v27-hl-detail');
      const scroller = sheet || document.scrollingElement;
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
      window.scrollTo(0, document.body.scrollHeight);
    });
    await sleep(250);
    await P.screenshot({ path: path.join(OUT, 'skyjo_history_rounds_402.png') });
    await ctx.close();
  }

  {
    const { ctx, P } = await open(browser, vp, PORT);
    await mockLive(P);
    await startSkyjo(P);
    await enterRound(P, [8, 14, 22, -3], 1);
    await P.click('#sj-save');
    await sleep(200);
    await P.click('#btn-extras');
    await sleep(300);
    const live = await P.$('[data-ex="live-table"], button:has-text("Live Table")');
    if (live) await live.click();
    await sleep(700);
    await P.screenshot({ path: path.join(OUT, 'skyjo_live_host_402.png') });
    await ctx.close();
  }

  {
    const ctx = await browser.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', async (r) => {
      const mock = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');
      const patch = `
        (function(){
          const ROOM = ${JSON.stringify(ROOM)};
          const origCreate = window.supabase.createClient;
          window.supabase.createClient = function(){
            const sb = origCreate.apply(this, arguments);
            const orig = sb.rpc.bind(sb);
            sb.rpc = async (name, args) => {
              if (name === 'live_table_join') {
                const code = String((args && args.p_code) || '').toUpperCase();
                if (code !== ROOM.code) return { data: null, error: { message: 'not_found', code: 'P0002' } };
                return { data: { room_id: ROOM.room_id, code: ROOM.code, game_type: 'skyjo', snapshot: ROOM.snapshot, status: 'open', version: 1, updated_at: ROOM.updated_at }, error: null };
              }
              return orig(name, args);
            };
            return sb;
          };
        })();
      `;
      await r.fulfill({ status: 200, contentType: 'application/javascript', body: mock + '\n' + patch });
    });
    const P = await ctx.newPage();
    const cdp = await ctx.newCDPSession(P);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 62, bottom: 34, left: 0, right: 0 } });
    await P.goto(`http://localhost:${PORT}/game_tracker.html?join=K7MP2Q`, { waitUntil: 'networkidle' });
    await P.evaluate(async () => {
      if (window.TallyItLiveTable && window.TallyItLiveTable.startGuest) await window.TallyItLiveTable.startGuest('K7MP2Q');
    });
    await sleep(900);
    await P.screenshot({ path: path.join(OUT, 'skyjo_live_viewer_402.png') });
    await ctx.close();
  }

  fs.writeFileSync(path.join(OUT, 'skyjo_qa_metrics.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });

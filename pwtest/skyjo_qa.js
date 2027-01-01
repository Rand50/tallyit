const { chromium, serve, open, sleep } = require('./lib262.js');
const { webkit } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');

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
    roundLabel: 'Round 3',
    status: 'open',
    updatedAt: '2027-01-01T16:00:00.000Z',
    players: [
      { name: 'Priya', score: 1, place: 1, isWinner: true, status: 'playing' },
      { name: 'Rand', score: 19, place: 2, isWinner: false, status: 'playing' },
      { name: 'Jules', score: 31, place: 3, isWinner: false, status: 'playing' },
      { name: 'Maya', score: 34, place: 4, isWinner: false, status: 'playing' }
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

async function applySafeArea(P, vp) {
  await P.evaluate((v) => {
    const r = document.documentElement;
    r.style.setProperty('--tt-sat', (v.top || 0) + 'px');
    r.style.setProperty('--tt-sab', (v.bottom || 0) + 'px');
    r.style.setProperty('--tt-sat-c', (v.top || 0) > 30 ? '100px' : ((v.top || 0) + 'px'));
  }, vp);
}

async function openWebkit(browser, vp, port) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: vp.m, hasTouch: vp.m });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
  const P = await ctx.newPage();
  const errs = [];
  P.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  P.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  P.on('dialog', (d) => d.accept());
  await P.goto(`http://localhost:${port}/game_tracker.html`, { waitUntil: 'domcontentloaded' });
  await applySafeArea(P, vp);
  await P.waitForFunction(() => typeof window.__fireAuth === 'function');
  await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
  await sleep(1200);
  await applySafeArea(P, vp);
  return { ctx, P, errs };
}

async function measureLanding(P) {
  return P.evaluate(() => {
    const save = document.getElementById('sj-save');
    const dock = document.querySelector('#v262-ctl .v262-ctl-in');
    const out = document.querySelector('.sj-out');
    const rows = [...document.querySelectorAll('.sj-row')];
    const sr = save.getBoundingClientRect();
    const dr = dock.getBoundingClientRect();
    const hit = document.elementFromPoint(sr.left + sr.width / 2, sr.top + sr.height / 2);
    const fullyVisible = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.height > 0 && r.top >= -0.5 && r.bottom <= dr.top + 0.5;
    };
    const lastTwo = rows.slice(-2);
    return {
      players: rows.length,
      clear: Math.round(dr.top - sr.bottom),
      hittable: !!(hit && (hit === save || save.contains(hit))),
      scrollY: Math.round(window.scrollY || 0),
      outVisible: fullyVisible(out),
      lastTwoVisible: lastTwo.length === 2 && lastTwo.every(fullyVisible),
      visibleRows: rows.filter(fullyVisible).length,
    };
  });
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
  const clearance = [];
  const NAMES = ['Randw50', 'Audrey', 'Christopher', 'Alexanderthegreat', 'Leah', 'Noor', 'Sam'];
  for (const vp of VPS) {
    for (let n = 2; n <= 8; n++) {
      const { ctx, P } = await open(browser, vp, PORT);
      await revealTile(P);
      await P.click('#game-grid .game-card[data-game="skyjo"]');
      await sleep(400);
      await addPlayers(P, NAMES.slice(0, n - 1));
      await P.click('#v21-sticky-cta button');
      await sleep(700);
      await P.evaluate(() => window.scrollTo(0, 0));
      await sleep(150);
      const measure = () => P.evaluate(() => {
        const save = document.getElementById('sj-save');
        const dock = document.querySelector('#v262-ctl .v262-ctl-in');
        const word = document.querySelector('.sj-wordmark');
        const sr = save.getBoundingClientRect();
        const hit = document.elementFromPoint(sr.left + sr.width / 2, sr.top + sr.height / 2);
        const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
        const taps = [...document.querySelectorAll('.sj-score, .sj-minus, .sj-out-btn, .sj-save, .sj-row')];
        const short = taps.filter((el) => {
          const r = el.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) return false;
          const needsWidth = el.classList.contains('sj-score') || el.classList.contains('sj-minus') || el.classList.contains('sj-out-btn') || el.classList.contains('sj-save');
          return r.height < 43.5 || (needsWidth && r.width < 43.5);
        }).map((el) => el.className);
        const wr = word.getBoundingClientRect();
        const labels = [...document.querySelectorAll('#sj-out-row .sj-out-btn')].map((btn) => {
          const lab = btn.querySelector('.sj-out-name') || btn;
          const br = btn.getBoundingClientRect();
          const lr = lab.getBoundingClientRect();
          return {
            name: btn.getAttribute('aria-label') || lab.textContent,
            scroll: lab.scrollWidth,
            client: lab.clientWidth,
            fits: lab.scrollWidth <= lab.clientWidth,
            inside: lr.left >= br.left + 8 && lr.right <= br.right - 8 && lr.top >= br.top + 1 && lr.bottom <= br.bottom - 1,
            aria: btn.getAttribute('aria-label'),
            title: btn.getAttribute('title'),
          };
        });
        return {
          players: document.querySelectorAll('.sj-row').length,
          clear: dock ? Math.round(dock.getBoundingClientRect().top - sr.bottom) : null,
          hittable: !!(hit && (hit === save || save.contains(hit))),
          wordTop: Math.round(wr.top),
          wordBottom: Math.round(wr.bottom),
          wordBelowInset: wr.top >= sat - 0.5,
          sat: Math.round(sat),
          scrollY: Math.round(window.scrollY || 0),
          shortTaps: short,
          labels,
          labelsFit: labels.length > 0 && labels.every((lab) => lab.fits && lab.inside && lab.aria && lab.title),
        };
      });
      const row = await measure();
      row.vp = vp.n;
      row.clearsDock = row.clear != null && row.clear >= 8;
      if (n === 2) {
        await P.screenshot({ path: path.join(OUT, `skyjo_r6_header_${vp.n}.png`), clip: { x: 0, y: 0, width: vp.w, height: 220 } });
      }
      if ([2, 4, 5, 6, 8].includes(n) || ((vp.n === 'ipad' || vp.n === 'desk') && n === 8)) {
        await P.screenshot({ path: path.join(OUT, `skyjo_r7_score_${n}p_${vp.n}.png`) });
      }
      if ([5, 6, 8].includes(n)) {
        await P.evaluate(() => document.querySelector('.sj-out').scrollIntoView({ block: 'center' }));
        await sleep(80);
        const box = await P.evaluate(() => {
          const el = document.querySelector('.sj-out');
          const r = el.getBoundingClientRect();
          const x = Math.max(0, Math.floor(r.left) - 8);
          const y = Math.max(0, Math.floor(r.top) - 8);
          return {
            x,
            y,
            width: Math.min(window.innerWidth - x, Math.ceil(r.width) + 16),
            height: Math.min(window.innerHeight - y, Math.ceil(r.height) + 16),
          };
        });
        await P.screenshot({ path: path.join(OUT, `skyjo_r6_wentout_${n}p_${vp.n}.png`), clip: box });
        await P.evaluate(() => window.scrollTo(0, 0));
      }
      const totals = Array.from({ length: n }, (_, i) => 5 + i);
      await enterRound(P, totals, 0);
      await P.click('#sj-save');
      await sleep(450);
      row.landed = await measure();
      if ((vp.n === '375' && n === 5) || (vp.n === '402' && n === 8)) {
        await P.screenshot({ path: path.join(OUT, `skyjo_r7_landed_${n}p_${vp.n}.png`) });
      }
      clearance.push(row);
      await ctx.close();
    }
  }
  const missed = clearance.filter((r) => {
    const phone = r.vp === '375' || r.vp === '402';
    const labelsBad = !r.labelsFit || !r.landed || !r.landed.labelsFit;
    if (!phone) return labelsBad;
    return (r.clear >= 0 && !r.hittable) || labelsBad || !r.landed.hittable || r.landed.clear < 16 || (r.shortTaps && r.shortTaps.length);
  });
  if (missed.length) throw new Error('clearance failed ' + JSON.stringify(missed));
  fs.writeFileSync(path.join(OUT, 'skyjo_r7_clearance.json'), JSON.stringify(clearance, null, 2));

  const landing = [];
  const engines = [
    { name: 'chromium', launch: () => chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/local/bin/google-chrome', args: ['--no-sandbox'] }), openPage: (browser, vp) => open(browser, vp, PORT) },
    { name: 'webkit', launch: () => webkit.launch({ headless: true }), openPage: (browser, vp) => openWebkit(browser, vp, PORT) },
  ];
  const phoneVps = VPS.filter((v) => v.n === '375' || v.n === '402');
  for (const engine of engines) {
    const browser2 = await engine.launch();
    for (const vp of phoneVps) {
      for (let n = 2; n <= 8; n++) {
        const landFrom = async (fromBottom) => {
          const { ctx, P } = await engine.openPage(browser2, vp);
          await revealTile(P);
          await P.click('#game-grid .game-card[data-game="skyjo"]');
          await sleep(400);
          await addPlayers(P, NAMES.slice(0, n - 1));
          await P.click('#v21-sticky-cta button');
          await sleep(700);
          if (engine.name === 'webkit') await applySafeArea(P, vp);
          const totals = Array.from({ length: n }, (_, i) => 5 + i);
          await enterRound(P, totals, 0);
          if (fromBottom) {
            await P.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          } else {
            await P.evaluate(() => window.scrollTo(0, 0));
          }
          await sleep(150);
          await P.click('#sj-save');
          await sleep(500);
          if (engine.name === 'webkit') await applySafeArea(P, vp);
          const landed = await measureLanding(P);
          if (engine.name === 'webkit' && !fromBottom && ((vp.n === '375' && (n === 5 || n === 8)) || (vp.n === '402' && n === 8))) {
            await P.screenshot({ path: path.join(OUT, `skyjo_r8_landed_${n}p_${vp.n}.png`) });
          }
          await ctx.close();
          return landed;
        };
        const fromTop = await landFrom(false);
        const fromBottom = await landFrom(true);
        landing.push({ engine: engine.name, vp: vp.n, players: n, fromTop, fromBottom });
      }
    }
    await browser2.close();
  }
  const landingMissed = landing.filter((r) => {
    const bad = (m) => !m || m.clear < 16 || !m.hittable || !m.outVisible || !m.lastTwoVisible;
    const mismatch = Math.abs(r.fromTop.scrollY - r.fromBottom.scrollY) > 2 || Math.abs(r.fromTop.clear - r.fromBottom.clear) > 2;
    return bad(r.fromTop) || bad(r.fromBottom) || mismatch;
  });
  fs.writeFileSync(path.join(OUT, 'skyjo_r8_landing.json'), JSON.stringify(landing, null, 2));
  if (landingMissed.length) throw new Error('landing failed ' + JSON.stringify(landingMissed));
  for (const vp of VPS) {
    const { ctx, P, errs } = await open(browser, vp, PORT);
    await revealTile(P);
    await P.screenshot({ path: path.join(OUT, `skyjo_r5_play_${vp.n}.png`) });
    await P.click('#game-grid .game-card[data-game="skyjo"]');
    await sleep(400);
    await P.screenshot({ path: path.join(OUT, `skyjo_r5_setup_${vp.n}.png`) });
    const setupCover = await P.evaluate(() => {
      const field = document.getElementById('new-player-name');
      const cta = document.getElementById('v21-sticky-cta');
      if (!field || !cta) return null;
      const fr = field.getBoundingClientRect();
      const cr = cta.getBoundingClientRect();
      return {
        shared: true,
        fieldBottom: Math.round(fr.bottom),
        ctaTop: Math.round(cr.top),
        covered: fr.bottom > cr.top + 1 && fr.top < cr.bottom,
      };
    });
    await addPlayers(P, ['Maya', 'Jules', 'Priya']);
    await P.click('#v21-sticky-cta button');
    await sleep(700);
    await enterRound(P, [8, 14, 22, -3], 1);
    await P.click('#sj-save');
    await sleep(250);
    await enterRound(P, [11, 6, 9, 4], 3);
    await P.click('#sj-save');
    await sleep(250);
    await enterRound(P, [7, 16, 12, -2], 1);
    await P.evaluate(() => window.scrollTo(0, 0));
    await sleep(150);
    const m = await metrics(P);
    const overlap = await P.evaluate(() => {
      const meta = document.querySelector('.sj-meta');
      const word = document.querySelector('.sj-wordmark');
      const btns = [...document.querySelectorAll('.app-header button, .app-header .tt-extras-btn')].filter((b) => b.getBoundingClientRect().width > 0);
      const mr = meta.getBoundingClientRect();
      const wr = word.getBoundingClientRect();
      const hits = btns.filter((b) => {
        const r = b.getBoundingClientRect();
        return r.bottom > mr.top + 1 && r.top < mr.bottom - 1 && r.right > mr.left && r.left < mr.right;
      }).map((b) => b.id || b.className);
      return {
        word: word.textContent.trim(),
        wordBottom: Math.round(wr.bottom),
        metaTop: Math.round(mr.top),
        btnBottom: Math.max(...btns.map((b) => Math.round(b.getBoundingClientRect().bottom))),
        hits,
        setupSrc: (document.getElementById('v23-hero-art') || {}).src || '',
        scores: [...document.querySelectorAll('.sj-total')].map((e) => e.textContent),
      };
    });
    await P.evaluate(() => window.scrollTo(0, 0));
    await sleep(150);
    m.overlap = await P.evaluate(() => {
      const word = document.querySelector('.sj-wordmark');
      const meta = document.querySelector('.sj-meta');
      const motif = document.querySelector('.sj-motif img');
      const btns = [...document.querySelectorAll('.app-header button, .app-header .tt-extras-btn')].filter((b) => b.getBoundingClientRect().width > 0);
      const wr = word.getBoundingClientRect();
      const mr = meta.getBoundingClientRect();
      const mot = motif.getBoundingClientRect();
      const hits = [];
      btns.forEach((b) => {
        const r = b.getBoundingClientRect();
        const hit = (a, c) => !(r.right < c.left || r.left > c.right || r.bottom < c.top || r.top > c.bottom);
        if (hit(r, wr) || hit(r, mr) || hit(r, mot)) hits.push(b.id || b.className);
      });
      return { word: word.textContent, wordBottom: wr.bottom, metaTop: mr.top, motifBottom: mot.bottom, hits };
    });
    await P.screenshot({ path: path.join(OUT, `skyjo_r5_score_${vp.n}.png`) });
    await P.click('#sj-save');
    await sleep(300);
    await P.click('.sj-hist-row');
    await sleep(300);
    await P.screenshot({ path: path.join(OUT, `skyjo_r5_edit_${vp.n}.png`) });
    const editInk = await P.evaluate(() => {
      const input = document.querySelector('.sj-edit-field input');
      if (!input) return null;
      const cs = getComputedStyle(input);
      return { bg: cs.backgroundColor, color: cs.color };
    });
    await P.click('#sj-edit-cancel');
    await sleep(200);
    await P.click('#v262-log');
    await sleep(400);
    await P.screenshot({ path: path.join(OUT, `skyjo_r5_finish_${vp.n}.png`) });
    const finishBtn = await P.evaluate(() => {
      const btn = document.querySelector('#v21-end-game-modal .v21-sheet-btn.is-primary, #btn-v21-end-save');
      if (!btn) return null;
      const cs = getComputedStyle(btn);
      return { bg: cs.backgroundColor, color: cs.color };
    });
    const keep = await P.$('button:has-text("Keep playing")');
    if (keep) await keep.click();
    await sleep(300);
    report.push({
      vp: vp.n,
      ...m,
      clearsDock: m.saveBottom != null && m.dockTop != null && m.saveBottom <= m.dockTop - 4,
      noSideScroll: m.scrollW === m.innerW,
      setupCover,
      finishBtn,
      editInk,
      leads: await P.evaluate(() => document.querySelectorAll('.sj-row.is-lead').length),
      errs: errs.slice(0, 4),
    });
    await ctx.close();
  }

  for (const vp of VPS) {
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
    await P.screenshot({ path: path.join(OUT, `skyjo_r5_recap_${vp.n}.png`) });
    await P.evaluate(() => {
      const recap = document.querySelector('#v58-recap-sheet [data-v58="done"], #v58-recap-sheet [data-v58="close"], #v58-recap-sheet .v58-recap-x');
      if (recap) recap.click();
      const sheet = document.getElementById('v58-recap-sheet');
      if (sheet) sheet.hidden = true;
    });
    await sleep(300);
    await P.evaluate(() => window.showView && showView('history'));
    await sleep(500);
    await P.screenshot({ path: path.join(OUT, `skyjo_r5_history_list_${vp.n}.png`) });
    const card = await P.$('#history-list .v27-hl-card, #history-list .history-item, #history-list button, #history-list [data-hid]');
    if (card) await card.click();
    await sleep(500);
    await P.screenshot({ path: path.join(OUT, `skyjo_r5_history_${vp.n}.png`) });
    await P.evaluate(() => {
      const sheet = document.getElementById('v26-hist-sheet');
      if (!sheet) return;
      const hit = [...sheet.querySelectorAll('*')].find((e) => /^Round by round/.test((e.textContent || '').trim()) && e.children.length < 6);
      if (hit) hit.scrollIntoView({ block: 'start' });
      const scroller = sheet.querySelector('.v26-hist-body, .v26-hist-scroll') || sheet;
      if (scroller) scroller.scrollTop = Math.min(scroller.scrollHeight, (hit ? hit.offsetTop : 420));
    });
    await sleep(250);
    await P.screenshot({ path: path.join(OUT, `skyjo_r5_history_rounds_${vp.n}.png`) });
    await ctx.close();
  }

  for (const vp of VPS) {
    const { ctx, P } = await open(browser, vp, PORT);
    await mockLive(P);
    await startSkyjo(P);
    await enterRound(P, [8, 14, 22, -3], 1);
    await P.click('#sj-save');
    await sleep(200);
    await enterRound(P, [11, 6, 9, 4], 3);
    await P.click('#sj-save');
    await sleep(200);
    await P.click('#btn-extras');
    await sleep(300);
    const live = await P.$('[data-ex="live-table"], button:has-text("Live Table")');
    if (live) await live.click();
    await sleep(700);
    await P.screenshot({ path: path.join(OUT, `skyjo_r5_live_host_${vp.n}.png`) });
    await ctx.close();
  }

  for (const vp of VPS) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: vp.m, hasTouch: vp.m });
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
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top || 0, bottom: vp.bottom || 0, left: 0, right: 0 } });
    await P.goto(`http://localhost:${PORT}/game_tracker.html?join=K7MP2Q`, { waitUntil: 'networkidle' });
    await P.evaluate(async () => {
      if (window.TallyItLiveTable && window.TallyItLiveTable.startGuest) await window.TallyItLiveTable.startGuest('K7MP2Q');
    });
    await sleep(900);
    const liveHero = await P.evaluate(() => (document.getElementById('lt-guest-hero') || {}).textContent || '');
    await P.screenshot({ path: path.join(OUT, `skyjo_r5_live_viewer_${vp.n}.png`) });
    if (liveHero !== 'SKYJO') throw new Error(vp.n + ' live hero ' + liveHero);
    await ctx.close();
  }

  fs.writeFileSync(path.join(OUT, 'skyjo_r5_qa_metrics.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });

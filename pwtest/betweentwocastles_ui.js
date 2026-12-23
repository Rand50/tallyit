// Between Two Castles Sunlit Bavarian Alps: Play tile, Setup, scoring, History.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node betweentwocastles_ui.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54575);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });
const res = [];
let fails = 0;
const check = (n, c, x) => { res.push((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + JSON.stringify(x).slice(0, 600))); if (!c) fails++; };

async function addPlayer(P, name) {
  const has = await P.evaluate((n) => [...document.querySelectorAll('#player-chips .player-chip')].some((c) => c.textContent.includes(n)), name);
  if (!has) {
    await P.fill('#new-player-name', name);
    await P.click('#btn-add-player');
    await L.sleep(140);
  }
}

async function ensureFour(P) {
  for (const n of ['Rand', 'Audrey', 'Sam', 'Mia']) await addPlayer(P, n);
}

async function openGame(P) {
  await P.evaluate(() => window.showView('new'));
  await L.sleep(350);
  await P.click('#game-grid .game-card[data-game="betweentwocastles"]');
  await L.sleep(400);
  await ensureFour(P);
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });

  {
    const vp = { n: 'phone402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 };
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    const overflow = () => P.evaluate(() => document.documentElement.scrollWidth === innerWidth);
    await P.evaluate(() => window.showView('new'));
    await L.sleep(400);
    await P.evaluate(() => {
      const c = document.querySelector('#game-grid .game-card[data-game="betweentwocastles"]');
      if (c) c.scrollIntoView({ block: 'center' });
    });
    await L.sleep(200);
    const tile = await P.evaluate(() => {
      const c = document.querySelector('#game-grid .game-card[data-game="betweentwocastles"]');
      const im = c && c.querySelector('img.game-art');
      const cs = im && getComputedStyle(im);
      return {
        ok: !!(im && im.complete && im.naturalWidth > 0),
        src: im && im.getAttribute('src'),
        fit: cs && cs.objectFit,
        overlay: c && c.querySelector('.overlay') && c.querySelector('.overlay').textContent.trim()
      };
    });
    check('Play tile loads official Between Two Castles box art', tile.ok && /betweentwocastles\.(jpg|webp)/.test(tile.src || '') && /Between Two Castles/.test(tile.overlay || ''), tile);
    await P.screenshot({ path: `${OUT}/b2castles-play-tile.png`, fullPage: false });
    check('Play has no sideways scroll', await overflow());

    await P.click('#game-grid .game-card[data-game="betweentwocastles"]');
    await L.sleep(400);
    await ensureFour(P);
    const setup = await P.evaluate(() => ({
      cls: document.getElementById('setup-screen').className,
      versions: [...document.querySelectorAll('#version-select option')].map((o) => o.textContent.trim()),
      selected: (document.getElementById('version-select') || {}).value
    }));
    check('Setup uses Between Two Castles theme', /setup-theme-betweentwocastles/.test(setup.cls) && /Essential/.test(setup.versions.join(',')), setup);
    await P.screenshot({ path: `${OUT}/b2castles-setup-phone.png`, fullPage: false });
    check('Setup has no sideways scroll', await overflow());

    await P.click('#btn-v21-start-scoring');
    await L.sleep(800);
    const started = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const hero = document.querySelector('.btc-hero');
      const pano = document.querySelector('.btc-panorama');
      const brand = document.querySelector('.btc-brand');
      const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
      const hr = hero && hero.getBoundingClientRect();
      const pr = pano && pano.getBoundingClientRect();
      const br = brand && brand.getBoundingClientRect();
      const btn = document.querySelector('.v20-hmenu-btn');
      const btnR = btn && btn.getBoundingClientRect();
      const rows = [...document.querySelectorAll('#btc-rows .btc-row')];
      const total = document.getElementById('btc-castle-total');
      const standings = document.getElementById('btc-standings');
      const undo = document.getElementById('btc-undo');
      const save = document.getElementById('btc-save');
      const dock = document.getElementById('v262-ctl');
      const vis = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const dockTop = dock ? dock.getBoundingClientRect().top : innerHeight;
        return r.bottom <= dockTop + 1 && r.top >= 0 && r.height > 0;
      };
      return {
        view: document.querySelector('.view.active') && document.querySelector('.view.active').id,
        body: document.body.className,
        type: g && g.type,
        castles: g && g.btc && g.btc.castles.length,
        rows: rows.length,
        labels: rows.map((r) => r.querySelector('.btc-lab') && r.querySelector('.btc-lab').textContent),
        heroTop: hr && hr.top,
        panoTop: pr && pr.top,
        brandTop: br && br.top,
        btnTop: btnR && btnR.top,
        sat,
        bg: pano && getComputedStyle(pano).backgroundImage,
        totalVisible: vis(total) && total.getBoundingClientRect().height > 8,
        standingsVisible: vis(standings),
        undoVisible: vis(undo),
        saveVisible: vis(save),
        entryVisible: vis(document.getElementById('btc-plus5')),
        totalText: total && total.textContent,
        overflow: document.documentElement.scrollWidth === innerWidth
      };
    });
    check('PWA tracker opens Between Two Castles', started.view === 'view-active' && /theme-betweentwocastles/.test(started.body) && started.type === 'betweentwocastles' && started.castles === 4, started);
    check('PWA header art bleeds to y=0', started.heroTop <= 0.5 && started.panoTop <= 0.5, started);
    check('PWA wordmark and menu sit below the 62px inset', started.sat >= 61 && started.brandTop >= started.sat - 1 && started.btnTop >= started.sat - 1, started);
    check('PWA shows all 15 Essential Edition rows', started.rows === 15 && started.labels[0] === 'Food' && started.labels[14] === 'Throne Room', started);
    check('PWA Castle Total, standings, Undo, Save Game stay above the dock', started.totalVisible && started.standingsVisible && started.undoVisible && started.saveVisible && started.entryVisible, started);
    check('PWA tracker has no sideways scroll', started.overflow, started);
    await P.screenshot({ path: `${OUT}/b2castles-score-iphone-pwa.png`, fullPage: false });

    await P.evaluate(() => {
      const row = document.querySelector('#btc-rows .btc-row[data-key="food"]');
      if (row) row.click();
    });
    await L.sleep(80);
    await P.evaluate(() => document.getElementById('btc-plus5').click());
    await L.sleep(120);
    await P.click('#btc-plus');
    await L.sleep(120);
    const scored = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame.btc;
      return { food: g.castles[0].scores.food, total: g.castles[0].total, undo: !document.getElementById('btc-undo').disabled };
    });
    check('Score entry +5 then +1 updates Food and Castle Total', scored.food === 6 && scored.total === 6 && scored.undo, scored);
    await P.click('#btc-undo');
    await L.sleep(160);
    const undone = await P.evaluate(() => window.ScoreTracker.getState().currentGame.btc.castles[0].scores.food);
    check('Undo restores the previous Food score', undone === 5, undone);

    await P.fill('#btc-direct', '8');
    await P.dispatchEvent('#btc-direct', 'change');
    await L.sleep(120);
    const direct = await P.evaluate(() => window.ScoreTracker.getState().currentGame.btc.castles[0].scores.food);
    check('Direct numeric input writes Food', direct === 8, direct);

    await P.click('#btc-save');
    await L.sleep(400);
    const sheet = await P.evaluate(() => {
      const m = document.getElementById('v21-end-game-modal');
      return { hidden: !m || m.hidden, title: m && m.textContent };
    });
    check('Save Game opens the Log sheet', !sheet.hidden && /Log/.test(sheet.title || ''), sheet);
    const logBtn = await P.$('#v21-end-game-modal button.v21-sheet-primary, #v21-end-game-modal .btn.primary, #v21-log-save');
    if (logBtn) await logBtn.click();
    else await P.evaluate(() => window.TallyLogSheet && TallyLogSheet.logGame());
    await L.sleep(700);
    await P.evaluate(() => window.showView('history'));
    await L.sleep(500);
    const histCard = await P.$('.v27-hl-card[data-game="betweentwocastles"], .history-item, .v27-hl-card');
    if (histCard) await histCard.click();
    await L.sleep(500);
    const hist = await P.evaluate(() => document.body.innerText);
    check('History lists the finished Between Two Castles game', /Between Two Castles/.test(hist) && /Rand/.test(hist), hist.slice(0, 280));
    check('History detail shows castle breakdown', /Castle Total/.test(hist) && /Lower Castle/.test(hist) && /Food/.test(hist), hist.slice(0, 400));
    await P.evaluate(() => {
      const sheet = document.querySelector('#v26-hist-sheet, .v26-hist-sheet, [aria-label*="History"]');
      const hit = [...document.querySelectorAll('h3, .v26-hist-sec-h')].find((el) => /Castle 1/.test(el.textContent || ''));
      if (hit) hit.scrollIntoView({ block: 'center' });
      else if (sheet) sheet.scrollTop = sheet.scrollHeight;
    });
    await L.sleep(200);
    await P.screenshot({ path: `${OUT}/b2castles-history-detail.png`, fullPage: false });
    check('History has no sideways scroll', await overflow());
    const pageErrs = errs.filter((e) => !/favicon|Download the React DevTools/i.test(e));
    check('PWA flow has zero page errors', pageErrs.length === 0, pageErrs);
    await ctx.close();
  }

  {
    const vp = { n: 'safari402', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 34 };
    const { ctx, P } = await L.open(b, vp, PORT);
    await openGame(P);
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    const safari = await P.evaluate(() => {
      const hero = document.querySelector('.btc-hero').getBoundingClientRect();
      const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
      return { top: hero.top, sat, overflow: document.documentElement.scrollWidth === innerWidth };
    });
    check('Safari header starts at y=0 with no extra inset', safari.top <= 0.5 && safari.sat < 1 && safari.overflow, safari);
    await P.screenshot({ path: `${OUT}/b2castles-score-iphone-safari.png`, fullPage: false });
    await ctx.close();
  }

  for (const vp of [
    { n: 'ipadP', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20, shot: 'b2castles-score-ipad.png' },
    { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0, shot: 'b2castles-score-desktop.png' }
  ]) {
    const { ctx, P } = await L.open(b, vp, PORT);
    await openGame(P);
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    const layout = await P.evaluate(() => {
      const hero = document.querySelector('.btc-hero').getBoundingClientRect();
      const body = document.querySelector('.btc-body');
      const cols = getComputedStyle(body).gridTemplateColumns.split(' ').filter(Boolean).length;
      const card = document.querySelector('.btc-card').getBoundingClientRect();
      const side = document.querySelector('.btc-side').getBoundingClientRect();
      return {
        heroW: hero.width,
        cols,
        overflow: document.documentElement.scrollWidth === innerWidth,
        sideBySide: side.left >= card.right - 2,
        bodyW: body.getBoundingClientRect().width
      };
    });
    check(vp.n + ' header runs full width', layout.heroW >= vp.w - 2, layout);
    check(vp.n + ' uses a 2-column castle + standings layout', layout.cols === 2 && layout.sideBySide && layout.bodyW > 560, layout);
    check(vp.n + ' has no sideways scroll', layout.overflow, layout);
    await P.screenshot({ path: `${OUT}/${vp.shot}`, fullPage: false });
    await ctx.close();
  }

  await b.close();
  srv.close();
  console.log(res.join('\n'));
  console.log(fails ? `\n${fails} failed` : '\nall passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

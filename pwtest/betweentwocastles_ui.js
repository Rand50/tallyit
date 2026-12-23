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
      const dock = document.getElementById('v262-ctl');
      const vis = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const dockTop = dock ? dock.getBoundingClientRect().top : innerHeight;
        return r.bottom <= dockTop + 1 && r.top >= 0 && r.height > 0;
      };
      const visibleRows = rows.filter((row) => {
        const r = row.getBoundingClientRect();
        return r.height >= 26 && r.top >= 0 && r.bottom <= innerHeight;
      }).length;
      const rowsBox = document.getElementById('btc-rows');
      const rowsCs = rowsBox && getComputedStyle(rowsBox);
      const stand = [...document.querySelectorAll('#btc-standings .btc-standing')].map((li) => {
        const who = li.querySelector('.btc-who');
        const pair = li.querySelector('.btc-pair');
        const low = li.querySelector('.btc-low');
        const wr = who && who.getBoundingClientRect();
        const pr = pair && pair.getBoundingClientRect();
        const lr = low && low.getBoundingClientRect();
        return {
          pair: pair && pair.textContent,
          pairShown: pair && getComputedStyle(pair).display !== 'none',
          collide: !!(wr && pr && wr.right > pr.left + 1)
        };
      });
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
        customUndo: !!document.getElementById('btc-undo'),
        customSave: !!document.getElementById('btc-save'),
        modes: !!document.querySelector('.btc-modes'),
        dockUndo: !!document.getElementById('v262-undo'),
        dockLog: !!document.getElementById('v262-log'),
        visibleRows,
        rowsOverflow: rowsCs && rowsCs.overflowY,
        stand,
        entryVisible: vis(document.getElementById('btc-plus5')),
        totalText: total && total.textContent,
        overflow: document.documentElement.scrollWidth === innerWidth
      };
    });
    check('PWA tracker opens Between Two Castles', started.view === 'view-active' && /theme-betweentwocastles/.test(started.body) && started.type === 'betweentwocastles' && started.castles === 4, started);
    check('PWA header art bleeds to y=0', started.heroTop <= 0.5 && started.panoTop <= 0.5, started);
    check('PWA wordmark and menu sit below the 62px inset', started.sat >= 61 && started.brandTop >= started.sat - 1 && started.btnTop >= started.sat - 1, started);
    check('PWA shows all 15 Essential Edition rows', started.rows === 15 && started.labels[0] === 'Food' && started.labels[14] === 'Throne Room', started);
    check('PWA has no duplicate Undo or Save Game bar', !started.customUndo && !started.customSave && started.dockUndo && started.dockLog, started);
    check('PWA hides the redundant Castles / Players toggle', !started.modes, started);
    check('PWA shows a real multi-row castle ledger', started.visibleRows >= 6 && started.rowsOverflow !== 'auto' && started.rowsOverflow !== 'scroll', started);
    await P.evaluate(() => { const v = document.getElementById('view-active'); const body = document.querySelector('.btc-body'); if (body) body.scrollTop = body.scrollHeight; if (v) v.scrollTop = v.scrollHeight; });
    await L.sleep(160);
    const scrolled = await P.evaluate(() => {
      const bodyBox = document.querySelector('.btc-body').getBoundingClientRect();
      const btns = [...document.querySelectorAll('.app-header .app-header-actions button')].map((b) => b.getBoundingClientRect());
      const rows = [...document.querySelectorAll('#btc-rows .btc-row')].map((r) => r.getBoundingClientRect()).filter((r) => r.bottom > bodyBox.top + 1 && r.top < bodyBox.bottom - 1);
      const hit = btns.some((b) => rows.some((r) => r.bottom > b.top + 2 && r.top < b.bottom - 2 && r.right > b.left + 2 && r.left < b.right - 2));
      const stand = document.getElementById('btc-standings').getBoundingClientRect();
      const total = document.getElementById('btc-castle-total').getBoundingClientRect();
      const dock = document.getElementById('v262-ctl').getBoundingClientRect();
      return { hit, standVisible: stand.top >= 0 && stand.bottom <= dock.top + 1, totalVisible: total.bottom <= dock.top + 1 };
    });
    check('PWA scroll keeps header buttons off the room rows', !scrolled.hit, scrolled);
    check('PWA scroll reveals Castle Total and standings above the dock', scrolled.standVisible && scrolled.totalVisible, scrolled);
    await P.evaluate(() => { const body = document.querySelector('.btc-body'); if (body) body.scrollTop = 0; });
    await L.sleep(80);
    check('PWA room rows are not covered by a sticky entry bar', await P.evaluate(() => {
      const rows = [...document.querySelectorAll('#btc-rows .btc-row')];
      const entry = document.getElementById('btc-entry').getBoundingClientRect();
      return rows.every((row) => {
        const r = row.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return true;
        return r.bottom <= entry.top + 1 || r.top >= entry.bottom - 1;
      });
    }), {});
    check('PWA standings show lower / higher without collision', started.stand.length === 4 && started.stand.every((s) => s.pairShown && / \/ /.test(s.pair || '') && !s.collide), started);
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
      return { food: g.castles[0].scores.food, total: g.castles[0].total, undo: !document.getElementById('v262-undo').disabled };
    });
    check('Score entry +5 then +1 updates Food and Castle Total', scored.food === 6 && scored.total === 6 && scored.undo, scored);
    await P.click('#v262-undo');
    await L.sleep(160);
    const undone = await P.evaluate(() => window.ScoreTracker.getState().currentGame.btc.castles[0].scores.food);
    check('Undo restores the previous Food score', undone === 5, undone);

    await P.fill('#btc-direct', '8');
    await P.dispatchEvent('#btc-direct', 'change');
    await L.sleep(120);
    const direct = await P.evaluate(() => window.ScoreTracker.getState().currentGame.btc.castles[0].scores.food);
    check('Direct numeric input writes Food', direct === 8, direct);

    await P.click('#v262-log');
    await L.sleep(400);
    const sheet = await P.evaluate(() => {
      const m = document.getElementById('v21-end-game-modal');
      return { hidden: !m || m.hidden, title: m && m.textContent };
    });
    check('Dock Log opens the Log sheet', !sheet.hidden && /Log/.test(sheet.title || ''), sheet);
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
    await P.evaluate(() => {
      const body = document.querySelector('#v26-hist-sheet .v26-hist-body');
      const del = document.querySelector('#v26-hist-sheet [data-act="delete"]');
      if (del) del.scrollIntoView({ block: 'end' });
      else if (body) body.scrollTop = body.scrollHeight;
    });
    await L.sleep(200);
    const histFoot = await P.evaluate(() => {
      const del = document.querySelector('#v26-hist-sheet [data-act="delete"]');
      const r = del && del.getBoundingClientRect();
      const cs = del && getComputedStyle(del);
      return {
        text: del && del.textContent.trim(),
        visible: !!(r && r.height > 8 && r.top >= 0 && r.bottom <= innerHeight + 1),
        width: r && r.width,
        bg: cs && cs.backgroundColor,
        fullBleed: !!(r && r.width > innerWidth * 0.8)
      };
    });
    check('History Delete game is a quiet destructive control', /Delete game/.test(histFoot.text || '') && histFoot.visible && !histFoot.fullBleed, histFoot);
    await P.screenshot({ path: `${OUT}/b2castles-history-detail-bottom.png`, fullPage: false });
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
      const rows = [...document.querySelectorAll('#btc-rows .btc-row')];
      const visibleRows = rows.filter((row) => {
        const r = row.getBoundingClientRect();
        return r.height >= 26 && r.top >= 0 && r.bottom <= innerHeight;
      }).length;
      return {
        top: hero.top,
        sat,
        overflow: document.documentElement.scrollWidth === innerWidth,
        customUndo: !!document.getElementById('btc-undo'),
        visibleRows
      };
    });
    check('Safari header starts at y=0 with no extra inset', safari.top <= 0.5 && safari.sat < 1 && safari.overflow, safari);
    check('Safari shows a real multi-row castle ledger', !safari.customUndo && safari.visibleRows >= 6, safari);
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
      const rows = [...document.querySelectorAll('#btc-rows .btc-row')];
      const last = rows[rows.length - 1];
      const lastR = last && last.getBoundingClientRect();
      const total = document.getElementById('btc-castle-total');
      const totalR = total && total.getBoundingClientRect();
      const dock = document.getElementById('v262-ctl');
      const dockTop = dock ? dock.getBoundingClientRect().top : innerHeight;
      const timer = document.getElementById('tt-gt');
      const timerTop = timer && !timer.hidden && timer.getBoundingClientRect().height > 0 ? timer.getBoundingClientRect().top : dockTop;
      const floor = Math.min(dockTop, timerTop);
      return {
        heroW: hero.width,
        cols,
        overflow: document.documentElement.scrollWidth === innerWidth,
        sideBySide: side.left >= card.right - 2,
        bodyW: body.getBoundingClientRect().width,
        customUndo: !!document.getElementById('btc-undo'),
        customSave: !!document.getElementById('btc-save'),
        modes: !!document.querySelector('.btc-modes'),
        rows: rows.length,
        lastVisible: !!(lastR && lastR.top >= 0 && lastR.bottom <= floor + 1),
        totalVisible: !!(totalR && totalR.bottom <= floor + 1 && totalR.top >= 0 && totalR.height >= 22 && totalR.bottom <= document.querySelector('.btc-card').getBoundingClientRect().bottom + 1),
        totalBottom: totalR && totalR.bottom,
        floor,
        rowsOverflow: getComputedStyle(document.getElementById('btc-rows')).overflowY
      };
    });
    check(vp.n + ' header runs full width', layout.heroW >= vp.w - 2, layout);
    check(vp.n + ' uses a 2-column castle + standings layout', layout.cols === 2 && layout.sideBySide && layout.bodyW > 560, layout);
    check(vp.n + ' has no duplicate Undo or Save Game bar', !layout.customUndo && !layout.customSave && !layout.modes, layout);
    check(vp.n + ' shows all 15 room rows and Castle Total', layout.rows === 15 && layout.lastVisible && layout.totalVisible && layout.rowsOverflow !== 'auto', layout);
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

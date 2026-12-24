// Libertalia Golden-Hour Ocean: Play tile, Setup, scoring, History.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node libertalia_ui.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54577);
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
  for (const n of ['Audrey', 'Rand', 'Sam', 'Alex']) await addPlayer(P, n);
}

async function seedScores(P) {
  await P.evaluate(() => {
    const A = window.LibertaliaLogic;
    let s = window.ScoreTracker.getState().currentGame.lb;
    const want = {
      Rand: [18, 24, 19],
      Audrey: [14, 21, 22],
      Sam: [12, 18, 15],
      Alex: [9, 15, 14]
    };
    s.players.forEach((p, i) => {
      const row = want[p.name];
      if (!row) return;
      row.forEach((v, voyage) => { s = A.setScore(s, i, voyage, v).state; });
    });
    s = A.selectVoyage(s, 1).state;
    window.LibertaliaEngineSync(s);
    const input = document.getElementById('lb-direct');
    if (input) {
      const p = s.players[s.selectedPlayer] || s.players[0];
      input.value = String((p && p.voyages && p.voyages[1]) || 0);
      input.blur();
    }
  });
  await L.sleep(160);
}

async function openGame(P) {
  await P.evaluate(() => window.showView('new'));
  await L.sleep(350);
  await P.click('#game-grid .game-card[data-game="libertalia"]');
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
      const c = document.querySelector('#game-grid .game-card[data-game="libertalia"]');
      if (c) c.scrollIntoView({ block: 'center' });
    });
    await L.sleep(200);
    const tile = await P.evaluate(() => {
      const c = document.querySelector('#game-grid .game-card[data-game="libertalia"]');
      const im = c && c.querySelector('img.game-art');
      const cs = im && getComputedStyle(im);
      return {
        ok: !!(im && im.complete && im.naturalWidth > 0),
        src: im && im.getAttribute('src'),
        fit: cs && cs.objectFit,
        overlay: c && c.querySelector('.overlay') && c.querySelector('.overlay').textContent.trim()
      };
    });
    check('Play tile loads official Libertalia box art', tile.ok && /libertalia\.(jpg|webp)/.test(tile.src || '') && /Libertalia/.test(tile.overlay || ''), tile);
    await P.screenshot({ path: `${OUT}/libertalia-play-tile.png`, fullPage: false });
    check('Play has no sideways scroll', await overflow());

    await P.click('#game-grid .game-card[data-game="libertalia"]');
    await L.sleep(400);
    await ensureFour(P);
    await P.evaluate(() => window.scrollTo(0, 0));
    const setup = await P.evaluate(() => ({
      cls: document.getElementById('setup-screen').className,
      versions: [...document.querySelectorAll('#version-select option')].map((o) => o.textContent.trim()),
      selected: (document.getElementById('version-select') || {}).value,
      name: (document.getElementById('v21-setup-game-name') || {}).textContent,
      art: (document.getElementById('v23-hero-art') || {}).getAttribute('src'),
      scrollY: window.scrollY
    }));
    check('Setup uses Libertalia theme', /setup-theme-libertalia/.test(setup.cls) && /Winds of Galecrest/.test(setup.versions.join(',')), setup);
    check('Setup thumbnail uses original header art, not box art', /libertalia-header-a/.test(setup.art || '') && !/assets\/games\/libertalia|libertalia-box-art/.test(setup.art || ''), setup);
    check('Setup screenshot is unscrolled from the top', setup.scrollY === 0, setup);
    await P.screenshot({ path: `${OUT}/libertalia-setup-phone.png`, fullPage: false });
    check('Setup has no sideways scroll', await overflow());

    await P.click('#btn-v21-start-scoring');
    await L.sleep(800);
    const started = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const hero = document.querySelector('.lb-hero');
      const pano = document.querySelector('.lb-panorama');
      const brand = document.querySelector('.lb-brand');
      const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
      const hr = hero && hero.getBoundingClientRect();
      const pr = pano && pano.getBoundingClientRect();
      const br = brand && brand.getBoundingClientRect();
      const pills = [...document.querySelectorAll('.app-header .app-header-actions button')].map((b) => {
        const cs = getComputedStyle(b);
        const r = b.getBoundingClientRect();
        return { top: r.top, bg: cs.backgroundColor, color: cs.color };
      });
      const btn = document.querySelector('.v20-hmenu-btn');
      const btnR = btn && btn.getBoundingClientRect();
      const rows = [...document.querySelectorAll('#lb-ledger-body tr')];
      const dock = document.getElementById('v262-ctl');
      const vis = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const dockTop = dock ? dock.getBoundingClientRect().top : innerHeight;
        return r.bottom <= dockTop + 1 && r.top >= 0 && r.height > 0;
      };
      const bg = pano && getComputedStyle(pano).backgroundImage;
      return {
        view: document.querySelector('.view.active') && document.querySelector('.view.active').id,
        body: document.body.className,
        type: g && g.type,
        players: g && g.lb && g.lb.players.length,
        rows: rows.length,
        heroTop: hr && hr.top,
        panoTop: pr && pr.top,
        brandTop: br && br.top,
        btnTop: btnR && btnR.top,
        sat,
        bg,
        pills,
        customUndo: !!document.getElementById('lb-undo'),
        customSave: !!document.getElementById('lb-save'),
        dockUndo: !!document.getElementById('v262-undo'),
        dockLog: !!document.getElementById('v262-log'),
        dockLabels: [...document.querySelectorAll('#v262-ctl .v262-lbl')].map((el) => el.textContent.trim()),
        navLabels: [...document.querySelectorAll('.bottom-nav button')].map((el) => el.textContent.trim()),
        entryVisible: vis(document.getElementById('lb-plus5')),
        ledgerVisible: vis(document.getElementById('lb-ledger')),
        tieHidden: document.getElementById('lb-tie') && document.getElementById('lb-tie').hidden,
        tieCue: document.getElementById('lb-tie-cue') && document.getElementById('lb-tie-cue').textContent,
        pillsGone: !document.getElementById('lb-voyage-tabs'),
        goldCol: document.querySelector('#lb-ledger .lb-col.is-pick') && document.querySelector('#lb-ledger .lb-col.is-pick').textContent,
        boxArtInScore: /libertalia-box-art|assets\/games\/libertalia/.test((bg || '') + document.getElementById('lb-shell').innerHTML),
        overflow: document.documentElement.scrollWidth === innerWidth,
        shipClear: (() => {
          const fs = document.querySelector('.v20-fs-btn');
          const hero = document.querySelector('.lb-hero');
          if (!fs || !hero) return false;
          return fs.getBoundingClientRect().bottom < hero.getBoundingClientRect().bottom - 36;
        })()
      };
    });
    check('PWA tracker opens Libertalia', started.view === 'view-active' && /theme-libertalia/.test(started.body) && started.type === 'libertalia' && started.players === 4, started);
    check('PWA header art bleeds to y=0', started.heroTop <= 0.5 && started.panoTop <= 0.5, started);
    check('PWA wordmark and menu sit below the 62px inset', started.sat >= 61 && started.brandTop >= started.sat - 1 && started.btnTop >= started.sat - 1, started);
    check('PWA utility pills share ivory styling', started.pills.length >= 2 && started.pills.every((p) => /rgb\(251,\s*246,\s*234\)/.test(p.bg)), started);
    check('PWA scoring header uses original panorama, not box art', /libertalia-header-a/.test(started.bg || '') && !started.boxArtInScore, started);
    check('PWA shows a 4-player voyage ledger', started.rows === 4 && started.ledgerVisible, started);
    check('PWA has no duplicate Undo or Save Game bar', !started.customUndo && !started.customSave && started.dockUndo && started.dockLog, started);
    check('PWA dock is Undo Pause Log Delete', started.dockLabels.join('|') === 'Undo|Pause|Log|Delete', started);
    check('PWA nav is Play Tracker Friends History', /Play/.test(started.navLabels.join(' ')) && /Tracker/.test(started.navLabels.join(' ')) && /Friends/.test(started.navLabels.join(' ')) && /History/.test(started.navLabels.join(' ')), started);
    check('PWA hides Reputation inputs until a tie', started.tieHidden && /Tiebreaker: Reputation/.test(started.tieCue || ''), started);
    check('PWA uses gold Voyage column headers instead of pill tabs', started.pillsGone && /Voyage 1/.test(started.goldCol || ''), started);
    check('PWA keeps the ship below the expand button', started.shipClear, started);
    check('PWA tracker has no sideways scroll', started.overflow, started);
    await seedScores(P);
    await P.screenshot({ path: `${OUT}/libertalia-score-iphone-pwa.png`, fullPage: false });

    const beforeBump = await P.evaluate(() => window.ScoreTracker.getState().currentGame.lb.players[0].voyages[1]);
    await P.evaluate(() => {
      const col = document.querySelector('#lb-ledger .lb-col[data-voyage="1"]');
      if (col) col.click();
      const cell = document.querySelector('#lb-ledger-body .lb-cell[data-player="0"][data-voyage="1"]');
      if (cell) cell.click();
    });
    await L.sleep(80);
    await P.evaluate(() => document.getElementById('lb-plus5').click());
    await L.sleep(120);
    await P.click('#lb-plus');
    await L.sleep(120);
    const scored = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame.lb;
      return { v2: g.players[0].voyages[1], total: g.players[0].score, undo: !document.getElementById('v262-undo').disabled, lab: document.getElementById('lb-entry-lab').textContent };
    });
    check('Score entry +5 then +1 updates Voyage 2 and Total', scored.v2 === beforeBump + 6 && scored.undo && /Voyage 2/.test(scored.lab || ''), { scored, beforeBump });
    await P.click('#v262-undo');
    await L.sleep(160);
    const undone = await P.evaluate(() => window.ScoreTracker.getState().currentGame.lb.players[0].voyages[1]);
    check('Undo restores the previous Voyage 2 score', undone === beforeBump + 5, { undone, beforeBump });

    await P.fill('#lb-direct', '8');
    await P.dispatchEvent('#lb-direct', 'change');
    await L.sleep(120);
    const direct = await P.evaluate(() => window.ScoreTracker.getState().currentGame.lb.players[0].voyages[1]);
    check('Direct numeric input writes Voyage 2', direct === 8, direct);

    await P.evaluate(() => {
      const A = window.LibertaliaLogic;
      let s = window.ScoreTracker.getState().currentGame.lb;
      [[0, 20], [1, 20], [2, 20]].forEach(([v, n]) => { s = A.setScore(s, 0, v, n).state; });
      [[0, 20], [1, 20], [2, 20]].forEach(([v, n]) => { s = A.setScore(s, 1, v, n).state; });
      window.LibertaliaEngineSync(s);
    });
    await L.sleep(160);
    const tied = await P.evaluate(() => ({
      hidden: document.getElementById('lb-tie').hidden,
      cue: document.getElementById('lb-tie-cue').textContent,
      inputs: document.querySelectorAll('#lb-tie-rows input').length
    }));
    check('Tied totals reveal Reputation tiebreaker', !tied.hidden && /Tiebreaker: Reputation/.test(tied.cue || '') && tied.inputs >= 2, tied);
    await seedScores(P);
    const reseeds = await P.evaluate(() => window.ScoreTracker.getState().currentGame.lb.players.map((p) => ({ name: p.name, voyages: p.voyages, score: p.score })));
    check('Reseed restores the sample voyage ledger', reseeds.some((p) => p.name === 'Alex' && p.score === 38 && p.voyages[1] === 15), reseeds);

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
    const histCard = await P.$('.v27-hl-card[data-game="libertalia"], .history-item, .v27-hl-card');
    if (histCard) await histCard.click();
    await L.sleep(500);
    const hist = await P.evaluate(() => document.body.innerText);
    check('History lists the finished Libertalia game', /Libertalia/.test(hist) && /Audrey/.test(hist), hist.slice(0, 280));
    check('History detail shows Voyage 1/2/3 and Total', /Voyage 1/.test(hist) && /Voyage 2/.test(hist) && /Voyage 3/.test(hist) && /Total/.test(hist), hist.slice(0, 400));
    check('History ledger keeps the sample Alex total', /Alex/.test(hist) && /38/.test(hist) && /1st/.test(hist) && /2nd/.test(hist), hist.slice(0, 500));
    const histPlayers = await P.evaluate(() => {
      const box = document.getElementById('gf-hist-players');
      const cs = box && getComputedStyle(box);
      return { hidden: !box || cs.display === 'none' || box.hidden };
    });
    check('History hides the redundant Players list', histPlayers.hidden, histPlayers);
    await P.evaluate(() => {
      const body = document.querySelector('#v26-hist-sheet .v26-hist-body');
      if (body) body.scrollTop = 0;
      const first = [...document.querySelectorAll('.v26-hist-st')].find((el) => /1st/.test(el.textContent || ''));
      if (first) first.scrollIntoView({ block: 'start' });
    });
    await L.sleep(160);
    await P.evaluate(() => {
      const del = document.querySelector('#v26-hist-sheet [data-act="delete"]');
      const second = [...document.querySelectorAll('.v26-hist-st')].find((el) => /2nd/.test(el.textContent || ''));
      if (second && del) {
        const sr = second.getBoundingClientRect();
        const dr = del.getBoundingClientRect();
        if (dr.bottom > innerHeight - 8 || sr.top < 0) del.scrollIntoView({ block: 'end' });
      } else if (del) del.scrollIntoView({ block: 'end' });
    });
    await L.sleep(200);
    const histFoot = await P.evaluate(() => {
      const del = document.querySelector('#v26-hist-sheet [data-act="delete"]');
      const r = del && del.getBoundingClientRect();
      return {
        text: del && del.textContent.trim(),
        visible: !!(r && r.height > 8 && r.top >= 0 && r.bottom <= innerHeight + 1),
        width: r && r.width,
        fullBleed: !!(r && r.width > innerWidth * 0.8)
      };
    });
    check('History Delete game is a quiet destructive control', /Delete game/.test(histFoot.text || '') && histFoot.visible && !histFoot.fullBleed, histFoot);
    await P.screenshot({ path: `${OUT}/libertalia-history-detail.png`, fullPage: false });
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
    await seedScores(P);
    const safari = await P.evaluate(() => {
      const hero = document.querySelector('.lb-hero').getBoundingClientRect();
      const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
      return {
        top: hero.top,
        sat,
        overflow: document.documentElement.scrollWidth === innerWidth,
        customUndo: !!document.getElementById('lb-undo'),
        rows: document.querySelectorAll('#lb-ledger-body tr').length
      };
    });
    check('Safari header starts at y=0 with no extra inset', safari.top <= 0.5 && safari.sat < 1 && safari.overflow, safari);
    check('Safari shows the voyage ledger', !safari.customUndo && safari.rows === 4, safari);
    await P.screenshot({ path: `${OUT}/libertalia-score-iphone-safari.png`, fullPage: false });
    await ctx.close();
  }

  for (const vp of [
    { n: 'ipadP', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20, shot: 'libertalia-score-ipad.png' },
    { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0, shot: 'libertalia-score-desktop.png' }
  ]) {
    const { ctx, P } = await L.open(b, vp, PORT);
    await openGame(P);
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    await seedScores(P);
    const layout = await P.evaluate(() => {
      const hero = document.querySelector('.lb-hero').getBoundingClientRect();
      const body = document.querySelector('.lb-body').getBoundingClientRect();
      const ledger = document.getElementById('lb-ledger').getBoundingClientRect();
      const plus5 = document.getElementById('lb-plus5').getBoundingClientRect();
      const dock = document.getElementById('v262-ctl');
      const dockTop = dock ? dock.getBoundingClientRect().top : innerHeight;
      const timer = document.getElementById('tt-gt');
      const timerTop = timer && !timer.hidden && timer.getBoundingClientRect().height > 0 ? timer.getBoundingClientRect().top : dockTop;
      const floor = Math.min(dockTop, timerTop);
      const brand = document.querySelector('.lb-brand');
      const game = document.querySelector('.lb-game-name');
      return {
        heroW: hero.width,
        overflow: document.documentElement.scrollWidth === innerWidth,
        bodyW: body.width,
        ledgerW: ledger.width,
        customUndo: !!document.getElementById('lb-undo'),
        customSave: !!document.getElementById('lb-save'),
        plusVisible: plus5.bottom <= floor + 1 && plus5.top >= 0,
        ledgerVisible: ledger.bottom <= floor + 1 && ledger.top >= 0,
        brand: brand && brand.textContent,
        game: game && game.textContent,
        rows: document.querySelectorAll('#lb-ledger-body tr').length
      };
    });
    check(vp.n + ' header runs full width', layout.heroW >= vp.w - 2, layout);
    check(vp.n + ' ledger fills a wide balanced column', layout.bodyW > 560 && layout.ledgerW > 520, layout);
    check(vp.n + ' has no duplicate Undo or Save Game bar', !layout.customUndo && !layout.customSave, layout);
    check(vp.n + ' shows the ledger and scoring controls above the dock', layout.rows === 4 && layout.ledgerVisible && layout.plusVisible, layout);
    check(vp.n + ' titles read TallyIt and Libertalia', layout.brand === 'TallyIt' && layout.game === 'Libertalia', layout);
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

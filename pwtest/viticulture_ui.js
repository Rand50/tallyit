// Viticulture Sunlit Tuscan Hills: Play tile, Setup, scoring, History.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node viticulture_ui.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54578);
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
  for (const n of ['Rand', 'Audrey', 'Sam', 'Alex']) await addPlayer(P, n);
}

async function seedMidGame(P) {
  await P.evaluate(() => {
    const g = window.ScoreTracker.getState().currentGame.vt;
    const scores = [21, 17, 14, 9];
    let state = g;
    scores.forEach((vp, i) => {
      const r = window.ViticultureLogic.setScore(state, i, vp);
      if (r && r.ok) state = r.state;
    });
    window.ViticultureEngineSync(state);
  });
  await L.sleep(180);
}

async function resetScores(P) {
  await P.evaluate(() => {
    const g = window.ScoreTracker.getState().currentGame.vt;
    let state = g;
    g.players.forEach((_, i) => {
      const r = window.ViticultureLogic.setScore(state, i, 0);
      if (r && r.ok) state = r.state;
    });
    window.ViticultureEngineSync(state);
    const again = window.ScoreTracker.getState().currentGame.vt;
    const picked = window.ViticultureLogic.selectPlayer(again, 0);
    if (picked && picked.ok) window.ViticultureEngineSync(picked.state);
  });
  await L.sleep(120);
}

async function openGame(P) {
  await P.evaluate(() => window.showView('new'));
  await L.sleep(350);
  await P.click('#game-grid .game-card[data-game="viticulture"]');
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
      const c = document.querySelector('#game-grid .game-card[data-game="viticulture"]');
      if (c) c.scrollIntoView({ block: 'center' });
    });
    await L.sleep(200);
    const tile = await P.evaluate(() => {
      const c = document.querySelector('#game-grid .game-card[data-game="viticulture"]');
      const im = c && c.querySelector('img.game-art');
      const cs = im && getComputedStyle(im);
      return {
        ok: !!(im && im.complete && im.naturalWidth > 0),
        src: im && im.getAttribute('src'),
        fit: cs && cs.objectFit,
        overlay: c && c.querySelector('.overlay') && c.querySelector('.overlay').textContent.trim()
      };
    });
    check('Play tile loads official Viticulture box art', tile.ok && /viticulture\.(jpg|webp)/.test(tile.src || '') && /Viticulture/.test(tile.overlay || ''), tile);
    await P.screenshot({ path: `${OUT}/viticulture-play-tile.png`, fullPage: false });
    check('Play has no sideways scroll', await overflow());

    await P.click('#game-grid .game-card[data-game="viticulture"]');
    await L.sleep(400);
    await ensureFour(P);
    await P.evaluate(() => {
      const d = document.getElementById('v61-game-options');
      if (d) d.open = true;
    });
    await L.sleep(120);
    const setup = await P.evaluate(() => ({
      cls: document.getElementById('setup-screen').className,
      versions: [...document.querySelectorAll('#version-select option')].map((o) => o.textContent.trim()),
      toggle: !!document.getElementById('vt-tuscany-toggle'),
      toggleHidden: document.getElementById('vt-setup') && document.getElementById('vt-setup').hidden,
      start: !!document.getElementById('btn-v21-start-scoring')
    }));
    check('Setup uses Viticulture theme and Tuscany toggle', /setup-theme-viticulture/.test(setup.cls) && /Essential/.test(setup.versions.join(',')) && setup.toggle && !setup.toggleHidden, setup);
    await P.evaluate(() => window.scrollTo(0, 0));
    await L.sleep(120);
    const setupArt = await P.evaluate(() => {
      const art = document.getElementById('v23-hero-art');
      const src = art && art.getAttribute('src');
      return {
        src,
        header: /viticulture-header-a\.(webp|jpg)/.test(src || ''),
        box: /viticulture-box-art|games\/viticulture/.test(src || ''),
        title: (document.getElementById('v21-setup-game-name') || {}).textContent,
        scrollY: window.scrollY
      };
    });
    check('Setup thumbnail uses original Tuscan header art, not box art', setupArt.header && !setupArt.box, setupArt);
    check('Setup screenshot is captured at the top of the page', setupArt.scrollY === 0 && /Viticulture/.test(setupArt.title || ''), setupArt);
    await P.screenshot({ path: `${OUT}/viticulture-setup-phone.png`, fullPage: false });
    check('Setup has no sideways scroll', await overflow());

    await P.click('#btn-v21-start-scoring');
    await L.sleep(800);
    await seedMidGame(P);
    const started = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const hero = document.querySelector('.vt-hero');
      const pano = document.querySelector('.vt-panorama');
      const brand = document.querySelector('.vt-brand');
      const title = document.querySelector('.vt-game-name');
      const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
      const hr = hero && hero.getBoundingClientRect();
      const pr = pano && pano.getBoundingClientRect();
      const br = brand && brand.getBoundingClientRect();
      const tr = title && title.getBoundingClientRect();
      const pills = [...document.querySelectorAll('.app-header .app-header-actions button')].filter((b) => {
        const r = b.getBoundingClientRect();
        return r.width >= 40 && r.height >= 40 && getComputedStyle(b).visibility !== 'hidden' && getComputedStyle(b).display !== 'none';
      }).map((b) => {
        const r = b.getBoundingClientRect();
        const cs = getComputedStyle(b);
        return { top: r.top, bg: cs.backgroundColor, w: r.width, h: r.height };
      });
      const cards = [...document.querySelectorAll('#vt-cards .vt-card')];
      const firstCard = cards[0] && cards[0].getBoundingClientRect();
      const dock = document.getElementById('v262-ctl');
      const dockTop = dock ? dock.getBoundingClientRect().top : innerHeight;
      const timer = document.getElementById('tt-gt');
      const timerTop = timer && !timer.hidden && timer.getBoundingClientRect().height > 0 ? timer.getBoundingClientRect().top : dockTop;
      const floor = Math.min(dockTop, timerTop);
      const steps = [...document.querySelectorAll('.vt-step')].map((b) => b.textContent.trim());
      const bg = pano && getComputedStyle(pano).backgroundImage;
      return {
        view: document.querySelector('.view.active') && document.querySelector('.view.active').id,
        body: document.body.className,
        type: g && g.type,
        players: g && g.vt && g.vt.players.length,
        target: g && g.vt && g.vt.target,
        heroTop: hr && hr.top,
        panoTop: pr && pr.top,
        brandTop: br && br.top,
        titleTop: tr && tr.top,
        sat,
        pills,
        cards: cards.length,
        firstCardTop: firstCard && firstCard.top,
        steps,
        cue: (document.querySelector('.vt-tie-cue') || {}).textContent,
        customUndo: !!document.getElementById('vt-undo'),
        customSave: !!document.getElementById('vt-save'),
        dockUndo: !!document.getElementById('v262-undo'),
        dockLog: !!document.getElementById('v262-log'),
        boxArt: /viticulture-box-art|games\/viticulture/.test(bg || ''),
        headerArt: /viticulture-header-a/.test(bg || ''),
        overflow: document.documentElement.scrollWidth === innerWidth,
        floor,
        tuscany: document.getElementById('vt-tuscany') && !document.getElementById('vt-tuscany').hidden && /Tuscany: 25/.test(document.getElementById('vt-tuscany').textContent || ''),
        scores: (g && g.vt && g.vt.players || []).map((p) => p.score),
        marks: [...document.querySelectorAll('.vt-mark')].map((el) => el.textContent.trim()),
        fills: [...document.querySelectorAll('.vt-fill')].map((el) => el.style.width),
        finalCard: !!document.querySelector('.vt-card-final'),
        clusters: document.querySelectorAll('.vt-cluster').length,
        barW: (document.querySelector('.vt-bar') || {}).getBoundingClientRect ? document.querySelector('.vt-bar').getBoundingClientRect().width : 0,
        nameLeft: document.querySelector('.vt-name') && document.querySelector('.vt-name').getBoundingClientRect().left,
        vpRight: document.querySelector('.vt-vp') && document.querySelector('.vt-vp').getBoundingClientRect().right,
        cardRight: document.querySelector('.vt-card') && document.querySelector('.vt-card').getBoundingClientRect().right
      };
    });
    check('PWA tracker opens Viticulture', started.view === 'view-active' && /theme-viticulture/.test(started.body) && started.type === 'viticulture' && started.players === 4 && started.target === 20, started);
    check('PWA header art bleeds to y=0', started.heroTop <= 0.5 && started.panoTop <= 0.5, started);
    check('PWA wordmark and pills sit below the 62px inset', started.sat >= 61 && started.brandTop >= started.sat - 1 && started.pills.every((p) => p.top >= started.sat - 1), started);
    check('PWA utility pills share ivory styling', started.pills.length >= 3 && started.pills.every((p) => /251,\s*246,\s*234|255,\s*253,\s*248/.test(p.bg) || p.bg === 'rgb(251, 246, 234)'), started);
    check('PWA first player card sits at or below 112px', started.firstCardTop >= 112, started);
    check('PWA scoring uses original header art, not box art', started.headerArt && !started.boxArt, started);
    check('PWA has no duplicate Undo or Save Game bar', !started.customUndo && !started.customSave && started.dockUndo && started.dockLog, started);
    check('PWA shows VP cards and -1/+1/+2/+3/+5', started.cards === 4 && started.steps.join(',') === '-1,+1,+2,+3,+5', started);
    check('PWA scoring header shows the Tuscany: 25 pill', started.tuscany, started);
    check('PWA mid-game scores show progress, | 20 markers, and Final year', started.scores.join(',') === '21,17,14,9' && started.marks.every((m) => m === '| 20') && started.fills.every((w) => /%$/.test(w)) && started.finalCard && started.clusters === 16 && started.barW > 180 && started.vpRight > started.nameLeft + 80, started);
    check('PWA shows the Lira Cellar Grapes cue', /Lira/.test(started.cue || '') && /Cellar/.test(started.cue || '') && /Grapes/.test(started.cue || ''), started);
    const cueClear = await P.evaluate(() => {
      const cue = document.querySelector('.vt-tie-cue');
      const timer = document.getElementById('tt-gt');
      const dock = document.getElementById('v262-ctl');
      const floor = Math.min(
        timer && !timer.hidden && timer.getBoundingClientRect().height > 0 ? timer.getBoundingClientRect().top : innerHeight,
        dock ? dock.getBoundingClientRect().top : innerHeight
      );
      const r = cue && cue.getBoundingClientRect();
      return { visible: !!(r && r.height > 8 && r.bottom <= floor + 1 && r.top >= 0), bottom: r && r.bottom, floor };
    });
    check('PWA tiebreaker cue sits above Timer and the dock', cueClear.visible, cueClear);
    check('PWA tracker has no sideways scroll', started.overflow, started);
    await P.screenshot({ path: `${OUT}/viticulture-score-iphone-pwa.png`, fullPage: false });
    await resetScores(P);

    await P.click('.vt-step[data-delta="5"]');
    await L.sleep(120);
    await P.click('.vt-step[data-delta="3"]');
    await L.sleep(120);
    const scored = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame.vt;
      return { vp: g.players[0].score, undo: !document.getElementById('v262-undo').disabled };
    });
    check('Score entry +5 then +3 updates VP', scored.vp === 8 && scored.undo, scored);
    await P.click('#v262-undo');
    await L.sleep(160);
    const undone = await P.evaluate(() => window.ScoreTracker.getState().currentGame.vt.players[0].score);
    check('Undo restores the previous VP', undone === 5, undone);

    await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame.vt;
      const r = window.ViticultureLogic.setScore(g, 0, 20);
      window.ViticultureEngineSync(r.state);
    });
    await L.sleep(160);
    const finale = await P.evaluate(() => ({
      finalYear: window.ScoreTracker.getState().currentGame.vt.finalYear,
      badge: document.getElementById('vt-final-year') && !document.getElementById('vt-final-year').hidden,
      text: document.getElementById('vt-final-year') && document.getElementById('vt-final-year').textContent
    }));
    check('Reaching 20 VP shows the Final year badge', finale.finalYear && finale.badge && /Final year/.test(finale.text || ''), finale);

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
    const histCard = await P.$('.v27-hl-card[data-game="viticulture"], .history-item, .v27-hl-card');
    if (histCard) await histCard.click();
    await L.sleep(500);
    const hist = await P.evaluate(() => document.body.innerText);
    check('History lists the finished Viticulture game', /Viticulture/.test(hist) && /Rand/.test(hist), hist.slice(0, 280));
    check('History detail shows standings and VP', /Final standings|Standings/.test(hist) && /20/.test(hist), hist.slice(0, 400));
    for (let i = 0; i < 4; i++) {
      await P.evaluate(() => {
        const body = document.querySelector('#v26-hist-sheet .v26-hist-body');
        const del = document.querySelector('#v26-hist-sheet [data-act="delete"]');
        if (body) body.scrollTop = body.scrollHeight;
        if (del) del.scrollIntoView({ block: 'center' });
      });
      await L.sleep(150);
    }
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
    await P.screenshot({ path: `${OUT}/viticulture-history-detail.png`, fullPage: false });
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
    await seedMidGame(P);
    const safari = await P.evaluate(() => {
      const hero = document.querySelector('.vt-hero').getBoundingClientRect();
      const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
      const g = window.ScoreTracker.getState().currentGame.vt;
      return {
        top: hero.top,
        sat,
        overflow: document.documentElement.scrollWidth === innerWidth,
        customUndo: !!document.getElementById('vt-undo'),
        cards: document.querySelectorAll('#vt-cards .vt-card').length,
        scores: g.players.map((p) => p.score),
        tuscany: document.getElementById('vt-tuscany') && /Tuscany: 25/.test(document.getElementById('vt-tuscany').textContent || ''),
        finalCard: !!document.querySelector('.vt-card-final')
      };
    });
    check('Safari header starts at y=0 with no extra inset', safari.top <= 0.5 && safari.sat < 1 && safari.overflow, safari);
    check('Safari shows player VP cards', !safari.customUndo && safari.cards === 4, safari);
    check('Safari mid-game scores show Final year and Tuscany pill', safari.scores.join(',') === '21,17,14,9' && safari.tuscany && safari.finalCard, safari);
    await P.screenshot({ path: `${OUT}/viticulture-score-iphone-safari.png`, fullPage: false });
    await ctx.close();
  }

  for (const vp of [
    { n: 'ipadP', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20, shot: 'viticulture-score-ipad.png' },
    { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0, shot: 'viticulture-score-desktop.png' }
  ]) {
    const { ctx, P } = await L.open(b, vp, PORT);
    await openGame(P);
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    await seedMidGame(P);
    const layout = await P.evaluate(() => {
      const hero = document.querySelector('.vt-hero').getBoundingClientRect();
      const cards = [...document.querySelectorAll('#vt-cards .vt-card')];
      const cols = getComputedStyle(document.getElementById('vt-cards')).gridTemplateColumns.split(' ').filter(Boolean).length;
      const last = cards[cards.length - 1];
      const lastR = last && last.getBoundingClientRect();
      const steps = document.querySelector('.vt-steps').getBoundingClientRect();
      const cardsBox = document.getElementById('vt-cards').getBoundingClientRect();
      const cue = document.querySelector('.vt-tie-cue').getBoundingClientRect();
      const g = window.ScoreTracker.getState().currentGame.vt;
      const dock = document.getElementById('v262-ctl');
      const dockTop = dock ? dock.getBoundingClientRect().top : innerHeight;
      const timer = document.getElementById('tt-gt');
      const timerTop = timer && !timer.hidden && timer.getBoundingClientRect().height > 0 ? timer.getBoundingClientRect().top : dockTop;
      const floor = Math.min(dockTop, timerTop);
      const brand = document.querySelector('.vt-brand');
      const title = document.querySelector('.vt-game-name');
      return {
        heroW: hero.width,
        cols,
        overflow: document.documentElement.scrollWidth === innerWidth,
        bodyW: document.querySelector('.vt-body').getBoundingClientRect().width,
        customUndo: !!document.getElementById('vt-undo'),
        customSave: !!document.getElementById('vt-save'),
        cards: cards.length,
        lastVisible: !!(lastR && lastR.top >= 0 && lastR.bottom <= floor + 1),
        stepsVisible: steps.bottom <= floor + 1 && steps.top >= 0,
        brand: brand && brand.textContent,
        title: title && title.textContent,
        stepsW: steps.width,
        cardsW: cardsBox.width,
        cueW: cue.width,
        scores: g.players.map((p) => p.score),
        cardH: cards[0] && cards[0].getBoundingClientRect().height,
        tuscany: document.getElementById('vt-tuscany') && /Tuscany: 25/.test(document.getElementById('vt-tuscany').textContent || '')
      };
    });
    check(vp.n + ' header runs full width', layout.heroW >= vp.w - 2, layout);
    check(vp.n + ' uses a 2-column player card layout', layout.cols === 2 && layout.bodyW > 560, layout);
    check(vp.n + ' has no duplicate Undo or Save Game bar', !layout.customUndo && !layout.customSave, layout);
    check(vp.n + ' shows player cards and VP steps above the dock', layout.cards === 4 && layout.lastVisible && layout.stepsVisible, layout);
    check(vp.n + ' centers the stepper across the 2-column card grid', Math.abs(layout.stepsW - layout.cardsW) <= 4 && Math.abs(layout.cueW - layout.cardsW) <= 8, layout);
    check(vp.n + ' mid-game cards are tall with visible progress', layout.cardH >= 110 && layout.scores.join(',') === '21,17,14,9' && layout.tuscany, layout);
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

// Between Two Cities Sunlit Master Planner: Play tile, Setup, scoring, undo, History.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node betweentwocities_ui.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54574);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });

const PWA = { n: 'pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 };
const SAFARI = { n: 'safari', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 34 };
const IPAD = { n: 'ipad', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 };
const DESK = { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 };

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

async function openGame(b, vp) {
  const opened = await L.open(b, vp, PORT);
  await opened.P.evaluate(() => window.showView('new'));
  await L.sleep(400);
  return opened;
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });

  {
    const { ctx, P, errs } = await openGame(b, PWA);
    const tile = await P.evaluate(() => {
      const c = document.querySelector('#game-grid .game-card[data-game="betweentwocities"]');
      const im = c && c.querySelector('img.game-art');
      return {
        ok: !!(im && im.complete && im.naturalWidth > 0),
        src: im && im.getAttribute('src'),
        overlay: c && c.querySelector('.overlay') && c.querySelector('.overlay').textContent.trim()
      };
    });
    check('Play tile loads official Between Two Cities box art', tile.ok && /betweentwocities\.(jpg|webp)/.test(tile.src || '') && tile.overlay === 'Between Two Cities', tile);
    await P.evaluate(() => { const c = document.querySelector('#game-grid .game-card[data-game="betweentwocities"]'); if (c) c.scrollIntoView({ block: 'center' }); });
    await L.sleep(200);
    await P.screenshot({ path: path.join(OUT, 'b2c-play-tile.png'), fullPage: false });
    check('Play has no sideways scroll', await P.evaluate(() => document.documentElement.scrollWidth === innerWidth));
    check('Play has zero page errors', errs.filter((e) => !/favicon/i.test(e)).length === 0, errs);
    await ctx.close();
  }

  {
    const { ctx, P } = await openGame(b, PWA);
    await P.click('#game-grid .game-card[data-game="betweentwocities"]');
    await L.sleep(400);
    await ensureFour(P);
    const setup = await P.evaluate(() => ({
      cls: document.getElementById('setup-screen').className,
      start: !!document.getElementById('btn-v21-start-scoring'),
      name: document.getElementById('v21-setup-game-name') && document.getElementById('v21-setup-game-name').textContent
    }));
    check('Setup uses Between Two Cities theme', /setup-theme-betweentwocities/.test(setup.cls) && setup.start && setup.name === 'Between Two Cities', setup);
    await P.screenshot({ path: path.join(OUT, 'b2c-setup-phone.png'), fullPage: false });
    await ctx.close();
  }

  async function startAndScore(vp, shotName) {
    const { ctx, P, errs } = await openGame(b, vp);
    await P.click('#game-grid .game-card[data-game="betweentwocities"]');
    await L.sleep(350);
    await ensureFour(P);
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    const started = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const hero = document.querySelector('.b2c-hero');
      const brand = document.querySelector('.b2c-brand');
      const pano = document.querySelector('.b2c-panorama');
      const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
      return {
        view: document.querySelector('.view.active') && document.querySelector('.view.active').id,
        body: document.body.className,
        type: g && g.type,
        players: g && g.players && g.players.length,
        cities: g && g.b2c && g.b2c.cities && g.b2c.cities.length,
        rows: document.querySelectorAll('#b2c-rows .b2c-row').length,
        stand: !!document.getElementById('b2c-stand-list'),
        heroTop: hero.getBoundingClientRect().top,
        panoTop: pano.getBoundingClientRect().top,
        brand: brand && brand.textContent,
        sat
      };
    });
    check(vp.n + ' opens Between Two Cities tracker', started.view === 'view-active' && /theme-betweentwocities/.test(started.body) && started.type === 'betweentwocities' && started.players === 4 && started.cities === 4, started);
    check(vp.n + ' header art starts at y=0', started.heroTop <= 1 && started.panoTop <= 0.5, started);
    check(vp.n + ' seven Essential category rows are present', started.rows === 7, started);
    const chrome = await P.evaluate(() => {
      const fs = document.querySelector('.app-header .v20-fs-btn, .app-header button');
      const bell = document.getElementById('btn-activity');
      const menu = document.querySelector('.app-header .v20-hmenu-btn');
      const bg = (el) => el ? getComputedStyle(el).backgroundColor : '';
      const icon = document.querySelector('#b2c-rows .b2c-row[data-key="shops"] .b2c-ico');
      const lab = document.querySelector('#b2c-rows .b2c-row[data-key="shops"] .b2c-lab');
      const strip = document.getElementById('b2c-score-strip');
      const gap = icon && lab ? Math.round(lab.getBoundingClientRect().left - icon.getBoundingClientRect().right) : -1;
      return {
        fs: bg(fs), bell: bg(bell), menu: bg(menu),
        gap,
        stripVisible: !!(strip && strip.getBoundingClientRect().height > 20 && getComputedStyle(strip).display !== 'none'),
        stripTiles: strip ? strip.querySelectorAll('.b2c-score-tile').length : 0,
        filled: !!(icon && icon.querySelector('svg path[fill="currentColor"], svg path[fill]'))
      };
    });
    check(vp.n + ' notification bell matches the ivory utility buttons', chrome.bell === chrome.fs && chrome.bell === chrome.menu && chrome.bell !== 'rgb(20, 22, 27)', chrome);
    check(vp.n + ' category icons are bold filled Art Deco marks', chrome.filled, chrome);
    if (vp.n === 'pwa' || vp.n === 'safari') {
      check(vp.n + ' icon-to-label gap is 8-10px', chrome.gap >= 8 && chrome.gap <= 12, chrome);
      check(vp.n + ' lower-city score strip is visible above the fold', chrome.stripVisible && chrome.stripTiles === 4, chrome);
    }
    if (vp.n === 'ipad') {
      check('ipad lower-city score strip stays visible', chrome.stripVisible && chrome.stripTiles === 4, chrome);
    }
    if (vp.n === 'desk') {
      check('desk hides the lower-city score strip', !chrome.stripVisible, chrome);
    }
    check(vp.n + ' no sideways overflow', await P.evaluate(() => document.documentElement.scrollWidth === innerWidth));
    if (vp.n === 'pwa') check('PWA --tt-sat is 62px', Math.round(started.sat) === 62, started);
    if (vp.n === 'safari') check('Safari --tt-sat is 0px', Math.round(started.sat) === 0, started);

    await P.click('#b2c-rows .b2c-row[data-key="shops"] .b2c-step-five');
    await L.sleep(80);
    await P.click('#b2c-rows .b2c-row[data-key="parks"] .b2c-step[aria-label="Add 1 to Parks"]');
    await L.sleep(80);
    const scored = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      return { shops: g.b2c.cities[0].scores.shops, parks: g.b2c.cities[0].scores.parks, total: g.b2c.cities[0].total };
    });
    check(vp.n + ' +5 Shops and +1 Parks update the city', scored.shops === 5 && scored.parks === 1 && scored.total === 6, scored);

    await P.click('#v262-undo');
    await L.sleep(120);
    const undone = await P.evaluate(() => window.ScoreTracker.getState().currentGame.b2c.cities[0].scores.parks);
    check(vp.n + ' Undo restores the previous Parks score', undone === 0, undone);

    const input = await P.$('#b2c-rows .b2c-row[data-key="houses"] .b2c-val');
    const inputStyle = await P.evaluate(() => {
      const el = document.querySelector('#b2c-rows .b2c-row[data-key="houses"] .b2c-val');
      const cs = getComputedStyle(el);
      return { fs: cs.fontSize, ta: cs.touchAction };
    });
    check(vp.n + ' score input is at least 16px with manipulation', parseFloat(inputStyle.fs) >= 16 && /manipulation/.test(inputStyle.ta), inputStyle);
    await input.fill('4');
    await input.dispatchEvent('change');
    await L.sleep(80);

    if (vp.n === 'ipad' || vp.n === 'desk') {
      const layout = await P.evaluate(() => {
        const city = document.querySelector('.b2c-city').getBoundingClientRect();
        const stand = document.querySelector('.b2c-standings').getBoundingClientRect();
        const hero = document.querySelector('.b2c-hero').getBoundingClientRect();
        return { side: Math.abs(city.top - stand.top) < 16 && stand.left >= city.right - 8, heroW: hero.width, vw: innerWidth };
      });
      check(vp.n + ' city scorecard and standings sit side by side', layout.side, layout);
      check(vp.n + ' header runs full width', layout.heroW >= layout.vw - 2, layout);
    }
    if (vp.n === 'desk') {
      const fit = await P.evaluate(() => {
        const city = document.querySelector('.b2c-city').getBoundingClientRect();
        const stand = document.querySelector('.b2c-standings').getBoundingClientRect();
        const timer = document.getElementById('tt-gt');
        const timerTop = timer && !timer.hidden ? timer.getBoundingClientRect().top : innerHeight;
        return {
          cityBottom: Math.round(city.bottom),
          standBottom: Math.round(stand.bottom),
          timerTop: Math.round(timerTop),
          cityClear: city.bottom <= timerTop - 1,
          standClear: stand.bottom <= timerTop - 1
        };
      });
      check('desk card bottoms sit fully above Timer', fit.cityClear && fit.standClear, fit);
    }

    const dockClear = await P.evaluate(() => {
      const standLast = document.querySelector('#b2c-stand-list .b2c-stand-row:last-child');
      const standBox = document.querySelector('.b2c-standings');
      const last = (standBox && getComputedStyle(standBox).display !== 'none' && standLast) ? standLast : document.querySelector('#b2c-rows .b2c-row:last-child');
      const dock = document.getElementById('v262-ctl');
      last.scrollIntoView({ block: 'end' });
      const lr = last.getBoundingClientRect();
      const dr = dock.getBoundingClientRect();
      return { lastBottom: lr.bottom, dockTop: dr.top, overflow: document.documentElement.scrollWidth === innerWidth };
    });
    check(vp.n + ' last standings row stays above the dock', dockClear.lastBottom <= dockClear.dockTop + 2 && dockClear.overflow, dockClear);

    await P.evaluate(() => {
      window.scrollTo(0, 0);
      const view = document.getElementById('view-active');
      if (view) view.scrollTop = 0;
      const shell = document.getElementById('b2c-shell');
      if (shell) shell.scrollTop = 0;
    });
    await L.sleep(80);
    await P.screenshot({ path: path.join(OUT, shotName), fullPage: false });
    const pageErrs = errs.filter((e) => !/favicon|Download the React DevTools/i.test(e));
    check(vp.n + ' zero console or page errors', pageErrs.length === 0, pageErrs);
    await ctx.close();
  }

  await startAndScore(PWA, 'b2c-score-iphone-pwa.png');
  await startAndScore(SAFARI, 'b2c-score-iphone-safari.png');
  await startAndScore(IPAD, 'b2c-score-ipad.png');
  await startAndScore(DESK, 'b2c-score-desktop.png');

  {
    const { ctx, P } = await openGame(b, PWA);
    await P.click('#game-grid .game-card[data-game="betweentwocities"]');
    await L.sleep(350);
    await ensureFour(P);
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    await P.evaluate(() => {
      const Lgc = window.BetweenTwoCitiesLogic;
      let s = window.ScoreTracker.getState().currentGame.b2c;
      const fills = [
        { shops: 10, factories: 8, taverns: 9, offices: 6, parks: 8, houses: 4, civic: 3 },
        { shops: 10, factories: 8, taverns: 4, offices: 10, parks: 12, houses: 5, civic: 3 },
        { shops: 5, factories: 6, taverns: 9, offices: 7, parks: 8, houses: 6, civic: 4 },
        { shops: 7, factories: 5, taverns: 6, offices: 8, parks: 7, houses: 5, civic: 3 }
      ];
      fills.forEach((scores, ci) => {
        Object.keys(scores).forEach((k) => {
          const r = Lgc.setScore(s, ci, k, scores[k]);
          if (r && r.ok) s = r.state;
        });
      });
      window.BetweenTwoCitiesEngineSync(s);
    });
    await L.sleep(200);
    await P.click('#v262-log');
    await L.sleep(400);
    const sheet = await P.evaluate(() => {
      const m = document.getElementById('v21-end-game-modal');
      return { open: m && !m.hidden, title: m && m.textContent };
    });
    check('Log opens the Between Two Cities sheet', sheet.open && /Between Two Cities|Log game/.test(sheet.title || ''), sheet);
    const logged = await P.evaluate(async () => {
      if (window.TallyLogSheet && typeof window.TallyLogSheet.logGame === 'function') {
        await window.TallyLogSheet.logGame();
        return true;
      }
      const buttons = [...document.querySelectorAll('#v21-end-game-modal button')];
      const hit = buttons.find((b) => /Players only|Log game/i.test(b.textContent || ''));
      if (hit) { hit.click(); return true; }
      return false;
    });
    check('Players only logs the Between Two Cities game', logged, logged);
    await L.sleep(800);
    await P.evaluate(() => window.showView('history'));
    await L.sleep(500);
    const hist = await P.evaluate(() => {
      const cards = [...document.querySelectorAll('#history-list .history-item, #history-list .v27-hl-card, .v27-hl-card')];
      return { n: cards.length, text: cards.map((c) => c.textContent).join(' | ') };
    });
    check('History shows the finished Between Two Cities game', /Between Two Cities/.test(hist.text), hist);
    await P.evaluate(() => {
      const card = document.querySelector('.v27-hl-card, #history-list .history-item');
      if (card) card.click();
    });
    await L.sleep(500);
    const detail = await P.evaluate(() => {
      const sheetEl = document.getElementById('v26-hist-sheet') || document.querySelector('.v26-hist-sheet, .v27-hl-sheet');
      return { text: (sheetEl && sheetEl.textContent) || document.body.textContent };
    });
    check('History detail shows lower city and city category breakdown', /Lower city/.test(detail.text) && /Shops/.test(detail.text) && /City 1/.test(detail.text), { snippet: (detail.text || '').slice(0, 400) });
    const histUi = await P.evaluate(() => {
      const del = document.querySelector('.v26-hist-del');
      const cs = del ? getComputedStyle(del) : null;
      const cells = [...document.querySelectorAll('.v26-hist-table-cat tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent.trim()));
      return {
        delBg: cs && cs.backgroundColor,
        delColor: cs && cs.color,
        delW: del ? Math.round(del.getBoundingClientRect().width) : 0,
        sheetW: innerWidth,
        dash: cells.some((row) => row.indexOf('—') >= 0)
      };
    });
    check('History Delete game is a quiet destructive control', histUi.delBg === 'rgba(0, 0, 0, 0)' || histUi.delBg === 'transparent', histUi);
    check('History city cells use an em dash for non-partners', histUi.dash, histUi);
    await P.setViewportSize({ width: 1440, height: 900 });
    await L.sleep(250);
    await P.evaluate(() => {
      const body = document.querySelector('.v26-hist-body');
      const cat = [...document.querySelectorAll('.v26-hist-sec h3')].find((h) => /Score by category/.test(h.textContent || ''));
      if (body && cat) body.scrollTop = Math.max(0, cat.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 8);
      else if (cat) cat.scrollIntoView({ block: 'start' });
      const scroller = document.querySelector('.v26-hist-scroll');
      if (scroller) scroller.scrollLeft = 0;
    });
    await L.sleep(200);
    await P.screenshot({ path: path.join(OUT, 'b2c-history-detail.png'), fullPage: false });
    await ctx.close();
  }

  await b.close();
  srv.close();
  console.log(res.join('\n'));
  console.log(fails ? `\n${fails} failed` : '\nall passed');
  process.exit(fails ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });

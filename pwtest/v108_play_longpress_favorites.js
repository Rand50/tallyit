// v108 Play: hold / right-click favorites, clean box art, Favorites vs All games headings.
// Chromium + WebKit × 4 viewports (iPhone Safari, iPhone PWA --tt-sat 62px, iPad, Desktop).
// ROOT=<repo> PORT=<port> [OUT=<shots>] node v108_play_longpress_favorites.js
'use strict';
const path = require('path');
const fs = require('fs');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const { webkit } = require('playwright-core');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 55108);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: 'phone-safari', file: 'v108_phone_safari', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 0 },
  { n: 'phone-pwa', file: 'v108_phone_pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipad', file: 'v108_ipad', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desktop', file: 'v108_desktop', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const UID = 'user-dev-1';
const FAVS = ['aeonsend', 'carcassonne', 'catan', 'flip7', 'nertz', 'ohhell'];
const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 900) : ''));
  console.log((c ? 'PASS' : 'FAIL') + ' ' + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 500) : ''));
  if (!c) failed++;
};

function parseRgb(s) {
  const m = String(s || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
function lum(rgb) {
  const a = rgb.map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
}
function contrast(fg, bg) {
  const A = parseRgb(fg), B = parseRgb(bg);
  if (!A || !B) return 0;
  const L1 = lum(A), L2 = lum(B);
  return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
}

async function seed(P, favorites) {
  await P.evaluate(({ uid, favorites }) => {
    localStorage.setItem('gst_cache', JSON.stringify({ userId: uid, players: ['Rand', 'Audrey', 'Mom', 'Dad'], history: [], pendingSync: false }));
    sessionStorage.setItem('__favs', JSON.stringify(favorites || []));
    localStorage.removeItem('tallyit_active_sessions_v1');
    localStorage.removeItem('tallyit_focused_session_id_v1');
  }, { uid: UID, favorites: favorites || [] });
  await P.evaluate(async () => {
    if (!navigator.serviceWorker) return;
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
  });
  await P.reload({ waitUntil: 'domcontentloaded' });
  await P.waitForFunction(() => typeof window.__fireAuth === 'function', null, { timeout: 15000 });
  await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
  await L.sleep(1100);
  await P.evaluate(() => window.showView && showView('new'));
  await L.sleep(400);
}

async function applySafeArea(P, vp, cdp) {
  if (cdp) {
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top || 0, bottom: vp.bottom || 0, left: 0, right: 0 } });
  }
  await P.evaluate(({ top, bottom }) => {
    const r = document.documentElement;
    r.style.setProperty('--tt-sat', top + 'px');
    r.style.setProperty('--tt-sab', bottom + 'px');
    r.style.setProperty('--tt-sat-c', (top > 30 ? 100 : top) + 'px');
  }, { top: vp.top || 0, bottom: vp.bottom || 0 });
}

async function openEngine(engine, vp) {
  if (engine === 'chromium') {
    const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
    const opened = await L.open(b, vp, PORT);
    await applySafeArea(opened.P, vp, opened.cdp);
    return { browser: b, ...opened };
  }
  const b = await webkit.launch({ headless: true });
  const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: vp.m, hasTouch: vp.m });
  const MOCK = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
  const P = await ctx.newPage();
  const errs = [];
  P.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  P.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  P.on('dialog', (d) => d.accept());
  await P.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'domcontentloaded' });
  await applySafeArea(P, vp, null);
  await P.waitForFunction(() => typeof window.__fireAuth === 'function', null, { timeout: 15000 });
  await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
  await L.sleep(1200);
  return { browser: b, ctx, P, errs, cdp: null };
}

async function coverPoint(P, game) {
  return P.evaluate((id) => {
    const card = document.querySelector('#game-grid .game-card[data-game="' + id + '"]');
    if (!card) return null;
    card.scrollIntoView({ block: 'center' });
    const cover = card.querySelector('.v102-cover') || card;
    const r = cover.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, id };
  }, game);
}

async function longPress(P, game, holdMs) {
  const pt = await coverPoint(P, game);
  if (!pt) return false;
  await P.mouse.move(pt.x, pt.y);
  await P.mouse.down();
  await L.sleep(holdMs || 520);
  await P.mouse.up();
  await L.sleep(350);
  return true;
}

async function dragWhilePress(P, game) {
  const pt = await coverPoint(P, game);
  if (!pt) return false;
  await P.mouse.move(pt.x, pt.y);
  await P.mouse.down();
  await P.mouse.move(pt.x + 24, pt.y + 18, { steps: 4 });
  await L.sleep(520);
  await P.mouse.up();
  await L.sleep(250);
  return true;
}

async function playState(P) {
  return P.evaluate(() => {
    const vis = (el) => el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
    const hearts = [...document.querySelectorAll('#game-grid .v26-fav-btn, #game-grid .game-fav-btn')].filter(vis);
    const favIds = [...document.querySelectorAll('#v26-fav-grid .game-card')].filter(vis).map((c) => c.dataset.game);
    const allIds = [...document.querySelectorAll('#v26-all-grid .game-card')].filter(vis).map((c) => c.dataset.game);
    const toast = document.getElementById('v26-fav-status');
    const hint = document.getElementById('v26-fav-hint');
    const hintTouch = hint && hint.querySelector('.v26-fav-hint-touch');
    const hintDesk = hint && hint.querySelector('.v26-fav-hint-desk');
    const shelf = document.getElementById('v102-all-heading');
    const allHead = document.getElementById('v26-all-heading');
    const nav = document.querySelector('.bottom-nav');
    const toastCs = toast ? getComputedStyle(toast) : null;
    const hintCs = hint ? getComputedStyle(hint) : null;
    return {
      hearts: hearts.length,
      favIds,
      allIds,
      view: window.ScoreTracker.getState().currentView,
      step: window.ScoreTracker.getSetup().step,
      toast: toast ? toast.textContent.trim() : '',
      toastOn: !!(toast && toast.classList.contains('v26-fav-toast-on')),
      toastBg: toastCs ? toastCs.backgroundColor : '',
      toastColor: toastCs ? toastCs.color : '',
      toastBottom: toast ? toast.getBoundingClientRect().bottom : 0,
      navTop: nav ? nav.getBoundingClientRect().top : 0,
      hintText: hint ? hint.textContent.trim() : '',
      hintTouchVis: !!(hintTouch && getComputedStyle(hintTouch).display !== 'none'),
      hintDeskVis: !!(hintDesk && getComputedStyle(hintDesk).display !== 'none'),
      hintColor: hintCs ? hintCs.color : '',
      hintBg: getComputedStyle(document.body).backgroundColor,
      shelf: shelf ? shelf.textContent.trim() : '',
      allHeadVis: vis(allHead),
      callout: (() => {
        const card = document.querySelector('#game-grid .game-card');
        const img = card && card.querySelector('img');
        return {
          card: card ? getComputedStyle(card).webkitTouchCallout || getComputedStyle(card).getPropertyValue('-webkit-touch-callout') : '',
          userSelect: card ? getComputedStyle(card).userSelect || getComputedStyle(card).webkitUserSelect : '',
          drag: img ? img.getAttribute('draggable') : ''
        };
      })()
    };
  });
}

async function runViewport(engine, vp, shot) {
  const tag = engine + ' ' + vp.n;
  const { browser, ctx, P, errs, cdp } = await openEngine(engine, vp);
  try {
    await seed(P, []);
    await applySafeArea(P, vp, cdp);
    await P.waitForFunction(() => document.getElementById('game-grid') && document.getElementById('game-grid').classList.contains('v26-fav-host'), null, { timeout: 8000 }).catch(() => {});
    await L.sleep(250);

    let state = await playState(P);
    check(tag + ' zero heart overlay buttons on Play tiles', state.hearts === 0, state);
    check(tag + ' zero favorites keeps All games shelf heading', state.shelf === 'All games' && !state.allHeadVis, state);
    check(tag + ' tile images are not draggable', state.callout.drag === 'false', state.callout);
    check(tag + ' hint line is present', /Press and hold a game to favorite|Hold a game to favorite|Right-click a game to favorite/.test(state.hintText), state);
    if (vp.m) check(tag + ' coarse pointer hint shows press-and-hold copy', state.hintTouchVis && !state.hintDeskVis, state);
    else check(tag + ' desktop hint shows right-click copy', state.hintDeskVis && !state.hintTouchVis, state);
    const hintRatio = contrast(state.hintColor, state.hintBg);
    check(tag + ' hint contrast is at least 4.5:1', hintRatio >= 4.5, { hintRatio, color: state.hintColor, bg: state.hintBg });

    await longPress(P, 'catan', 520);
    state = await playState(P);
    check(tag + ' long-press favorites Catan without opening Setup', state.favIds.includes('catan') && state.view === 'new' && state.step === 'choose', state);
    check(tag + ' long-press shows Added Catan toast', /Added Catan to Favorites/.test(state.toast), state);
    const toastRatio = contrast(state.toastColor, state.toastBg);
    check(tag + ' toast uses ink pill and ≥ 15:1 contrast', toastRatio >= 15, { toastRatio, color: state.toastColor, bg: state.toastBg });
    check(tag + ' toast sits above the bottom nav', state.toastBottom > 0 && state.toastBottom <= state.navTop + 1, state);
    check(tag + ' Favorites shelf appears after first favorite', state.shelf === 'Favorites', state);

    await longPress(P, 'catan', 520);
    state = await playState(P);
    check(tag + ' second long-press unfavorites Catan and stays on Play', !state.favIds.includes('catan') && state.view === 'new' && state.step === 'choose', state);
    check(tag + ' unfavorite toast names Catan', /Removed Catan from Favorites/.test(state.toast), state);

    const beforeDrag = await playState(P);
    await dragWhilePress(P, 'azul');
    state = await playState(P);
    check(tag + ' drag while pressing cancels long-press', !state.favIds.includes('azul') && state.favIds.join() === beforeDrag.favIds.join() && state.view === 'new' && state.step === 'choose', { beforeDrag, state });

    if (vp.n === 'desktop') {
      const pt = await coverPoint(P, 'wingspan');
      await P.mouse.click(pt.x, pt.y, { button: 'right' });
      await L.sleep(350);
      state = await playState(P);
      check(tag + ' right-click favorites Wingspan without opening Setup', state.favIds.includes('wingspan') && state.view === 'new' && state.step === 'choose', state);
      check(tag + ' right-click shows Added Wingspan toast', /Added Wingspan to Favorites/.test(state.toast), state);
      const pt2 = await coverPoint(P, 'wingspan');
      await P.mouse.click(pt2.x, pt2.y, { button: 'right' });
      await L.sleep(350);
      state = await playState(P);
      check(tag + ' second right-click unfavorites Wingspan', !state.favIds.includes('wingspan') && state.view === 'new' && state.step === 'choose', state);
    }

    const tap = await coverPoint(P, 'catan');
    await P.mouse.click(tap.x, tap.y);
    await L.sleep(450);
    const afterTap = await P.evaluate(() => ({
      view: window.ScoreTracker.getState().currentView,
      step: window.ScoreTracker.getSetup().step,
      game: window.ScoreTracker.getState().selectedGame || (window.ScoreTracker.getSetup() && window.ScoreTracker.getSetup().game)
    }));
    const setupOpen = await P.evaluate(() => {
      const setup = document.getElementById('setup-screen');
      const step = window.ScoreTracker.getSetup();
      return { step: step && step.step, view: window.ScoreTracker.getState().currentView, setupHidden: !setup || setup.hidden };
    });
    check(tag + ' short tap still opens Setup', setupOpen.step === 'setup' || afterTap.step === 'setup', { afterTap, setupOpen });

    await P.evaluate(() => { window.v21BackToGames && v21BackToGames(); window.showView && showView('new'); });
    await L.sleep(400);
    await seed(P, FAVS);
    await applySafeArea(P, vp, cdp);
    await P.waitForFunction(() => document.querySelectorAll('#v26-fav-grid .game-card').length >= 6, null, { timeout: 8000 }).catch(() => {});
    await L.sleep(300);
    const layout = await P.evaluate(() => {
      const vis = (el) => el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
      const favCards = [...document.querySelectorAll('#v26-fav-grid .game-card')].filter(vis);
      const otherCards = [...document.querySelectorAll('#v26-all-grid .game-card')].filter(vis);
      const allHead = document.getElementById('v26-all-heading');
      const shelf = document.getElementById('v102-all-heading');
      const favLastRowBottom = Math.max(...favCards.map((c) => c.getBoundingClientRect().bottom));
      const nonFavFirstTileTop = Math.min(...otherCards.map((c) => c.getBoundingClientRect().top));
      const allGamesHeadingTop = allHead && vis(allHead) ? allHead.getBoundingClientRect().top : -1;
      const hearts = [...document.querySelectorAll('#game-grid .v26-fav-btn, #game-grid .game-fav-btn')].filter(vis).length;
      return {
        nFav: favCards.length,
        hearts,
        shelf: shelf ? shelf.textContent.trim() : '',
        allHead: allHead && vis(allHead) ? allHead.textContent.trim() : '',
        favLastRowBottom,
        allGamesHeadingTop,
        nonFavFirstTileTop,
        duplicateAllAboveFav: !!(shelf && vis(shelf) && shelf.textContent.trim() === 'All games')
      };
    });
    check(tag + ' six favorites keep clean box art', layout.nFav === 6 && layout.hearts === 0, layout);
    check(tag + ' Favorites sits above its grid and All games sits between sections', layout.shelf === 'Favorites' && layout.allHead === 'All games' && layout.favLastRowBottom < layout.allGamesHeadingTop && layout.allGamesHeadingTop < layout.nonFavFirstTileTop && !layout.duplicateAllAboveFav, layout);

    if (shot) await P.screenshot({ path: path.join(OUT, shot), fullPage: false });

    const realErrs = errs.filter((e) => !/favicon|Download the React DevTools|net::ERR_|Failed to load resource|supabase|fonts.googleapis|fonts.gstatic/i.test(e));
    check(tag + ' no page errors', realErrs.length === 0, realErrs.slice(0, 8));
  } finally {
    await ctx.close();
    await browser.close();
  }
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  try {
    for (const engine of ['chromium', 'webkit']) {
      for (const vp of VPS) {
        const shot = engine === 'chromium' && (vp.n === 'phone-pwa' || vp.n === 'ipad' || vp.n === 'desktop')
          ? (vp.file + '_favorites.png')
          : null;
        await runViewport(engine, vp, shot);
      }
    }
  } finally {
    srv.close();
  }
  console.log('\n' + results.join('\n'));
  console.log('\n' + (results.length - failed) + '/' + results.length + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

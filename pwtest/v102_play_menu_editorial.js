// v102 Play menu: Option A Warm Editorial Tabletop.
// Chromium + WebKit × 4 viewports (iPhone Safari, iPhone PWA --tt-sat 62px, iPad, Desktop).
// ROOT=<repo> PORT=<port> [OUT=<shots>] node v102_play_menu_editorial.js
'use strict';
const path = require('path');
const fs = require('fs');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const { webkit } = require('playwright-core');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 55102);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: 'phone-safari', file: 'v102_phone_safari', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 0, cols: 3 },
  { n: 'phone-pwa', file: 'v102_phone_pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34, cols: 3 },
  { n: 'ipad', file: 'v102_ipad', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20, colsMin: 4, colsMax: 5 },
  { n: 'desktop', file: 'v102_desktop', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0, colsMin: 5, colsMax: 6 }
];

const UID = 'user-dev-1';
const CREAM = [246, 242, 234];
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
function near(a, b, tol) {
  if (!a || !b) return false;
  return Math.abs(a[0] - b[0]) <= (tol || 8) && Math.abs(a[1] - b[1]) <= (tol || 8) && Math.abs(a[2] - b[2]) <= (tol || 8);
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
  const hi = Math.max(L1, L2), lo = Math.min(L1, L2);
  return (hi + 0.05) / (lo + 0.05);
}

function sessionsPayload() {
  const now = Date.now();
  const mk = (id, type, name, players, agoMin) => ({
    id,
    ownerId: UID,
    gameKey: type,
    gameName: name,
    versionLabel: 'Standard',
    startedAt: new Date(now - agoMin * 60000 - 3600000).toISOString(),
    updatedAt: new Date(now - agoMin * 60000).toISOString(),
    playersSummary: players.map((p) => p.name).join(', '),
    leaderText: 'In progress',
    roundLabel: 'Round 1',
    snapshot: {
      id,
      sessionId: id,
      type,
      gameName: name,
      startTime: new Date(now - agoMin * 60000 - 3600000).toISOString(),
      players,
      rounds: []
    }
  });
  return [
    mk('sess-flip7', 'flip7', 'Flip 7', [{ name: 'Rand', score: 12 }, { name: 'Audrey', score: 8 }, { name: 'Mom', score: 4 }, { name: 'Dad', score: 2 }], 2),
    mk('sess-catan', 'catan', 'Catan', [{ name: 'Rand', score: 3 }, { name: 'Audrey', score: 2 }], 18),
    mk('sess-azul', 'azul', 'Azul', [{ name: 'Rand', score: 10 }, { name: 'Mom', score: 7 }], 40)
  ];
}

const FAVS = ['aeonsend', 'carcassonne', 'catan', 'flip7', 'nertz', 'ohhell'];

async function seed(P, withSessions, favorites) {
  await P.evaluate(({ uid, sessions, withSessions, favorites }) => {
    localStorage.setItem('gst_cache', JSON.stringify({ userId: uid, players: ['Rand', 'Audrey', 'Mom', 'Dad'], history: [], pendingSync: false }));
    localStorage.removeItem('tt_install_tip_dismissed');
    sessionStorage.setItem('__favs', JSON.stringify(favorites || []));
    if (withSessions) {
      localStorage.setItem('tallyit_active_sessions_v1', JSON.stringify(sessions));
      localStorage.removeItem('tallyit_focused_session_id_v1');
    } else {
      localStorage.removeItem('tallyit_active_sessions_v1');
      localStorage.removeItem('tallyit_focused_session_id_v1');
    }
  }, { uid: UID, sessions: sessionsPayload(), withSessions: !!withSessions, favorites: favorites || [] });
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

async function playProbe(P) {
  return P.evaluate(() => {
    const rgb = (el, prop) => el ? getComputedStyle(el)[prop] : '';
    const bodyBg = getComputedStyle(document.body).backgroundColor;
    const htmlBg = getComputedStyle(document.documentElement).backgroundColor;
    const y0 = document.elementFromPoint(Math.floor(innerWidth / 2), 0);
    const y0bg = y0 ? getComputedStyle(y0).backgroundColor : '';
    const word = document.querySelector('.app-header h1, .app-header .wordmark');
    const wordTop = word ? word.getBoundingClientRect().top : -1;
    const title = [...document.querySelectorAll('h1,h2')].find((el) => /What are we playing\?/.test(el.textContent || ''));
    const cards = [...document.querySelectorAll('#game-grid .game-card')];
    const tiles = cards.map((c) => {
      const img = c.querySelector('img.game-art, img');
      const overlay = c.querySelector('.overlay, figcaption, .v102-title');
      const cue = c.querySelector('.v21-tile-cue');
      const cueVis = cue && cue.checkVisibility && cue.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && cue.getBoundingClientRect().height > 1;
      const cover = c.querySelector('.v102-cover, .game-art') || img;
      const cr = cover ? cover.getBoundingClientRect() : c.getBoundingClientRect();
      const or = overlay ? overlay.getBoundingClientRect() : null;
      const titleBelow = !!(or && or.top >= cr.bottom - 2);
      const overlayOnArt = !!(or && or.top < cr.bottom - 4 && or.bottom > cr.top + 4);
      return {
        id: c.dataset.game,
        name: overlay ? overlay.textContent.trim() : '',
        imgOk: !!(img && img.complete && img.naturalWidth > 0),
        src: img && img.getAttribute('src'),
        cueVis: !!cueVis,
        titleBelow,
        overlayOnArt,
        overlayBg: overlay ? getComputedStyle(overlay).backgroundImage : '',
        overlayColor: overlay ? getComputedStyle(overlay).color : ''
      };
    });
    const inner = document.getElementById('v26-all-grid');
    const host = document.getElementById('game-grid');
    const grid = (inner && inner.getClientRects().length) ? inner : host;
    const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').filter((x) => x && x !== 'none').length : 0;
    const wrap = document.querySelector('#setup-screen .v23-setup-card');
    const wrapCs = wrap ? getComputedStyle(wrap) : null;
    const searchWrap = document.getElementById('v22-game-search-wrap');
    const searchToggle = document.getElementById('v102-search-toggle');
    const join = document.getElementById('v102-join-live');
    const more = document.getElementById('v102-more-progress');
    const resume = document.getElementById('btn-resume-game');
    const resumeText = resume ? resume.textContent.replace(/\s+/g, ' ').trim() : '';
    const kicker = document.querySelector('.home-resume-label, .v102-kicker');
    const synced = document.getElementById('sync-status');
    const syncedVis = synced && synced.checkVisibility && synced.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && (synced.textContent || '').trim();
    const nav = document.querySelector('.bottom-nav');
    const req = document.getElementById('btn-open-request-game');
    const reqSub = document.querySelector('.v20-req-sub');
    const last = cards[cards.length - 1];
    const lastBottom = last ? last.getBoundingClientRect().bottom + scrollY : 0;
    const docH = document.documentElement.scrollHeight;
    const navH = nav ? nav.getBoundingClientRect().height : 0;
    return {
      bodyBg, htmlBg, y0bg, y0tag: y0 && (y0.id || y0.className || y0.tagName),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth, scrollX,
      wordTop, sat: getComputedStyle(document.documentElement).getPropertyValue('--tt-sat').trim(),
      title: title ? title.textContent.trim() : '',
      titleFont: title ? getComputedStyle(title).fontFamily : '',
      wordFont: word ? getComputedStyle(word).fontFamily : '',
      nCards: cards.length,
      tiles,
      cols,
      wrapBorder: wrapCs ? wrapCs.borderTopWidth + ' ' + wrapCs.backgroundColor : '',
      wrapBg: wrapCs ? wrapCs.backgroundColor : '',
      wrapPad: wrapCs ? wrapCs.paddingTop : '',
      searchHidden: !searchWrap || searchWrap.hidden || getComputedStyle(searchWrap).display === 'none',
      searchToggle: !!(searchToggle && searchToggle.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })),
      joinText: join ? join.textContent.trim() : '',
      moreText: more && !more.hidden ? more.textContent.trim() : '',
      resumeText,
      kicker: kicker ? kicker.textContent.trim() : '',
      resumeVisible: !!(resume && !resume.hidden && resume.getBoundingClientRect().height > 0),
      syncedVis: syncedVis || '',
      navBg: nav ? getComputedStyle(nav).backgroundColor : '',
      navLabels: [...document.querySelectorAll('.bottom-nav button span:last-child, .bottom-nav button')].map((el) => el.textContent.trim()).filter((t) => /^(Play|Tracker|Friends|History)$/.test(t)),
      reqText: req ? req.textContent.replace(/\s+/g, ' ').trim() : '',
      reqSubHidden: !reqSub || reqSub.hidden || getComputedStyle(reqSub).display === 'none' || !(reqSub.textContent || '').trim(),
      creamMuted: getComputedStyle(document.body).color,
      lastGap: Math.round(docH - lastBottom - navH),
      playClass: document.body.classList.contains('v102-play') || document.body.classList.contains('v20-tab-play'),
      chooseH2: (document.querySelector('#v21-choose-step > h2') || {}).textContent || ''
    };
  });
}

async function runViewport(engine, vp, shot) {
  const tag = engine + ' ' + vp.n;
  const { browser, ctx, P, errs, cdp } = await openEngine(engine, vp);
  try {
    await seed(P, true, []);
    await applySafeArea(P, vp, cdp);
    await L.sleep(250);

    const overflow = await P.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sx: scrollX }));
    check(tag + ' zero horizontal overflow', overflow.sw === overflow.iw && overflow.sx === 0, overflow);

    const probe = await playProbe(P);
    check(tag + ' Play chrome class is on', probe.playClass, probe.playClass);
    check(tag + ' warm cream canvas', near(parseRgb(probe.bodyBg), CREAM) || near(parseRgb(probe.htmlBg), CREAM), { body: probe.bodyBg, html: probe.htmlBg });
    check(tag + ' cream bleeds to y=0', near(parseRgb(probe.y0bg), CREAM) || near(parseRgb(probe.bodyBg), CREAM), { y0: probe.y0bg, tag: probe.y0tag });
    const topChrome = await P.evaluate(() => {
      const word = document.querySelector('.app-header h1');
      const bell = document.getElementById('btn-activity');
      const menu = document.querySelector('.app-header .v20-hmenu-btn, .app-header #btn-header-menu, .app-header [aria-label*="menu" i], .app-header .v20-hmenu-wrap button');
      const rect = (el) => el && el.getClientRects().length ? el.getBoundingClientRect() : null;
      const wr = rect(word), br = rect(bell), mr = rect(menu);
      const screen = document.getElementById('view-new') || document.getElementById('screen-play');
      return {
        wordTop: wr ? wr.top : -1,
        wordColor: word ? getComputedStyle(word).color : '',
        bellTop: br ? br.top : null,
        bellHidden: !bell || bell.hidden || getComputedStyle(bell).display === 'none',
        menuTop: mr ? mr.top : -1,
        screenBg: screen ? getComputedStyle(screen).backgroundColor : '',
        bodyBg: getComputedStyle(document.body).backgroundColor
      };
    });
    if (vp.top >= 62) {
      check(tag + ' TallyIt wordmark sits at or below 62px', topChrome.wordTop >= 62, topChrome);
      check(tag + ' overflow menu sits at or below 62px', topChrome.menuTop >= 62, topChrome);
      if (!topChrome.bellHidden) check(tag + ' notification bell sits at or below 62px', topChrome.bellTop >= 62, topChrome);
    }
    check(tag + ' TallyIt wordmark is crisp editorial ink', near(parseRgb(topChrome.wordColor), [26, 24, 22], 12), topChrome.wordColor);
    check(tag + ' editorial headline', probe.title === 'What are we playing?', probe.title);
    check(tag + ' Fraunces or editorial serif on headline', /Fraunces|Palatino|Georgia|serif/i.test(probe.titleFont), probe.titleFont);
    check(tag + ' all published games + Custom render', probe.nCards >= 27 && probe.tiles.some((t) => t.id === 'other'), { n: probe.nCards, ids: probe.tiles.map((t) => t.id) });
    const broken = probe.tiles.filter((t) => !t.imgOk);
    check(tag + ' zero broken box-art images', broken.length === 0, broken);
    const overlayOnArt = probe.tiles.filter((t) => t.overlayOnArt || !t.titleBelow);
    check(tag + ' titles sit underneath covers', overlayOnArt.length === 0, overlayOnArt.slice(0, 4));
    const cues = probe.tiles.filter((t) => t.cueVis);
    check(tag + ' zero chevron badges over art', cues.length === 0, cues);
    const fades = probe.tiles.filter((t) => /gradient/i.test(t.overlayBg || ''));
    check(tag + ' no dark fades over art', fades.length === 0, fades.slice(0, 3));
    if (vp.cols) check(tag + ' ' + vp.cols + '-column box-art grid', probe.cols === vp.cols, probe.cols);
    else check(tag + ' responsive columns ' + vp.colsMin + '-' + vp.colsMax, probe.cols >= vp.colsMin && probe.cols <= vp.colsMax, probe.cols);
    check(tag + ' no giant setup-card wrapper chrome on picker', /0px/.test(probe.wrapBorder) || /rgba\(0, 0, 0, 0\)|transparent/.test(probe.wrapBg), { border: probe.wrapBorder, bg: probe.wrapBg });
    check(tag + ' Search toggle is present', probe.searchToggle, probe.searchToggle);
    check(tag + ' search input starts collapsed', probe.searchHidden, probe.searchHidden);
    check(tag + ' Join a Live Table is present', /Join a Live Table/.test(probe.joinText), probe.joinText);
    check(tag + ' In Progress kicker', /Pick up where you left off/.test(probe.kicker), probe.kicker);
    check(tag + ' most-recent row has no Resume button text', probe.resumeVisible && !/\bResume\b/.test(probe.resumeText), probe.resumeText);
    check(tag + ' N more in progress expander', /2 more in progress/.test(probe.moreText), probe.moreText);
    const iconOrder = await P.evaluate(() => {
      const row = document.getElementById('home-resume-row');
      const trash = document.getElementById('btn-resume-discard');
      const chev = row && row.querySelector('.home-resume-cta');
      if (!row || !trash || !chev) return null;
      return { trashX: trash.getBoundingClientRect().left, chevX: chev.getBoundingClientRect().left };
    });
    check(tag + ' In Progress icons are trash then chevron', iconOrder && iconOrder.trashX < iconOrder.chevX, iconOrder);
    check(tag + ' no Synced status in normal state', !/Synced/i.test(probe.syncedVis), probe.syncedVis);
    const menuSync = await P.evaluate(() => {
      window.toggleHeaderMenu && toggleHeaderMenu();
      const sync = document.getElementById('v20-hmenu-sync');
      const dot = document.getElementById('v20-hmenu-dot');
      const header = document.getElementById('sync-status');
      const out = {
        menuText: sync ? sync.textContent.trim() : '',
        dotHidden: !dot || dot.hidden || getComputedStyle(dot).display === 'none',
        headerHidden: !header || getComputedStyle(header).display === 'none' || !(header.textContent || '').trim()
      };
      window.closeHeaderMenu && closeHeaderMenu();
      return out;
    });
    check(tag + ' Rule 21 hides Synced label and green dot in account menu', !/Synced/i.test(menuSync.menuText) && menuSync.dotHidden && menuSync.headerHidden, menuSync);
    check(tag + ' Request a game row has no filler copy', probe.reqSubHidden && /Request a game/i.test(probe.reqText), { req: probe.reqText, subHidden: probe.reqSubHidden });
    check(tag + ' tab labels Play Tracker Friends History', ['Play', 'Tracker', 'Friends', 'History'].every((x) => probe.navLabels.includes(x)), probe.navLabels);
    check(tag + ' Play tab bar uses cream editorial surface', near(parseRgb(probe.navBg), CREAM), probe.navBg);
    check(tag + ' tight bottom padding (no 150px void)', probe.lastGap < 120, probe.lastGap);

    const contrastSample = await P.evaluate(() => {
      const pick = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { sel, color: cs.color, bg: cs.backgroundColor === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.body).backgroundColor : cs.backgroundColor };
      };
      return [pick('.v102-play-title, #v102-play-title'), pick('.home-resume-label, .v102-kicker'), pick('.v102-search-toggle, #v102-search-toggle'), pick('.bottom-nav button:not(.active)')].filter(Boolean);
    });
    contrastSample.forEach((s) => {
      const ratio = contrast(s.color, s.bg);
      check(tag + ' contrast ≥ 5:1 for ' + s.sel, ratio >= 5, { ratio: Math.round(ratio * 100) / 100, ...s });
    });

    if (shot) {
      await P.screenshot({ path: path.join(OUT, shot), fullPage: false });
    }

    await P.click('#v102-more-progress');
    await L.sleep(200);
    const expanded = await P.evaluate(() => {
      const cards = [...document.querySelectorAll('#v21-active-games-list .v21-active-card')].filter((c) => getComputedStyle(c).display !== 'none');
      return cards.map((c) => {
        const pill = c.querySelector('.v21-active-var');
        const meta = c.querySelector('.v21-active-meta');
        const trash = c.querySelector('.v21-btn-discard');
        const chev = c.querySelector('.v21-btn-resume');
        const cs = getComputedStyle(c);
        return {
          pillHidden: !pill || pill.hidden || getComputedStyle(pill).display === 'none',
          meta: meta ? meta.textContent.trim() : '',
          truncated: meta ? meta.scrollWidth > meta.clientWidth + 1 : true,
          border: cs.borderTopWidth + ' ' + cs.backgroundColor,
          trashX: trash ? trash.getBoundingClientRect().left : 0,
          chevX: chev ? chev.getBoundingClientRect().left : 0
        };
      });
    });
    check(tag + ' expanded in-progress rows are quiet hairline rows without Standard pills', expanded.length >= 2 && expanded.every((r) => r.pillHidden && /players/.test(r.meta) && !r.truncated && r.trashX < r.chevX), expanded);
    const expandedTrash = await P.$('#v21-active-games-list .v21-active-card .v21-btn-discard');
    check(tag + ' expanded row has a trash control', !!expandedTrash, !!expandedTrash);
    if (expandedTrash) {
      const beforeLook = await P.evaluate(() => {
        const btn = document.querySelector('#v21-active-games-list .v21-active-card .v21-btn-discard');
        const cs = btn ? getComputedStyle(btn) : null;
        return cs ? { bg: cs.backgroundColor, color: cs.color } : null;
      });
      await expandedTrash.click();
      await L.sleep(250);
      const confirmState = await P.evaluate(() => {
        const modal = document.getElementById('v262-del-modal');
        const title = document.getElementById('v262-del-title');
        const btn = document.querySelector('#v21-active-games-list .v21-active-card .v21-btn-discard');
        const cs = btn ? getComputedStyle(btn) : null;
        return {
          modal: !!(modal && !modal.hidden),
          title: title ? title.textContent.trim() : '',
          confirming: !!(btn && btn.classList.contains('is-confirming')),
          bg: cs ? cs.backgroundColor : '',
          color: cs ? cs.color : '',
          view: window.ScoreTracker.getState().currentView
        };
      });
      const modalClear = confirmState.modal && /^Delete .+\?$/.test(confirmState.title);
      const dangerClear = confirmState.confirming && confirmState.bg !== (beforeLook && beforeLook.bg);
      check(tag + ' expanded-row trash shows a clear delete confirmation', confirmState.view === 'new' && (modalClear || dangerClear), { beforeLook, confirmState });
      if (confirmState.modal) {
        await P.evaluate(() => window.TallyItV262 && TallyItV262.closeDelete && TallyItV262.closeDelete());
        await L.sleep(150);
      }
    }

    // Search expands, filters, clears
    await P.click('#v102-search-toggle');
    await L.sleep(200);
    const searchOpen = await P.evaluate(() => {
      const w = document.getElementById('v22-game-search-wrap');
      const i = document.getElementById('v22-game-search');
      return { hidden: !w || w.hidden || getComputedStyle(w).display === 'none', focused: document.activeElement === i };
    });
    check(tag + ' Search toggle expands the input', !searchOpen.hidden, searchOpen);
    await P.fill('#v22-game-search', 'wing');
    await L.sleep(200);
    const filtered = await P.evaluate(() => {
      const cards = [...document.querySelectorAll('#game-grid .game-card')];
      const visible = cards.filter((c) => {
        const cs = getComputedStyle(c);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && c.getClientRects().length > 0;
      }).map((c) => c.dataset.game);
      const hidden = cards.filter((c) => getComputedStyle(c).display === 'none').map((c) => c.dataset.game);
      return { visible, hiddenN: hidden.length, total: cards.length };
    });
    check(tag + ' search hides non-matching tiles and shows only Wingspan', filtered.visible.length === 1 && filtered.visible[0] === 'wingspan' && filtered.hiddenN === filtered.total - 1, filtered);
    const clearLook = await P.evaluate(() => {
      const btn = document.getElementById('btn-v22-game-search-clear');
      if (!btn) return null;
      const cs = getComputedStyle(btn);
      return { bg: cs.backgroundColor, color: cs.color, display: cs.display };
    });
    check(tag + ' search clear is a quiet editorial icon', clearLook && /rgba\(0, 0, 0, 0\)|transparent/.test(clearLook.bg) && clearLook.display !== 'none', clearLook);
    const cancelRule = await P.evaluate(() => {
      const css = [...document.styleSheets].flatMap((sheet) => {
        try { return [...sheet.cssRules].map((r) => r.cssText); } catch (_) { return []; }
      }).join('\n');
      return /#v22-game-search::-webkit-search-cancel-button/.test(css) && /display:\s*none/.test(css);
    });
    check(tag + ' WebKit search cancel button rule is present', cancelRule, cancelRule);
    await P.click('#btn-v22-game-search-clear');
    await L.sleep(200);
    const cleared = await P.evaluate(() => {
      const i = document.getElementById('v22-game-search');
      const n = [...document.querySelectorAll('#game-grid .game-card')].filter((c) => getComputedStyle(c).display !== 'none' && c.getClientRects().length > 0).length;
      return { val: i ? i.value : 'missing', n };
    });
    check(tag + ' search clears cleanly', cleared.val === '' && cleared.n >= 27, cleared);
    await P.fill('#v22-game-search', 'zzzz');
    await L.sleep(200);
    const empty = await P.evaluate(() => {
      const box = document.getElementById('v22-game-search-empty');
      const title = box && box.querySelector('.v22-search-empty-title');
      const sub = box && box.querySelector('.v22-search-empty-sub');
      const vis = [...document.querySelectorAll('#game-grid .game-card')].filter((c) => getComputedStyle(c).display !== 'none' && c.getClientRects().length > 0).length;
      const parse = (s) => {
        const m = String(s || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
      };
      const lum = (rgb) => {
        const a = rgb.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
        return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
      };
      const contrast = (fg, bg) => {
        const A = parse(fg), B = parse(bg);
        if (!A || !B) return 0;
        const L1 = lum(A), L2 = lum(B);
        return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      };
      const bg = box ? getComputedStyle(box).backgroundColor : '';
      return {
        shown: !!(box && !box.hidden && getComputedStyle(box).display !== 'none'),
        vis,
        bg,
        title: title ? title.textContent.trim() : '',
        titleRatio: title ? contrast(getComputedStyle(title).color, bg) : 0,
        subRatio: sub ? contrast(getComputedStyle(sub).color, bg) : 0
      };
    });
    const emptyLight = empty.bg && !/rgba?\((\d+),\s*(\d+),\s*(\d+)/.test(empty.bg) ? false : (() => {
      const m = String(empty.bg).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      return m && Number(m[1]) > 220 && Number(m[2]) > 210 && Number(m[3]) > 200;
    })();
    check(tag + ' empty search uses light editorial surface and ≥ 4.5:1 text', empty.shown && empty.vis === 0 && /No games match/.test(empty.title) && emptyLight && empty.titleRatio >= 4.5 && empty.subRatio >= 4.5, empty);
    await P.click('#btn-v22-game-search-clear');
    await L.sleep(150);

    // Safe-area must follow env(safe-area-inset-top) even when --tt-sat is forced to 0.
    if (vp.top >= 62 && cdp) {
      await P.evaluate(() => document.documentElement.style.setProperty('--tt-sat', '0px'));
      await L.sleep(80);
      const envClear = await P.evaluate(() => {
        const word = document.querySelector('.app-header h1');
        const menu = document.querySelector('.app-header .v20-hmenu-btn, .app-header #btn-header-menu, .app-header .v20-hmenu-wrap button');
        const probe = document.createElement('div');
        probe.style.paddingTop = 'env(safe-area-inset-top, 0px)';
        document.body.appendChild(probe);
        const envTop = getComputedStyle(probe).paddingTop;
        probe.remove();
        return {
          envTop,
          sat: getComputedStyle(document.documentElement).getPropertyValue('--tt-sat').trim(),
          wordTop: word ? word.getBoundingClientRect().top : -1,
          menuTop: menu ? menu.getBoundingClientRect().top : -1,
          y0: (() => { const el = document.elementFromPoint(Math.floor(innerWidth / 2), 0); return el ? getComputedStyle(el).backgroundColor : ''; })()
        };
      });
      check(tag + ' env(safe-area-inset-top) is 62px under CDP', envClear.envTop === '62px', envClear);
      check(tag + ' wordmark clears 62px from env() even if --tt-sat is 0', envClear.wordTop >= 62, envClear);
      check(tag + ' overflow menu clears 62px from env() even if --tt-sat is 0', envClear.menuTop >= 62, envClear);
      check(tag + ' cream still bleeds to y=0 with env() safe area', near(parseRgb(envClear.y0), CREAM), envClear);
      await applySafeArea(P, vp, cdp);
    }

    // Favorites: 6 populated keys, full-width tiles, clean box art, split headings, search across both sections.
    await seed(P, true, FAVS);
    await applySafeArea(P, vp, cdp);
    await P.waitForFunction(() => document.getElementById('game-grid') && document.getElementById('game-grid').classList.contains('v26-fav-host') && document.querySelectorAll('#v26-fav-grid .game-card').length >= 6, null, { timeout: 8000 }).catch(() => {});
    await L.sleep(300);
    const favLayout = await P.evaluate((favs) => {
      const vis = (el) => el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
      const cards = [...document.querySelectorAll('#game-grid .game-card')].filter(vis);
      const favCards = [...document.querySelectorAll('#v26-fav-grid .game-card')].filter(vis);
      const otherCards = [...document.querySelectorAll('#v26-all-grid .game-card')].filter(vis);
      const widths = cards.map((c) => Math.round(c.getBoundingClientRect().width));
      const shelfHead = document.getElementById('v102-all-heading');
      const favHead = document.getElementById('v26-fav-heading');
      const allHead = document.getElementById('v26-all-heading');
      const favSec = document.getElementById('v26-fav-section');
      const allSec = document.getElementById('v26-all-section');
      const grid = document.getElementById('game-grid');
      const hearts = [...document.querySelectorAll('#game-grid .game-card .v26-fav-btn, #game-grid .game-card .game-fav-btn')].filter(vis);
      const overlays = cards.map((c) => {
        const cover = c.querySelector('.v102-cover') || c;
        const cr = cover.getBoundingClientRect();
        const kids = [...c.querySelectorAll('button, .v26-fav-btn, .game-fav-btn, .v21-tile-cue')].filter(vis);
        return { id: c.dataset.game, badges: kids.length, coverH: Math.round(cr.height) };
      });
      const favRects = favCards.map((c) => c.getBoundingClientRect());
      const otherRects = otherCards.map((c) => c.getBoundingClientRect());
      const favLastRowBottom = favRects.length ? Math.max(...favRects.map((r) => r.bottom)) : 0;
      const nonFavFirstTileTop = otherRects.length ? Math.min(...otherRects.map((r) => r.top)) : 0;
      const allGamesHeadingTop = allHead && vis(allHead) ? allHead.getBoundingClientRect().top : -1;
      const shelfText = shelfHead && vis(shelfHead) ? shelfHead.textContent.trim() : '';
      const duplicateAllAboveFav = !!(shelfHead && favSec && vis(shelfHead) && vis(favSec) && shelfText === 'All games' && favSec.getBoundingClientRect().top > shelfHead.getBoundingClientRect().bottom - 2);
      return {
        host: !!(grid && grid.classList.contains('v26-fav-host')),
        shelfText,
        shelfFont: shelfHead ? getComputedStyle(shelfHead).fontFamily : '',
        favHeadHidden: !favHead || favHead.hidden || getComputedStyle(favHead).display === 'none' || favHead.getClientRects().length === 0,
        allHead: allHead && vis(allHead) ? allHead.textContent.trim() : '',
        allHeadFont: allHead ? getComputedStyle(allHead).fontFamily : '',
        allHeadBorder: allHead ? getComputedStyle(allHead).borderBottomColor : '',
        favSecW: favSec && vis(favSec) ? Math.round(favSec.getBoundingClientRect().width) : 0,
        allSecW: allSec && vis(allSec) ? Math.round(allSec.getBoundingClientRect().width) : 0,
        gridW: grid ? Math.round(grid.getBoundingClientRect().width) : 0,
        nFav: favCards.length,
        nOther: otherCards.length,
        minW: widths.length ? Math.min(...widths) : 0,
        maxW: widths.length ? Math.max(...widths) : 0,
        overflow: document.documentElement.scrollWidth - innerWidth,
        hearts: hearts.length,
        overlays,
        favLastRowBottom,
        allGamesHeadingTop,
        nonFavFirstTileTop,
        gap: allGamesHeadingTop - favLastRowBottom,
        duplicateAllAboveFav,
        titles: cards.map((c) => {
          const overlay = c.querySelector('.overlay');
          return { id: c.dataset.game, name: overlay ? overlay.textContent.trim() : '', truncated: overlay ? overlay.scrollWidth > overlay.clientWidth + 1 : true };
        })
      };
    }, FAVS);
    check(tag + ' favorites host is active with 6 favorites', favLayout.host && favLayout.nFav === 6, favLayout);
    check(tag + ' Favorites heading is visible editorial type', favLayout.shelfText === 'Favorites' && /Fraunces|Palatino|Georgia|serif/i.test(favLayout.shelfFont) && favLayout.favHeadHidden, favLayout);
    check(tag + ' All games heading sits between Favorites and the catalog', favLayout.allHead === 'All games' && /Fraunces|Palatino|Georgia|serif/i.test(favLayout.allHeadFont) && favLayout.favLastRowBottom < favLayout.allGamesHeadingTop && favLayout.allGamesHeadingTop < favLayout.nonFavFirstTileTop && favLayout.gap >= 20 && !favLayout.duplicateAllAboveFav, favLayout);
    check(tag + ' Favorites and All games sections span the grid', favLayout.favSecW >= favLayout.gridW - 2 && favLayout.allSecW >= favLayout.gridW - 2, favLayout);
    const minTile = vp.w <= 430 ? 100 : (vp.w < 1000 ? 120 : 140);
    check(tag + ' favorite and catalog tiles keep full column width', favLayout.minW >= minTile, favLayout);
    check(tag + ' favorites layout has zero horizontal overflow', favLayout.overflow <= 0, favLayout);
    const clipped = favLayout.titles.filter((t) => t.truncated && t.name && t.name.length <= 12);
    check(tag + ' normal titles are not truncated with favorites populated', clipped.length === 0, clipped.slice(0, 6));
    check(tag + ' Play tiles show clean box art with zero heart overlays', favLayout.hearts === 0 && favLayout.overlays.every((o) => o.badges === 0), favLayout);
    if (shot) {
      await P.screenshot({ path: path.join(OUT, shot.replace('v102_', 'v108_favs_')), fullPage: false });
    }

    await P.click('#v102-search-toggle');
    await L.sleep(150);
    await P.fill('#v22-game-search', 'catan');
    await L.sleep(200);
    const favSearch = await P.evaluate(() => {
      const visCards = [...document.querySelectorAll('#game-grid .game-card')].filter((c) => getComputedStyle(c).display !== 'none' && c.getClientRects().length > 0).map((c) => c.dataset.game);
      const favSec = document.getElementById('v26-fav-section');
      const allSec = document.getElementById('v26-all-section');
      const favHead = document.getElementById('v26-fav-heading');
      return {
        visCards,
        favHidden: !favSec || favSec.hidden || getComputedStyle(favSec).display === 'none',
        allHidden: !allSec || allSec.hidden || getComputedStyle(allSec).display === 'none',
        favHeadVis: !!(favHead && getComputedStyle(favHead).display !== 'none' && favHead.getClientRects().length)
      };
    });
    const favSearchHeads = await P.evaluate(() => {
      const shelf = document.getElementById('v102-all-heading');
      const allHead = document.getElementById('v26-all-heading');
      const vis = (el) => el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
      return { shelf: shelf ? shelf.textContent.trim() : '', allHeadVis: vis(allHead) };
    });
    check(tag + ' search with favorites keeps matching favorite Catan and hides empty All games', favSearch.visCards.length === 1 && favSearch.visCards[0] === 'catan' && !favSearch.favHidden && favSearch.allHidden && favSearchHeads.shelf === 'Favorites' && !favSearchHeads.allHeadVis, { favSearch, favSearchHeads });

    await P.fill('#v22-game-search', 'wing');
    await L.sleep(200);
    const otherSearch = await P.evaluate(() => {
      const visCards = [...document.querySelectorAll('#game-grid .game-card')].filter((c) => getComputedStyle(c).display !== 'none' && c.getClientRects().length > 0).map((c) => c.dataset.game);
      const favSec = document.getElementById('v26-fav-section');
      const allSec = document.getElementById('v26-all-section');
      return {
        visCards,
        favHidden: !favSec || favSec.hidden || getComputedStyle(favSec).display === 'none',
        allHidden: !allSec || allSec.hidden || getComputedStyle(allSec).display === 'none'
      };
    });
    const wingHeads = await P.evaluate(() => {
      const shelf = document.getElementById('v102-all-heading');
      return { shelf: shelf ? shelf.textContent.trim() : '' };
    });
    check(tag + ' search with favorites hides empty Favorites and shows Wingspan', otherSearch.visCards.length === 1 && otherSearch.visCards[0] === 'wingspan' && otherSearch.favHidden && !otherSearch.allHidden && wingHeads.shelf === 'All games', { otherSearch, wingHeads });
    await P.click('#btn-v22-game-search-clear');
    await L.sleep(150);

    // Join sheet
    await P.click('#v102-join-live');
    await L.sleep(250);
    const joinUi = await P.evaluate(() => {
      const sheet = document.getElementById('v102-join-sheet');
      const input = document.getElementById('v102-join-code');
      return { open: !!(sheet && !sheet.hidden && sheet.getAttribute('aria-modal') === 'true'), hasInput: !!input };
    });
    check(tag + ' Join a Live Table opens code-entry UI', joinUi.open && joinUi.hasInput, joinUi);
    await P.evaluate(() => { const s = document.getElementById('v102-join-sheet'); if (s) { s.hidden = true; } });

    // Full-row resume + trash isolation
    await P.click('#btn-resume-game');
    await L.sleep(500);
    const resumed = await P.evaluate(() => ({ view: window.ScoreTracker.getState().currentView, type: window.ScoreTracker.getState().currentGame && window.ScoreTracker.getState().currentGame.type }));
    check(tag + ' full-row In Progress tap resumes the game', resumed.view === 'active' && resumed.type === 'flip7', resumed);

    await P.evaluate(() => window.showView('new'));
    await L.sleep(400);
    await applySafeArea(P, vp, cdp);
    const beforeTrash = await P.evaluate(() => window.ScoreTracker.listOpenGames().length);
    await P.click('#btn-resume-discard');
    await L.sleep(250);
    const trashUi = await P.evaluate(() => {
      const modal = document.getElementById('v262-del-modal');
      const btn = document.getElementById('btn-resume-discard');
      return {
        modal: !!(modal && !modal.hidden),
        confirming: !!(btn && btn.classList.contains('is-confirming')),
        view: window.ScoreTracker.getState().currentView
      };
    });
    check(tag + ' trash tap does not resume the game', trashUi.view === 'new', trashUi);
    if (trashUi.modal) await P.click('#v262-del-confirm');
    else if (trashUi.confirming) await P.click('#btn-resume-discard');
    await L.sleep(400);
    const afterTrash = await P.evaluate(() => ({
      n: window.ScoreTracker.listOpenGames().length,
      view: window.ScoreTracker.getState().currentView,
      stillChoose: window.ScoreTracker.getSetup().step === 'choose'
    }));
    check(tag + ' trash discards without triggering resume', afterTrash.view === 'new' && afterTrash.stillChoose && afterTrash.n === beforeTrash - 1, { beforeTrash, afterTrash, trashUi });

    // Bleed checks: approved game screens stay unchanged
    await P.evaluate(() => { window.showView('new'); window.selectGame('catan'); });
    await L.sleep(400);
    await P.evaluate(() => {
      const modal = document.getElementById('ftu-paused-game-modal');
      if (modal && !modal.hidden) {
        const startNew = document.getElementById('btn-ftu-start-new');
        if (startNew) startNew.click();
      }
    });
    await L.sleep(400);
    const catanSetup = await P.evaluate(() => {
      const scr = document.getElementById('setup-screen');
      const card = document.querySelector('#setup-screen .v23-setup-card');
      return {
        theme: scr && scr.className,
        play: document.body.classList.contains('v102-play'),
        cardBg: card ? getComputedStyle(card).backgroundColor : '',
        bodyBg: getComputedStyle(document.body).backgroundColor,
        step: window.ScoreTracker.getSetup().step
      };
    });
    check(tag + ' Catan Setup is not restyled as Play editorial', /setup-theme-catan/.test(catanSetup.theme) && !catanSetup.play && catanSetup.step === 'setup', catanSetup);

    await P.evaluate(() => {
      window.showView('new');
      window.selectGame('flip7');
    });
    await L.sleep(200);
    await P.evaluate(() => {
      const name = document.getElementById('new-player-name');
      if (name) { name.value = 'Rand'; window.addPlayer && addPlayer(); name.value = 'Audrey'; window.addPlayer && addPlayer(); }
      window.startGame && startGame();
    });
    await L.sleep(600);
    const flip7 = await P.evaluate(() => ({
      theme: document.body.classList.contains('theme-flip7'),
      play: document.body.classList.contains('v102-play'),
      bg: getComputedStyle(document.body).backgroundColor
    }));
    check(tag + ' Flip 7 Scoring is not cream Play canvas', flip7.theme && !flip7.play && !near(parseRgb(flip7.bg), CREAM), flip7);

    await P.evaluate(() => window.showView('new'));
    await L.sleep(300);
    await P.evaluate(() => {
      window.selectGame('wingspan');
    });
    await L.sleep(200);
    await P.evaluate(() => {
      const name = document.getElementById('new-player-name');
      if (name) { name.value = 'Rand'; window.addPlayer && addPlayer(); name.value = 'Audrey'; window.addPlayer && addPlayer(); }
      window.startGame && startGame();
    });
    await L.sleep(700);
    const wingspan = await P.evaluate(() => ({
      theme: document.body.classList.contains('theme-wingspan'),
      play: document.body.classList.contains('v102-play'),
      bg: getComputedStyle(document.body).backgroundColor
    }));
    check(tag + ' Wingspan Scoring is not cream Play canvas', wingspan.theme && !wingspan.play && !near(parseRgb(wingspan.bg), CREAM), wingspan);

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
          ? ('v102_' + vp.n + '.png')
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

// v106 shared tabs: Warm Editorial Tabletop across Tracker, Friends, History, Account.
// Chromium + WebKit × 4 viewports (iPhone Safari, iPhone PWA --tt-sat 62px, iPad, Desktop).
// ROOT=<repo> PORT=<port> [OUT=<shots>] node v106_tabs_editorial.js
'use strict';
const path = require('path');
const fs = require('fs');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const { webkit } = require('playwright-core');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 55106);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: 'phone-safari', file: 'v106_phone_safari', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 0 },
  { n: 'phone-pwa', file: 'v106_phone_pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipad', file: 'v106_ipad', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desktop', file: 'v106_desktop', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const UID = 'user-dev-1';
const CREAM = [246, 242, 234];
const CARD = [251, 248, 243];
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
function isCream(s) { return near(parseRgb(s), CREAM, 8); }
function isCard(s) { return near(parseRgb(s), CARD, 10) || isCream(s); }
function isDarkSlate(s) {
  const rgb = parseRgb(s);
  if (!rgb) return false;
  return rgb[0] < 50 && rgb[1] < 55 && rgb[2] < 70;
}

function historyPayload() {
  const now = Date.now();
  const mk = (id, type, name, agoH) => ({
    id,
    type,
    gameName: name,
    version: 'Standard',
    startTime: new Date(now - (agoH + 1) * 3600000).toISOString(),
    endTime: new Date(now - agoH * 3600000).toISOString(),
    winner: 'Rand',
    players: [{ name: 'Rand', score: 10, userId: UID }, { name: 'Audrey', score: 7 }],
    rounds: []
  });
  return [
    mk('hist-catan-1', 'catan', 'Catan', 1),
    mk('hist-flip7-1', 'flip7', 'Flip 7', 2),
    mk('hist-aeon-1', 'aeonsend', "Aeon's End", 3),
    mk('hist-yahtzee-1', 'yahtzee', 'Yahtzee', 4)
  ];
}

async function seed(P, opts) {
  const withHistory = !!(opts && opts.history);
  await P.evaluate(({ uid, history, withHistory }) => {
    localStorage.setItem('gst_cache', JSON.stringify({
      userId: uid,
      players: ['Rand', 'Audrey', 'Mom', 'Dad'],
      history: withHistory ? history : [],
      pendingSync: false
    }));
    localStorage.removeItem('tallyit_active_sessions_v1');
    localStorage.removeItem('tallyit_focused_session_id_v1');
    localStorage.setItem('tt_install_tip_dismissed', '1');
  }, { uid: UID, history: historyPayload(), withHistory });
  await P.evaluate(async () => {
    if (!navigator.serviceWorker) return;
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
  });
  await P.reload({ waitUntil: 'domcontentloaded' });
  await P.waitForFunction(() => typeof window.__fireAuth === 'function', null, { timeout: 15000 });
  await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
  await L.sleep(1100);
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

async function tabProbe(P) {
  return P.evaluate(() => {
    const bodyBg = getComputedStyle(document.body).backgroundColor;
    const htmlBg = getComputedStyle(document.documentElement).backgroundColor;
    const y0 = document.elementFromPoint(Math.floor(innerWidth / 2), 0);
    const y0bg = y0 ? getComputedStyle(y0).backgroundColor : '';
    const word = document.querySelector('.app-header h1, .app-header .wordmark');
    const wordTop = word ? word.getBoundingClientRect().top : -1;
    const wordColor = word ? getComputedStyle(word).color : '';
    const bell = document.getElementById('btn-activity');
    const menuBtn = document.getElementById('btn-header-menu');
    const nav = document.querySelector('.bottom-nav');
    const navBox = nav ? nav.getBoundingClientRect() : null;
    const header = document.querySelector('.app-header');
    const headerBox = header ? header.getBoundingClientRect() : null;
    const synced = document.getElementById('sync-status');
    const syncedVis = synced && synced.checkVisibility && synced.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && (synced.textContent || '').trim();
    const titleEl = [...document.querySelectorAll('h1,h2,.soc-top-title,.v106-tab-title,#view-history h2,#gen-title')].find((el) => {
      const t = (el.textContent || '').trim();
      return /^(Tracker|Friends|History|No active game)$/.test(t) && el.getClientRects().length;
    });
    return {
      bodyBg, htmlBg, y0bg, y0tag: y0 && (y0.id || y0.className || y0.tagName),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth, scrollX,
      wordTop, wordColor,
      sat: getComputedStyle(document.documentElement).getPropertyValue('--tt-sat').trim(),
      bellTop: bell && !bell.hidden ? bell.getBoundingClientRect().top : null,
      menuTop: menuBtn ? menuBtn.getBoundingClientRect().top : null,
      navBg: nav ? getComputedStyle(nav).backgroundColor : '',
      navH: navBox ? Math.round(navBox.height) : 0,
      headerH: headerBox ? Math.round(headerBox.height) : 0,
      headerPad: header ? getComputedStyle(header).paddingTop : '',
      syncedVis: syncedVis || '',
      editorial: document.body.classList.contains('v106-editorial-tab'),
      play: document.body.classList.contains('v102-play'),
      title: titleEl ? titleEl.textContent.trim() : '',
      titleFont: titleEl ? getComputedStyle(titleEl).fontFamily : '',
      titleColor: titleEl ? getComputedStyle(titleEl).color : '',
      view: window.ScoreTracker.getState().currentView,
      game: window.ScoreTracker.getState().currentGame && window.ScoreTracker.getState().currentGame.type
    };
  });
}

async function contrastOnTab(P, sels) {
  return P.evaluate((sels) => {
    const pick = (sel) => {
      const el = document.querySelector(sel);
      if (!el || !el.getClientRects().length) return null;
      const cs = getComputedStyle(el);
      let bg = cs.backgroundColor;
      if (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') {
        let n = el.parentElement;
        while (n) {
          const b = getComputedStyle(n).backgroundColor;
          if (b && b !== 'rgba(0, 0, 0, 0)' && b !== 'transparent') { bg = b; break; }
          n = n.parentElement;
        }
        if (!bg || bg === 'rgba(0, 0, 0, 0)') bg = getComputedStyle(document.body).backgroundColor;
      }
      return { sel, color: cs.color, bg };
    };
    return sels.map(pick).filter(Boolean);
  }, sels);
}

async function runViewport(engine, vp, shotPrefix) {
  const tag = engine + ' ' + vp.n;
  const { browser, ctx, P, errs, cdp } = await openEngine(engine, vp);
  try {
    await seed(P, { history: true });
    await applySafeArea(P, vp, cdp);
    await L.sleep(250);

    const tabs = [
      { id: 'new', nav: '#nav-new', name: 'Play', title: /What are we playing\?|Play/ },
      { id: 'active', nav: '#nav-active', name: 'Tracker', title: /Tracker|No active game/ },
      { id: 'social', nav: '#nav-social', name: 'Friends', title: /Friends/ },
      { id: 'history', nav: '#nav-history', name: 'History', title: /History/ }
    ];

    let baseline = null;
    for (const tab of tabs) {
      await P.evaluate((id) => window.showView(id), tab.id);
      await L.sleep(450);
      await applySafeArea(P, vp, cdp);
      const overflow = await P.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sx: scrollX }));
      check(tag + ' ' + tab.name + ' zero horizontal overflow', overflow.sw === overflow.iw && overflow.sx === 0, overflow);

      const probe = await tabProbe(P);
      if (tab.id === 'active') {
        check(tag + ' Tracker empty stays on shared tab (not scoring)', probe.view === 'active' && !probe.game, probe);
      }
      check(tag + ' ' + tab.name + ' editorial tab class is on', probe.editorial, probe);
      check(tag + ' ' + tab.name + ' warm cream canvas', isCream(probe.bodyBg) || isCream(probe.htmlBg), { body: probe.bodyBg, html: probe.htmlBg });
      check(tag + ' ' + tab.name + ' cream bleeds to y=0', isCream(probe.y0bg) || isCream(probe.bodyBg) || isCream(probe.htmlBg), { y0: probe.y0bg, tag: probe.y0tag });
      check(tag + ' ' + tab.name + ' canvas is not dark slate', !isDarkSlate(probe.bodyBg), probe.bodyBg);
      if (vp.top >= 62) {
        check(tag + ' ' + tab.name + ' TallyIt clears PWA safe area', probe.wordTop >= 62, { wordTop: probe.wordTop, sat: probe.sat });
        if (cdp && tab.id !== 'new') {
          await P.evaluate(() => document.documentElement.style.setProperty('--tt-sat', '0px'));
          await L.sleep(80);
          const envClear = await P.evaluate(() => {
            const word = document.querySelector('.app-header h1');
            const menu = document.querySelector('.app-header #btn-header-menu');
            const probeEl = document.createElement('div');
            probeEl.style.paddingTop = 'env(safe-area-inset-top, 0px)';
            document.body.appendChild(probeEl);
            const envTop = getComputedStyle(probeEl).paddingTop;
            probeEl.remove();
            return {
              envTop,
              sat: getComputedStyle(document.documentElement).getPropertyValue('--tt-sat').trim(),
              wordTop: word ? word.getBoundingClientRect().top : -1,
              menuTop: menu ? menu.getBoundingClientRect().top : -1
            };
          });
          check(tag + ' ' + tab.name + ' env(safe-area-inset-top) is 62px under CDP', envClear.envTop === '62px', envClear);
          check(tag + ' ' + tab.name + ' wordmark clears 62px from env() even if --tt-sat is 0', envClear.wordTop >= 62, envClear);
          check(tag + ' ' + tab.name + ' overflow menu clears 62px from env() even if --tt-sat is 0', envClear.menuTop >= 62, envClear);
          await applySafeArea(P, vp, cdp);
        }
        if (probe.bellTop != null) check(tag + ' ' + tab.name + ' bell clears PWA safe area', probe.bellTop >= 62, probe.bellTop);
        check(tag + ' ' + tab.name + ' menu clears PWA safe area', probe.menuTop >= 62, probe.menuTop);
      }
      check(tag + ' ' + tab.name + ' header ink is editorial', contrast(probe.wordColor, probe.bodyBg) >= 4.5, { color: probe.wordColor, bg: probe.bodyBg });
      check(tag + ' ' + tab.name + ' cream editorial bottom nav', isCream(probe.navBg), probe.navBg);
      check(tag + ' ' + tab.name + ' no Synced status in normal state', !/Synced/i.test(probe.syncedVis), probe.syncedVis);
      if (tab.id !== 'new') {
        check(tag + ' ' + tab.name + ' editorial serif page title', /Fraunces/i.test(probe.titleFont) && tab.title.test(probe.title), { title: probe.title, font: probe.titleFont });
      }
      if (!baseline) baseline = { navH: probe.navH, headerH: probe.headerH, headerPad: probe.headerPad, navBg: probe.navBg };
      else {
        check(tag + ' ' + tab.name + ' zero layout shift vs Play nav/header', probe.navH === baseline.navH && Math.abs(probe.headerH - baseline.headerH) <= 2, { baseline, probe: { navH: probe.navH, headerH: probe.headerH } });
        check(tag + ' ' + tab.name + ' bottom nav matches Play cream', isCream(probe.navBg) && isCream(baseline.navBg), { nav: probe.navBg, play: baseline.navBg });
      }

      const samples = await contrastOnTab(P, [
        '.app-header h1',
        '.bottom-nav button:not(.active)',
        tab.id === 'social' ? '.soc-top-title, .v106-tab-title' : null,
        tab.id === 'history' ? '#view-history h2, .v106-tab-title' : null,
        tab.id === 'active' ? '#gen-title, .v106-tab-title' : null
      ].filter(Boolean));
      samples.forEach((s) => {
        const ratio = contrast(s.color, s.bg);
        check(tag + ' ' + tab.name + ' contrast ≥ 4.5:1 for ' + s.sel, ratio >= 4.5, { ratio: Math.round(ratio * 100) / 100, ...s });
      });

      if (shotPrefix && (tab.id === 'social' || tab.id === 'history' || tab.id === 'active')) {
        await P.screenshot({ path: path.join(OUT, shotPrefix + '_' + tab.name.toLowerCase() + '.png'), fullPage: false });
      }
    }

    // Friends surfaces
    await P.evaluate(() => window.showView('social'));
    await L.sleep(500);
    const friends = await P.evaluate(() => {
      const card = document.querySelector('#view-social .card, #view-social .soc-profile-card');
      const input = document.getElementById('soc-add-friend-input');
      const add = document.getElementById('btn-send-friend-req');
      const skel = document.querySelector('.soc-skel-bar, .soc-skel-av');
      const row = document.querySelector('#soc-friends-list .soc-row, #soc-friends-list .soc-friend-row');
      return {
        cardBg: card ? getComputedStyle(card).backgroundColor : '',
        cardBorder: card ? getComputedStyle(card).borderTopColor : '',
        inputBg: input ? getComputedStyle(input).backgroundColor : '',
        inputColor: input ? getComputedStyle(input).color : '',
        addBg: add ? getComputedStyle(add).backgroundColor : '',
        addColor: add ? getComputedStyle(add).color : '',
        skelBg: skel ? getComputedStyle(skel).backgroundColor : '',
        rowH: row ? row.getBoundingClientRect().height : 0
      };
    });
    check(tag + ' Friends cards are cream editorial surfaces', isCard(friends.cardBg) && !isDarkSlate(friends.cardBg), friends);
    check(tag + ' Friends add-friend input is editorial', !isDarkSlate(friends.inputBg) && contrast(friends.inputColor, friends.inputBg || 'rgb(246,242,234)') >= 4.5, friends);
    check(tag + ' Friends primary Add uses ink CTA', contrast(friends.addColor, friends.addBg) >= 4.5 && !isDarkSlate(friends.addColor), friends);

    const skelLook = await P.evaluate(() => {
      const bars = [...document.querySelectorAll('.soc-skel-bar, .soc-skel-av, .v30-fd-sk i, .tt-act-skel-bar')];
      return bars.slice(0, 4).map((el) => getComputedStyle(el).backgroundColor + ' ' + getComputedStyle(el).backgroundImage);
    });
    check(tag + ' loading skeletons are warm cream, not dark slate', skelLook.every((s) => !/rgb\(\s*1[0-9]|rgb\(\s*2[0-9]|#1[0-9a-f]{5}/i.test(s) || /246,\s*242,\s*234|251,\s*248,\s*243|229,\s*222,\s*201/.test(s)), skelLook);

    // History list, filters, stats
    await P.evaluate(() => window.showView('history'));
    await L.sleep(500);
    const hist = await P.evaluate(() => {
      const card = document.querySelector('#history-list .v27-hl-card');
      const search = document.querySelector('.v27-hl-q, .v27-hl-search');
      const filter = document.querySelector('.v27-hl-fbtn');
      const title = document.querySelector('#view-history h2, .v106-tab-title');
      return {
        n: document.querySelectorAll('#history-list .v27-hl-card').length,
        cardBg: card ? getComputedStyle(card).backgroundColor : '',
        cardColor: card ? getComputedStyle(card).color : '',
        searchBg: search ? getComputedStyle(search).backgroundColor : '',
        inputBg: document.querySelector('.v27-hl-q') ? getComputedStyle(document.querySelector('.v27-hl-q')).backgroundColor : '',
        filterBg: filter ? getComputedStyle(filter).backgroundColor : '',
        title: title ? title.textContent.trim() : ''
      };
    });
    check(tag + ' History list renders logged games', hist.n >= 1, hist);
    check(tag + ' History cards are cream editorial, not dark slate', hist.n >= 1 && isCard(hist.cardBg) && !isDarkSlate(hist.cardBg), hist);
    check(tag + ' History card text contrast ≥ 4.5:1', hist.n >= 1 && contrast(hist.cardColor, hist.cardBg) >= 4.5, hist);
    check(tag + ' History search input background is transparent', /rgba\(0, 0, 0, 0\)|transparent/.test(hist.inputBg), hist);

    const statsBtn = await P.$('#ps-hist-seg [data-ps-mode="stats"]');
    if (statsBtn) {
      await statsBtn.click();
      await L.sleep(300);
      const stats = await P.evaluate(() => {
        const pick = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const cs = getComputedStyle(el);
          return { sel, bg: cs.backgroundColor, color: cs.color, text: (el.textContent || '').trim().slice(0, 40) };
        };
        const heads = [...document.querySelectorAll('#ps-stats-panel .ps-h, #ps-stats-panel h2, #ps-stats-panel h3')].map((el) => {
          const cs = getComputedStyle(el);
          return { text: (el.textContent || '').trim(), color: cs.color, bg: getComputedStyle(document.body).backgroundColor };
        });
        return {
          streak: pick('.ps-streak'),
          cards: [...document.querySelectorAll('#ps-stats-panel .ps-card')].map((el) => getComputedStyle(el).backgroundColor),
          heads
        };
      });
      check(tag + ' History stats use cream editorial surfaces', stats.streak && !isDarkSlate(stats.streak.bg), stats);
      check(tag + ' History Stats Personal Bests and Head-to-Head panels are cream, not dark slate', stats.cards.length >= 1 && stats.cards.every((bg) => isCard(bg) && !isDarkSlate(bg)), stats.cards);
      const bestHead = stats.heads.find((h) => /Personal Bests/i.test(h.text));
      const h2hHead = stats.heads.find((h) => /Head-to-Head/i.test(h.text));
      check(tag + ' History Stats Personal Bests heading contrast ≥ 4.5:1', !!(bestHead && contrast(bestHead.color, bestHead.bg) >= 4.5), bestHead);
      check(tag + ' History Stats Head-to-Head heading contrast ≥ 4.5:1', !!(h2hHead && contrast(h2hHead.color, h2hHead.bg) >= 4.5), h2hHead);
    }

    const rivalsBtn = await P.$('#ps-hist-seg [data-ps-mode="rivals"]');
    if (rivalsBtn) {
      await rivalsBtn.click();
      await L.sleep(300);
      const rivals = await P.evaluate(() => {
        return [...document.querySelectorAll('.ps-rival')].map((el) => {
          const name = el.querySelector('.ps-rival-name');
          const cs = getComputedStyle(el);
          return {
            bg: cs.backgroundColor,
            nameColor: name ? getComputedStyle(name).color : cs.color,
            text: name ? name.textContent.trim() : ''
          };
        });
      });
      check(tag + ' History Rivals cards render', rivals.length >= 1, rivals);
      check(tag + ' History Rivals .ps-rival cards are cream, not dark slate', rivals.length >= 1 && rivals.every((r) => isCard(r.bg) && !isDarkSlate(r.bg)), rivals);
      rivals.forEach((r) => {
        check(tag + ' History Rivals card contrast ≥ 4.5:1', contrast(r.nameColor, r.bg) >= 4.5, r);
      });
    }

    await P.click('#ps-hist-seg [data-ps-mode="matches"]').catch(() => {});
    await L.sleep(250);

    const firstCard = await P.$('#history-list .v27-hl-card');
    if (firstCard) {
      await firstCard.click();
      await L.sleep(400);
      const detail = await P.evaluate(() => {
        const sheet = document.getElementById('v26-hist-sheet');
        const share = document.querySelector('#v26-hist-sheet .v58-share-btn');
        const del = document.querySelector('#v26-hist-sheet .v26-hist-del, #v26-hist-sheet [data-act="delete"]');
        return {
          open: !!(sheet && !sheet.hidden),
          bg: sheet ? getComputedStyle(sheet).backgroundColor : '',
          share: !!share,
          del: !!del
        };
      });
      check(tag + ' History detail sheet is cream editorial', detail.open && (isCream(detail.bg) || isCard(detail.bg)) && !isDarkSlate(detail.bg), detail);

      if (detail.del) {
        await P.click('#v26-hist-sheet .v26-hist-del, #v26-hist-sheet [data-act="delete"]');
        await L.sleep(250);
        const confirm = await P.evaluate(() => {
          const box = document.querySelector('.v26-hist-del-confirm, #v26-hist-sheet .v26-hist-del-msg');
          const danger = document.querySelector('.v26-hist-del-confirm button, #v26-hist-sheet [data-act="delete-confirm"], .v26-hist-del.is-confirming');
          const visibleDialogs = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].filter((el) => {
            if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
            const cs = getComputedStyle(el);
            return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0;
          }).map((el) => el.id || el.className);
          return {
            shown: !!(box && box.getClientRects().length),
            nested: visibleDialogs.filter((id) => id !== 'v26-hist-sheet').length,
            visibleDialogs,
            color: danger ? getComputedStyle(danger).color : (box ? getComputedStyle(box).color : ''),
            bg: danger ? getComputedStyle(danger).backgroundColor : (box ? getComputedStyle(box).backgroundColor : '')
          };
        });
        check(tag + ' History delete confirm stays inline (Rule 22)', confirm.shown && confirm.nested === 0, confirm);
        if (confirm.color && confirm.bg) {
          const bg = confirm.bg === 'rgba(0, 0, 0, 0)' ? 'rgb(246,242,234)' : confirm.bg;
          check(tag + ' History delete confirm contrast ≥ 4.5:1', contrast(confirm.color, bg) >= 4.5, confirm);
        }
        await P.evaluate(() => {
          const cancel = document.querySelector('.v26-hist-del-confirm [data-act="cancel"], .v26-hist-del-actions button');
          if (cancel) cancel.click();
        });
        await L.sleep(150);
      }

      if (detail.share) {
        await P.click('#v26-hist-sheet .v58-share-btn');
        await L.sleep(400);
        const recap = await P.evaluate(() => {
          const sheet = document.getElementById('v58-recap-sheet');
          const openDialogs = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].filter((el) => {
            if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
            const cs = getComputedStyle(el);
            return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0;
          }).map((el) => el.id || el.className);
          const recapInsideDetail = !!(sheet && document.getElementById('v26-hist-sheet') && document.getElementById('v26-hist-sheet').contains(sheet));
          return {
            open: !!(sheet && !sheet.hidden),
            bg: sheet ? getComputedStyle(sheet).backgroundColor : '',
            dialogs: openDialogs,
            recapInsideDetail
          };
        });
        check(tag + ' History share recap sheet is editorial and non-nested', recap.open && !recap.recapInsideDetail && recap.dialogs.filter((id) => id !== 'v26-hist-sheet' && id !== 'v58-recap-sheet').length === 0 && !isDarkSlate(recap.bg), recap);
        await P.evaluate(() => {
          const done = document.querySelector('#v58-recap-sheet [data-v58="done"], #v58-recap-sheet .v58-recap-x');
          if (done) done.click();
        });
        await L.sleep(200);
      }

      await P.evaluate(() => {
        const c = document.querySelector('#v26-hist-sheet [data-act="close"]');
        if (c) c.click();
      });
      await L.sleep(200);
    }

    const detailThemes = [
      { game: 'flip7', theme: 'theme-flip7' },
      { game: 'catan', theme: 'theme-catan' },
      { game: 'aeonsend', theme: 'theme-aeonsend' },
      { game: 'yahtzee', theme: 'theme-yahtzee' }
    ];
    for (const item of detailThemes) {
      await P.evaluate(() => window.showView('history'));
      await L.sleep(250);
      await P.evaluate((game) => {
        const card = document.querySelector('#history-list .v27-hl-card[data-game="' + game + '"]');
        if (card) card.click();
      }, item.game);
      await L.sleep(450);
      if (item.game === 'catan') {
        await P.waitForSelector('#v26-hist-sheet .gf-hist-h h3, #v26-hist-sheet .gf-hist-h', { timeout: 4000 }).catch(() => {});
      }
      const themed = await P.evaluate(() => {
        const sheet = document.getElementById('v26-hist-sheet');
        const back = document.querySelector('#v26-hist-sheet .v26-hist-bar .v26-hist-iconbtn');
        const heads = [...document.querySelectorAll('#v26-hist-sheet .v26-hist-sec-h h3, #v26-hist-sheet .gf-hist-h, #v26-hist-sheet .gf-hist-h h3')].map((el) => {
          const cs = getComputedStyle(el);
          let bg = cs.backgroundColor;
          if (!bg || bg === 'rgba(0, 0, 0, 0)') bg = getComputedStyle(sheet).backgroundColor;
          return { text: (el.textContent || '').trim(), color: cs.color, bg, cls: el.className || el.tagName };
        });
        const gf = document.querySelector('#v26-hist-sheet .gf-hist-h h3, #v26-hist-sheet .gf-hist-h');
        const gfHead = gf ? {
          text: (gf.textContent || '').trim(),
          color: getComputedStyle(gf).color,
          bg: getComputedStyle(sheet).backgroundColor
        } : null;
        const backCs = back ? getComputedStyle(back) : null;
        const sheetBg = sheet ? getComputedStyle(sheet).backgroundColor : '';
        return {
          open: !!(sheet && !sheet.hidden),
          theme: [...document.body.classList].find((c) => c.startsWith('theme-')) || '',
          editorial: document.body.classList.contains('v106-editorial-tab'),
          sheetBg,
          backColor: backCs ? backCs.color : '',
          backBg: backCs ? (backCs.backgroundColor === 'rgba(0, 0, 0, 0)' ? sheetBg : backCs.backgroundColor) : '',
          heads,
          gfHead
        };
      });
      check(tag + ' History Match Detail opens for ' + item.game, themed.open && themed.editorial, themed);
      check(tag + ' History Match Detail ' + item.game + ' keeps cream canvas under ' + item.theme, isCream(themed.sheetBg) || isCard(themed.sheetBg), themed);
      check(tag + ' History Match Detail ' + item.game + ' back chevron contrast ≥ 4.5:1', contrast(themed.backColor, themed.backBg || themed.sheetBg) >= 4.5, themed);
      const standings = themed.heads.find((h) => /Final standings|Result|Standings|Final scores/i.test(h.text));
      const players = themed.heads.find((h) => /Players|Player names|Final standings/i.test(h.text));
      check(tag + ' History Match Detail ' + item.game + ' section heading contrast ≥ 4.5:1', !!(standings && contrast(standings.color, standings.bg) >= 4.5), standings || themed.heads);
      if (players) check(tag + ' History Match Detail ' + item.game + ' Players/standings heading contrast ≥ 4.5:1', contrast(players.color, players.bg) >= 4.5, players);
      themed.heads.forEach((h) => {
        check(tag + ' History Match Detail ' + item.game + ' heading "' + h.text + '" contrast ≥ 4.5:1', contrast(h.color, h.bg) >= 4.5, h);
      });
      if (item.game === 'catan') {
        check(tag + ' History Match Detail Catan body has theme-catan', themed.theme === 'theme-catan', themed);
        check(tag + ' History Match Detail Catan .gf-hist-h / Players contrast ≥ 4.5:1', !!(themed.gfHead && /Players/i.test(themed.gfHead.text) && contrast(themed.gfHead.color, themed.gfHead.bg) >= 4.5), themed.gfHead);
      }
      await P.evaluate(() => {
        const c = document.querySelector('#v26-hist-sheet [data-act="close"]');
        if (c) c.click();
      });
      await L.sleep(200);
    }

    // Account menu + notifications
    await P.evaluate(() => window.showView('social'));
    await L.sleep(300);
    const menuSync = await P.evaluate(() => {
      window.toggleHeaderMenu && toggleHeaderMenu();
      const menu = document.getElementById('v20-header-menu');
      const sync = document.getElementById('v20-hmenu-sync');
      const dot = document.getElementById('v20-hmenu-dot');
      const header = document.getElementById('sync-status');
      const out = {
        open: !!(menu && !menu.hidden),
        bg: menu ? getComputedStyle(menu).backgroundColor : '',
        color: menu ? getComputedStyle(menu).color : '',
        menuText: sync ? sync.textContent.trim() : '',
        dotHidden: !dot || dot.hidden || getComputedStyle(dot).display === 'none',
        headerHidden: !header || getComputedStyle(header).display === 'none' || !(header.textContent || '').trim()
      };
      window.closeHeaderMenu && closeHeaderMenu();
      return out;
    });
    check(tag + ' account menu uses cream editorial surface', menuSync.open && isCream(menuSync.bg) && !isDarkSlate(menuSync.bg), menuSync);
    check(tag + ' Rule 21 hides Synced label and green dot in account menu', !/Synced/i.test(menuSync.menuText) && menuSync.dotHidden && menuSync.headerHidden, menuSync);

    const bell = await P.$('#btn-activity');
    if (bell) {
      const bellHidden = await P.evaluate(() => {
        const b = document.getElementById('btn-activity');
        return !b || b.hidden || getComputedStyle(b).display === 'none';
      });
      if (!bellHidden) {
        await bell.click();
        await L.sleep(300);
        const inbox = await P.evaluate(() => {
          const sheet = document.getElementById('tt-act-sheet');
          const panel = document.querySelector('#tt-act-sheet .tt-act-panel');
          return {
            open: !!(sheet && !sheet.hidden),
            bg: panel ? getComputedStyle(panel).backgroundColor : (sheet ? getComputedStyle(sheet).backgroundColor : '')
          };
        });
        if (inbox.open) check(tag + ' notifications sheet uses cream editorial surface', isCream(inbox.bg) || isCard(inbox.bg), inbox);
        await P.evaluate(() => {
          const x = document.querySelector('#tt-act-sheet .tt-act-close');
          if (x) x.click();
        });
        await L.sleep(150);
      }
    }

    // Join Live Table from Play (shared tab)
    await P.evaluate(() => window.showView('new'));
    await L.sleep(350);
    const joinBtn = await P.$('#v102-join-live');
    if (joinBtn) {
      await joinBtn.click();
      await L.sleep(250);
      const join = await P.evaluate(() => {
        const sheet = document.getElementById('v102-join-sheet');
        const panel = document.querySelector('#v102-join-sheet .v102-join-panel');
        return {
          open: !!(sheet && !sheet.hidden),
          bg: panel ? getComputedStyle(panel).backgroundColor : '',
          editorial: document.body.classList.contains('v106-editorial-tab')
        };
      });
      check(tag + ' Join Live Table sheet from shared tabs is cream editorial', join.open && join.editorial && (isCream(join.bg) || isCard(join.bg)), join);
      await P.evaluate(() => window.TallyItV102Play && TallyItV102Play.closeJoin && TallyItV102Play.closeJoin());
    }

    // Seamless tab cycle
    const cycle = [];
    for (const id of ['new', 'active', 'social', 'history', 'new']) {
      await P.evaluate((v) => window.showView(v), id);
      await L.sleep(280);
      cycle.push(await P.evaluate(() => {
        const nav = document.querySelector('.bottom-nav');
        return {
          bg: getComputedStyle(document.body).backgroundColor,
          nav: nav ? getComputedStyle(nav).backgroundColor : '',
          editorial: document.body.classList.contains('v106-editorial-tab'),
          h: nav ? Math.round(nav.getBoundingClientRect().height) : 0
        };
      }));
    }
    check(tag + ' Play ↔ Tracker ↔ Friends ↔ History stay cream with no nav flash', cycle.every((c) => c.editorial && isCream(c.bg) && isCream(c.nav) && c.h === cycle[0].h), cycle);

    // Game Setup / Scoring must keep their own themes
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
        editorial: document.body.classList.contains('v106-editorial-tab'),
        play: document.body.classList.contains('v102-play'),
        cardBg: card ? getComputedStyle(card).backgroundColor : '',
        bodyBg: getComputedStyle(document.body).backgroundColor,
        step: window.ScoreTracker.getSetup().step
      };
    });
    check(tag + ' Catan Setup is not restyled as editorial tabs', /setup-theme-catan/.test(catanSetup.theme) && !catanSetup.editorial && !catanSetup.play && catanSetup.step === 'setup', catanSetup);

    await P.evaluate(() => { window.showView('new'); window.selectGame('flip7'); });
    await L.sleep(200);
    await P.evaluate(() => {
      const name = document.getElementById('new-player-name');
      if (name) { name.value = 'Rand'; window.addPlayer && addPlayer(); name.value = 'Audrey'; window.addPlayer && addPlayer(); }
      window.startGame && startGame();
    });
    await L.sleep(600);
    const flip7 = await P.evaluate(() => ({
      theme: document.body.classList.contains('theme-flip7'),
      editorial: document.body.classList.contains('v106-editorial-tab'),
      play: document.body.classList.contains('v102-play'),
      bg: getComputedStyle(document.body).backgroundColor
    }));
    check(tag + ' Flip 7 Scoring is not cream editorial canvas', flip7.theme && !flip7.editorial && !flip7.play && !isCream(flip7.bg), flip7);

    await P.evaluate(() => window.showView('new'));
    await L.sleep(300);
    await P.evaluate(() => { window.selectGame('wingspan'); });
    await L.sleep(200);
    await P.evaluate(() => {
      const name = document.getElementById('new-player-name');
      if (name) { name.value = 'Rand'; window.addPlayer && addPlayer(); name.value = 'Audrey'; window.addPlayer && addPlayer(); }
      window.startGame && startGame();
    });
    await L.sleep(700);
    const wingspan = await P.evaluate(() => ({
      theme: document.body.classList.contains('theme-wingspan'),
      editorial: document.body.classList.contains('v106-editorial-tab'),
      play: document.body.classList.contains('v102-play'),
      bg: getComputedStyle(document.body).backgroundColor
    }));
    check(tag + ' Wingspan Scoring keeps its own theme and is not an editorial tab', wingspan.theme && !wingspan.editorial && !wingspan.play, wingspan);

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
        const shot = engine === 'chromium' && (vp.n === 'phone-pwa' || vp.n === 'desktop')
          ? ('v106_' + vp.n)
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

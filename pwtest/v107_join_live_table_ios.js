// v107 Join a Live Table: upper-viewport modal so the iOS keyboard cannot cover it.
// Chromium + WebKit × 4 viewports (iPhone Safari, iPhone PWA --tt-sat 62px, iPad, Desktop).
// ROOT=<repo> PORT=<port> [OUT=<shots>] node v107_join_live_table_ios.js
'use strict';
const path = require('path');
const fs = require('fs');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const { webkit } = require('playwright-core');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 55107);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: 'phone-safari', file: 'v107_phone_safari', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 0 },
  { n: 'phone-pwa', file: 'v107_phone_pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipad', file: 'v107_ipad', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desktop', file: 'v107_desktop', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const UID = 'user-dev-1';
const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 900) : ''));
  console.log((c ? 'PASS' : 'FAIL') + ' ' + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 500) : ''));
  if (!c) failed++;
};

async function seed(P) {
  await P.evaluate((uid) => {
    localStorage.setItem('gst_cache', JSON.stringify({ userId: uid, players: ['Rand', 'Audrey'], history: [], pendingSync: false }));
    localStorage.removeItem('tallyit_active_sessions_v1');
    localStorage.removeItem('tallyit_focused_session_id_v1');
  }, UID);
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

async function installContrastHelpers(P) {
  await P.evaluate(() => {
    window.__joinContrast = function (fg, bg) {
      const parse = (s) => {
        const m = String(s || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
      };
      const lum = (rgb) => {
        const a = rgb.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
        return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
      };
      const A = parse(fg), B = parse(bg);
      if (!A || !B) return 0;
      const L1 = lum(A), L2 = lum(B);
      return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    };
  });
}

async function joinProbeWithContrast(P) {
  await installContrastHelpers(P);
  return P.evaluate(() => {
    const contrast = window.__joinContrast;
    const sheet = document.getElementById('v102-join-sheet');
    const panel = document.querySelector('#v102-join-sheet .v102-join-panel');
    const title = document.getElementById('v102-join-title');
    const hint = panel && [...panel.querySelectorAll('p')].find((p) => p.id !== 'v102-join-error');
    const input = document.getElementById('v102-join-code');
    const err = document.getElementById('v102-join-error');
    const go = document.getElementById('v102-join-go');
    const cancel = document.getElementById('v102-join-cancel');
    const close = document.getElementById('v102-join-close');
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
    };
    const vis = (el) => !!(el && el.checkVisibility && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && el.getBoundingClientRect().height > 1);
    const cs = sheet ? getComputedStyle(sheet) : null;
    const panelBg = panel ? getComputedStyle(panel).backgroundColor : '';
    const inputBg = input ? getComputedStyle(input).backgroundColor : '';
    const ph = input ? getComputedStyle(input, '::placeholder').color : '';
    return {
      open: !!(sheet && !sheet.hidden && cs && cs.display !== 'none'),
      play: document.body.classList.contains('v102-play') || document.body.classList.contains('v20-tab-play'),
      align: cs ? cs.alignItems : '',
      z: cs ? Number(cs.zIndex) || 0 : 0,
      sheet: rect(sheet),
      panel: rect(panel),
      title: rect(title),
      input: rect(input),
      go: rect(go),
      cancel: rect(cancel),
      close: rect(close),
      titleVis: vis(title),
      inputVis: vis(input),
      goVis: vis(go),
      cancelVis: vis(cancel),
      closeVis: vis(close),
      titleText: title ? title.textContent.trim() : '',
      errText: err ? err.textContent.trim() : '',
      focused: document.activeElement && document.activeElement.id,
      panelBg,
      titleRatio: title ? contrast(getComputedStyle(title).color, panelBg) : 0,
      hintRatio: hint ? contrast(getComputedStyle(hint).color, panelBg) : 0,
      inputRatio: input ? contrast(getComputedStyle(input).color, inputBg) : 0,
      placeholderRatio: input ? contrast(ph, inputBg) : 0,
      goRatio: go ? contrast(getComputedStyle(go).color, getComputedStyle(go).backgroundColor) : 0,
      cancelRatio: cancel ? contrast(getComputedStyle(cancel).color, getComputedStyle(cancel).backgroundColor) : 0,
      closeRatio: close ? contrast(getComputedStyle(close).color, panelBg) : 0,
      errRatio: err && err.textContent.trim() ? contrast(getComputedStyle(err).color, panelBg) : 0,
      innerH: innerHeight,
      innerW: innerWidth,
      vvH: window.visualViewport ? visualViewport.height : innerHeight,
      vvTop: window.visualViewport ? visualViewport.offsetTop : 0
    };
  });
}

function fullyAbove(box, limit) {
  return !!(box && box.height > 1 && box.bottom <= limit + 0.5 && box.top >= -0.5);
}

async function openJoin(P) {
  await P.waitForSelector('#v102-join-live', { timeout: 8000 });
  await P.click('#v102-join-live');
  await L.sleep(280);
}

async function sheetClosed(P) {
  return P.evaluate(() => {
    const sheet = document.getElementById('v102-join-sheet');
    return !sheet || sheet.hidden || getComputedStyle(sheet).display === 'none';
  });
}

async function runViewport(engine, vp, shot) {
  const tag = engine + ' ' + vp.n;
  const { browser, ctx, P, errs, cdp } = await openEngine(engine, vp);
  try {
    await seed(P);
    await applySafeArea(P, vp, cdp);
    await L.sleep(200);

    if (vp.w <= 430) {
      await P.evaluate(() => {
        const listeners = { resize: [], scroll: [] };
        const fake = {
          width: innerWidth,
          height: innerHeight,
          offsetTop: 0,
          offsetLeft: 0,
          pageTop: 0,
          pageLeft: 0,
          scale: 1,
          addEventListener(type, fn) { (listeners[type] || (listeners[type] = [])).push(fn); },
          removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((x) => x !== fn); },
          dispatch(type) { (listeners[type] || []).forEach((fn) => fn({ type })); }
        };
        window.__joinFakeVv = fake;
        Object.defineProperty(window, 'visualViewport', { configurable: true, get() { return fake; } });
      });
    }

    await openJoin(P);
    const ui = await joinProbeWithContrast(P);
    check(tag + ' Join sheet opens on Play', ui.open && ui.play && ui.titleText === 'Join a Live Table', ui);
    check(tag + ' heading, input, Join, Cancel, and close are visible', ui.titleVis && ui.inputVis && ui.goVis && ui.cancelVis && ui.closeVis, ui);

    const limit = vp.w <= 430 ? 500 : Math.round(vp.h * 0.55);
    const boxes = [ui.panel, ui.title, ui.input, ui.go, ui.cancel, ui.close];
    check(tag + ' entire Join card sits in the upper viewport', boxes.every((b) => fullyAbove(b, limit)), { limit, panel: ui.panel, title: ui.title, input: ui.input, go: ui.go, close: ui.close, align: ui.align });
    if (vp.w <= 430) {
      check(tag + ' iPhone Join card stays above y=500 so a 370px keyboard cannot cover it', ui.panel && ui.panel.bottom <= 500, ui.panel);
    }
    check(tag + ' Join card is not pinned to the bottom edge', ui.panel && ui.panel.bottom < vp.h - 80, ui.panel);

    check(tag + ' heading contrast ≥ 4.5:1', ui.titleRatio >= 4.5, ui.titleRatio);
    check(tag + ' hint contrast ≥ 4.5:1', ui.hintRatio >= 4.5, ui.hintRatio);
    check(tag + ' input text contrast ≥ 4.5:1', ui.inputRatio >= 4.5, ui.inputRatio);
    check(tag + ' placeholder contrast ≥ 4.5:1', ui.placeholderRatio >= 4.5, { ratio: ui.placeholderRatio });
    check(tag + ' Join button contrast ≥ 4.5:1', ui.goRatio >= 4.5, ui.goRatio);
    check(tag + ' Cancel contrast ≥ 4.5:1', ui.cancelRatio >= 4.5, ui.cancelRatio);
    check(tag + ' close button contrast ≥ 4.5:1', ui.closeRatio >= 4.5, ui.closeRatio);

    if (shot) await P.screenshot({ path: path.join(OUT, shot), fullPage: false });

    // Simulated iOS keyboard: shrink visualViewport and keep the card above the remaining visible band.
    if (vp.w <= 430) {
      await P.evaluate(() => {
        const fake = window.__joinFakeVv;
        fake.height = innerHeight - 370;
        fake.offsetTop = 24;
        fake.dispatch('resize');
        fake.dispatch('scroll');
      });
      await L.sleep(80);
      const kb = await joinProbeWithContrast(P);
      const visibleTop = 24;
      const visibleBottom = 24 + (874 - 370);
      check(tag + ' Join sheet tracks visualViewport while the keyboard is open', kb.sheet && Math.abs(kb.sheet.top - visibleTop) <= 2 && Math.abs(kb.sheet.height - (874 - 370)) <= 2, { sheet: kb.sheet, visibleTop, visibleBottom });
      check(tag + ' Join card stays fully above a 370px iOS keyboard', kb.panel && kb.panel.top >= visibleTop - 1 && kb.panel.bottom <= visibleBottom && kb.title.bottom <= visibleBottom && kb.input.bottom <= visibleBottom && kb.go.bottom <= visibleBottom && kb.close.bottom <= visibleBottom, { visibleBottom, panel: kb.panel, go: kb.go, sheet: kb.sheet });
      await P.evaluate(() => {
        const fake = window.__joinFakeVv;
        fake.height = innerHeight;
        fake.offsetTop = 0;
        fake.dispatch('resize');
      });
      await L.sleep(50);
    }

    await P.fill('#v102-join-code', 'AB');
    await P.click('#v102-join-go');
    await L.sleep(150);
    const bad = await joinProbeWithContrast(P);
    check(tag + ' short code shows the 6-character error', /6-character/.test(bad.errText), bad.errText);
    check(tag + ' error text contrast ≥ 4.5:1', bad.errRatio >= 4.5, bad.errRatio);
    check(tag + ' invalid submit keeps the sheet open', bad.open, bad);

    await P.click('#v102-join-cancel');
    await L.sleep(150);
    check(tag + ' Cancel closes the Join sheet', await sheetClosed(P));

    await openJoin(P);
    const hasClose = await P.$('#v102-join-close');
    if (hasClose) {
      await P.click('#v102-join-close');
      await L.sleep(150);
    }
    check(tag + ' close button dismisses the Join sheet', !!hasClose && await sheetClosed(P));

    await openJoin(P);
    await P.mouse.click(12, 12);
    await L.sleep(150);
    check(tag + ' backdrop tap dismisses the Join sheet', await sheetClosed(P));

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
          ? ('v107_' + vp.n + '_join.png')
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

// v107 shared keyboard clearance: input sheets lift into visualViewport.
// Chromium + WebKit × iPhone PWA 402x874 @3x --tt-sat 62px, plus Chromium iPad/Desktop smoke.
// ROOT=<repo> PORT=<port> node v107_keyboard_clearance.js
'use strict';
const path = require('path');
const fs = require('fs');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const { webkit } = require('playwright-core');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 55117);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: 'phone-pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34, full: true },
  { n: 'ipad', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20, full: false },
  { n: 'desktop', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0, full: false }
];

const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 900) : ''));
  console.log((c ? 'PASS' : 'FAIL') + ' ' + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 500) : ''));
  if (!c) failed++;
};

async function applySafeArea(P, vp, cdp) {
  if (cdp) await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top || 0, bottom: vp.bottom || 0, left: 0, right: 0 } });
  await P.evaluate(({ top, bottom }) => {
    document.documentElement.style.setProperty('--tt-sat', top + 'px');
    document.documentElement.style.setProperty('--tt-sab', bottom + 'px');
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
  await P.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'domcontentloaded' });
  await applySafeArea(P, vp, null);
  await P.waitForFunction(() => typeof window.__fireAuth === 'function', null, { timeout: 15000 });
  await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
  await L.sleep(1200);
  return { browser: b, ctx, P, errs, cdp: null };
}

async function seed(P) {
  await P.evaluate(() => {
    localStorage.setItem('gst_cache', JSON.stringify({
      userId: 'user-dev-1',
      players: ['Rand', 'Audrey'],
      history: [{ id: 'hs-kb-1', type: 'catan', gameName: 'Catan', endTime: '2026-12-20T20:00:00.000Z', winner: 'Rand', createdBy: 'user-dev-1', players: [{ name: 'Rand', score: 10, isWinner: true }, { name: 'Audrey', score: 8 }] }],
      pendingSync: false
    }));
    localStorage.setItem('tt_install_tip_dismissed', '1');
  });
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

async function installKeyboard(P, inset) {
  await P.evaluate((kb) => {
    const listeners = { resize: [], scroll: [] };
    const fake = {
      width: innerWidth,
      height: innerHeight - kb,
      offsetTop: 0,
      offsetLeft: 0,
      pageTop: 0,
      pageLeft: 0,
      scale: 1,
      addEventListener(type, fn) { (listeners[type] || (listeners[type] = [])).push(fn); },
      removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((x) => x !== fn); },
      dispatch(type) { (listeners[type] || []).forEach((fn) => fn({ type })); }
    };
    window.__kbFakeVv = fake;
    Object.defineProperty(window, 'visualViewport', { configurable: true, get() { return fake; } });
    if (window.TallyItKbClearance) TallyItKbClearance.apply();
    fake.dispatch('resize');
  }, inset);
  await L.sleep(220);
}

async function clearKeyboard(P) {
  await P.evaluate(() => {
    const fake = window.__kbFakeVv;
    if (!fake) return;
    fake.height = innerHeight;
    fake.offsetTop = 0;
    fake.dispatch('resize');
    if (window.TallyItKbClearance) TallyItKbClearance.apply();
  });
  await L.sleep(80);
}

async function measure(P, inputSel, actionSel) {
  return P.evaluate(({ inputSel, actionSel }) => {
    const input = document.querySelector(inputSel);
    const action = actionSel ? document.querySelector(actionSel) : null;
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, height: r.height, visible: r.height > 1 && getComputedStyle(el).visibility !== 'hidden' };
    };
    const vv = window.visualViewport;
    return {
      input: box(input),
      action: box(action),
      focused: document.activeElement && (document.activeElement.id || document.activeElement.tagName),
      vvH: vv ? vv.height : innerHeight,
      kbClass: document.documentElement.classList.contains('tt-vv-kb'),
      lifted: !!document.querySelector('.tt-kb-lift, .tt-kb-lift-bar'),
      vars: {
        h: getComputedStyle(document.documentElement).getPropertyValue('--tt-vv-height').trim(),
        inset: getComputedStyle(document.documentElement).getPropertyValue('--tt-kb-inset').trim()
      }
    };
  }, { inputSel, actionSel });
}

function aboveKeyboard(box, visibleBottom) {
  return !!(box && box.visible && box.bottom <= visibleBottom + 1 && box.top >= -1);
}

async function assertCleared(P, tag, name, inputSel, actionSel, inset) {
  const visibleBottom = (await P.evaluate(() => innerHeight)) - inset;
  const m = await measure(P, inputSel, actionSel);
  check(tag + ' ' + name + ' input stays above the keyboard', aboveKeyboard(m.input, visibleBottom), { visibleBottom, m });
  if (actionSel) check(tag + ' ' + name + ' primary action stays above the keyboard', aboveKeyboard(m.action, visibleBottom), { visibleBottom, m });
}

async function runViewport(engine, vp) {
  const tag = engine + ' ' + vp.n;
  const { browser, ctx, P, errs, cdp } = await openEngine(engine, vp);
  const inset = 370;
  try {
    await seed(P);
    await applySafeArea(P, vp, cdp);

    const wired = await P.evaluate(() => !!(window.TallyItKbClearance && document.getElementById('ios-kb-clearance')));
    check(tag + ' shared keyboard clearance module is wired', wired);

    // Closed keyboard: display-name sheet stays a bottom sheet.
    await P.evaluate(() => window.showView && showView('social'));
    await L.sleep(400);
    await P.evaluate(() => {
      const edit = document.getElementById('btn-edit-display-name');
      if (edit) edit.click();
    });
    await L.sleep(250);
    const closed = await P.evaluate(() => {
      const sheet = document.getElementById('dn-sheet');
      return {
        open: !!(sheet && !sheet.hidden),
        align: sheet ? getComputedStyle(sheet).alignItems : '',
        kb: document.documentElement.classList.contains('tt-vv-kb')
      };
    });
    const closedAlignOk = vp.w <= 430 ? closed.align === 'flex-end' : (closed.align === 'flex-end' || closed.align === 'center');
    check(tag + ' display-name sheet stays bottom-aligned while the keyboard is closed', closed.open && closedAlignOk && !closed.kb, closed);
    await P.evaluate(() => { const c = document.getElementById('dn-cancel'); if (c) c.click(); });
    await L.sleep(150);

    const cases = [];

    // Play: Join a Live Table
    await P.evaluate(() => window.showView && showView('new'));
    await L.sleep(350);
    await P.click('#v102-join-live');
    await L.sleep(250);
    await P.focus('#v102-join-code');
    cases.push({ name: 'Join a Live Table', input: '#v102-join-code', action: '#v102-join-go', close: () => P.evaluate(() => window.TallyItV102Play && TallyItV102Play.closeJoin()) });

    if (vp.full) {
      cases.push(
        { name: 'Request a Game', open: async () => { await P.evaluate(() => window.openRequestGameModal && openRequestGameModal()); await L.sleep(250); await P.focus('#req-game-name'); }, input: '#req-game-name', action: '#btn-submit-game-request', close: () => P.evaluate(() => window.closeRequestGameModal && closeRequestGameModal()) },
        { name: 'Display name', open: async () => { await P.evaluate(() => { showView('social'); const b = document.getElementById('btn-edit-display-name'); if (b) b.click(); }); await L.sleep(250); await P.focus('#soc-display-name'); }, input: '#soc-display-name', action: '#btn-save-display-name', close: () => P.evaluate(() => { const c = document.getElementById('dn-cancel'); if (c) c.click(); }) },
        { name: 'Add friend', open: async () => { await P.evaluate(() => showView('social')); await L.sleep(300); await P.focus('#soc-add-friend-input'); }, input: '#soc-add-friend-input', action: '#btn-send-friend-req', close: async () => {} },
        { name: 'Create Group', open: async () => { await P.evaluate(() => { showView('social'); window.SocialUI && SocialUI.openCreateGroupModal && SocialUI.openCreateGroupModal(); }); await L.sleep(250); await P.focus('#soc-group-name'); }, input: '#soc-group-name', action: '#btn-confirm-create-group', close: () => P.evaluate(() => window.SocialUI && SocialUI.closeCreateGroupModal && SocialUI.closeCreateGroupModal()) },
        { name: 'Setup player name', open: async () => { await P.evaluate(() => { showView('new'); selectGame('catan'); }); await L.sleep(400); await P.focus('#new-player-name'); }, input: '#new-player-name', action: '#btn-add-player', close: async () => { await P.evaluate(() => window.v21BackToGames && v21BackToGames()); } },
        { name: 'Account deletion confirm', open: async () => { await P.evaluate(() => window.TallyItAccountUI && TallyItAccountUI.open()); await L.sleep(300); const has = await P.$('#ad-input'); if (has) await P.focus('#ad-input'); }, input: '#ad-input', action: '#ad-modal button', close: () => P.evaluate(() => window.TallyItAccountUI && TallyItAccountUI.close && TallyItAccountUI.close()) },
        { name: 'History search', open: async () => {
          await P.evaluate(() => showView('history'));
          await L.sleep(400);
          await P.waitForSelector('#v27-hl-q', { timeout: 8000, state: 'visible' });
          await P.focus('#v27-hl-q');
        }, input: '#v27-hl-q', action: null, close: async () => {} }
      );
    }

    // First case is already open.
    await installKeyboard(P, inset);
    await assertCleared(P, tag, cases[0].name, cases[0].input, cases[0].action, inset);
    await cases[0].close();
    await clearKeyboard(P);
    await L.sleep(120);

    for (const c of cases.slice(1)) {
      await c.open();
      const present = await P.$(c.input);
      check(tag + ' ' + c.name + ' input is present', !!present, c.input);
      if (!present) continue;
      await installKeyboard(P, inset);
      await assertCleared(P, tag, c.name, c.input, c.action, inset);
      await c.close();
      await clearKeyboard(P);
      await L.sleep(120);
    }

    if (engine === 'chromium' && vp.n === 'phone-pwa') {
      await P.screenshot({ path: path.join(OUT, 'v107_keyboard_clearance_phone_pwa.png') });
    }

    const realErrs = errs.filter((e) => !/favicon|Download the React DevTools|net::ERR_|Failed to load resource|supabase|fonts.googleapis|fonts.gstatic/i.test(e));
    check(tag + ' no page errors', realErrs.length === 0, realErrs.slice(0, 8));
  } finally {
    await ctx.close();
    await browser.close();
  }
}

async function runLogin(engine) {
  const tag = engine + ' login';
  const vp = VPS[0];
  let browser, ctx, P;
  if (engine === 'chromium') {
    browser = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
    ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: true, hasTouch: true });
  } else {
    browser = await webkit.launch({ headless: true });
    ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: true, hasTouch: true });
  }
  const MOCK = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
  P = await ctx.newPage();
  try {
    await P.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'domcontentloaded' });
    await applySafeArea(P, vp, null);
    await L.sleep(800);
    const email = await P.$('#email');
    check(tag + ' email field is present', !!email);
    if (email) {
      await P.focus('#email');
      await installKeyboard(P, 370);
      await assertCleared(P, tag, 'Sign-in email', '#email', '#btn-email-signin', 370);
    }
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
        if (engine === 'webkit' && vp.n !== 'phone-pwa') continue;
        await runViewport(engine, vp);
      }
      await runLogin(engine);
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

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

async function startScoredGame(P, key) {
  await P.evaluate((game) => {
    window.showView && showView('new');
    window.selectGame && selectGame(game);
  }, key);
  await L.sleep(350);
  await P.evaluate(() => {
    const modal = document.getElementById('ftu-paused-game-modal');
    if (modal && !modal.hidden) {
      const cancel = modal.querySelector('button');
      if (cancel) cancel.click();
    }
    const name = document.getElementById('new-player-name');
    if (name) { name.value = 'Rand'; window.addPlayer && addPlayer(); name.value = 'Audrey'; window.addPlayer && addPlayer(); }
    window.startGame && startGame();
  });
  await L.sleep(700);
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

    if (vp.full) {
      // 1. Request a Game keeps focus and accepts typing when the keyboard opens.
      await P.evaluate(() => window.showView && showView('new'));
      await L.sleep(200);
      await P.evaluate(() => window.openRequestGameModal && openRequestGameModal());
      await L.sleep(250);
      await P.focus('#req-game-name');
      await installKeyboard(P, inset);
      await P.keyboard.type('Azul');
      const reqFocus = await P.evaluate(() => ({
        id: document.activeElement && document.activeElement.id,
        value: (document.getElementById('req-game-name') || {}).value || ''
      }));
      check(tag + ' Request a Game Name keeps focus and accepts typed text', reqFocus.id === 'req-game-name' && /Azul/.test(reqFocus.value), reqFocus);
      await P.evaluate(() => window.closeRequestGameModal && closeRequestGameModal());
      await P.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
      await clearKeyboard(P);

      // 2-4. Scoring inputs and primary actions clear y <= 496.
      const scoring = [
        { game: 'qwirkle', input: '#qw-custom-input', action: '#qw-custom-add', name: 'Qwirkle custom points' },
        { game: 'nertz', input: '#nz-net-input', action: '#nz-confirm', name: 'Nertz score' },
        { game: 'rummikub', input: '#rk-delta-input', action: '#rk-confirm', name: 'Rummikub score' }
      ];
      for (const s of scoring) {
        await startScoredGame(P, s.game);
        const present = await P.$(s.input);
        check(tag + ' ' + s.name + ' input is present', !!present, s.input);
        if (!present) continue;
        await P.focus(s.input);
        await installKeyboard(P, inset);
        const m = await measure(P, s.input, s.action);
        check(tag + ' ' + s.name + ' input clears y <= 496', m.input && m.input.bottom <= 496, m);
        check(tag + ' ' + s.name + ' action clears y <= 496', m.action && m.action.bottom <= 496, m);
        if (s.game === 'nertz' || s.game === 'rummikub') {
          const pills = await P.evaluate((sel) => {
            const input = document.querySelector(sel);
            const ir = input ? input.getBoundingClientRect() : null;
            const nodes = [...document.querySelectorAll('#btn-extras, #btn-activity, #btn-header-menu, .tt-extras-btn, .v20-hmenu-btn')];
            const visible = [];
            const overlaps = [];
            nodes.forEach((el) => {
              const cs = getComputedStyle(el);
              const r = el.getBoundingClientRect();
              const shown = cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && r.height > 1 && r.width > 1;
              if (!shown) return;
              visible.push({ id: el.id || el.className, top: r.top, bottom: r.bottom, opacity: cs.opacity });
              if (!ir) return;
              const ox = Math.min(ir.right, r.right) - Math.max(ir.left, r.left);
              const oy = Math.min(ir.bottom, r.bottom) - Math.max(ir.top, r.top);
              if (ox > 1 && oy > 1) overlaps.push({ id: el.id || el.className, ox, oy });
            });
            return { top: ir ? ir.top : -1, bottom: ir ? ir.bottom : -1, visible, overlaps };
          }, s.input);
          check(tag + ' ' + s.name + ' focused input stays at top >= 74', pills.top >= 74, pills);
          check(tag + ' ' + s.name + ' focused input stays at bottom <= 496', pills.bottom <= 496, pills);
          check(tag + ' ' + s.name + ' focused input does not overlap visible header pills', pills.overlaps.length === 0, pills);
        }
        await P.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
        await clearKeyboard(P);
        await P.evaluate(() => window.showView && showView('new'));
        await L.sleep(200);
      }

      // 5. History Edit stays anchored; History Filter stays below safe area.
      await P.evaluate(() => window.showView && showView('history'));
      await L.sleep(400);
      const card = await P.$('#history-list .v27-hl-card');
      if (card) await card.click();
      await L.sleep(400);
      await P.evaluate(() => {
        const edit = document.querySelector('#v26-hist-sheet [data-act="edit"]');
        if (edit) edit.click();
      });
      await L.sleep(300);
      const firstScore = await P.$('#v26-hist-sheet .v26-hist-in');
      if (firstScore) await P.focus('#v26-hist-sheet .v26-hist-in');
      await installKeyboard(P, inset);
      const editUi = await P.evaluate(() => {
        const title = document.querySelector('#v26-hist-sheet .v26-hist-title');
        const row = document.querySelector('#v26-hist-sheet .v26-hist-in');
        const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
        const tr = title ? title.getBoundingClientRect() : null;
        const rr = row ? row.getBoundingClientRect() : null;
        return {
          titleTop: tr ? tr.top : -1,
          titleBottom: tr ? tr.bottom : -1,
          rowTop: rr ? rr.top : -1,
          rowBottom: rr ? rr.bottom : -1,
          sat,
          mode: (document.getElementById('v26-hist-sheet') || {}).getAttribute && document.getElementById('v26-hist-sheet').getAttribute('data-mode')
        };
      });
      check(tag + ' History Edit header stays below the safe-area top', editUi.titleTop >= editUi.sat - 1 && editUi.titleTop <= editUi.sat + 80, editUi);
      check(tag + ' History Edit first player row is unclipped under the header', editUi.rowTop >= editUi.titleBottom - 1 && editUi.rowBottom <= 504, editUi);
      await P.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
      await clearKeyboard(P);
      await P.evaluate(() => {
        const close = document.querySelector('#v26-hist-sheet [data-act="close"]');
        if (close) close.click();
        window.showView && showView('history');
      });
      await L.sleep(300);
      await P.evaluate(() => {
        const btn = document.getElementById('v27-hl-fbtn');
        if (btn) btn.click();
      });
      await P.waitForSelector('#v27-hl-filter', { timeout: 5000 }).catch(() => {});
      await L.sleep(200);
      const player = await P.$('#v27-hl-player');
      if (player) await P.focus('#v27-hl-player');
      await installKeyboard(P, inset);
      const filterUi = await P.evaluate(() => {
        const sheet = document.getElementById('v27-hl-filter');
        const grab = document.querySelector('#v27-hl-filter .v27-hl-grab, #v27-hl-filter .v27-hl-sheet-bar');
        const player = document.getElementById('v27-hl-player');
        const foot = document.querySelector('#v27-hl-filter .v27-hl-sheet-foot');
        const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
        const sr = sheet && !sheet.hidden ? sheet.getBoundingClientRect() : null;
        const gr = grab ? grab.getBoundingClientRect() : null;
        const pr = player ? player.getBoundingClientRect() : null;
        const fr = foot ? foot.getBoundingClientRect() : null;
        return {
          sat,
          open: !!(sheet && !sheet.hidden),
          sheetTop: sr ? sr.top : -1,
          grabTop: gr ? gr.top : -1,
          playerTop: pr ? pr.top : -1,
          playerBottom: pr ? pr.bottom : -1,
          footerTop: fr ? fr.top : -1
        };
      });
      check(tag + ' History Filter sheet stays below the safe-area top', filterUi.sheetTop >= filterUi.sat - 1 && filterUi.grabTop >= filterUi.sat - 1, filterUi);
      check(tag + ' History Filter Player name stays fully above Reset/Done', filterUi.playerBottom <= filterUi.footerTop - 8 && filterUi.playerTop >= 62, filterUi);
      await P.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
      await clearKeyboard(P);

      // 6. Closing the keyboard restores scrollTop.
      const restoreCases = [
        { name: 'Friends Add Friend', open: async () => { await P.evaluate(() => showView('social')); await L.sleep(300); }, input: '#soc-add-friend-input', scroller: '#view-social' },
        { name: 'Setup', open: async () => { await P.evaluate(() => { showView('new'); selectGame('catan'); }); await L.sleep(400); }, input: '#new-player-name', scroller: '#setup-screen' },
        { name: 'Nertz', open: async () => { await startScoredGame(P, 'nertz'); }, input: '#nz-net-input', scroller: '#view-active' },
        { name: 'Rummikub', open: async () => { await startScoredGame(P, 'rummikub'); }, input: '#rk-delta-input', scroller: '#view-active' }
      ];
      for (const rc of restoreCases) {
        await rc.open();
        const before = await P.evaluate((sel) => {
          const el = document.querySelector(sel);
          return {
            win: window.scrollY || 0,
            doc: document.scrollingElement ? document.scrollingElement.scrollTop : 0,
            inner: el ? el.scrollTop : 0
          };
        }, rc.scroller);
        const field = await P.$(rc.input);
        if (field) await P.focus(rc.input);
        await installKeyboard(P, inset);
        await P.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
        await clearKeyboard(P);
        await L.sleep(180);
        const after = await P.evaluate((sel) => {
          const el = document.querySelector(sel);
          return {
            win: window.scrollY || 0,
            doc: document.scrollingElement ? document.scrollingElement.scrollTop : 0,
            inner: el ? el.scrollTop : 0
          };
        }, rc.scroller);
        const startedAtZero = before.win === 0 && before.doc === 0 && before.inner === 0;
        const restored = startedAtZero
          ? after.win === 0 && after.doc === 0 && after.inner === 0
          : Math.abs(after.win - before.win) <= 1 && Math.abs(after.doc - before.doc) <= 1 && Math.abs(after.inner - before.inner) <= 1;
        check(tag + ' ' + rc.name + ' restores scrollTop after keyboard close', restored, { before, after });
      }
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

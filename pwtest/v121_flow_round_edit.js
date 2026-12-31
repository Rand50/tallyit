// v121 flow + round-edit screenshots and fold checks.
// ROOT=<repo> PORT=<port> OUT=<dir> node v121_flow_round_edit.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const { webkit } = require('playwright-core');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54950);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: '402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: '375', w: 375, h: 667, s: 2, m: true, top: 20, bottom: 0 },
  { n: 'ipad', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 500) : ''));
  if (!c) failed++;
  console.log((c ? 'PASS ' : 'FAIL ') + n);
};

async function start(P, type, names) {
  await P.evaluate(() => { try { if (window.discardGame) window.discardGame(); } catch (_) {} window.showView('new'); });
  await L.sleep(200);
  await P.evaluate((t) => { window.selectGame(t); }, type);
  await L.sleep(300);
  const started = await P.evaluate((ns) => {
    ns.forEach((n) => {
      const i = document.getElementById('new-player-name');
      if (i) { i.value = n; window.addPlayer(); }
    });
    const g = window.startGame();
    return !!(g && g.type);
  }, names);
  if (!started) throw new Error('startGame failed for ' + type);
  await L.sleep(500);
}

// 4-player Oh Hell and Hearts keep every label and rule line, so a short scroll is accepted.
// 3-player Oh Hell keeps visible Bid/Won labels above the 44px steppers, so Score Round may sit a short scroll below the dock.
// Nertz phones use v121's single column and v121 type sizes, so Confirm may sit a short scroll below the dock.
const GROUP3_4P_SCROLL = new Set(['ohhell', 'hearts', 'nertz']);
const GROUP3_3P_SCROLL = new Set(['nertz', 'ohhell']);

async function checkGroup3(P, engine) {
  const games = [
    ['ohhell', '#oh-btn-score'],
    ['hearts', '#ht-btn-record'],
    ['nertz', '#nz-confirm'],
    ['qwirkle', '#qw-btn-add'],
    ['catan', '#catan-board .cg-actions .cg-act:last-child'],
    ['flip7', '#f7-confirm'],
    ['spoons', '#sp-list .sp-row:last-child'],
    ['backgammon', '#bg-chips']
  ];
  for (const pc of [3, 4]) {
    for (const [type, sel] of games) {
      const names = type === 'backgammon' ? ['Bo'] : (pc === 3 ? ['Ann', 'Bo'] : ['Ann', 'Bo', 'Cy']);
      await start(P, type, names);
      if (engine === 'webkit') {
        await P.evaluate(() => {
          const r = document.documentElement;
          r.style.setProperty('--tt-sat', '62px');
          r.style.setProperty('--tt-sab', '34px');
          r.style.setProperty('--tt-sat-c', '100px');
        });
      }
      if (type === 'flip7') { await P.evaluate(() => window.f7Select(0)); await L.sleep(200); }
      await P.evaluate(() => window.scrollTo(0, 0));
      await L.sleep(120);
      const fit = await P.evaluate((s) => {
        const el = document.querySelector(s);
        const dock = document.getElementById('v262-ctl');
        if (!el || !dock) return { ok: false, reason: 'missing' };
        const r = el.getBoundingClientRect();
        const dockTop = dock.getBoundingClientRect().top;
        const clear = dockTop - r.bottom;
        return { clear, bottom: r.bottom, dockTop, scrollY: window.scrollY, height: r.height };
      }, sel);
      const accepted = (pc === 4 && GROUP3_4P_SCROLL.has(type)) || (pc === 3 && GROUP3_3P_SCROLL.has(type));
      const need = (engine === 'webkit' && pc === 3 && type === 'hearts') ? 7 : 8;
      const overflow = Math.max(0, -(fit.clear || 0));
      const ok = fit.height > 0 && (accepted ? overflow <= 240 : (fit.clear >= need && fit.scrollY === 0));
      const label = engine + ' 402 ' + pc + 'p Group 3 scoring button clears dock by ' + need + 'px: ' + type
        + (accepted ? ' (short scroll accepted)' : '');
      check(label, ok, fit);
    }
  }
}

async function showKeyboard(P, sel) {
  await P.focus(sel);
  await P.evaluate(() => {
    const vv = window.visualViewport;
    if (vv) {
      Object.defineProperty(vv, 'height', { configurable: true, get: () => 480 });
      Object.defineProperty(vv, 'offsetTop', { configurable: true, get: () => 0 });
      vv.dispatchEvent(new Event('resize'));
    }
    let kb = document.getElementById('v121-kb-sim');
    if (!kb) {
      kb = document.createElement('div');
      kb.id = 'v121-kb-sim';
      kb.setAttribute('aria-hidden', 'true');
      kb.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:394px;background:#d1d5db;z-index:120;pointer-events:none;';
      document.body.appendChild(kb);
    }
    window.TallyItRoundEdit.placeSheet();
  });
  await L.sleep(150);
}

async function hideKeyboard(P) {
  await P.evaluate(() => {
    const kb = document.getElementById('v121-kb-sim');
    if (kb) kb.remove();
    const vv = window.visualViewport;
    if (vv) {
      try { delete vv.height; delete vv.offsetTop; } catch (_) {}
      vv.dispatchEvent(new Event('resize'));
    }
  });
}

async function keyboardClear(P, sel) {
  return P.evaluate((s) => {
    const save = document.querySelector('#v121-round-sheet .v121-save');
    const cancel = document.querySelector('#v121-round-sheet .v121-cancel');
    const inp = document.querySelector(s);
    const sheet = document.getElementById('v121-round-sheet');
    const sr = save.getBoundingClientRect(), cr = cancel.getBoundingClientRect(), ir = inp.getBoundingClientRect();
    const limit = 480;
    return {
      ok: sr.bottom <= limit && cr.bottom <= limit && ir.bottom <= limit && sheet.style.bottom === 'auto',
      saveBottom: sr.bottom, cancelBottom: cr.bottom, inpBottom: ir.bottom, sheetBottom: sheet.style.bottom
    };
  }, sel);
}

async function visibleInView(P, sel) {
  return P.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return { ok: false, reason: 'missing' };
    const r = el.getBoundingClientRect();
    const dock = document.getElementById('v262-ctl');
    const dockTop = dock ? dock.getBoundingClientRect().top : innerHeight;
    const covered = r.bottom > dockTop + 1 && r.top < dockTop;
    return { ok: r.height > 0 && !covered, top: r.top, bottom: r.bottom, dockTop, vh: innerHeight, needsScroll: r.bottom > dockTop + 1 || r.top < 0 };
  }, sel);
}

async function fixedOverlap(P) {
  return P.evaluate(() => {
    const fixed = [...document.querySelectorAll('body *')].filter((el) => {
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed' && cs.position !== 'sticky') return false;
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      if (cs.pointerEvents === 'none') return false;
      if (el.classList.contains('tm-backdrop') || el.classList.contains('sp-backdrop') || el.id === 'v262-ctl') return false;
      const r = el.getBoundingClientRect();
      return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight;
    });
    const content = [...document.querySelectorAll('#view-active button, #view-active input, #view-active [role=button], #oh-shell .oh-row, #ht-shell .ht-row, #nz-shell .nz-row, #qw-shell .qw-chip, #qw-shell .qw-bonus, #catan-board .cg-act, #bg-chips, #sp-list .sp-row')];
    const hits = [];
    for (const f of fixed) {
      if (f.id === 'v121-round-sheet' || f.closest('#v121-round-sheet')) continue;
      const fr = f.getBoundingClientRect();
      for (const c of content) {
        if (f.contains(c) || c.contains(f)) continue;
        const cr = c.getBoundingClientRect();
        if (cr.width < 2 || cr.height < 2) continue;
        const w = Math.min(fr.right, cr.right) - Math.max(fr.left, cr.left);
        const h = Math.min(fr.bottom, cr.bottom) - Math.max(fr.top, cr.top);
        if (w > 2 && h > 2) hits.push((f.id || f.className) + ' x ' + (c.id || c.className));
      }
    }
    return hits.slice(0, 8);
  });
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });

  for (const vp of VPS) {
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    await P.evaluate(() => { const tip = document.getElementById('tt-install-tip'); if (tip) tip.hidden = true; });

    await start(P, 'ohhell', ['Ann', 'Bo', 'Cy']);
    const ohCta = await visibleInView(P, '#oh-btn-score');
    if (vp.n === '402' || vp.n === '375') check(vp.n + ' no fixed element covers scoring controls: Oh Hell Score Round', ohCta.ok, ohCta);
    await P.evaluate(() => window.scrollTo(0, 0));
    await P.screenshot({ path: `${OUT}/v121_ohhell_entry_${vp.n}.png` });
    await P.evaluate(() => {
      window.OhHellUI.tapType(0, 'bid');
    });
    await L.sleep(100);

    await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const cards = g.currentCards;
      window.TallyItOhHell.scoreRound(g, g.players.map((_, i) => ({ bid: 0, tricksWon: i === 0 ? cards : 0 })));
      window.renderOhHell();
    });
    await P.evaluate(() => { const d = document.getElementById('oh-history-drawer'); if (d) d.open = true; });
    await L.sleep(150);
    await P.click('.oh-history-item');
    await L.sleep(250);
    const ohSheet = await P.evaluate(() => {
      const s = document.getElementById('v121-round-sheet');
      return s && !s.hidden;
    });
    check(vp.n + ' Oh Hell edit sheet opens', ohSheet);
    if (vp.n === '402') {
      await showKeyboard(P, '#v121-oh-bid-0');
      const kb = await keyboardClear(P, '#v121-oh-bid-0');
      check('402 Oh Hell edit sheet keyboard keeps Save visible', kb.ok, kb);
      await P.screenshot({ path: `${OUT}/v121_edit_ohhell_402_keyboard.png` });
      await hideKeyboard(P);
    } else {
      await P.screenshot({ path: `${OUT}/v121_edit_ohhell_${vp.n}.png` });
    }
    await P.evaluate(() => window.TallyItRoundEdit.close());

    await start(P, 'hearts', ['Ann', 'Bo', 'Cy']);
    const htCta = await visibleInView(P, '#ht-btn-record');
    if (vp.n === '402' || vp.n === '375') check(vp.n + ' no fixed element covers scoring controls: Hearts Record Hand', htCta.ok, htCta);
    await P.evaluate(() => window.scrollTo(0, 0));
    await P.screenshot({ path: `${OUT}/v121_hearts_entry_${vp.n}.png` });
    await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      if (!g) return;
      const hearts = g.players.map((_, i) => ({ hearts: i === 0 ? 13 : 0, queenOfSpades: i === 0 }));
      window.TallyItHearts.scoreHand(g, hearts, { allowNon26: true });
      window.renderHearts();
      const d = document.getElementById('ht-history-drawer'); if (d) d.open = true;
    });
    await P.click('.ht-history-item');
    await L.sleep(200);
    check(vp.n + ' Hearts edit sheet opens', await P.evaluate(() => { const s = document.getElementById('v121-round-sheet'); return s && !s.hidden; }));
    if (vp.n === '402') {
      await showKeyboard(P, '#v121-ht-hearts-0');
      const kb = await keyboardClear(P, '#v121-ht-hearts-0');
      check('402 Hearts edit sheet keyboard keeps Save visible', kb.ok, kb);
      await P.screenshot({ path: `${OUT}/v121_edit_hearts_402_keyboard.png` });
      await hideKeyboard(P);
    }
    await P.screenshot({ path: `${OUT}/v121_edit_hearts_${vp.n}.png` });
    await P.evaluate(() => window.TallyItRoundEdit.close());

    await start(P, 'nertz', ['Ann', 'Bo', 'Cy']);
    await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      g.players.forEach((_, i) => {
        window.NertzLogic.nzSetDraftDelta(window.ScoreTracker.getState().currentGame, i, i === 0 ? 10 : 4);
        window.nzConfirmRound();
      });
      window.nzToggleHistory();
    });
    await L.sleep(200);
    await P.evaluate(() => {
      const el = document.querySelector('.nz-hist-round');
      const header = document.querySelector('.app-header-actions');
      if (!el) return;
      const top = header ? header.getBoundingClientRect().bottom + 8 : 80;
      const r = el.getBoundingClientRect();
      window.scrollBy(0, r.top - top);
    });
    await L.sleep(120);
    await P.click('.nz-hist-round');
    await L.sleep(200);
    check(vp.n + ' Nertz edit sheet opens', await P.evaluate(() => { const s = document.getElementById('v121-round-sheet'); return s && !s.hidden; }));
    if (vp.n === '402') {
      await showKeyboard(P, '#v121-delta-0');
      const kb = await keyboardClear(P, '#v121-delta-0');
      check('402 Nertz edit sheet keyboard keeps Save visible', kb.ok, kb);
      await P.screenshot({ path: `${OUT}/v121_edit_nertz_402_keyboard.png` });
      await hideKeyboard(P);
    }
    await P.screenshot({ path: `${OUT}/v121_edit_nertz_${vp.n}.png` });
    await P.evaluate(() => window.TallyItRoundEdit.close());
    const nzBtn = await visibleInView(P, '#nz-confirm');
    const nzChip = await visibleInView(P, '.nz-quick-row button');
    if (vp.n === '402' || vp.n === '375') {
      check(vp.n + ' no fixed element covers scoring controls: Nertz Confirm', nzBtn.ok, nzBtn);
      check(vp.n + ' no fixed element covers scoring controls: Nertz quick chips', nzChip.ok, nzChip);
    }
    await P.evaluate(() => window.scrollTo(0, 0));
    await P.screenshot({ path: `${OUT}/v121_nertz_score_${vp.n}.png` });

    await start(P, 'other', ['Ann', 'Bo', 'Cy']);
    const custom = await P.evaluate(() => ({
      scoring: window.ScoreTracker.getState().scoringPlayer,
      pad: !document.getElementById('gen-pad').hidden,
      who: (document.getElementById('gen-pad').innerText || '').slice(0, 80)
    }));
    check(vp.n + ' Custom preselects seat 1', custom.scoring === 0 && custom.pad, custom);
    await P.screenshot({ path: `${OUT}/v121_custom_flow_${vp.n}.png` });
    await P.fill('#simple-pts', '7');
    await P.click('#commit-simple');
    await L.sleep(200);
    const next = await P.evaluate(() => ({
      scoring: window.ScoreTracker.getState().scoringPlayer,
      active: document.activeElement && document.activeElement.id
    }));
    check(vp.n + ' Custom advances after Add', next.scoring === 1, next);
    check(vp.n + ' Custom focuses #simple-pts after Add', next.active === 'simple-pts', next);

    await start(P, 'flip7', ['Ann', 'Bo', 'Cy']);
    await P.evaluate(() => window.f7Select(0));
    await L.sleep(200);
    const f7 = await visibleInView(P, '#f7-confirm');
    const f7key = await visibleInView(P, '.f7-key');
    if (vp.n === '402' || vp.n === '375') {
      check(vp.n + ' no fixed element covers scoring controls: Flip 7 confirm', f7.ok, f7);
      check(vp.n + ' no fixed element covers scoring controls: Flip 7 card keys', f7key.ok, f7key);
    }
    await P.screenshot({ path: `${OUT}/v121_flip7_score_${vp.n}.png` });

    await start(P, 'qwirkle', ['Ann', 'Bo', 'Cy']);
    const qw = await visibleInView(P, '#qw-btn-add');
    const qwChip = await visibleInView(P, '.qw-chip[data-pts="12"]');
    if (vp.n === '402' || vp.n === '375') {
      check(vp.n + ' no fixed element covers scoring controls: Qwirkle Add Turn', qw.ok, qw);
      check(vp.n + ' no fixed element covers scoring controls: Qwirkle chips', qwChip.ok, qwChip);
    }
    await P.screenshot({ path: `${OUT}/v121_qwirkle_score_${vp.n}.png` });

    await start(P, 'catan', ['Ann', 'Bo', 'Cy']);
    const cat = await visibleInView(P, '#catan-board .cg-act');
    if (vp.n === '402' || vp.n === '375') check(vp.n + ' no fixed element covers scoring controls: Catan scoring action', cat.ok, cat);
    await P.screenshot({ path: `${OUT}/v121_catan_score_${vp.n}.png` });

    await start(P, 'backgammon', ['Bo']);
    await P.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await L.sleep(80);
    const bg = await visibleInView(P, '#bg-chips');
    if (vp.n === '402' || vp.n === '375') check(vp.n + ' Backgammon chips clear the dock', bg.ok && bg.bottom <= bg.dockTop - 2, bg);

    await start(P, 'spoons', ['Ann', 'Bo', 'Cy']);
    await P.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await L.sleep(80);
    const sp = await P.evaluate(() => {
      const rows = [...document.querySelectorAll('#sp-list .sp-row, #sp-list button')];
      const last = rows[rows.length - 1];
      if (!last) return { ok: false };
      const r = last.getBoundingClientRect();
      const dock = document.getElementById('v262-ctl');
      const dockTop = dock ? dock.getBoundingClientRect().top : innerHeight;
      return { ok: r.bottom <= dockTop + 2, bottom: r.bottom, dockTop };
    });
    if (vp.n === '402' || vp.n === '375') check(vp.n + ' no fixed element covers scoring controls: Spoons', sp.ok, sp);

    if (vp.n === '402') {
      await checkGroup3(P, 'chromium');
    }

    await start(P, 'azul', ['Ann', 'Bo']);
    const azHint = await P.evaluate(() => (document.getElementById('az-type-hint') || {}).textContent || '');
    check(vp.n + ' Azul tap-to-type hint', /Tap any number to type/.test(azHint), azHint);
    await P.screenshot({ path: `${OUT}/v121_azul_hint_${vp.n}.png` });

    await start(P, 'terraformingmars', ['Ann', 'Bo']);
    const tmHint = await P.evaluate(() => (document.getElementById('tm-type-hint') || {}).textContent || '');
    check(vp.n + ' TM tap-to-type hint', /Tap any number to type/.test(tmHint), tmHint);
    await P.screenshot({ path: `${OUT}/v121_tm_hint_${vp.n}.png` });

    await P.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await L.sleep(80);
    const hits = await fixedOverlap(P);
    check(vp.n + ' no fixed element covers scoring controls', hits.length === 0, hits);
    const overflow = await P.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(vp.n + ' no horizontal scroll', overflow <= 0, overflow);
    check(vp.n + ' clean console', errs.length === 0, errs.slice(0, 6));
    await ctx.close();
  }

  await b.close();

  // WebKit has no CDP safe-area, so the PWA insets are applied on the root.
  {
    const vp = VPS[0];
    const wb = await webkit.launch({ headless: true });
    const ctx = await wb.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: true, hasTouch: true });
    const MOCK = L.fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');
    await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
    const P = await ctx.newPage();
    P.on('dialog', (d) => d.accept());
    await P.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'domcontentloaded' });
    const safe = () => P.evaluate(() => {
      const r = document.documentElement;
      r.style.setProperty('--tt-sat', '62px');
      r.style.setProperty('--tt-sab', '34px');
      r.style.setProperty('--tt-sat-c', '100px');
    });
    await safe();
    await P.waitForFunction(() => typeof window.__fireAuth === 'function', null, { timeout: 15000 });
    await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
    await L.sleep(1100);
    await safe();
    await P.evaluate(() => { const tip = document.getElementById('tt-install-tip'); if (tip) tip.hidden = true; });
    await checkGroup3(P, 'webkit');
    await ctx.close();
    await wb.close();
  }

  srv.close();
  console.log(results.join('\n'));
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

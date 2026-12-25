// First-time user simplicity QA: sign-in helper, setup wording, empty +, paused prompt,
// Log sheet scores, BTC polish, Catan Extras utilities.
// ROOT=<repo> PORT=<port> [OUT=<shots>] node ftu_simplicity_qa.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54794);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: 'safari', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 34 },
  { n: 'pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipad', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 800) : ''));
  if (!c) failed++;
};

async function overflow(P) {
  return P.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    headerTop: (() => {
      const h = document.querySelector('.app-header');
      return h ? Math.round(h.getBoundingClientRect().top) : null;
    })(),
    sat: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0
  }));
}

async function addPlayers(P, names) {
  for (const name of names) {
    const has = await P.evaluate((nm) => [...document.querySelectorAll('#player-chips .player-chip, #player-chips .seat-row')].some((c) => c.textContent.includes(nm)), name);
    if (!has) {
      await P.fill('#new-player-name', name);
      await P.click('#btn-add-player');
      await L.sleep(80);
    }
  }
}

async function startNamed(P, gameId, names) {
  await P.evaluate(() => {
    if (window.discardGame) window.discardGame();
    window.showView('new');
  });
  await L.sleep(220);
  await P.evaluate((k) => window.selectGame && window.selectGame(k), gameId);
  await L.sleep(280);
  await addPlayers(P, names);
  await P.evaluate(() => {
    const btn = document.getElementById('btn-v21-start-scoring');
    if (btn && !btn.disabled) btn.click();
    else if (window.startGame) window.startGame();
  });
  await L.sleep(700);
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });

  // Sign-in helper: unsigned page
  {
    const vp = VPS[1];
    const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: true, hasTouch: true });
    await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: L.fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8') }));
    const P = await ctx.newPage();
    const errs = [];
    P.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    P.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    const cdp = await ctx.newCDPSession(P);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 62, bottom: 34, left: 0, right: 0 } });
    await P.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'networkidle' });
    await L.sleep(800);
    const info = await P.evaluate(() => {
      const helper = document.getElementById('auth-signin-helper');
      const login = document.getElementById('login-view');
      const btn = document.getElementById('btn-email-signin');
      return {
        helper: helper ? helper.textContent.trim() : '',
        helperVisible: !!(helper && helper.offsetParent !== null),
        loginHidden: !!(login && (login.hidden || login.classList.contains('auth-hidden'))),
        btn: btn ? btn.textContent.trim() : '',
        guest: /guest mode|continue as guest/i.test(document.body.innerText),
        scrollW: document.documentElement.scrollWidth,
        innerW: innerWidth
      };
    });
    check('pwa sign-in helper is the approved one-liner', info.helper === "We'll email you a link — no password needed." && !info.guest, info);
    check('pwa sign-in has no sideways overflow', info.scrollW <= info.innerW, info);
    check('pwa sign-in has zero console errors', errs.length === 0, errs);
    await P.screenshot({ path: `${OUT}/ftu_signin_helper_pwa.png`, fullPage: false });
    await ctx.close();
  }

  for (const vp of VPS) {
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    const tag = vp.n;

    await P.evaluate(() => window.showView('new'));
    await L.sleep(250);
    await P.evaluate(() => window.selectGame && window.selectGame('catan'));
    await L.sleep(300);

    const setup = await P.evaluate(() => {
      const label = document.querySelector('#setup-players-section .soc-setup-label span, .soc-setup-block .soc-setup-label span');
      const labels = [...document.querySelectorAll('.soc-setup-label span')].map((s) => s.textContent.trim());
      const hint = document.getElementById('setup-player-hint');
      return {
        labels,
        hint: hint ? hint.textContent.trim() : '',
        casual: /Add Casual Guest/i.test(document.body.innerText),
        scrollW: document.documentElement.scrollWidth,
        innerW: innerWidth
      };
    });
    check(tag + ' setup says Add a player', setup.labels.includes('Add a player') && !setup.casual, setup);
    check(tag + ' setup hint is Type each player\'s name and tap +', setup.hint === "Type each player's name and tap +", setup);

    const contrast = await P.evaluate(() => {
      const parse = (c) => {
        const m = String(c || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
      };
      const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      const lum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
      const ratio = (a, b) => {
        const L1 = lum(a), L2 = lum(b);
        const hi = Math.max(L1, L2), lo = Math.min(L1, L2);
        return (hi + 0.05) / (lo + 0.05);
      };
      const bgOf = (el) => {
        const card = el.closest('#setup-screen .v23-setup-card, #setup-screen .card, #setup-players-section');
        const nodes = [];
        if (card) nodes.push(card);
        let n = el;
        while (n && n !== document.body) { nodes.push(n); n = n.parentElement; }
        for (const node of nodes) {
          const cs = getComputedStyle(node);
          const rgb = parse(cs.backgroundColor);
          const transparent = !cs.backgroundColor || cs.backgroundColor === 'transparent' || (String(cs.backgroundColor).startsWith('rgba') && String(cs.backgroundColor).endsWith(', 0)'));
          if (rgb && !transparent) return rgb;
          if (cs.backgroundImage && cs.backgroundImage !== 'none') {
            const stop = String(cs.backgroundImage).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
            if (stop) return [Number(stop[1]), Number(stop[2]), Number(stop[3])];
          }
        }
        return [245, 241, 228];
      };
      const hint = document.getElementById('setup-player-hint');
      const input = document.getElementById('new-player-name');
      const hintRgb = parse(getComputedStyle(hint).color);
      const hintBg = bgOf(hint);
      return {
        placeholder: input ? input.getAttribute('placeholder') : '',
        placeholderFits: !!(input && input.scrollWidth <= input.clientWidth + 1),
        hintRatio: hintRgb ? ratio(hintRgb, hintBg) : 0,
        hintColor: getComputedStyle(hint).color,
        hintBg: hintBg.join(',')
      };
    });
    check(tag + ' setup helper contrast is at least 4.5:1', contrast.hintRatio >= 4.5, contrast);
    check(tag + ' setup placeholder is Player name and does not truncate', contrast.placeholder === 'Player name' && contrast.placeholderFits, contrast);

    await P.fill('#new-player-name', '');
    await P.click('#btn-add-player');
    await L.sleep(120);
    const empty = await P.evaluate(() => {
      const hint = document.getElementById('setup-empty-name-hint');
      const input = document.getElementById('new-player-name');
      return {
        hint: hint && !hint.hidden ? hint.textContent.trim() : '',
        focused: document.activeElement === input
      };
    });
    check(tag + ' empty + focuses the name field and shows Type a name first', empty.hint === 'Type a name first' && empty.focused, empty);
    const warnContrast = await P.evaluate(() => {
      const parse = (c) => {
        const m = String(c || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
      };
      const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      const lum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
      const ratio = (a, b) => {
        const L1 = lum(a), L2 = lum(b);
        const hi = Math.max(L1, L2), lo = Math.min(L1, L2);
        return (hi + 0.05) / (lo + 0.05);
      };
      const bgOf = (el) => {
        const card = el.closest('#setup-screen .v23-setup-card, #setup-screen .card, #setup-players-section');
        const nodes = [];
        if (card) nodes.push(card);
        let n = el;
        while (n && n !== document.body) { nodes.push(n); n = n.parentElement; }
        for (const node of nodes) {
          const cs = getComputedStyle(node);
          const rgb = parse(cs.backgroundColor);
          const transparent = !cs.backgroundColor || cs.backgroundColor === 'transparent' || (String(cs.backgroundColor).startsWith('rgba') && String(cs.backgroundColor).endsWith(', 0)'));
          if (rgb && !transparent) return rgb;
          if (cs.backgroundImage && cs.backgroundImage !== 'none') {
            const stop = String(cs.backgroundImage).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
            if (stop) return [Number(stop[1]), Number(stop[2]), Number(stop[3])];
          }
        }
        return [245, 241, 228];
      };
      const hint = document.getElementById('setup-empty-name-hint');
      const rgb = parse(getComputedStyle(hint).color);
      const bg = bgOf(hint);
      return { ratio: rgb ? ratio(rgb, bg) : 0, color: getComputedStyle(hint).color, bg: bg.join(',') };
    });
    check(tag + ' empty-name hint contrast is at least 4.5:1', warnContrast.ratio >= 4.5, warnContrast);
    await P.screenshot({ path: `${OUT}/ftu_empty_plus_${tag}.png`, fullPage: false });
    await P.fill('#new-player-name', 'R');
    await L.sleep(80);
    const cleared = await P.evaluate(() => {
      const hint = document.getElementById('setup-empty-name-hint');
      return !hint || hint.hidden;
    });
    check(tag + ' empty-name hint clears as soon as typing starts', cleared);

    await startNamed(P, 'catan', ['Rand', 'Audrey']);
    const catan = await P.evaluate(() => {
      const dice = document.getElementById('dice-open-btn');
      const board = document.getElementById('v27-cb-board-btn');
      const slot = document.getElementById('catan-dice-slot');
      const vis = (el) => !!(el && getComputedStyle(el).display !== 'none' && el.offsetParent !== null && el.getBoundingClientRect().height > 2);
      return {
        view: (document.querySelector('.view.active') || {}).id,
        type: window.ScoreTracker.getState().currentGame && window.ScoreTracker.getState().currentGame.type,
        diceVisible: vis(dice),
        boardVisible: vis(board),
        slotVisible: vis(slot),
        extras: !!document.getElementById('btn-extras')
      };
    });
    check(tag + ' Catan scoring hides duplicate Dice and Board buttons', catan.view === 'view-active' && catan.type === 'catan' && !catan.diceVisible && !catan.boardVisible && !catan.slotVisible, catan);
    await P.click('#btn-extras');
    await L.sleep(200);
    const extras = await P.evaluate(() => {
      const menu = document.getElementById('tt-extras-menu');
      return {
        open: menu && !menu.hidden,
        dice: !!(menu && /Dice Roller/.test(menu.textContent || '')),
        counter: !!(menu && /Roll Counter/.test(menu.textContent || '')),
        board: !!(menu && menu.querySelector('[data-tool="catan-board"]')),
        tools: !!(menu && /Game Tools/.test(menu.textContent || ''))
      };
    });
    check(tag + ' Catan Extras holds Dice Roller, Roll Counter, and Board', extras.open && extras.dice && extras.counter && extras.board && extras.tools, extras);
    await P.screenshot({ path: `${OUT}/ftu_catan_extras_${tag}.png`, fullPage: false });
    await P.keyboard.press('Escape');
    await L.sleep(120);

    await P.evaluate(() => window.openEndGameModal && window.openEndGameModal());
    await L.sleep(250);
    const zeroLog = await P.evaluate(() => {
      const scores = document.getElementById('v21-log-scores');
      const warn = document.getElementById('v21-log-zero-warn');
      return {
        open: !document.getElementById('v21-end-game-modal').hidden,
        rows: scores ? [...scores.querySelectorAll('.v21-log-score-row')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()) : [],
        warn: warn && !warn.hidden ? warn.textContent.trim() : '',
        scoresHidden: !scores || scores.hidden
      };
    });
    check(tag + ' Log sheet lists scores and warns when every score is 0', zeroLog.open && zeroLog.rows.length >= 2 && /No scores entered yet/.test(zeroLog.warn), zeroLog);
    await P.screenshot({ path: `${OUT}/ftu_log_zero_${tag}.png`, fullPage: false });
    await P.evaluate(() => window.closeEndGameModal && window.closeEndGameModal());
    await L.sleep(150);

    await P.evaluate(() => { if (window.catanStep) { window.selectCatanPlayer && window.selectCatanPlayer(0); window.catanStep(3); } });
    await L.sleep(150);
    await P.evaluate(() => window.openEndGameModal && window.openEndGameModal());
    await L.sleep(200);
    const scoredLog = await P.evaluate(() => {
      const warn = document.getElementById('v21-log-zero-warn');
      const scores = document.getElementById('v21-log-scores');
      return {
        warnHidden: !warn || warn.hidden,
        text: scores ? scores.textContent.replace(/\s+/g, ' ').trim() : ''
      };
    });
    check(tag + ' Log sheet shows entered scores without the zero warning', scoredLog.warnHidden && /3/.test(scoredLog.text), scoredLog);
    await P.evaluate(() => window.closeEndGameModal && window.closeEndGameModal());
    await L.sleep(120);

    await P.evaluate(() => window.pauseGame && window.pauseGame());
    await L.sleep(300);
    await P.evaluate(() => window.showView('new'));
    await L.sleep(250);
    await P.evaluate(() => window.selectGame && window.selectGame('catan'));
    await L.sleep(250);
    const paused = await P.evaluate(() => {
      const modal = document.getElementById('ftu-paused-game-modal');
      return {
        open: !!(modal && !modal.hidden),
        title: (document.getElementById('ftu-paused-game-title') || {}).textContent || '',
        resume: (document.getElementById('btn-ftu-resume-game') || {}).textContent || '',
        startNew: (document.getElementById('btn-ftu-start-new') || {}).textContent || '',
        cancel: (document.getElementById('btn-ftu-paused-cancel') || {}).textContent || ''
      };
    });
    check(tag + ' paused Catan tile shows resume / start new / cancel', paused.open && paused.title === 'You already have a Catan game in progress' && paused.resume === 'Resume game' && paused.startNew === 'Start new game' && paused.cancel === 'Cancel', paused);
    await P.screenshot({ path: `${OUT}/ftu_paused_prompt_${tag}.png`, fullPage: false });
    await P.click('#btn-ftu-paused-cancel');
    await L.sleep(150);
    const cancelled = await P.evaluate(() => document.getElementById('ftu-paused-game-modal').hidden);
    check(tag + ' paused prompt Cancel closes the sheet', cancelled);

    await P.evaluate(() => window.selectGame && window.selectGame('catan'));
    await L.sleep(200);
    await P.click('#btn-ftu-resume-game');
    await L.sleep(500);
    const resumed = await P.evaluate(() => ({
      view: (document.querySelector('.view.active') || {}).id,
      type: window.ScoreTracker.getState().currentGame && window.ScoreTracker.getState().currentGame.type
    }));
    check(tag + ' Resume game returns to the paused Catan match', resumed.view === 'view-active' && resumed.type === 'catan', resumed);

    await P.evaluate(() => { if (window.discardGame) window.discardGame(); window.showView('new'); });
    await L.sleep(250);
    await startNamed(P, 'betweentwocastles', ['Rand', 'Audrey', 'Sam', 'Mia', 'Lee']);
    const btc = await P.evaluate(() => {
      const rows = [...document.querySelectorAll('#btc-rows .btc-row')];
      const scanCard = document.getElementById('btc-scan-btn');
      const scanVisible = !!(scanCard && getComputedStyle(scanCard).display !== 'none' && scanCard.offsetParent !== null);
      const heights = rows.map((r) => Math.round(r.getBoundingClientRect().height));
      const cue = rows[0] && rows[0].querySelector('.btc-tap-cue');
      const input = rows[0] && rows[0].querySelector('input.btc-val');
      return {
        n: rows.length,
        minH: heights.length ? Math.min(...heights) : 0,
        scanVisible,
        cue: cue ? cue.textContent.trim() : '',
        placeholder: input ? input.getAttribute('placeholder') : '',
        type: window.ScoreTracker.getState().currentGame && window.ScoreTracker.getState().currentGame.type
      };
    });
    check(tag + ' BTC has 15 rows at least 44px and no card Scan Castle', btc.type === 'betweentwocastles' && btc.n === 15 && btc.minH >= 44 && !btc.scanVisible && btc.cue === 'tap' && btc.placeholder === 'tap', btc);
    await P.evaluate(() => {
      const body = document.querySelector('.btc-body');
      if (body) body.scrollTop = body.scrollHeight;
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    await L.sleep(150);
    const totalClear = await P.evaluate(() => {
      const total = document.querySelector('.btc-total');
      const dock = document.getElementById('v262-ctl');
      const tr = total ? total.getBoundingClientRect() : null;
      const dr = dock && !dock.hidden ? dock.getBoundingClientRect() : null;
      return {
        totalBottom: tr ? Math.round(tr.bottom) : null,
        dockTop: dr ? Math.round(dr.top) : null,
        clear: !!(tr && dr && tr.bottom < dr.top)
      };
    });
    if (vp.n === 'ipad' || vp.n === 'desk') {
      check(tag + ' BTC Castle Total sits above the floating dock', totalClear.clear, totalClear);
    }
    await P.screenshot({ path: `${OUT}/ftu_btc_rows_${tag}.png`, fullPage: false });
    await P.screenshot({ path: `${OUT}/ftu_btc_total_dock_${tag}.png`, fullPage: false });

    await P.click('#btn-extras');
    await L.sleep(200);
    const btcExtras = await P.evaluate(() => {
      const menu = document.getElementById('tt-extras-menu');
      return { scan: !!(menu && /Scan Castle/.test(menu.textContent || '')) };
    });
    check(tag + ' Scan Castle lives in BTC Extras', btcExtras.scan, btcExtras);
    await P.keyboard.press('Escape');

    await P.evaluate(() => {
      window.btcScanMock = {
        ok: true,
        confidence: 0.93,
        tiles: [
          { row: 0, col: 0, category: 'throneRoom', name: 'Throne Room', wants: ['food', 'living'] },
          { row: 0, col: 1, category: 'food', name: 'Kitchen' },
          { row: 1, col: 0, category: 'sleeping' },
          { row: 1, col: 1, category: 'living' }
        ]
      };
      if (window.BetweenTwoCastlesUI && BetweenTwoCastlesUI.previewScan) {
        BetweenTwoCastlesUI.previewScan(window.btcScanMock, '');
      }
    });
    await L.sleep(250);
    const chips = await P.evaluate(() => [...document.querySelectorAll('#btc-scan-tiles .btc-scan-tile')].map((b) => b.textContent.trim()));
    check(tag + ' Scan Castle chips use friendly room labels', chips.includes('Throne Room') && chips.includes('Kitchen') && chips.includes('Sleeping') && chips.includes('Living') && chips.every((c) => !/throneRoom|grandFoyers/.test(c)), chips);
    await P.screenshot({ path: `${OUT}/ftu_btc_scan_labels_${tag}.png`, fullPage: false });
    await P.evaluate(() => {
      const cancel = document.getElementById('btc-scan-cancel');
      if (cancel) cancel.click();
    });
    await L.sleep(150);

    await P.evaluate(() => { if (window.discardGame) window.discardGame(); window.showView('new'); });
    await L.sleep(220);
    await P.evaluate(() => window.selectGame && window.selectGame('betweentwocastles'));
    await L.sleep(280);
    await addPlayers(P, ['Rand', 'Audrey', 'Sam', 'Mia', 'Lee', 'Jo', 'Kim']);
    await L.sleep(200);
    await P.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await L.sleep(200);
    const pad = await P.evaluate(() => {
      const preview = document.getElementById('setup-seating-preview');
      const cta = document.getElementById('v21-sticky-cta');
      const pr = preview && !preview.hidden ? preview.getBoundingClientRect() : null;
      const cr = cta && !cta.hidden ? cta.getBoundingClientRect() : null;
      return {
        previewBottom: pr ? Math.round(pr.bottom) : null,
        ctaTop: cr ? Math.round(cr.top) : null,
        covered: !!(pr && cr && pr.bottom > cr.top + 1 && pr.top < cr.bottom),
        title: preview ? preview.textContent.slice(0, 40) : ''
      };
    });
    if (vp.w <= 402) {
      check(tag + ' BTC 7-player Castle teams preview clears the sticky Start bar', pad.previewBottom != null && pad.ctaTop != null && pad.previewBottom <= pad.ctaTop + 1, pad);
    }
    await P.screenshot({ path: `${OUT}/ftu_btc_setup_pad_${tag}.png`, fullPage: false });

    const ov = await overflow(P);
    check(tag + ' no horizontal overflow', ov.scrollW <= ov.innerW, ov);
    if (vp.n === 'pwa') {
      check(tag + ' PWA --tt-sat is 62px', Math.round(ov.sat) === 62, ov);
    }
    await P.evaluate(() => window.showView('home'));
    await L.sleep(200);
    const home = await overflow(P);
    check(tag + ' header bleeds to y=0', home.headerTop === 0, home);
    check(tag + ' zero console errors', errs.length === 0, errs);
    await P.screenshot({ path: `${OUT}/ftu_home_${tag}.png`, fullPage: false });
    await ctx.close();
  }

  await b.close();
  srv.close();
  console.log(results.join('\n'));
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED', '(' + (results.length - failed) + '/' + results.length + ')');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

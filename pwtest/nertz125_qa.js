// v125 Nertz QA: multi-Nertz, past-round marks, team-edit scroll.
// ROOT=<repo> PORT=<port> OUT=<dir> node nertz125_qa.js
'use strict';
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const { webkit } = require('playwright-core');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 55125);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: '402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: '375', w: 375, h: 667, s: 3, m: true, top: 59, bottom: 34 },
  { n: 'ipad', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 500) : ''));
  if (!c) failed++;
  console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 400) : ''));
};

async function addPlayers(P, names) {
  for (const name of names) {
    const has = await P.evaluate((n) => [...document.querySelectorAll('#player-chips .player-chip')].some((c) => c.textContent.includes(n)), name);
    if (!has) {
      await P.fill('#new-player-name', name);
      await P.click('#btn-add-player');
      await L.sleep(80);
    }
  }
}

async function startNertz(P, names) {
  await P.evaluate(() => {
    try { if (window.discardGame) window.discardGame(); } catch (_) {}
    if (window.showView) showView('new');
  });
  await L.sleep(250);
  await P.evaluate(() => window.selectGame('nertz'));
  await L.sleep(300);
  await addPlayers(P, names);
  await P.click('#btn-v21-start-scoring');
  await L.sleep(600);
}

async function enterScore(P, idx, delta, nertz) {
  await P.click('#nz-roster .nz-row[data-idx="' + idx + '"]');
  await L.sleep(80);
  await P.fill('#nz-net-input', String(delta));
  await P.evaluate(() => window.nzSyncPreview && nzSyncPreview());
  const pressed = await P.getAttribute('#nz-got-nertz-btn', 'aria-pressed');
  if (!!nertz !== (pressed === 'true')) await P.click('#nz-got-nertz-btn');
  await P.evaluate(() => (window.nzConfirmTap || window.nzConfirmRound)());
  await L.sleep(520);
}

async function shot(P, name) {
  const file = path.join(OUT, name);
  await P.screenshot({ path: file, fullPage: false });
  return file;
}

async function openPage(browser, vp, engine) {
  const ctx = await browser.newContext({
    viewport: { width: vp.w, height: vp.h },
    deviceScaleFactor: vp.s,
    isMobile: vp.m,
    hasTouch: vp.m
  });
  if (vp.m) {
    await ctx.addInitScript(() => {
      const mm = window.matchMedia.bind(window);
      window.matchMedia = (q) => /display-mode:\s*standalone/.test(q)
        ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }
        : mm(q);
      try { Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }); } catch (_) {}
    });
  }
  const MOCK = L.fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
  const P = await ctx.newPage();
  const errs = [];
  P.on('pageerror', (e) => errs.push(e.message));
  P.on('dialog', (d) => d.accept());
  if (engine === 'chromium') {
    const cdp = await ctx.newCDPSession(P);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top || 0, bottom: vp.bottom || 0, left: 0, right: 0 } });
  }
  await P.goto('http://localhost:' + PORT + '/game_tracker.html', { waitUntil: 'domcontentloaded' });
  await P.evaluate((inset) => {
    document.documentElement.style.setProperty('--tt-sat', inset.top + 'px');
    document.documentElement.style.setProperty('--tt-sab', inset.bottom + 'px');
    document.documentElement.style.setProperty('--tt-sat-c', (inset.top > 30 ? 100 : inset.top) + 'px');
  }, { top: vp.top || 0, bottom: vp.bottom || 0 });
  await P.waitForFunction(() => typeof window.__fireAuth === 'function');
  await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
  await L.sleep(1100);
  return { ctx, P, errs };
}

async function runViewport(browser, engine, vp) {
  const tag = engine + '-' + vp.n;
  const { ctx, P, errs } = await openPage(browser, vp, engine);

  // Teams: two teams marked Nertz in one round
  await startNertz(P, ['Ann', 'Bo', 'Cy', 'Di']);
  await P.click('#nz-mode-teams');
  await L.sleep(300);
  const mode = await P.evaluate(() => window.ScoreTracker.getState().currentGame.nertzMode);
  check(tag + ' switched to Teams', mode === 'teams', mode);
  await P.evaluate(() => window.scrollTo(0, 0));
  await L.sleep(80);
  await shot(P, 'nertz125_r2_header_' + tag + '.png');
  const teamCount = await P.evaluate(() => window.ScoreTracker.getState().currentGame.players.length);
  await enterScore(P, 0, 12, true);
  await P.click('#nz-roster .nz-row[data-idx="1"]');
  await L.sleep(80);
  await P.fill('#nz-net-input', '7');
  await P.evaluate(() => window.nzSyncPreview && nzSyncPreview());
  if ((await P.getAttribute('#nz-got-nertz-btn', 'aria-pressed')) !== 'true') await P.click('#nz-got-nertz-btn');
  await L.sleep(220);
  const pendingMarks = await P.evaluate(() => [...document.querySelectorAll('#nz-roster .nz-row.is-nertz-caller')].length);
  const got = await P.evaluate(() => {
    const btn = document.getElementById('nz-got-nertz-btn');
    const cs = getComputedStyle(btn);
    return { pressed: btn.getAttribute('aria-pressed'), color: cs.color, active: btn.classList.contains('is-active') };
  });
  check(tag + ' round entry shows two teams marked Nertz', pendingMarks >= 2, pendingMarks);
  check(tag + ' active Got Nertz label is dark on gold', got.pressed === 'true' && /rgb\(7,\s*18,\s*34\)/.test(got.color), got);
  await P.evaluate(() => window.scrollTo(0, 0));
  await L.sleep(80);
  await shot(P, 'nertz125_r2_round_two_teams_' + tag + '.png');
  await P.evaluate(() => (window.nzConfirmTap || window.nzConfirmRound)());
  await L.sleep(520);
  for (let i = 2; i < teamCount; i++) await enterScore(P, i, 3, false);
  const marks = await P.evaluate(() => {
    const g = window.ScoreTracker.getState().currentGame;
    const round = (g.rounds || [])[0] || {};
    return {
      n: g.players.length,
      scores: g.players.map((p) => p.score),
      calls: g.players.map((p) => p.nertzCalls),
      callers: (round.callerIdxs || []).slice(),
      badges: [...document.querySelectorAll('#nz-roster .nz-nertz-count-badge')].map((el) => el.textContent.trim()),
      roundCount: (g.rounds || []).length
    };
  });
  check(tag + ' two teams kept Nertz marks and scores', marks.roundCount === 1 && marks.calls[0] === 1 && marks.calls[1] === 1 && marks.scores[0] === 12 && marks.scores[1] === 7, marks);

  // Past-round edit sheet
  await P.evaluate(() => {
    const g = window.ScoreTracker.getState().currentGame;
    if (!g.nertzLogOpen && window.nzToggleHistory) nzToggleHistory();
    const row = document.querySelector('#nz-history-drawer .nz-hist-round');
    if (row) row.click();
  });
  await L.sleep(250);
  const sheetOpen = await P.evaluate(() => {
    const sheet = document.getElementById('v121-round-sheet');
    return !!(sheet && !sheet.hidden);
  });
  check(tag + ' past-round edit sheet opens', sheetOpen);
  const pre = await P.evaluate(() => [0, 1, 2].map((i) => {
    const el = document.getElementById('v121-nz-nertz-' + i);
    return el ? (el.getAttribute('aria-pressed') || String(!!el.checked)) : null;
  }));
  check(tag + ' edit sheet opens with Team 1 and Team 2 Nertz pre-checked', pre[0] === 'true' && pre[1] === 'true', pre);
  await shot(P, 'nertz125_r2_past_round_edit_' + tag + '.png');
  await P.click('#v121-nz-nertz-0');
  await P.click('#v121-nz-nertz-1');
  await L.sleep(80);
  await shot(P, 'nertz125_r2_past_round_edit_toggled_' + tag + '.png');
  await P.click('#v121-round-sheet .v121-save');
  await L.sleep(300);
  const afterEdit = await P.evaluate(() => {
    const g = window.ScoreTracker.getState().currentGame;
    return { calls: g.players.map((p) => p.nertzCalls), scores: g.players.map((p) => p.score) };
  });
  check(tag + ' past-round edit recomputed Nertz counts', afterEdit.calls[0] === 0 && afterEdit.calls[1] === 0 && afterEdit.scores[0] === 12, afterEdit);

  // Undo the edit
  await P.evaluate(() => window.TallyItRoundEdit && TallyItRoundEdit.undoEdit && TallyItRoundEdit.undoEdit());
  await L.sleep(200);
  const afterUndo = await P.evaluate(() => window.ScoreTracker.getState().currentGame.players.map((p) => p.nertzCalls));
  check(tag + ' undo restored Nertz counts', afterUndo[0] === 1 && afterUndo[1] === 1, afterUndo);

  // Team edit scroll
  await P.evaluate(() => window.scrollTo(0, 180));
  await L.sleep(80);
  const beforeOpen = await P.evaluate(() => window.scrollY);
  await shot(P, 'nertz125_r2_team_scroll_before_' + tag + '.png');
  await P.click('#nz-manage-teams');
  await L.sleep(200);
  const before = await P.evaluate(() => ({
    y: window.scrollY,
    sheet: (document.querySelector('#nz-sheet .nz-sheet-card') || {}).scrollTop || 0
  }));
  void beforeOpen;
  await P.evaluate(() => {
    const input = document.querySelector('#nz-sheet .nz-team-name');
    if (input) { input.focus(); input.value = 'Aces'; input.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await L.sleep(250);
  const after = await P.evaluate(() => ({
    y: window.scrollY,
    name: window.ScoreTracker.getState().currentGame.players[0].name,
    sheetOpen: !document.getElementById('nz-sheet').hidden
  }));
  check(tag + ' Manage Teams rename kept scrollY', Math.abs(after.y - before.y) <= 2 && after.name === 'Aces' && after.sheetOpen, { before, after });
  await shot(P, 'nertz125_r2_team_scroll_after_' + tag + '.png');
  L.fs.writeFileSync(path.join(OUT, 'nertz125_r2_team_edit_scroll_' + tag + '.json'), JSON.stringify({ before, after }, null, 2));

  // Keyboard-open visualViewport path
  await P.evaluate(() => {
    const input = document.querySelector('#nz-sheet .nz-team-name');
    if (input) input.focus();
    const vv = window.visualViewport;
    if (vv) {
      Object.defineProperty(vv, 'height', { configurable: true, get: () => Math.round(window.innerHeight * 0.55) });
      Object.defineProperty(vv, 'offsetTop', { configurable: true, get: () => 0 });
      vv.dispatchEvent(new Event('resize'));
    }
  });
  const kbBefore = await P.evaluate(() => window.scrollY);
  await P.evaluate(() => {
    const input = document.querySelector('#nz-sheet .nz-team-name');
    if (input) { input.value = 'Aces Club'; input.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await L.sleep(250);
  const kbAfter = await P.evaluate(() => window.scrollY);
  check(tag + ' team rename with keyboard viewport kept scrollY', Math.abs(kbAfter - kbBefore) <= 2, { kbBefore, kbAfter });
  await P.evaluate(() => {
    const vv = window.visualViewport;
    if (vv) {
      try { delete vv.height; delete vv.offsetTop; } catch (_) {}
      vv.dispatchEvent(new Event('resize'));
    }
    if (window.nzCloseSheet) nzCloseSheet();
  });

  // v117 Edit teams sheet
  await P.evaluate(() => window.scrollTo(0, 160));
  await P.evaluate(() => window.TallyItV117Teams && TallyItV117Teams.open(window.ScoreTracker.getState().currentGame));
  await L.sleep(200);
  const v117Before = await P.evaluate(() => window.scrollY);
  await P.evaluate(() => {
    const input = document.querySelector('#v117-team-sheet [data-rename="0"]');
    if (input) { input.focus(); input.value = 'North'; input.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await L.sleep(250);
  const v117After = await P.evaluate(() => ({
    y: window.scrollY,
    name: window.ScoreTracker.getState().currentGame.players[0].name,
    focus: document.activeElement && document.activeElement.getAttribute('data-rename')
  }));
  check(tag + ' v117 Edit teams rename kept scrollY', Math.abs(v117After.y - v117Before) <= 2 && v117After.name === 'North', { v117Before, v117After });
  await P.evaluate(() => window.TallyItV117Teams && TallyItV117Teams.close());

  // Finish and History detail
  await P.evaluate(() => {
    if (window.TallyItV117Teams && TallyItV117Teams.close) TallyItV117Teams.close();
    if (window.nzCloseSheet) nzCloseSheet();
    if (window.openEndGameModal) openEndGameModal();
  });
  await L.sleep(300);
  await P.evaluate(() => {
    const save = document.getElementById('btn-v21-end-save');
    if (save) save.click();
    else if (window.endGame) endGame();
  });
  await L.sleep(700);
  await P.evaluate(() => {
    const recap = document.querySelector('.v58-recap-sheet, #v58-recap, .v93-recap');
    if (recap) recap.remove();
    if (window.showView) showView('history');
  });
  await L.sleep(500);
  await P.evaluate(() => {
    const row = document.querySelector('.v27-hl-card, #history-list .history-item, .history-item');
    if (row) row.click();
  });
  await L.sleep(800);
  const hist = await P.evaluate(() => {
    const sheet = document.getElementById('v26-hist-sheet');
    return {
      open: !!(sheet && !sheet.hidden),
      text: (sheet && sheet.textContent) || '',
      calls: [...document.querySelectorAll('#v26-hist-sheet .v26-hist-members')].map((el) => el.textContent.trim())
    };
  });
  check(tag + ' History detail shows Nertz counts', hist.open && /Nertz/.test(hist.text), hist);
  await shot(P, 'nertz125_r2_history_detail_' + tag + '.png');
  await P.evaluate(() => {
    const edit = document.querySelector('#v26-hist-sheet [data-act="edit"]');
    if (edit) edit.click();
  });
  await L.sleep(400);
  const histEdit = await P.evaluate(() => {
    const sheet = document.getElementById('v26-hist-sheet');
    const boxes = [...document.querySelectorAll('#v26-hist-sheet input[data-k="nertz"]')].map((el) => el.checked);
    return { open: !!(sheet && !sheet.hidden), boxes, text: (sheet && sheet.textContent) || '' };
  });
  check(tag + ' History edit shows Nertz marks', histEdit.open && histEdit.boxes.filter(Boolean).length >= 2, histEdit);
  await shot(P, 'nertz125_r2_history_edit_' + tag + '.png');
  await P.evaluate(() => {
    if (window.TallyItV26History && TallyItV26History.close) TallyItV26History.close();
    const sheet = document.getElementById('v26-hist-sheet');
    if (sheet) { sheet.hidden = true; sheet.innerHTML = ''; }
    document.documentElement.style.removeProperty('overflow');
  });

  // Individual 3-4 player regression
  await startNertz(P, ['Ann', 'Bo', 'Cy']);
  const solo = await P.evaluate(() => {
    const g = window.ScoreTracker.getState().currentGame;
    return { mode: g.nertzMode, n: g.players.length, names: g.players.map((p) => p.name) };
  });
  check(tag + ' individual 3-player Nertz starts', solo.mode === 'solo' && solo.n >= 3, solo);
  const soloCount = await P.evaluate(() => window.ScoreTracker.getState().currentGame.players.length);
  await enterScore(P, 0, 9, true);
  await enterScore(P, 1, 4, false);
  await enterScore(P, 2, -3, true);
  for (let i = 3; i < soloCount; i++) await enterScore(P, i, 1, false);
  const soloRound = await P.evaluate(() => {
    const g = window.ScoreTracker.getState().currentGame;
    return { scores: g.players.map((p) => p.score), calls: g.players.map((p) => p.nertzCalls), n: g.players.length, rounds: (g.rounds || []).length };
  });
  check(tag + ' individual round allows two Nertz marks', soloRound.rounds === 1 && soloRound.calls.filter((c) => c === 1).length === 2 && soloRound.scores[0] === 9, soloRound);
  await shot(P, 'nertz125_r2_individual_' + tag + '.png');

  await startNertz(P, ['Ann', 'Bo', 'Cy', 'Di']);
  let four = await P.evaluate(() => window.ScoreTracker.getState().currentGame && window.ScoreTracker.getState().currentGame.players.length);
  if (!(four >= 4)) {
    await startNertz(P, ['Ann', 'Bo', 'Cy', 'Di']);
    four = await P.evaluate(() => window.ScoreTracker.getState().currentGame && window.ScoreTracker.getState().currentGame.players.length);
  }
  check(tag + ' individual 4-player Nertz starts', four >= 4, four);

  check(tag + ' no page errors', errs.length === 0, errs);
  await ctx.close();
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const engines = [];
  try {
    const wk = await webkit.launch({ headless: true });
    engines.push(['webkit', wk]);
  } catch (e) {
    console.log('WEBKIT unavailable', e && e.message);
  }
  const ch = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  engines.push(['chromium', ch]);

  for (const [engine, browser] of engines) {
    for (const vp of VPS) {
      try { await runViewport(browser, engine, vp); }
      catch (e) {
        failed++;
        console.log('FAIL', engine, vp.n, e && e.stack ? e.stack.split('\n').slice(0, 8).join(' | ') : e);
      }
    }
    await browser.close();
  }
  srv.close();
  L.fs.writeFileSync(path.join(OUT, 'nertz125_qa_results.txt'), results.join('\n') + '\nfailed=' + failed + '\n');
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

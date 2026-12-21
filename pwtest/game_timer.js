// Optional game timer: shared pill on every sampled game, start/pause/resume/reset, Log freeze, History duration,
// layout at iPhone 402, iPad portrait/landscape, and desktop. Uses lib262 CDP safe-area insets.
// Usage: cd pwtest && node game_timer.js
const path = require('path');
const fs = require('fs');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = +(process.env.PORT || 54449);
const OUT = process.env.OUT || path.join(__dirname, 'game_timer_shots');
const ART = process.env.ART || '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });
try { fs.mkdirSync(ART, { recursive: true }); } catch (_) {}

const GAMES = ['carcassonne', 'tickettoride', 'catan', 'flip7', 'euchre', 'hearts', 'other'];
const VPS = [
  { n: 'phone402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipadP', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'ipadL', w: 1180, h: 820, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 },
];
const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push(`${c ? 'PASS' : 'FAIL'} ${n}${!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 600) : ''}`);
  if (!c) failed++;
};

async function startGame(P, key) {
  await P.evaluate((k) => {
    if (window.showView) window.showView('new');
    if (window.selectGame) window.selectGame(k);
  }, key);
  await L.sleep(250);
  await P.evaluate(() => {
    const names = ['Rand', 'Audrey', 'Sam', 'Lee'];
    names.forEach((n) => {
      const inp = document.getElementById('new-player-name');
      if (inp) { inp.value = n; inp.dispatchEvent(new Event('input', { bubbles: true })); }
      if (window.addPlayer) window.addPlayer();
    });
    if (window.startGame) window.startGame();
  });
  await L.sleep(500);
}

async function probe(P) {
  return P.evaluate(() => {
    const pill = document.getElementById('tt-gt-pill');
    const wrap = document.getElementById('tt-gt');
    const reset = document.getElementById('tt-gt-reset');
    const tray = document.querySelector('#v262-ctl .v262-ctl-in');
    const fb = document.getElementById('tt-fb-chip');
    const r = pill ? pill.getBoundingClientRect() : null;
    const wr = wrap ? wrap.getBoundingClientRect() : null;
    const tr = tray ? tray.getBoundingClientRect() : null;
    const overlap = (a, b) => a && b && !(a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1);
    const dockBtns = [...document.querySelectorAll('#v262-ctl .v262-btn')].map((b) => b.textContent.trim());
    return {
      hidden: !wrap || wrap.hidden,
      label: pill ? (pill.querySelector('.tt-gt-lbl') || {}).textContent : '',
      aria: pill ? pill.getAttribute('aria-label') : '',
      w: r ? Math.round(r.width) : 0,
      h: r ? Math.round(r.height) : 0,
      top: r ? Math.round(r.top) : 0,
      resetHidden: !reset || reset.hidden,
      resetH: reset && !reset.hidden ? Math.round(reset.getBoundingClientRect().height) : 0,
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      dock: dockBtns.join('|'),
      overlapDock: overlap(wr, tr),
      overlapFb: fb && !fb.hidden ? overlap(wr, fb.getBoundingClientRect()) : false,
      overlapGame: (() => {
        const view = document.getElementById('view-active');
        const vr = view ? view.getBoundingClientRect() : { top: 0, bottom: innerHeight };
        for (const e of document.querySelectorAll('#view-active button, #view-active input, #view-active [role=button]')) {
          if (e.closest('#tt-gt')) continue;
          const r = e.getBoundingClientRect();
          const visTop = Math.max(r.top, vr.top), visBot = Math.min(r.bottom, vr.bottom);
          if (visBot - visTop < 2) continue;
          if (overlap(wr, { left: r.left, right: r.right, top: visTop, bottom: visBot })) return (e.id || e.className || '').toString().slice(0, 40);
        }
        return '';
      })(),
      cls: wrap ? wrap.className : '',
      tabular: pill ? getComputedStyle(pill.querySelector('.tt-gt-lbl')).fontVariantNumeric : '',
    };
  });
}

(async () => {
  const server = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  for (const vp of VPS) {
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    const T = (s) => `[${vp.n}] ${s}`;
    for (const game of GAMES) {
      await startGame(P, game);
      const idle = await probe(P);
      check(T(`${game}: timer pill visible`), !idle.hidden, idle);
      check(T(`${game}: idle label is Timer`), idle.label === 'Timer', idle);
      check(T(`${game}: pill tap target >= 44`), idle.w >= 44 && idle.h >= 44, idle);
      check(T(`${game}: no sideways scroll`), idle.scrollW === idle.innerW, idle);
      check(T(`${game}: dock still Undo|Leave|Log|Delete`), /Undo/.test(idle.dock) && /Leave/.test(idle.dock) && /Log/.test(idle.dock) && /Delete/.test(idle.dock), idle);
      check(T(`${game}: timer does not overlap dock`), !idle.overlapDock, idle);
      check(T(`${game}: timer does not overlap feedback`), !idle.overlapFb, idle);
      check(T(`${game}: timer does not overlap a scoring control`), !idle.overlapGame, idle);
      if (vp.n === 'phone402' || game === 'carcassonne' || game === 'catan') {
        const shot = `${vp.n}_${game}_idle.png`;
        await P.screenshot({ path: path.join(OUT, shot) });
        try { fs.copyFileSync(path.join(OUT, shot), path.join(ART, 'timer_' + shot)); } catch (_) {}
      }
      await P.evaluate(() => { if (window.discardGame) window.discardGame(); });
      await L.sleep(200);
    }

    await startGame(P, 'catan');
    await P.click('#tt-gt-pill');
    await L.sleep(1200);
    const running = await probe(P);
    check(T('catan: start shows a live clock'), /^\d+:\d{2}/.test(running.label), running);
    check(T('catan: running class'), /is-running/.test(running.cls), running);
    check(T('catan: tabular-nums'), /tabular-nums/.test(running.tabular), running);
    await P.screenshot({ path: path.join(OUT, `${vp.n}_catan_running.png`) });
    try { fs.copyFileSync(path.join(OUT, `${vp.n}_catan_running.png`), path.join(ART, `timer_${vp.n}_catan_running.png`)); } catch (_) {}

    await P.click('#tt-gt-pill');
    await L.sleep(200);
    const paused = await probe(P);
    check(T('catan: pause shows reset'), paused.resetHidden === false && paused.resetH >= 44, paused);
    check(T('catan: paused class'), /is-paused/.test(paused.cls), paused);
    const frozen = paused.label;
    await L.sleep(1100);
    const still = await probe(P);
    check(T('catan: paused clock does not tick'), still.label === frozen, { frozen, now: still.label });
    await P.screenshot({ path: path.join(OUT, `${vp.n}_catan_paused.png`) });
    try { fs.copyFileSync(path.join(OUT, `${vp.n}_catan_paused.png`), path.join(ART, `timer_${vp.n}_catan_paused.png`)); } catch (_) {}

    await P.click('#tt-gt-pill');
    await L.sleep(1100);
    const resumed = await probe(P);
    check(T('catan: resume ticks again'), resumed.label !== frozen && /is-running/.test(resumed.cls), resumed);

    await P.click('#v262-log');
    await L.sleep(300);
    const logRow = await P.evaluate(() => {
      const row = document.getElementById('tt-gt-log');
      const sheet = document.getElementById('v21-end-game-modal');
      return {
        sheetOpen: sheet && !sheet.hidden,
        rowHidden: !row || row.hidden,
        text: row ? row.textContent : '',
        timerHidden: document.documentElement.classList.contains('tt-sheet-open'),
      };
    });
    check(T('catan: Log sheet opens'), logRow.sheetOpen, logRow);
    check(T('catan: Log sheet shows duration row'), !logRow.rowHidden && /Game duration:/.test(logRow.text), logRow);
    await P.screenshot({ path: path.join(OUT, `${vp.n}_catan_log.png`) });
    try { fs.copyFileSync(path.join(OUT, `${vp.n}_catan_log.png`), path.join(ART, `timer_${vp.n}_catan_log.png`)); } catch (_) {}

    await P.evaluate(() => { if (window.TallyLogSheet) window.TallyLogSheet.keepPlaying(); });
    await L.sleep(250);
    const afterKeep = await probe(P);
    check(T('catan: Keep playing leaves timer paused'), /is-paused/.test(afterKeep.cls), afterKeep);

    await P.click('#v262-log');
    await L.sleep(250);
    await P.evaluate(() => { if (window.TallyLogSheet) window.TallyLogSheet.logGame(); });
    await L.sleep(700);
    const hist = await P.evaluate(() => {
      const chip = document.querySelector('#view-history .tt-gt-chip, .v27-hl-card .tt-gt-chip');
      const s = window.ScoreTracker && ScoreTracker.getState && ScoreTracker.getState();
      const rec = s && s.history && s.history[0];
      return {
        chip: chip ? chip.textContent : '',
        duration: rec && (rec.duration_seconds || (rec.meta && rec.meta.duration_seconds) || 0),
        view: s && s.currentView,
      };
    });
    check(T('catan: logged game saved duration_seconds'), hist.duration > 0, hist);
    check(T('catan: History list shows duration'), !!hist.chip, hist);
    await P.screenshot({ path: path.join(OUT, `${vp.n}_history.png`) });
    try { fs.copyFileSync(path.join(OUT, `${vp.n}_history.png`), path.join(ART, `timer_${vp.n}_history.png`)); } catch (_) {}

    const card = await P.$('.v27-hl-card');
    if (card) {
      await card.click();
      await L.sleep(400);
      const detail = await P.evaluate(() => {
        const chip = document.querySelector('#v26-hist-sheet .tt-gt-chip');
        return { chip: chip ? chip.textContent : '', open: !!(document.getElementById('v26-hist-sheet') && !document.getElementById('v26-hist-sheet').hidden) };
      });
      check(T('catan: History detail shows duration'), detail.open && !!detail.chip, detail);
      await P.screenshot({ path: path.join(OUT, `${vp.n}_history_detail.png`) });
      try { fs.copyFileSync(path.join(OUT, `${vp.n}_history_detail.png`), path.join(ART, `timer_${vp.n}_history_detail.png`)); } catch (_) {}
    }

    check(T('no page errors'), errs.length === 0, errs.slice(0, 6));
    await ctx.close();
  }
  await b.close();
  server.close();
  console.log(results.join('\n'));
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

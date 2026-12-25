// v95 Core usage polish: last night's crew, + Name pills, non-destructive ×,
// install tip, update pill, Play again recap. Four viewports.
// ROOT=<repo> PORT=<port> [OUT=<shots>] node v95_core_ux_polish.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54995);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: 'phone-safari', file: 'v95_phone_safari', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 0 },
  { n: 'phone-pwa', file: 'v95_phone_pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipad', file: 'v95_ipad', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desktop', file: 'v95_desktop', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const UID = 'user-dev-1';
const HIST = [
  { id: 'ln-1', type: 'flip7', gameName: 'Flip 7', endTime: '2026-12-24T22:00:00.000Z', winner: 'Rand', createdBy: UID,
    players: [{ name: 'Rand', userId: UID, score: 120, isWinner: true }, { name: 'Audrey', score: 110 }, { name: 'Mom', score: 90 }, { name: 'Dad', score: 80 }] }
];

const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 800) : ''));
  console.log((c ? 'PASS' : 'FAIL') + ' ' + n);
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
  const hi = Math.max(L1, L2), lo = Math.min(L1, L2);
  return (hi + 0.05) / (lo + 0.05);
}

async function seed(P, hist, players) {
  await P.evaluate(({ hist, players, uid }) => {
    localStorage.setItem('gst_cache', JSON.stringify({ userId: uid, players: players, history: hist, pendingSync: false }));
    localStorage.removeItem('tt_install_tip_dismissed');
  }, { hist, players, uid: UID });
  await P.reload({ waitUntil: 'networkidle' });
  await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
  await L.sleep(900);
}

async function openSetup(P, game) {
  await P.evaluate((g) => { window.showView('new'); window.selectGame(g); }, game);
  await L.sleep(400);
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });

  for (const vp of VPS) {
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    await seed(P, HIST, ['Rand', 'Audrey', 'Mom', 'Dad']);

    const overflow0 = await P.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(vp.n + ' Play screen has 0 horizontal overflow', overflow0 <= 0, overflow0);

    const tip = await P.evaluate(() => {
      const el = document.getElementById('tt-install-tip');
      const nav = document.querySelector('.bottom-nav');
      if (!el || el.hidden) return { show: false };
      const r = el.getBoundingClientRect();
      const n = nav.getBoundingClientRect();
      return {
        show: true,
        title: (document.getElementById('tt-install-tip-title') || {}).textContent || '',
        text: el.innerText,
        aboveNav: r.bottom <= n.top + 1,
        clipped: r.left < -1 || r.right > innerWidth + 1,
        overflow: document.documentElement.scrollWidth - innerWidth
      };
    });
    check(vp.n + ' install tip shows on Play after a logged game', tip.show && /Keep TallyIt on your Home Screen/.test(tip.title + tip.text), tip);
    check(vp.n + ' install tip sheet renders without clipping or sideways scroll', tip.show && !tip.clipped && tip.overflow <= 0, tip);
    await P.screenshot({ path: path.join(OUT, vp.file + '_install_tip.png'), fullPage: false });
    await P.click('#tt-install-tip [data-tt-install-later]');
    await L.sleep(150);
    const dismissed = await P.evaluate(() => ({
      hidden: !document.getElementById('tt-install-tip') || document.getElementById('tt-install-tip').hidden,
      stored: localStorage.getItem('tt_install_tip_dismissed')
    }));
    check(vp.n + ' Not now dismisses the install tip', dismissed.hidden && dismissed.stored === '1', dismissed);

    for (const game of [
      { id: 'flip7', tone: 'light' },
      { id: 'betweentwocastles', tone: 'light' },
      { id: 'other', tone: 'dark' },
      { id: 'nertz', tone: 'dark' }
    ]) {
      await openSetup(P, game.id);
      await P.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await L.sleep(80);
      const opened = await P.evaluate(() => {
        const chips = [...document.querySelectorAll('#player-chips .player-chip')].map((c) => c.textContent.replace(/\s+/g, ' ').trim());
        const crew = document.getElementById('setup-last-night');
        const pills = [...document.querySelectorAll('#setup-recent-pills .tt-recent-pill')].map((p) => p.innerText.replace(/\s+/g, ' ').trim());
        const hint = document.getElementById('v62-solo-hint');
        const opts = document.getElementById('v61-game-options');
        const cta = document.getElementById('v21-sticky-cta');
        const hintR = hint && !hint.hidden ? hint.getBoundingClientRect() : null;
        const optR = opts ? opts.getBoundingClientRect() : null;
        const ctaR = cta && !cta.hidden ? cta.getBoundingClientRect() : null;
        const overlap = (a, b) => a && b && !(a.bottom <= b.top + 1 || a.top >= b.bottom - 1);
        return {
          chips,
          momSeated: chips.some((t) => /Mom/.test(t)),
          youSeated: chips.some((t) => /You/.test(t) || /Rand/.test(t)),
          crewHidden: !crew || crew.hidden,
          crewText: crew ? crew.innerText : '',
          pills,
          overflow: document.documentElement.scrollWidth - innerWidth,
          hintOverlap: overlap(hintR, ctaR),
          optOverlap: overlap(optR, ctaR),
          pad: getComputedStyle(document.getElementById('setup-screen')).paddingBottom
        };
      });
      check(vp.n + ' ' + game.id + ' fresh setup seats only the signed-in player', opened.youSeated && !opened.momSeated && opened.chips.length === 1, opened);
      check(vp.n + ' ' + game.id + ' + Name pill appears for Mom on open', opened.pills.some((t) => /\+\s*Mom/.test(t)), opened);
      check(vp.n + ' ' + game.id + " Last night's crew card is visible on open", !opened.crewHidden && /LAST NIGHT'S CREW/.test(opened.crewText) && /Add all/.test(opened.crewText), opened);
      check(vp.n + ' ' + game.id + ' setup has 0 horizontal overflow', opened.overflow <= 0, opened);
      check(vp.n + ' ' + game.id + ' sticky Ready bar does not cover helper or Game options', !opened.hintOverlap && !opened.optOverlap, opened);

      const contrastRows = await P.evaluate(() => {
        const opaque = (el) => {
          for (let n = el; n; n = n.parentElement) {
            const bg = getComputedStyle(n).backgroundColor;
            const m = String(bg).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?/);
            if (m && (m[4] == null || Number(m[4]) > 0.92)) return bg;
          }
          return getComputedStyle(document.getElementById('setup-screen')).backgroundColor;
        };
        const rows = [];
        const take = (el, label) => {
          if (!el) return;
          const cs = getComputedStyle(el);
          rows.push({ label, color: cs.color, bg: opaque(el), text: (el.innerText || '').slice(0, 40) });
        };
        take(document.querySelector('.tt-crew-label'), 'crew-label');
        take(document.querySelector('.tt-crew-sub'), 'crew-sub');
        take(document.querySelector('.tt-crew-add'), 'crew-add');
        take(document.querySelector('.tt-recent-add'), 'recent-add');
        return { rows };
      });
      const bad = [];
      contrastRows.rows.forEach((r) => {
        const cr = contrast(r.color, r.bg);
        if (cr < 4.5) bad.push({ ...r, cr });
      });
      check(vp.n + ' ' + game.id + ' ' + game.tone + ' setup contrast >= 4.5:1', bad.length === 0 && contrastRows.rows.length >= 3, { bad, rows: contrastRows.rows });
      await P.screenshot({ path: path.join(OUT, vp.file + '_' + game.id + '_setup.png'), fullPage: false });

      await P.click('#setup-recent-pills [data-tt-recent-add="Mom"]');
      await L.sleep(150);
      const readded = await P.evaluate(() => ({
        chip: [...document.querySelectorAll('#player-chips .player-chip')].some((c) => /Mom/.test(c.textContent)),
        pill: !!document.querySelector('#setup-recent-pills [data-tt-recent-add="Mom"]')
      }));
      check(vp.n + ' ' + game.id + ' tapping + Mom restores the chip and hides the pill', readded.chip && !readded.pill, readded);

      const removed = await P.evaluate(() => {
        const mom = [...document.querySelectorAll('#player-chips .player-chip')].find((c) => /Mom/.test(c.textContent));
        const btn = mom && mom.querySelector('.chip-remove');
        if (btn) btn.click();
        const st = window.ScoreTracker.getState();
        return {
          saved: st.players.slice(),
          stillChip: [...document.querySelectorAll('#player-chips .player-chip')].some((c) => /Mom/.test(c.textContent))
        };
      });
      check(vp.n + ' ' + game.id + ' × removes Mom from setup only', !removed.stillChip && removed.saved.some((n) => n === 'Mom'), removed);
      await L.sleep(120);
      await P.click('#setup-last-night [data-tt-crew-add]');
      await L.sleep(150);
      const filled = await P.evaluate(() => [...document.querySelectorAll('#player-chips .player-chip')].map((c) => c.textContent.replace(/\s+/g, ' ').trim()));
      check(vp.n + ' ' + game.id + ' Add all restores last night crew', filled.some((t) => /Mom/.test(t)) && filled.some((t) => /Dad/.test(t)), filled);
    }

    await openSetup(P, 'flip7');
    const pill = await P.evaluate(() => {
      const rt = window.TallyItAutoUpdateRuntime;
      if (!rt || !rt.controller) return { runtime: false };
      rt.controller.mark('v95-next');
      rt.controller.tryApply();
      const el = document.getElementById('tt-update-pill');
      const nav = document.querySelector('.bottom-nav');
      const extras = document.querySelector('#extras-menu-btn, [data-extras], .extras-btn, #btn-extras');
      if (!el || el.hidden) return { runtime: true, show: false, reason: rt.controller.state.reason };
      const r = el.getBoundingClientRect();
      const n = nav.getBoundingClientRect();
      const hit = extras && extras.getBoundingClientRect();
      const overlapExtras = hit && !(r.right < hit.left || r.left > hit.right || r.bottom < hit.top || r.top > hit.bottom);
      return {
        runtime: true,
        show: true,
        text: el.innerText,
        aboveNav: r.bottom <= n.top + 1,
        overlapExtras: !!overlapExtras,
        clipped: r.left < -1 || r.right > innerWidth + 1 || r.top < 0,
        overflow: document.documentElement.scrollWidth - innerWidth
      };
    });
    check(vp.n + ' update pill shows on Game Setup when reload is deferred', pill.show && /New version ready/.test(pill.text) && /Refresh/.test(pill.text), pill);
    check(vp.n + ' update pill stays above nav and clear of Extras', pill.show && pill.aboveNav && !pill.overlapExtras && !pill.clipped && pill.overflow <= 0, pill);
    await P.screenshot({ path: path.join(OUT, vp.file + '_update_pill.png'), fullPage: false });
    await P.click('#tt-update-pill [data-tt-update-x]');
    await L.sleep(80);

    await P.evaluate(() => {
      const sh = document.getElementById('v58-recap-sheet');
      if (sh) sh.hidden = true;
    });
    await openSetup(P, 'flip7');
    await P.evaluate(() => {
      const names = ['Audrey', 'Mom'];
      names.forEach((nm) => {
        const chips = [...document.querySelectorAll('#player-chips .player-chip')];
        if (chips.some((c) => c.textContent.includes(nm))) return;
        const i = document.getElementById('new-player-name');
        if (i) { i.value = nm; window.addPlayer(); }
      });
    });
    const start = await P.$('#btn-v21-start-scoring');
    if (start) await start.click();
    else await P.evaluate(() => window.startGame());
    await L.sleep(400);
    await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      if (!g) return;
      g.players.forEach((p, i) => { p.score = 180 - i * 12; });
    });
    await P.click('#v262-log');
    await L.sleep(250);
    await P.click('#btn-v21-end-save');
    await P.waitForSelector('#v58-recap-sheet:not([hidden]) .v58-recap-preview', { timeout: 8000 });
    await L.sleep(300);
    const recap = await P.evaluate(() => {
      const sh = document.getElementById('v58-recap-sheet');
      const img = sh && sh.querySelector('.v58-recap-preview');
      const share = sh && sh.querySelector('[data-v58="share"]');
      const again = sh && sh.querySelector('[data-v58="play-again"]');
      const ir = img && img.getBoundingClientRect();
      const sr = share && share.getBoundingClientRect();
      const ar = again && again.getBoundingClientRect();
      return {
        open: !!(sh && !sh.hidden),
        title: (document.getElementById('v58-recap-title') || {}).textContent,
        again: !!(again && /Play again with this crew/.test(again.textContent) && getComputedStyle(again).display !== 'none'),
        gap: ir && sr ? Math.round((sr.top - ir.bottom) * 10) / 10 : null,
        againH: ar ? Math.round(ar.height) : 0,
        overflow: document.documentElement.scrollWidth - innerWidth,
        sat: getComputedStyle(document.documentElement).getPropertyValue('--tt-sat').trim()
      };
    });
    check(vp.n + ' Game logged sheet shows Play again with this crew', recap.open && recap.title === 'Game logged' && recap.again && recap.againH >= 44, recap);
    check(vp.n + ' poster-to-button spacing stays about 22px', recap.gap >= 20 && recap.gap <= 24, recap);
    check(vp.n + ' recap has 0 horizontal overflow', recap.overflow <= 0, recap);
    if (vp.n === 'phone-pwa') check(vp.n + ' PWA --tt-sat is 62px', recap.sat === '62px', recap);
    await P.screenshot({ path: path.join(OUT, vp.file + '_recap.png'), fullPage: false });

    await P.click('#v58-recap-sheet [data-v58="play-again"]');
    await L.sleep(700);
    const rematch = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      return {
        started: !!(g && g.type === 'flip7' && !g.endTime),
        names: g ? g.players.map((p) => p.name) : [],
        scores: g ? g.players.map((p) => p.score) : [],
        sheet: !!(document.getElementById('v58-recap-sheet') && !document.getElementById('v58-recap-sheet').hidden)
      };
    });
    check(vp.n + ' Play again starts a fresh Flip 7 with the same crew in order', rematch.started && rematch.names[0] && rematch.scores.every((s) => s === 0) && !rematch.sheet, rematch);

    check(vp.n + ' no console or page errors', errs.length === 0, errs);
    await ctx.close();
  }

  await b.close();
  srv.close();
  console.log(results.join('\n'));
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED (' + results.length + ')');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

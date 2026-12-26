// Euchre baize score tracker: 3 viewports + Play tile.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node euchre_ui.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54493);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });
const VPS = L.VPS.filter((v) => ['phone402', 'ipadP', 'desk'].includes(v.n));
const SHOT = { phone402: 'euchre_phone402.png', ipadP: 'euchre_ipadP.png', desk: 'euchre_desk1440.png' };
const res = [];
let fails = 0;
const check = (n, c, x) => { res.push((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + JSON.stringify(x).slice(0, 500))); if (!c) fails++; };

async function addPlayer(P, name) {
  const has = await P.evaluate((n) => [...document.querySelectorAll('#player-chips .player-chip')].some((c) => c.textContent.includes(n)), name);
  if (!has) {
    await P.fill('#new-player-name', name);
    await P.click('#btn-add-player');
    await L.sleep(140);
  }
}

async function scoreUntil(P, a, b) {
  for (let i = 0; i < 24; i++) {
    const s = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      return g && g.eu ? g.eu.scores.slice() : [0, 0];
    });
    if (s[0] >= a && s[1] >= b) return s;
    if (s[0] < a) await P.click(s[0] + 2 <= a ? '#eu-t0-p2' : '#eu-t0-p1');
    else await P.click(s[1] + 2 <= b ? '#eu-t1-p2' : '#eu-t1-p1');
    await L.sleep(80);
  }
  return P.evaluate(() => window.ScoreTracker.getState().currentGame.eu.scores.slice());
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  for (const vp of VPS) {
    const T = (s) => `[${vp.n}] ${s}`;
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    const net = [];
    P.on('response', (r) => { if (r.status() >= 400) net.push(r.status() + ' ' + r.url()); });
    P.on('requestfailed', (r) => net.push('failed ' + r.url() + ' ' + ((r.failure() && r.failure().errorText) || '')));
    const overflow = () => P.evaluate(() => document.documentElement.scrollWidth === innerWidth);

    await P.evaluate(() => window.showView('new'));
    await L.sleep(400);
    const tile = await P.evaluate(() => {
      const c = document.querySelector('#game-grid .game-card[data-game="euchre"]');
      const im = c && c.querySelector('img.game-art');
      const fav = c && c.querySelector('.v26-fav-btn, .game-fav-btn');
      const cue = c && c.querySelector('.v21-tile-cue');
      const cr = c && c.getBoundingClientRect();
      const hit = (el) => {
        if (!el || !cr) return true;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.left >= cr.left - 1 && r.right <= cr.right + 1 && r.top >= cr.top - 1 && r.bottom <= cr.bottom + 1;
      };
      const favVis = !!(fav && getComputedStyle(fav).display !== 'none' && fav.getClientRects().length);
      return {
        ok: !!(im && im.complete && im.naturalWidth > 0),
        src: im && im.getAttribute('src'),
        overlay: c && c.querySelector('.overlay') && c.querySelector('.overlay').textContent.trim(),
        favHidden: !favVis,
        cueOk: !cue || getComputedStyle(cue).display === 'none' || hit(cue)
      };
    });
    check(T('Play tile loads euchre_tile.webp'), tile.ok && tile.src === 'assets/euchre/euchre_tile.webp' && tile.overlay === 'Euchre', tile);
    check(T('Play tile has clean box art and chevron stays inside the card'), tile.favHidden && tile.cueOk, tile);
    await P.evaluate(() => { const c = document.querySelector('#game-grid .game-card[data-game="euchre"]'); if (c) c.scrollIntoView({ block: 'center' }); });
    await L.sleep(200);
    if (vp.n === 'phone402') await P.screenshot({ path: `${OUT}/euchre_play_tile.png`, fullPage: false });
    check(T('Play has no sideways scroll'), await overflow());

    await P.click('#game-grid .game-card[data-game="euchre"]');
    await L.sleep(400);
    await addPlayer(P, 'Rand');
    await addPlayer(P, 'Audrey');
    await addPlayer(P, 'Alex');
    await addPlayer(P, 'Sam');
    const setup = await P.evaluate(() => ({
      cls: document.getElementById('setup-screen').className,
      pairs: (document.querySelector('#eu-setup .eu-setup-pairs') || {}).textContent || '',
      pills: [...document.querySelectorAll('#eu-setup .eu-setup-pill')].map((b) => b.textContent.trim()),
      stick: !!document.getElementById('eu-setup-stick'),
      dealer: document.querySelectorAll('#eu-setup .eu-setup-dealer').length
    }));
    check(T('Setup shows partnerships and Race to 10/11/15 only'),
      /setup-theme-euchre/.test(setup.cls) && /Rand/.test(setup.pairs) && setup.pills.join(',') === '10,11,15' && !setup.stick && setup.dealer === 0, setup);
    check(T('Setup has no sideways scroll'), await overflow());
    if (vp.n === 'phone402') {
      const clear = await P.evaluate(() => {
        const opts = document.getElementById('v61-game-options').getBoundingClientRect();
        const cta = document.getElementById('v21-sticky-cta').getBoundingClientRect();
        const meta = getComputedStyle(document.getElementById('v21-cta-meta')).color;
        return { optsBottom: opts.bottom, ctaTop: cta.top, meta };
      });
      check(T('Phone setup Game options clears the Start Scoring bar'), clear.optsBottom <= clear.ctaTop - 2, clear);
      check(T('Setup status text is light cream'), /247,\s*241,\s*228/.test(clear.meta), clear);
    }
    const SETUP_SHOT = { phone402: 'euchre_setup_phone402.png', ipadP: 'euchre_setup_ipadP.png', desk: 'euchre_setup_desk1440.png' };
    await P.screenshot({ path: `${OUT}/${SETUP_SHOT[vp.n]}`, fullPage: false });

    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    const started = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const header = document.querySelector('.app-header').getBoundingClientRect();
      return {
        view: document.querySelector('.view.active') && document.querySelector('.view.active').id,
        body: document.body.className,
        type: g && g.type,
        scores: g && g.eu && g.eu.scores,
        title: (document.querySelector('.eu-title') || {}).textContent,
        trump: !!document.getElementById('eu-trump-spades'),
        cube: !!document.getElementById('eu-cube'),
        maker: !!document.getElementById('eu-maker-0'),
        headerW: Math.round(header.width),
        vw: innerWidth
      };
    });
    check(T('Tracker opens simplified Euchre baize table'), started.view === 'view-active' && /theme-euchre/.test(started.body) && started.type === 'euchre' && started.title === 'EUCHRE' && !started.trump && !started.cube && !started.maker, started);
    check(T('Header spans the viewport'), started.headerW >= started.vw - 2, started);
    check(T('Tracker has no sideways scroll'), await overflow());

    const before = await P.evaluate(() => window.ScoreTracker.getState().currentGame.eu.scores.slice());
    await P.click('#eu-t1-p2');
    await L.sleep(120);
    const after = await P.evaluate(() => window.ScoreTracker.getState().currentGame.eu.scores.slice());
    check(T('+2 on team 2 adds two points'), after[0] === before[0] && after[1] === before[1] + 2, { before, after });

    await P.click('#v262-undo');
    await L.sleep(150);
    const undone = await P.evaluate(() => window.ScoreTracker.getState().currentGame.eu.scores.slice());
    check(T('Undo reverts the hand cleanly'), undone[0] === before[0] && undone[1] === before[1], undone);

    await scoreUntil(P, 7, 5);
    await L.sleep(150);
    const mid = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame.eu;
      const cards = document.getElementById('eu-scores').getBoundingClientRect();
      const recent = document.getElementById('eu-recent');
      const dock = document.getElementById('v262-ctl').getBoundingClientRect();
      const nav = document.querySelector('.bottom-nav').getBoundingClientRect();
      const c0 = document.getElementById('eu-team-0').getBoundingClientRect();
      const c1 = document.getElementById('eu-team-1').getBoundingClientRect();
      const shell = document.getElementById('eu-shell').getBoundingClientRect();
      return {
        scores: g.scores.slice(),
        names: [document.getElementById('eu-team-0-name').textContent, document.getElementById('eu-team-1-name').textContent],
        recent: recent && !recent.hidden ? recent.textContent : '',
        overlap: Math.max(cards.bottom, recent && !recent.hidden ? recent.getBoundingClientRect().bottom : 0) > dock.top + 1,
        dockNav: dock.bottom > nav.top + 2,
        stacked: c1.top >= c0.bottom - 2,
        side: Math.abs(c0.top - c1.top) < 8 && c1.left >= c0.right - 2,
        shellW: Math.round(shell.width)
      };
    });
    check(T('Mid-game shows Rand & Audrey vs Alex & Sam'), mid.scores[0] >= 7 && mid.scores[1] >= 5 && /Rand/.test(mid.names[0]) && /Alex/.test(mid.names[1]), mid);
    check(T('Recent hands strip is visible'), /H\d/.test(mid.recent), mid);
    if (vp.n === 'phone402') {
      const recentFit = await P.evaluate(() => {
        const recent = document.getElementById('eu-recent').getBoundingClientRect();
        const view = document.getElementById('view-active').getBoundingClientRect();
        return { recentBottom: recent.bottom, viewBottom: view.bottom };
      });
      check(T('Phone recent hands strip stays above the fold'), recentFit.recentBottom <= recentFit.viewBottom + 1, recentFit);
    }
    if (vp.n === 'phone402') {
      const rail = await P.evaluate(() => {
        const header = document.querySelector('.app-header').getBoundingClientRect();
        const btn = document.querySelector('.v20-hmenu-btn').getBoundingClientRect();
        const parlor = document.querySelector('.eu-parlor').getBoundingClientRect();
        const crest = document.querySelector('.eu-crest').getBoundingClientRect();
        const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
        return { headerH: header.height, headerTop: header.top, btnTop: btn.top, sat, jacks: crest.top - parlor.top };
      });
      check(T('Phone tracker rail is a thin band at the top'), rail.headerTop <= 1 && rail.headerH <= 68 + rail.sat && rail.btnTop >= rail.sat, rail);
      check(T('Phone Bowers stand above the EUCHRE ribbon'), rail.jacks >= 100, rail);
    }
    if (vp.n === 'phone402') check(T('Phone stacks the two scorecards'), mid.stacked, mid);
    else check(T('Tablet and desktop place scorecards side by side'), mid.side && mid.shellW > 560, mid);
    check(T('Scorecards do not overlap the dock'), !mid.overlap && !mid.dockNav, mid);
    await P.screenshot({ path: `${OUT}/${SHOT[vp.n]}`, fullPage: false });
    check(T('Score screen has no sideways scroll'), await overflow());
    if (vp.n === 'phone402') {
      await scoreUntil(P, 10, 5);
      await L.sleep(200);
      const win = await P.evaluate(() => {
        const el = document.getElementById('eu-win');
        const view = document.getElementById('view-active').getBoundingClientRect();
        const r = el.getBoundingClientRect();
        const text = document.getElementById('eu-win-text').getBoundingClientRect();
        const crest = document.querySelector('.eu-crest').getBoundingClientRect();
        const team2 = document.getElementById('eu-team-1').getBoundingClientRect();
        const btn = document.getElementById('eu-t1-p4').getBoundingClientRect();
        return { hidden: el.hidden, text: el.textContent, top: r.top, bottom: r.bottom, viewBottom: view.bottom, textTop: text.top, crestBottom: crest.bottom, team2Bottom: team2.bottom, btnBottom: btn.bottom };
      });
      check(T('Winner banner is on screen at 10-5'), !win.hidden && /win the race to 10/.test(win.text) && win.top >= 0 && win.bottom <= win.viewBottom + 1 && win.textTop >= win.crestBottom + 2, win);
      check(T('Team 2 buttons stay above the fold at 10-5'), win.team2Bottom <= win.viewBottom + 1 && win.btnBottom <= win.viewBottom + 1, win);
      await P.screenshot({ path: `${OUT}/euchre_win_phone402.png`, fullPage: false });
    }
    const pageErrs = errs.filter((e) => !/favicon|Download the React DevTools/i.test(e));
    check(T('Zero console or page errors'), pageErrs.length === 0, pageErrs);
    check(T('Zero network errors'), net.length === 0, net);
    await ctx.close();
  }
  await b.close();
  srv.close();
  console.log(res.join('\n'));
  console.log(fails ? `\n${fails} failed` : '\nall passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

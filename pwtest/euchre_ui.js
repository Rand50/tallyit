// Euchre Option B UI suite: lakeside table, trump cube, 3 viewports.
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
    if (s[0] < a) {
      await P.click('#eu-maker-0');
      await P.click(s[0] + 2 <= a ? '#eu-btn-march' : '#eu-btn-made');
    } else {
      await P.click('#eu-maker-1');
      await P.click(s[1] + 2 <= b ? '#eu-btn-march' : '#eu-btn-made');
    }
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
      const fav = c && c.querySelector('.v26-fav-btn');
      const cue = c && c.querySelector('.v21-tile-cue');
      const cr = c && c.getBoundingClientRect();
      const hit = (el) => {
        if (!el || !cr) return true;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.left >= cr.left - 1 && r.right <= cr.right + 1 && r.top >= cr.top - 1 && r.bottom <= cr.bottom + 1;
      };
      return {
        ok: !!(im && im.complete && im.naturalWidth > 0),
        src: im && im.getAttribute('src'),
        overlay: c && c.querySelector('.overlay') && c.querySelector('.overlay').textContent.trim(),
        favOk: hit(fav),
        cueOk: hit(cue)
      };
    });
    check(T('Play tile loads euchre_tile.webp'), tile.ok && tile.src === 'assets/euchre/euchre_tile.webp' && tile.overlay === 'Euchre', tile);
    check(T('Play tile heart and chevron sit inside the card'), tile.favOk && tile.cueOk, tile);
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
      stick: (document.getElementById('eu-setup-stick') || {}).textContent || ''
    }));
    check(T('Setup uses setup-theme-euchre with pair labels, 10/11/15, Stick the Dealer on'),
      /setup-theme-euchre/.test(setup.cls) && /Rand/.test(setup.pairs) && setup.pills.join(',') === '10,11,15' && /On/.test(setup.stick), setup);
    check(T('Setup has no sideways scroll'), await overflow());

    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    const started = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const bgs = [...document.querySelectorAll('#eu-shell .eu-backdrop')];
      const bg = bgs.find((im) => im.offsetParent !== null || getComputedStyle(im).display !== 'none') || bgs[0];
      const cube = document.querySelector('#eu-shell .eu-cube-art');
      return {
        view: document.querySelector('.view.active') && document.querySelector('.view.active').id,
        body: document.body.className,
        type: g && g.type,
        scores: g && g.eu && g.eu.scores,
        bg: bg && bg.naturalWidth,
        bgSrc: bg && bg.getAttribute('src'),
        cube: cube && cube.naturalWidth,
        title: (document.querySelector('.eu-title') || {}).textContent
      };
    });
    check(T('Tracker opens Euchre lakeside table'), started.view === 'view-active' && /theme-euchre/.test(started.body) && started.type === 'euchre' && started.title === 'EUCHRE', started);
    check(T('Lakeside background and trump cube load'), started.bg > 0 && started.cube > 0, started);
    check(T('Tracker has no sideways scroll'), await overflow());

    await P.click('#eu-trump-hearts');
    await L.sleep(120);
    const trump = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const use = document.querySelector('#eu-cube-suit use');
      return { trump: g.eu.trump, href: use && use.getAttribute('href'), cls: document.getElementById('eu-cube-suit').getAttribute('class') };
    });
    check(T('Tapping Hearts updates the 3D cube suit'), trump.trump === 'hearts' && trump.href === '#eu-suit-hearts' && /hearts/.test(trump.cls), trump);

    await P.click('#eu-trump-spades');
    await P.click('#eu-maker-0');
    const beforeEuchre = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame.eu;
      return { scores: g.scores.slice(), dealer: g.dealerIndex, hand: g.hand };
    });
    await P.click('#eu-btn-euchred');
    await L.sleep(120);
    const afterEuchre = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame.eu;
      return { scores: g.scores.slice(), dealer: g.dealerIndex, hand: g.hand };
    });
    check(T('+2 Euchred credits the defending team and rotates the dealer'),
      afterEuchre.scores[0] === beforeEuchre.scores[0] && afterEuchre.scores[1] === beforeEuchre.scores[1] + 2 && afterEuchre.dealer === (beforeEuchre.dealer + 1) % 4 && afterEuchre.hand === beforeEuchre.hand + 1,
      { beforeEuchre, afterEuchre });

    await P.click('#v262-undo');
    await L.sleep(150);
    const undone = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame.eu;
      return { scores: g.scores.slice(), dealer: g.dealerIndex, hand: g.hand };
    });
    check(T('Undo reverts the euchre cleanly'), undone.scores[0] === beforeEuchre.scores[0] && undone.scores[1] === beforeEuchre.scores[1] && undone.dealer === beforeEuchre.dealer && undone.hand === beforeEuchre.hand, undone);

    await scoreUntil(P, 7, 5);
    await P.click('#eu-trump-spades');
    await P.click('#eu-maker-0');
    await L.sleep(150);
    const mid = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame.eu;
      const hand = document.getElementById('eu-hand').getBoundingClientRect();
      const dock = document.getElementById('v262-ctl').getBoundingClientRect();
      const nav = document.querySelector('.bottom-nav').getBoundingClientRect();
      return {
        scores: g.scores.slice(),
        trump: g.trump,
        names: [document.getElementById('eu-team-0-name').textContent, document.getElementById('eu-team-1-name').textContent],
        overlap: hand.bottom > dock.top + 1,
        dockNav: dock.bottom > nav.top + 2,
        handBottom: Math.round(hand.bottom),
        dockTop: Math.round(dock.top)
      };
    });
    check(T('Mid-game shows Rand & Audrey vs Alex & Sam with Spade trump'), mid.scores[0] >= 7 && mid.scores[1] >= 5 && mid.trump === 'spades' && /Rand/.test(mid.names[0]) && /Alex/.test(mid.names[1]), mid);
    check(T('Hand-entry card does not overlap the dock'), !mid.overlap && !mid.dockNav, mid);
    await P.screenshot({ path: `${OUT}/${SHOT[vp.n]}`, fullPage: false });
    check(T('Score screen has no sideways scroll'), await overflow());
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

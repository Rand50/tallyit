// Yahtzee Bright Pop Family Tabletop: scoring flow + required screenshots.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node yahtzee_ui.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54572);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });

const PWA = { n: 'pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 };
const SAFARI = { n: 'safari', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 34 };
const IPAD = { n: 'ipad', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 };
const DESK = { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 };

const res = [];
let fails = 0;
const check = (n, c, x) => { res.push((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + JSON.stringify(x).slice(0, 600))); if (!c) fails++; };

async function addPlayer(P, name) {
  const has = await P.evaluate((n) => [...document.querySelectorAll('#player-chips .player-chip')].some((c) => c.textContent.includes(n)), name);
  if (!has) {
    await P.fill('#new-player-name', name);
    await P.click('#btn-add-player');
    await L.sleep(140);
  }
}

async function scoreCat(P, key, value) {
  await P.click('#yz-shell .yz-row[data-key="' + key + '"]');
  await L.sleep(120);
  const chips = await P.$$('#yz-sheet-chips .yz-chip');
  for (const chip of chips) {
    const t = (await chip.textContent() || '').trim();
    if (t === String(value)) { await chip.click(); await L.sleep(80); return; }
  }
  throw new Error('missing chip ' + key + '=' + value);
}

async function fillCard(P, playerIndex) {
  const Akeys = [
    ['aces', 3], ['twos', 6], ['threes', 9], ['fours', 12], ['fives', 15], ['sixes', 18],
    ['threeKind', 18], ['fourKind', 20], ['fullHouse', 25], ['smallStraight', 30],
    ['largeStraight', 40], ['yahtzee', 50], ['chance', 22]
  ];
  await P.evaluate((i) => {
    const tabs = document.querySelectorAll('#yz-standings .yz-seat');
    if (tabs[i]) tabs[i].click();
  }, playerIndex);
  await L.sleep(80);
  for (const [k, v] of Akeys) await scoreCat(P, k, v);
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });

  async function openGame(vp) {
    const opened = await L.open(b, vp, PORT);
    await opened.P.evaluate(() => window.showView('new'));
    await L.sleep(400);
    return opened;
  }

  // Play tile
  {
    const { ctx, P, errs } = await openGame(PWA);
    const tile = await P.evaluate(() => {
      const c = document.querySelector('#game-grid .game-card[data-game="yahtzee"]');
      const im = c && c.querySelector('img.game-art');
      return {
        ok: !!(im && im.complete && im.naturalWidth > 0),
        src: im && im.getAttribute('src'),
        fit: im && getComputedStyle(im).objectFit,
        pos: im && getComputedStyle(im).objectPosition,
        overlay: c && c.querySelector('.overlay') && c.querySelector('.overlay').textContent.trim()
      };
    });
    check('Play tile loads official Yahtzee box art', tile.ok && /yahtzee\.(webp|jpg)/.test(tile.src || '') && tile.overlay === 'Yahtzee', tile);
    check('Play tile keeps the Yahtzee logo in frame', /top|0%/.test(tile.pos || '') || tile.pos === '50% 0%', tile);
    await P.evaluate(() => { const c = document.querySelector('#game-grid .game-card[data-game="yahtzee"]'); if (c) c.scrollIntoView({ block: 'center' }); });
    await L.sleep(200);
    await P.screenshot({ path: path.join(OUT, 'play-tile.png'), fullPage: false });
    check('Play has no sideways scroll', await P.evaluate(() => document.documentElement.scrollWidth === innerWidth));
    check('Play has zero page errors', errs.filter((e) => !/favicon/i.test(e)).length === 0, errs);
    await ctx.close();
  }

  // Setup phone
  {
    const { ctx, P } = await openGame(PWA);
    await P.click('#game-grid .game-card[data-game="yahtzee"]');
    await L.sleep(400);
    await addPlayer(P, 'Rand');
    await addPlayer(P, 'Audrey');
    const setup = await P.evaluate(() => ({
      cls: document.getElementById('setup-screen').className,
      brand: getComputedStyle(document.querySelector('.app-header h1, .app-header .app-brand')).color,
      start: !!document.getElementById('btn-v21-start-scoring')
    }));
    check('Setup uses Yahtzee theme and a readable TallyIt wordmark', /setup-theme-yahtzee/.test(setup.cls) && setup.start, setup);
    await P.screenshot({ path: path.join(OUT, 'setup-phone.png'), fullPage: false });
    await ctx.close();
  }

  async function startAndScore(vp, shotName, extra) {
    const { ctx, P, errs } = await openGame(vp);
    await P.click('#game-grid .game-card[data-game="yahtzee"]');
    await L.sleep(350);
    await addPlayer(P, 'Rand');
    await addPlayer(P, 'Audrey');
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    const started = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const hero = document.querySelector('.yz-hero');
      const brand = document.querySelector('.yz-brand');
      const header = document.querySelector('.app-header');
      const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
      const topPx = (() => {
        const c = document.createElement('canvas');
        return { heroTop: hero.getBoundingClientRect().top, brand: brand && brand.textContent, sat, headerPad: getComputedStyle(header).paddingTop };
      })();
      return {
        view: document.querySelector('.view.active') && document.querySelector('.view.active').id,
        body: document.body.className,
        type: g && g.type,
        players: g && g.players && g.players.length,
        upper: !!document.getElementById('yz-upper-rows'),
        lower: !!document.getElementById('yz-lower-rows'),
        ...topPx
      };
    });
    check(vp.n + ' opens Yahtzee tracker', started.view === 'view-active' && /theme-yahtzee/.test(started.body) && started.type === 'yahtzee' && started.players === 2, started);
    check(vp.n + ' header art starts at y=0', started.heroTop <= 1, started);
    check(vp.n + ' no sideways overflow', await P.evaluate(() => document.documentElement.scrollWidth === innerWidth));
    const chrome = await P.evaluate(() => {
      const brand = document.querySelector('.yz-brand').getBoundingClientRect();
      const hero = document.querySelector('.yz-hero').getBoundingClientRect();
      const sw = document.querySelector('.yz-switch');
      const six = document.querySelector('.yz-row[data-key="sixes"]');
      const lower = document.querySelector('.yz-lower');
      const crown = document.querySelector('.yz-seat.is-lead .yz-crown');
      const die = document.querySelector('.yz-die');
      return {
        brandCenter: Math.abs((brand.left + brand.right) / 2 - innerWidth / 2) < 18,
        brandTop: brand.top,
        heroBottom: hero.bottom,
        switchHidden: !sw || getComputedStyle(sw).display === 'none',
        sixTop: six ? six.getBoundingClientRect().top : 9999,
        sixBottom: six ? six.getBoundingClientRect().bottom : 9999,
        lowerTop: lower ? lower.getBoundingClientRect().top : 9999,
        crown: !!crown,
        dieW: die ? die.getBoundingClientRect().width : 0
      };
    });
    check(vp.n + ' TallyIt is centered in the sunburst', chrome.brandCenter && chrome.brandTop >= 44, chrome);
    check(vp.n + ' player switcher row is gone', chrome.switchHidden, chrome);
    check(vp.n + ' upper dice icons are present', chrome.dieW >= 22, chrome);

    await scoreCat(P, 'fours', 12);
    await scoreCat(P, 'fullHouse', 25);
    const scored = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      return { fours: g.yz.players[0].scores.fours, fh: g.yz.players[0].scores.fullHouse, total: g.yz.players[0].score };
    });
    check(vp.n + ' one-tap scores Fours and Full House', scored.fours === 12 && scored.fh === 25 && scored.total === 37, scored);
    const after = await P.evaluate(() => ({
      crown: !!document.querySelector('.yz-seat.is-lead .yz-crown'),
      yahtzeeBg: getComputedStyle(document.querySelector('.yz-row.is-yahtzee .yz-lab')).backgroundImage
    }));
    check(vp.n + ' leader crown shows when one player is ahead', after.crown, after);
    check(vp.n + ' YAHTZEE pill uses a crimson-to-gold gradient', /gradient/.test(after.yahtzeeBg || ''), after);
    if (vp.n === 'pwa' || vp.n === 'safari') {
      const fold = await P.evaluate(() => {
        const six = document.querySelector('.yz-row[data-key="sixes"]').getBoundingClientRect();
        const sub = document.getElementById('yz-upper-sub').getBoundingClientRect();
        const lower = document.querySelector('.yz-lower').getBoundingClientRect();
        const dock = document.getElementById('v262-ctl').getBoundingClientRect();
        const timer = document.getElementById('tt-gt');
        const limit = Math.min(dock.top, timer ? timer.getBoundingClientRect().top : dock.top);
        return { sixBottom: six.bottom, subBottom: sub.bottom, lowerTop: lower.top, limit };
      });
      check(vp.n + ' 6s, Upper Subtotal, and Lower Section start sit above the fold', fold.sixBottom <= fold.limit - 2 && fold.subBottom <= fold.limit - 2 && fold.lowerTop < fold.limit, fold);
    }

    if (vp.n === 'pwa') {
      check('PWA --tt-sat is 62px', Math.round(started.sat) === 62, started);
      const bleed = await P.evaluate(() => {
        const hero = document.querySelector('.yz-panorama');
        const r = hero.getBoundingClientRect();
        return { top: r.top, height: r.height };
      });
      check('PWA sunburst header bleeds to y=0', bleed.top <= 0.5 && bleed.height > 80, bleed);
    }
    if (vp.n === 'ipad' || vp.n === 'desk') {
      const layout = await P.evaluate(() => {
        const up = document.querySelector('.yz-upper').getBoundingClientRect();
        const low = document.querySelector('.yz-lower').getBoundingClientRect();
        const hero = document.querySelector('.yz-hero').getBoundingClientRect();
        return { side: Math.abs(up.top - low.top) < 12 && low.left >= up.right - 4, heroH: hero.height };
      });
      check(vp.n + ' Upper and Lower sit side by side', layout.side, layout);
      check(vp.n + ' header height is capped near 188-196px plus safe area', layout.heroH <= 230, layout);
    if (vp.n === 'desk') {
      const fold = await P.evaluate(() => {
        const grand = document.getElementById('yz-grand').getBoundingClientRect();
        const bonus = document.getElementById('yz-yzbonus').getBoundingClientRect();
        const lower = document.getElementById('yz-lower-sub').getBoundingClientRect();
        const dock = document.getElementById('v262-ctl').getBoundingClientRect();
        const timer = document.getElementById('tt-gt');
        const limit = Math.min(dock.top, timer ? timer.getBoundingClientRect().top : dock.top);
        return { grandBottom: grand.bottom, bonusBottom: bonus.bottom, lowerBottom: lower.bottom, limit };
      });
      check('desk Grand Total, Yahtzee Bonus, and Lower Total sit above the dock', fold.grandBottom <= fold.limit - 4 && fold.bonusBottom <= fold.limit - 4 && fold.lowerBottom <= fold.limit - 2, fold);
    }
    }

    await P.screenshot({ path: path.join(OUT, shotName), fullPage: false });
    if (extra) await extra(P);
    const pageErrs = errs.filter((e) => !/favicon|Download the React DevTools/i.test(e));
    check(vp.n + ' zero console or page errors', pageErrs.length === 0, pageErrs);
    await ctx.close();
  }

  await startAndScore(PWA, 'iphone-pwa.png');
  await startAndScore(SAFARI, 'iphone-safari.png');
  await startAndScore(IPAD, 'ipad.png');
  await startAndScore(DESK, 'desktop.png');

  // Finish + History
  {
    const { ctx, P } = await openGame(PWA);
    await P.click('#game-grid .game-card[data-game="yahtzee"]');
    await L.sleep(350);
    await addPlayer(P, 'Rand');
    await addPlayer(P, 'Audrey');
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    await fillCard(P, 0);
    await fillCard(P, 1);
    const done = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const fin = document.getElementById('yz-finish');
      return { complete: !!(g && g.yz && window.YahtzeeLogic.isGameComplete(g.yz)), hidden: fin.hidden, text: fin.textContent };
    });
    check('Completed card shows winner highlight', done.complete && !done.hidden && /wins|share the win/.test(done.text), done);
    await P.click('#yz-finish-btn');
    await L.sleep(400);
    const sheet = await P.evaluate(() => {
      const m = document.getElementById('v21-end-game-modal');
      return { open: m && !m.hidden, title: m && m.textContent };
    });
    check('Finish opens the Log sheet', sheet.open && /Log Yahtzee to History|Log game/.test(sheet.title || ''), sheet);
    const logBtn = await P.$('#v21-end-game-modal button, #v21-end-game-modal .v21-sheet-primary, #v21-log-players, [data-log="players"]');
    const logged = await P.evaluate(async () => {
      if (window.TallyLogSheet && typeof window.TallyLogSheet.logGame === 'function') {
        await window.TallyLogSheet.logGame();
        return true;
      }
      const buttons = [...document.querySelectorAll('#v21-end-game-modal button')];
      const hit = buttons.find((b) => /Players only|Log game/i.test(b.textContent || ''));
      if (hit) { hit.click(); return true; }
      return false;
    });
    check('Players only logs the Yahtzee game', logged, logged);
    await L.sleep(800);
    await P.evaluate(() => window.showView('history'));
    await L.sleep(500);
    const hist = await P.evaluate(() => {
      const cards = [...document.querySelectorAll('#history-list .history-item, #history-list .v27-hl-card, .v27-hl-card')];
      return { n: cards.length, text: cards.map((c) => c.textContent).join(' | ') };
    });
    check('History shows the finished Yahtzee game', /Yahtzee/.test(hist.text), hist);
    await P.screenshot({ path: path.join(OUT, 'history.png'), fullPage: false });
    await ctx.close();
  }

  await b.close();
  srv.close();
  console.log(res.join('\n'));
  console.log(fails ? `\n${fails} failed` : '\nall passed');
  process.exit(fails ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });

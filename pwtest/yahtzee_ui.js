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
    const rollBtn = await P.evaluate(() => {
      const b = document.getElementById('yz-roll');
      const r = b && b.getBoundingClientRect();
      const g = window.ScoreTracker.getState().currentGame;
      return {
        visible: !!(b && !b.hidden && r && r.width > 40 && r.height >= 32),
        text: b && b.textContent.replace(/\s+/g, ' ').trim(),
        w: r && r.width,
        full: r && r.width > innerWidth * 0.86,
        cfg: g && g.diceConfig,
        diceRoller: g && g.yz && g.yz.rules && g.yz.rules.diceRoller
      };
    });
    check(vp.n + ' compact Roll Dice button is on the scoring screen', rollBtn.visible && /Roll Dice/.test(rollBtn.text || '') && !rollBtn.full, rollBtn);
    check(vp.n + ' Yahtzee diceConfig is 5d6 when diceRoller is on', rollBtn.cfg && rollBtn.cfg.count === 5 && rollBtn.cfg.sides === 6 && rollBtn.cfg.label === '5d6' && rollBtn.diceRoller !== false, rollBtn);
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
        const lowerCard = document.querySelector('.yz-lower').getBoundingClientRect();
        const upperCard = document.querySelector('.yz-upper').getBoundingClientRect();
        const dock = document.getElementById('v262-ctl').getBoundingClientRect();
        const timer = document.getElementById('tt-gt');
        const limit = Math.min(dock.top, timer ? timer.getBoundingClientRect().top : dock.top);
        const roll = document.getElementById('yz-roll');
        const rollHost = roll && roll.parentElement && roll.parentElement.className;
        return { grandBottom: grand.bottom, bonusBottom: bonus.bottom, lowerCardBottom: lowerCard.bottom, upperCardBottom: upperCard.bottom, limit, rollHost };
      });
      check('desk Grand Total, Yahtzee Bonus, and Lower Section sit above the dock', fold.grandBottom <= fold.limit - 4 && fold.bonusBottom <= fold.limit - 4 && fold.lowerCardBottom <= fold.limit - 2 && fold.upperCardBottom <= fold.limit - 2, fold);
      check('desk Roll Dice sits in the Grand Total bar', /yz-grand/.test(fold.rollHost || ''), fold);
    }
    }

    await P.screenshot({ path: path.join(OUT, shotName), fullPage: false });
    if (extra) await extra(P);
    const pageErrs = errs.filter((e) => !/favicon|Download the React DevTools/i.test(e));
    check(vp.n + ' zero console or page errors', pageErrs.length === 0, pageErrs);
    await ctx.close();
  }

  await startAndScore(PWA, 'yahtzee-roll-iphone-pwa.png');
  await startAndScore(SAFARI, 'yahtzee-roll-iphone-safari.png');
  await startAndScore(IPAD, 'yahtzee-roll-ipad.png');
  await startAndScore(DESK, 'yahtzee-roll-desktop.png');

  async function rollTracker(vp, shotName) {
    const { ctx, P, errs } = await openGame(vp);
    await P.click('#game-grid .game-card[data-game="yahtzee"]');
    await L.sleep(350);
    await addPlayer(P, 'Rand');
    await addPlayer(P, 'Audrey');
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    await P.click('#yz-roll');
    await L.sleep(350);
    const opened = await P.evaluate(() => {
      const m = document.getElementById('dice-modal');
      const vis = (id) => {
        const el = document.getElementById(id);
        return !!(el && !el.hidden && getComputedStyle(el).display !== 'none');
      };
      const sheet = document.querySelector('#dice-modal .dice-sheet');
      const sr = sheet && sheet.getBoundingClientRect();
      return {
        open: m && !m.hidden,
        title: (document.getElementById('dice-modal-title') || {}).textContent,
        d1: vis('die-wrap-1'), d2: vis('die-wrap-2'), d3: vis('die-wrap-n3'), d4: vis('die-wrap-4'), d5: vis('die-wrap-5'),
        event: vis('die-wrap-3'),
        faceLog: vis('dice-face-log'),
        phys2d6: vis('dice-phys-block'),
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        sheetW: sr && sr.width,
        dice: [...document.querySelectorAll('#dice-stage .die-wrap')].filter((el) => !el.hidden && getComputedStyle(el).display !== 'none').map((el) => {
          const scene = el.querySelector('.die-scene') || el;
          const r = scene.getBoundingClientRect();
          return { id: el.id, w: r.width, left: r.left, right: r.right };
        })
      };
    });
    check(vp.n + ' Roll Dice opens the 5d6 modal', opened.open && /5d6/.test(opened.title || ''), opened);
    check(vp.n + ' modal shows five dice and hides the C&K event die', opened.d1 && opened.d2 && opened.d3 && opened.d4 && opened.d5 && !opened.event, opened);
    check(vp.n + ' physical 5d6 uses face log, not the 2d6 sum grid', opened.faceLog && !opened.phys2d6, opened);
    check(vp.n + ' 5d6 modal does not overflow the viewport', !opened.overflow && opened.sheetW <= vp.w + 1, opened);
    const diceFit = opened.dice.length === 5 && opened.dice.every((d) => d.left >= -1 && d.right <= vp.w + 1 && d.w >= 28);
    check(vp.n + ' five dice stay on screen without squishing below 28px', diceFit, opened.dice);
    const diceGap = opened.dice.slice(1).every((d, i) => d.left >= opened.dice[i].right + 2);
    check(vp.n + ' five dice sit side by side with no overlap', diceGap, opened.dice);

    await P.click('#dice-roll-btn');
    await L.sleep(200);
    await P.click('#dice-roll-btn');
    await L.sleep(200);
    await P.click('#dice-roll-btn');
    await L.sleep(200);
    for (const f of [6, 6, 5, 5, 5, 1, 2, 3, 4, 5, 4, 4, 4, 4, 1]) {
      await P.click('#dice-face-grid .dice-face-btn[data-face="' + f + '"]');
      await L.sleep(40);
    }
    const rolled = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const dist = window.DiceLogic.getDistribution(g);
      return {
        n: g.diceRolls.length,
        digital: dist.digitalCount,
        manual: dist.manualCount,
        faces: dist.faceCounts,
        faceTotal: dist.faceTotal,
        last: g.diceRolls[g.diceRolls.length - 1],
        hot: (document.getElementById('dice-total-rolls') || {}).textContent
      };
    });
    check(vp.n + ' virtual rolls and physical 5-face logs both record', rolled.n === 6 && rolled.digital === 3 && rolled.manual === 3 && rolled.faceTotal === 30, rolled);
    check(vp.n + ' physical log stored explicit faces', rolled.last && Array.isArray(rolled.last.dice) && rolled.last.dice.length === 5, rolled.last);
    await L.sleep(320);
    const chart = await P.evaluate(() => {
      const cols = [...document.querySelectorAll('#dice-chart-bars .dice-col')];
      const sums = cols.map((c) => Number(c.getAttribute('data-sum')));
      const sheet = document.querySelector('#dice-modal .dice-sheet').getBoundingClientRect();
      const last = cols[cols.length - 1] && cols[cols.length - 1].getBoundingClientRect();
      const first = cols[0] && cols[0].getBoundingClientRect();
      const red = ['6', '8'].map((s) => {
        const lab = document.querySelector('#dice-chart-bars .dice-col[data-sum="' + s + '"] .dice-col-label');
        return lab ? getComputedStyle(lab).color : '';
      });
      const heights = {};
      cols.forEach((c) => {
        const count = Number((c.querySelector('.dice-col-count') || {}).textContent || 0);
        const bar = c.querySelector('.dice-col-bar');
        const h = bar ? bar.getBoundingClientRect().height : 0;
        if (!heights[count]) heights[count] = [];
        heights[count].push(Math.round(h));
      });
      const equal = Object.keys(heights).every((k) => {
        if (Number(k) <= 0) return true;
        const hs = heights[k];
        return hs.every((h) => Math.abs(h - hs[0]) <= 1);
      });
      return {
        n: cols.length,
        min: sums[0],
        max: sums[sums.length - 1],
        firstLeft: first && first.left,
        lastRight: last && last.right,
        sheetLeft: sheet.left,
        sheetRight: sheet.right,
        red,
        equal,
        heights,
        chartClass: document.getElementById('dice-chart-bars').className
      };
    });
    check(vp.n + ' 5d6 chart shows every sum 5 through 30', chart.n === 26 && chart.min === 5 && chart.max === 30, chart);
    check(vp.n + ' 5d6 chart sums 5-30 stay inside the modal', chart.firstLeft >= chart.sheetLeft - 1 && chart.lastRight <= chart.sheetRight + 1, chart);
    check(vp.n + ' 5d6 chart does not paint Catan 6/8 labels red', chart.red.every((c) => !/224,\s*82,\s*82|185,\s*43,\s*39|rgb\(224/.test(c)), chart);
    check(vp.n + ' equal roll counts render equal bar heights', chart.equal, chart);
    await P.evaluate(() => {
      const sheet = document.querySelector('#dice-modal .dice-sheet');
      const chartEl = document.getElementById('dice-sum-chart-wrap');
      if (!sheet || !chartEl) return;
      sheet.scrollTop = 0;
      const sr = sheet.getBoundingClientRect();
      const cr = chartEl.getBoundingClientRect();
      if (cr.bottom > sr.bottom - 6) sheet.scrollTop += (cr.bottom - sr.bottom + 10);
    });
    await L.sleep(80);
    await P.screenshot({ path: path.join(OUT, shotName), fullPage: false });
    await P.evaluate(() => window.closeDiceModal && closeDiceModal());
    const pageErrs = errs.filter((e) => !/favicon|Download the React DevTools/i.test(e));
    check(vp.n + ' dice modal has zero console or page errors', pageErrs.length === 0, pageErrs);
    return { ctx, P };
  }

  {
    const { ctx } = await rollTracker(PWA, 'yahtzee-5d6-modal-iphone.png');
    await ctx.close();
  }
  {
    const { ctx } = await rollTracker(DESK, 'yahtzee-5d6-modal-desktop.png');
    await ctx.close();
  }

  // diceRoller off hides the button
  {
    const { ctx, P } = await openGame(PWA);
    await P.click('#game-grid .game-card[data-game="yahtzee"]');
    await L.sleep(350);
    await addPlayer(P, 'Rand');
    await addPlayer(P, 'Audrey');
    await P.evaluate(() => { if (window.v22ToggleHouseRules) window.v22ToggleHouseRules(true); });
    await L.sleep(150);
    const knob = await P.$('#v22-hr-knobs .v22-hr-row[data-key="diceRoller"] input');
    check('Yahtzee setup shows the 3D Dice Roller toggle', !!knob, !!knob);
    if (knob) await P.evaluate(() => {
      const input = document.querySelector('#v22-hr-knobs .v22-hr-row[data-key="diceRoller"] input');
      if (input && input.checked) input.click();
    });
    await L.sleep(80);
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    const off = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const b = document.getElementById('yz-roll');
      return {
        hidden: !b || b.hidden || getComputedStyle(b).display === 'none' || (b.parentElement && b.parentElement.hidden),
        cfg: g && g.diceConfig,
        diceRoller: g && g.yz && g.yz.rules && g.yz.rules.diceRoller,
        house: g && g.houseRules
      };
    });
    check('diceRoller off hides Roll Dice and clears 5d6 config', off.hidden && !off.cfg && off.diceRoller === false, off);
    await ctx.close();
  }

  // Finish + History
  {
    const { ctx, P } = await openGame(PWA);
    await P.click('#game-grid .game-card[data-game="yahtzee"]');
    await L.sleep(350);
    await addPlayer(P, 'Rand');
    await addPlayer(P, 'Audrey');
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    await P.click('#yz-roll');
    await L.sleep(250);
    await P.click('#dice-roll-btn');
    await L.sleep(150);
    await P.click('#dice-roll-btn');
    await L.sleep(150);
    for (const f of [1, 1, 1, 1, 1]) {
      await P.click('#dice-face-grid .dice-face-btn[data-face="' + f + '"]');
      await L.sleep(40);
    }
    await P.evaluate(() => window.closeDiceModal && closeDiceModal());
    await L.sleep(150);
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
    const saved = await P.evaluate(() => {
      const h = (window.ScoreTracker.getState().history || []).find((x) => x.type === 'yahtzee');
      return h && h.meta && h.meta.diceStats;
    });
    check('Finished Yahtzee record stores diceStats for 5d6', !!(saved && saved.totalRolls === 3 && saved.config && saved.config.label === '5d6' && saved.faceCounts && saved.counts && (saved.counts[5] >= 1 || saved.counts['5'] >= 1)), saved);
    const card = await P.$('.v27-hl-card[data-game="yahtzee"], .history-item, .v27-hl-card');
    if (card) await card.click();
    await L.sleep(500);
    const detail = await P.evaluate(() => {
      const sheet = document.getElementById('v26-hist-sheet') || document.body;
      return { text: sheet.textContent || '', dice: !!document.querySelector('.v26-hist-dice, .history-dice') };
    });
    check('History detail shows the Yahtzee roll tracker summary', /Roll stats/.test(detail.text) && /dice rolls?/.test(detail.text) && /5d6/.test(detail.text), detail);
    await P.evaluate(() => {
      const body = document.querySelector('#v26-hist-sheet .v26-hist-body');
      const panel = document.querySelector('.v26-hist-dice-panel');
      if (panel) panel.scrollIntoView({ block: 'end', inline: 'nearest' });
      if (body && panel) {
        const pr = panel.getBoundingClientRect();
        if (pr.bottom > innerHeight - 8) body.scrollTop += (pr.bottom - innerHeight + 16);
        if (pr.top < 56) body.scrollTop -= (56 - pr.top);
      }
    });
    await L.sleep(250);
    const histVis = await P.evaluate(() => {
      const panel = document.querySelector('.v26-hist-dice-panel');
      const faces = document.querySelector('.v26-hist-dice-faces');
      const r = panel && panel.getBoundingClientRect();
      const fr = faces && faces.getBoundingClientRect();
      return { top: r && r.top, bottom: r && r.bottom, faceBottom: fr && fr.bottom, h: r && r.height, vh: innerHeight, text: panel && panel.textContent };
    });
    check('History diceStats panel is fully on screen', histVis.top >= 0 && histVis.faceBottom <= histVis.vh - 4 && histVis.h > 60, histVis);
    await P.screenshot({ path: path.join(OUT, 'yahtzee-history-dicestats.png'), fullPage: false });
    await ctx.close();
  }

  await b.close();
  srv.close();
  console.log(res.join('\n'));
  console.log(fails ? `\n${fails} failed` : '\nall passed');
  process.exit(fails ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });

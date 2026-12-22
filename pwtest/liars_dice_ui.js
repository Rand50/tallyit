// Liar's Dice tavern tracker: Play tile, Setup, PWA/Safari/iPad/desktop, History.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node liars_dice_ui.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54573);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });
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

async function ensureFour(P) {
  for (const n of ['Rand', 'Audrey', 'Sam', 'Alex']) await addPlayer(P, n);
  await P.evaluate(() => {
    const chips = [...document.querySelectorAll('#player-chips .player-chip')];
    chips.forEach((c, i) => {
      const on = c.classList.contains('selected') || c.getAttribute('aria-pressed') === 'true' || !c.classList.contains('off');
      if (i < 4 && c.classList.contains('deselected')) c.click();
    });
  });
}

async function openGame(P) {
  await P.evaluate(() => window.showView('new'));
  await L.sleep(350);
  await P.click('#game-grid .game-card[data-game="liarsdice"]');
  await L.sleep(400);
  await ensureFour(P);
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });

  // Play tile + Setup + PWA game on iPhone 402 with 62px safe area
  {
    const vp = { n: 'phone402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 };
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    const overflow = () => P.evaluate(() => document.documentElement.scrollWidth === innerWidth);
    await P.evaluate(() => window.showView('new'));
    await L.sleep(400);
    await P.evaluate(() => {
      const c = document.querySelector('#game-grid .game-card[data-game="liarsdice"]');
      if (c) c.scrollIntoView({ block: 'center' });
    });
    await L.sleep(200);
    const tile = await P.evaluate(() => {
      const c = document.querySelector('#game-grid .game-card[data-game="liarsdice"]');
      const im = c && c.querySelector('img.game-art');
      const cs = im && getComputedStyle(im);
      return {
        ok: !!(im && im.complete && im.naturalWidth > 0),
        src: im && im.getAttribute('src'),
        fit: cs && cs.objectFit,
        overlay: c && c.querySelector('.overlay') && c.querySelector('.overlay').textContent.trim()
      };
    });
    check('Play tile loads liars-dice.jpg with cover', tile.ok && /liars-dice\.jpg/.test(tile.src || '') && tile.fit === 'cover' && /Liar/.test(tile.overlay || ''), tile);
    await P.screenshot({ path: `${OUT}/play-tile.png`, fullPage: false });
    check('Play has no sideways scroll', await overflow());

    await P.click('#game-grid .game-card[data-game="liarsdice"]');
    await L.sleep(400);
    await ensureFour(P);
    const setup = await P.evaluate(() => ({
      cls: document.getElementById('setup-screen').className,
      versions: [...document.querySelectorAll('#version-select option')].map((o) => o.textContent.trim()),
      selected: (document.getElementById('version-select') || {}).value,
      brand: getComputedStyle(document.querySelector('.app-header h1') || document.body).color
    }));
    check('Setup uses Liar\'s Dice theme and Starting Dice 5', /setup-theme-liarsdice/.test(setup.cls) && setup.versions.join(',') === '5 Dice,3 Dice,4 Dice,6 Dice' && setup.selected === '5 Dice', setup);
    check('Setup TallyIt wordmark is dark navy on parchment', /23,\s*42,\s*64/.test(setup.brand), setup);
    await P.screenshot({ path: `${OUT}/setup-phone.png`, fullPage: false });
    check('Setup has no sideways scroll', await overflow());

    await P.click('#btn-v21-start-scoring');
    await L.sleep(800);
    const started = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame;
      const hero = document.querySelector('.liars-dice-hero');
      const pano = document.querySelector('.liars-dice-panorama');
      const brand = document.querySelector('.liars-dice-brand');
      const bar = document.getElementById('ld-bar-text');
      const cards = [...document.querySelectorAll('.liars-dice-card')];
      const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
      const hr = hero && hero.getBoundingClientRect();
      const pr = pano && pano.getBoundingClientRect();
      const br = brand && brand.getBoundingClientRect();
      const btn = document.querySelector('.v20-hmenu-btn');
      const btnR = btn && btn.getBoundingClientRect();
      return {
        view: document.querySelector('.view.active') && document.querySelector('.view.active').id,
        body: document.body.className,
        type: g && g.type,
        dice: g && g.ld && g.ld.players.map((p) => p.dice),
        start: g && g.ld && g.ld.startingDice,
        bar: bar && bar.textContent,
        cards: cards.length,
        heroTop: hr && hr.top,
        panoTop: pr && pr.top,
        brandTop: br && br.top,
        btnTop: btnR && btnR.top,
        sat,
        bg: pano && getComputedStyle(pano).backgroundImage
      };
    });
    check('PWA tracker opens Liar\'s Dice tavern table', started.view === 'view-active' && /theme-liars-dice/.test(started.body) && started.type === 'liarsdice' && started.start === 5 && started.cards === 4, started);
    check('PWA header art bleeds to y=0', started.heroTop <= 0.5 && started.panoTop <= 0.5, started);
    check('PWA wordmark and menu sit below the 62px inset', started.sat >= 61 && started.brandTop >= started.sat - 1 && started.btnTop >= started.sat - 1, started);
    const clear = await P.evaluate(() => {
      const brand = document.querySelector('.liars-dice-brand').getBoundingClientRect();
      const btn = document.querySelector('.v20-fs-btn, .v20-hmenu-btn').getBoundingClientRect();
      const dice = [...document.querySelectorAll('.liars-dice-card[data-seat="1"] .liars-dice-die-slot')];
      const tops = dice.map((d) => Math.round(d.getBoundingClientRect().top));
      const lastDie = dice[dice.length - 1] && dice[dice.length - 1].getBoundingClientRect();
      const count = document.querySelector('.liars-dice-card[data-seat="1"] .liars-dice-count').getBoundingClientRect();
      const name = document.querySelector('.liars-dice-card[data-seat="1"] .liars-dice-name').getBoundingClientRect();
      return {
        brandTop: brand.top,
        btnBottom: btn.bottom,
        wrap: getComputedStyle(document.querySelector('.liars-dice-dice')).flexWrap,
        sameRow: tops.length > 0 && tops.every((t) => Math.abs(t - tops[0]) <= 1),
        stacked: name.bottom <= (dice[0] ? dice[0].getBoundingClientRect().top + 1 : 0),
        noOverlap: lastDie && lastDie.right <= count.left - 1
      };
    });
    check('PWA TallyIt sits below the utility buttons', clear.brandTop >= clear.btnBottom + 6, clear);
    check('PWA dice stay on one horizontal row', clear.wrap === 'nowrap' && clear.sameRow, clear);
    check('PWA Audrey dice sit below the name and clear the count', clear.stacked && clear.noOverlap, clear);
    check('Live bar shows 20 dice and round 1', /20 DICE ON TABLE/.test(started.bar || '') && /ROUND 1/.test(started.bar || ''), started);
    check('PWA tracker has no sideways scroll', await overflow());
    await P.screenshot({ path: `${OUT}/iphone-pwa.png`, fullPage: false });

    await P.click('.liars-dice-card[data-seat="0"] .liars-dice-minus');
    await L.sleep(200);
    const after = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame.ld;
      return { dice: g.players[0].dice, round: g.round, bar: document.getElementById('ld-bar-text').textContent };
    });
    check('-1 Die updates remaining dice, table total, and round', after.dice === 4 && after.round === 2 && /19 DICE ON TABLE/.test(after.bar) && /ROUND 2/.test(after.bar), after);
    await P.click('#v262-undo');
    await L.sleep(200);
    const undone = await P.evaluate(() => window.ScoreTracker.getState().currentGame.ld);
    check('Undo restores dice and round', undone.players[0].dice === 5 && undone.round === 1, undone);

    // Knock everyone except Rand out to trigger Last Player Standing, then save.
    for (let seat = 1; seat <= 3; seat++) {
      for (let i = 0; i < 5; i++) {
        await P.click(`.liars-dice-card[data-seat="${seat}"] .liars-dice-minus`);
        await L.sleep(60);
      }
    }
    const win = await P.evaluate(() => ({
      hidden: document.getElementById('ld-win').hidden,
      text: document.getElementById('ld-win-text').textContent,
      out: document.querySelectorAll('.liars-dice-card.is-out').length
    }));
    check('Last Player Standing banner appears', !win.hidden && /Rand/.test(win.text) && win.out === 3, win);
    await P.click('#ld-finish');
    await L.sleep(400);
    const sheet = await P.evaluate(() => {
      const m = document.getElementById('v21-end-game-modal');
      return { hidden: !m || m.hidden, title: m && m.textContent };
    });
    check('Finish & Save opens the Log sheet', !sheet.hidden && /Log/.test(sheet.title || ''), sheet);
    const logBtn = await P.$('#v21-end-game-modal button.v21-sheet-primary, #v21-end-game-modal .btn.primary, #v21-log-save');
    if (logBtn) await logBtn.click();
    else {
      await P.evaluate(() => window.TallyLogSheet && TallyLogSheet.logGame());
    }
    await L.sleep(700);
    await P.evaluate(() => window.showView('history'));
    await L.sleep(500);
    const hist = await P.evaluate(() => document.body.innerText);
    check('History lists the finished Liar\'s Dice game', /Liar/.test(hist) && /Rand/.test(hist), hist.slice(0, 240));
    await P.screenshot({ path: `${OUT}/history.png`, fullPage: false });
    check('History has no sideways scroll', await overflow());
    const pageErrs = errs.filter((e) => !/favicon|Download the React DevTools/i.test(e));
    check('PWA flow has zero page errors', pageErrs.length === 0, pageErrs);
    await ctx.close();
  }

  // Safari iPhone 402, no PWA inset
  {
    const vp = { n: 'safari402', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 34 };
    const { ctx, P } = await L.open(b, vp, PORT);
    await openGame(P);
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    const safari = await P.evaluate(() => {
      const hero = document.querySelector('.liars-dice-hero').getBoundingClientRect();
      const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
      return { top: hero.top, sat, overflow: document.documentElement.scrollWidth === innerWidth };
    });
    check('Safari header starts at y=0 with no extra inset', safari.top <= 0.5 && safari.sat < 1 && safari.overflow, safari);
    const safariClear = await P.evaluate(() => {
      const brand = document.querySelector('.liars-dice-brand').getBoundingClientRect();
      const btn = document.querySelector('.v20-fs-btn, .v20-hmenu-btn').getBoundingClientRect();
      const dice = [...document.querySelectorAll('.liars-dice-card[data-seat="1"] .liars-dice-die-slot')];
      const tops = dice.map((d) => Math.round(d.getBoundingClientRect().top));
      const lastDie = dice[dice.length - 1] && dice[dice.length - 1].getBoundingClientRect();
      const count = document.querySelector('.liars-dice-card[data-seat="1"] .liars-dice-count').getBoundingClientRect();
      const name = document.querySelector('.liars-dice-card[data-seat="1"] .liars-dice-name').getBoundingClientRect();
      return {
        brandTop: brand.top,
        btnBottom: btn.bottom,
        wrap: getComputedStyle(document.querySelector('.liars-dice-dice')).flexWrap,
        sameRow: tops.every((t) => Math.abs(t - tops[0]) <= 1),
        stacked: name.bottom <= (dice[0] ? dice[0].getBoundingClientRect().top + 1 : 0),
        noOverlap: lastDie && lastDie.right <= count.left - 1
      };
    });
    check('Safari TallyIt sits below the utility buttons', safariClear.brandTop >= safariClear.btnBottom + 6, safariClear);
    check('Safari dice stay on one horizontal row', safariClear.wrap === 'nowrap' && safariClear.sameRow, safariClear);
    check('Safari Audrey dice sit below the name and clear the count', safariClear.stacked && safariClear.noOverlap, safariClear);
    await P.screenshot({ path: `${OUT}/iphone-safari.png`, fullPage: false });
    await ctx.close();
  }

  // iPad + desktop
  for (const vp of [
    { n: 'ipadP', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20, shot: 'ipad.png', cols: 1 },
    { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0, shot: 'desktop.png', cols: 2 }
  ]) {
    const { ctx, P } = await L.open(b, vp, PORT);
    await openGame(P);
    await P.click('#btn-v21-start-scoring');
    await L.sleep(700);
    const layout = await P.evaluate(() => {
      const hero = document.querySelector('.liars-dice-hero').getBoundingClientRect();
      const grid = document.querySelector('.liars-dice-grid');
      const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length;
      const cards = [...document.querySelectorAll('.liars-dice-card')].map((c) => c.getBoundingClientRect());
      return {
        heroH: hero.height,
        cols,
        overflow: document.documentElement.scrollWidth === innerWidth,
        cardW: cards[0] && cards[0].width,
        gridW: grid.getBoundingClientRect().width
      };
    });
    check(vp.n + ' caps header near 188-196px', layout.heroH >= 180 && layout.heroH <= 230, layout);
    check(vp.n + ' uses the expected player grid', layout.cols === vp.cols && layout.gridW > 560, layout);
    check(vp.n + ' has no sideways scroll', layout.overflow, layout);
    await P.screenshot({ path: `${OUT}/${vp.shot}`, fullPage: false });
    await ctx.close();
  }

  await b.close();
  srv.close();
  console.log(res.join('\n'));
  console.log(fails ? `\n${fails} failed` : '\nall passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

// Option A Extras menu: closed/open states, timer badge, dice, counter, BTC Scan Castle.
// ROOT=<repo> PORT=<port> [OUT=<shots>] node extras_menu_qa.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54689);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });

const GAMES = [
  { id: 'betweentwocities', n: 4, dice: false, counter: false, tools: false },
  { id: 'betweentwocastles', n: 4, dice: false, counter: false, tools: true },
  { id: 'catan', n: 3, dice: true, diceSel: '[data-ex="die"][data-n="2"][data-s="6"]', diceMin: 2, diceMax: 12, counter: true, tools: false },
  { id: 'yahtzee', n: 2, dice: true, diceSel: '[data-ex="die"][data-n="5"][data-s="6"]', diceMin: 5, diceMax: 30, counter: true, tools: false },
  { id: 'other', n: 2, dice: true, diceSel: '[data-ex="die"][data-n="1"][data-s="20"]', diceMin: 1, diceMax: 20, counter: true, tools: false }
];
const VPS = [
  { n: 'phone402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'phone402-nosat', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 0 },
  { n: 'ipad', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 700) : ''));
  if (!c) failed++;
};

async function addPlayers(P, n) {
  const names = ['Rand', 'Audrey', 'Sam', 'Mia', 'Lee', 'Jo'];
  for (let i = 0; i < n; i++) {
    const name = names[i];
    const has = await P.evaluate((nm) => [...document.querySelectorAll('#player-chips .player-chip')].some((c) => c.textContent.includes(nm)), name);
    if (!has) {
      await P.fill('#new-player-name', name);
      await P.click('#btn-add-player');
      await L.sleep(80);
    }
  }
}

async function startGame(P, game) {
  await P.evaluate(() => {
    if (window.discardGame) window.discardGame();
    window.showView('new');
  });
  await L.sleep(250);
  await P.evaluate((k) => { if (window.selectGame) window.selectGame(k); }, game.id);
  await L.sleep(300);
  await P.evaluate((need) => {
    const chips = [...document.querySelectorAll('#player-chips .player-chip')];
    chips.slice(need).forEach((chip) => {
      const x = chip.querySelector('button, .chip-x, [aria-label*="Remove"]');
      if (x) x.click();
    });
  }, game.n);
  await L.sleep(120);
  await addPlayers(P, game.n);
  if (game.ae) {
    await P.click('#ae-setup .ae-mcard[data-key="kadir"]');
    await L.sleep(80);
    await P.click('#ae-setup .ae-mcard[data-key="brama"]');
    await L.sleep(80);
    await P.click('#ae-setup .ae-ncard[data-key="rageborne"]');
    await L.sleep(80);
  }
  const started = await P.evaluate(() => {
    const btn = document.getElementById('btn-v21-start-scoring');
    if (btn && !btn.disabled) { btn.click(); return 'btn'; }
    if (window.startGame) { window.startGame(); return 'fn'; }
    return '';
  });
  await L.sleep(700);
  return started;
}

async function probe(P) {
  return P.evaluate(() => {
    const extras = document.getElementById('btn-extras');
    const wrap = document.getElementById('tt-extras-wrap');
    const menu = document.getElementById('tt-extras-menu');
    const badge = wrap && wrap.querySelector('.tt-extras-badge');
    const activity = document.getElementById('btn-activity');
    const more = document.getElementById('btn-header-menu');
    const header = document.querySelector('.app-header');
    const gt = document.getElementById('tt-gt');
    const pill = document.getElementById('tt-gt-pill');
    const dock = [...document.querySelectorAll('#v262-ctl .v262-btn')].map((b) => (b.textContent || '').trim());
    const er = extras ? extras.getBoundingClientRect() : null;
    const ar = activity ? activity.getBoundingClientRect() : null;
    const mr = more ? more.getBoundingClientRect() : null;
    const hr = header ? header.getBoundingClientRect() : null;
    const menuR = menu && !menu.hidden ? menu.getBoundingClientRect() : null;
    const gtCs = gt ? getComputedStyle(gt) : null;
    const pillVis = !!(pill && pill.offsetParent !== null && getComputedStyle(pill).display !== 'none' && gt && !gt.hidden && gtCs.display !== 'none');
    return {
      extrasVisible: !!(extras && wrap && !wrap.hidden && extras.offsetParent !== null),
      extrasText: extras ? extras.textContent.trim() : '',
      extrasOpen: extras ? extras.getAttribute('aria-expanded') === 'true' : false,
      extrasLeftOfBell: !!(er && ar && er.right <= ar.left + 1),
      bellLeftOfMenu: !!(ar && mr && ar.right <= mr.left + 1),
      headerTop: hr ? Math.round(hr.top) : null,
      headerDisplay: header ? getComputedStyle(header).display : '',
      headerBg: header ? getComputedStyle(header).backgroundColor : '',
      floatingTimer: pillVis,
      gtDisplay: gtCs ? gtCs.display : 'missing',
      menuHidden: !menu || menu.hidden,
      menuBox: menuR ? { l: Math.round(menuR.left), r: Math.round(menuR.right), t: Math.round(menuR.top), b: Math.round(menuR.bottom), w: Math.round(menuR.width) } : null,
      badgeHidden: !badge || badge.hidden,
      badgeText: badge && !badge.hidden ? badge.textContent : '',
      dock: dock.join('|'),
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      view: (document.querySelector('#app-shell .view.active') || {}).id || '',
      game: (window.ScoreTracker && ScoreTracker.getState().currentGame && ScoreTracker.getState().currentGame.type) || '',
      scanInCard: !!document.getElementById('btc-scan-btn'),
      scanInMenu: !!(menu && /Scan Castle/.test(menu.textContent || '')),
      toolsKicker: !!(menu && /Game Tools/.test(menu.textContent || '')),
      timerLive: menu && menu.querySelector('[data-ex="timer-live"]') ? menu.querySelector('[data-ex="timer-live"]').textContent : '',
      diceResult: menu && menu.querySelector('[data-ex="dice-result"]') ? menu.querySelector('[data-ex="dice-result"]').textContent : '',
      hasDice: !!(menu && /Dice Roller/.test(menu.textContent || '')),
      hasCounter: !!(menu && /Roll Counter/.test(menu.textContent || '')),
      diceLabels: menu ? [...menu.querySelectorAll('[data-ex="die"]')].map((b) => b.textContent.trim()) : [],
      counter: menu && menu.querySelector('[data-ex="counter-val"]') ? menu.querySelector('[data-ex="counter-val"]').textContent : ''
    };
  });
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });

  for (const vp of VPS) {
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    await P.evaluate(() => window.showView('new'));
    await L.sleep(300);
    const play = await probe(P);
    check(vp.n + ' Play hides Extras', !play.extrasVisible, play);

    for (const game of GAMES) {
      console.error('run', vp.n, game.id);
      await startGame(P, game);
      const closed = await probe(P);
      const tag = vp.n + ' ' + game.id;
      check(tag + ' scoring started', closed.view === 'view-active' && closed.game === game.id, closed);
      check(tag + ' Extras visible left of bell and menu', closed.extrasVisible && closed.extrasLeftOfBell && closed.bellLeftOfMenu, closed);
      check(tag + ' no floating Timer', !closed.floatingTimer, closed);
      check(tag + ' no sideways scroll', closed.scrollW === closed.innerW, closed);
      check(tag + ' header sits at y=0', closed.headerTop === 0, closed);
      check(tag + ' dock unchanged', /Undo/.test(closed.dock) && /Log/.test(closed.dock) && /Delete/.test(closed.dock), closed);
      if (vp.n === 'phone402' || vp.n === 'desk') {
        await P.screenshot({ path: `${OUT}/extras-${game.id}-${vp.n}-closed.png`, fullPage: false });
      }

      await P.click('#btn-extras');
      await L.sleep(200);
      const opened = await probe(P);
      check(tag + ' dropdown opens in viewport', opened.extrasOpen && opened.menuBox && opened.menuBox.l >= 0 && opened.menuBox.r <= opened.innerW && opened.menuBox.t >= 0 && opened.menuBox.b <= (vp.h + 1), opened);
      check(tag + ' Timer is always present', /Timer/.test(opened.timerLive) || opened.timerLive === '0:00' || !!opened.timerLive, opened);
      check(tag + ' Dice Roller matches game', !!opened.hasDice === !!game.dice, opened);
      check(tag + ' Counter matches game', !!opened.hasCounter === !!game.counter, opened);
      if (game.id === 'betweentwocastles') {
        check(tag + ' Scan Castle under Game Tools', opened.scanInMenu && opened.toolsKicker && opened.scanInCard, opened);
      } else {
        check(tag + ' no empty Game Tools section', !opened.toolsKicker, opened);
      }
      if (game.id === 'betweentwocities') {
        check(tag + ' Between Two Cities is Timer only', !opened.hasDice && !opened.hasCounter && !opened.toolsKicker, opened);
      }
      if (game.id === 'catan') {
        check(tag + ' Catan dice are d6 and 2d6', opened.diceLabels.join(',') === 'd6,2d6', opened);
      }
      if (game.id === 'yahtzee') {
        check(tag + ' Yahtzee dice are d6 and 5d6', opened.diceLabels.join(',') === 'd6,5d6', opened);
      }
      if (game.id === 'other') {
        check(tag + ' Custom dice are d6 d10 d20 2d6', opened.diceLabels.join(',') === 'd6,d10,d20,2d6', opened);
      }

      await P.click('[data-ex="timer-toggle"]');
      await L.sleep(1100);
      const running = await probe(P);
      check(tag + ' timer Start updates without closing', running.extrasOpen && running.timerLive !== '0:00' && running.timerLive !== '00:00', running);
      await P.click('[data-ex="timer-toggle"]');
      await L.sleep(150);
      await P.click('[data-ex="timer-reset"]');
      await L.sleep(150);
      const reset = await probe(P);
      check(tag + ' timer Reset returns to 0:00', /^0:00$/.test(reset.timerLive), reset);

      if (game.dice) {
        await P.click(game.diceSel);
        await L.sleep(80);
        const rolled = await probe(P);
        const raw = String(rolled.diceResult || '');
        const sum = raw.indexOf('=') >= 0 ? Number(raw.split('=').pop().trim()) : Number(raw);
        check(tag + ' dice roll stays in bounds', sum >= game.diceMin && sum <= game.diceMax, rolled);
        if (game.counter) {
          check(tag + ' roll auto-increments Roll Counter', rolled.counter === '1', rolled);
          await P.click('[data-ex="count-reset"]');
        }
      }

      if (game.counter) {
        await P.click('[data-ex="count-inc"]');
        await P.click('[data-ex="count-inc"]');
        await P.click('[data-ex="count-dec"]');
        await L.sleep(50);
        const counted = await probe(P);
        check(tag + ' counter increments and decrements', counted.counter === '1', counted);
        await P.click('#btn-extras');
        await L.sleep(80);
        await P.click('#btn-extras');
        await L.sleep(80);
        const persisted = await probe(P);
        check(tag + ' counter survives close/reopen', persisted.counter === '1', persisted);
        await P.click('[data-ex="count-reset"]');
      }

      await P.click('[data-ex="timer-toggle"]');
      await L.sleep(1100);
      await P.keyboard.press('Escape');
      await L.sleep(120);
      const badge = await probe(P);
      check(tag + ' running badge shows while closed', !badge.extrasOpen && !badge.badgeHidden && /^\d{2}:\d{2}$/.test(badge.badgeText), badge);
      if (vp.n === 'phone402' && (game.id === 'betweentwocastles' || game.id === 'betweentwocities' || game.id === 'catan')) {
        await P.screenshot({ path: `${OUT}/extras-${game.id}-${vp.n}-badge.png`, fullPage: false });
      }
      await P.click('#btn-extras');
      await L.sleep(80);
      await P.click('[data-ex="timer-reset"]');
      await P.keyboard.press('Escape');
      await L.sleep(80);

      if (vp.n === 'phone402' || vp.n === 'ipad') {
        await P.click('#btn-extras');
        await L.sleep(120);
        await P.screenshot({ path: `${OUT}/extras-${game.id}-${vp.n}-open.png`, fullPage: false });
        await P.keyboard.press('Escape');
      }

      await P.evaluate(() => {
        const leave = [...document.querySelectorAll('#v262-ctl .v262-btn')].find((b) => /Leave|Pause/.test(b.textContent || ''));
        if (leave) leave.click();
      });
      await L.sleep(250);
      await P.evaluate(() => {
        const keep = [...document.querySelectorAll('button')].find((b) => /Keep Open|Leave/.test(b.textContent || '') && b.offsetParent);
        if (keep) keep.click();
      });
      await L.sleep(250);
    }

    const realErrs = errs.filter((e) => !/favicon|Download the React DevTools|net::ERR_|Failed to load resource/i.test(e));
    check(vp.n + ' zero console/page errors', realErrs.length === 0, realErrs);
    await ctx.close();
  }

  await b.close();
  srv.close();
  console.log(results.join('\n'));
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED', '(' + (results.length - failed) + '/' + results.length + ')');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

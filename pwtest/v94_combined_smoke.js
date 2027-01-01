// Combined v94 release smoke: History switcher, recap celebration, FTU setup, BTC/Catan Extras.
// ROOT=<repo> PORT=<port> [OUT=<shots>] node v94_combined_smoke.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54940);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });

const VP = { n: 'phone402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 };
const UID = 'user-dev-1';
const HIST = [
  { id: 'hs-1', type: 'catan', endTime: '2026-12-20T20:00:00.000Z', winner: 'Rand', createdBy: UID,
    players: [{ name: 'Rand', userId: UID, score: 10, isWinner: true }, { name: 'Audrey', userId: 'u-audrey', score: 8 }] },
  { id: 'hs-2', type: 'flip7', endTime: '2026-12-22T20:00:00.000Z', winner: 'Rand', createdBy: UID,
    players: [{ name: 'Rand', userId: UID, score: 200, isWinner: true }, { name: 'Audrey', userId: 'u-audrey', score: 140 }] }
];

const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 800) : ''));
  if (!c) failed++;
};

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  const { ctx, P, errs } = await L.open(b, VP, PORT);

  await P.evaluate((h) => {
    localStorage.setItem('gst_cache', JSON.stringify({ userId: 'user-dev-1', players: ['Rand', 'Audrey'], history: h, pendingSync: false }));
  }, HIST);
  await P.reload({ waitUntil: 'networkidle' });
  await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
  await L.sleep(900);
  await P.evaluate(() => {
    const later = document.querySelector('#tt-install-tip [data-tt-install-later]');
    if (later) later.click();
    const tip = document.getElementById('tt-install-tip');
    if (tip) tip.hidden = true;
  });
  await L.sleep(120);

  await P.evaluate(() => window.showView && window.showView('history'));
  await L.sleep(400);
  await P.evaluate(() => window.TallyItPlayerStats && window.TallyItPlayerStats.refresh());
  await L.sleep(250);
  const hist = await P.evaluate(() => {
    const seg = document.getElementById('ps-hist-seg');
    const labels = seg ? [...seg.querySelectorAll('[data-ps-mode]')].map((b) => b.textContent.trim()) : [];
    return {
      labels,
      overflow: document.documentElement.scrollWidth - innerWidth,
      build: (document.querySelector('meta[name="score-tracker-build"]') || {}).content || ''
    };
  });
  check('History Matches | Stats | Rivals renders', hist.labels.join('|') === 'Matches|Stats|Rivals', hist);
  check('History has zero horizontal overflow', hist.overflow <= 0, hist);
  check('combined build stamp is live', hist.build === 'v126-nertz-signtoggle-2027-01-01', hist);
  await P.click('[data-ps-mode="stats"]');
  await L.sleep(200);
  const stats = await P.evaluate(() => /Personal Bests|win streak|Stats/i.test(document.getElementById('view-history').innerText));
  check('History Stats panel renders', stats);
  await P.click('[data-ps-mode="rivals"]');
  await L.sleep(200);
  const rivals = await P.evaluate(() => /Rivals|W-L|Audrey/i.test(document.getElementById('view-history').innerText));
  check('History Rivals panel renders', rivals);
  await P.screenshot({ path: `${OUT}/v94_combined_history_rivals.png`, fullPage: false });

  await P.evaluate(() => { if (window.discardGame) window.discardGame(); window.showView('new'); });
  await L.sleep(250);
  await P.evaluate(() => window.selectGame && window.selectGame('catan'));
  await L.sleep(300);
  await P.fill('#new-player-name', '');
  await P.click('#btn-add-player');
  await L.sleep(120);
  const empty = await P.evaluate(() => {
    const hint = document.getElementById('setup-empty-name-hint');
    const cs = hint ? getComputedStyle(hint) : null;
    return {
      text: hint && !hint.hidden ? hint.textContent.trim() : '',
      color: cs ? cs.color : '',
      placeholder: (document.getElementById('new-player-name') || {}).placeholder || ''
    };
  });
  check('Game Setup empty + shows Type a name first', empty.text === 'Type a name first' && empty.placeholder === 'Player name', empty);
  await P.screenshot({ path: `${OUT}/v94_combined_setup_hint.png`, fullPage: false });

  await P.evaluate(() => {
    const i = document.getElementById('new-player-name');
    if (i) { i.value = 'Audrey'; window.addPlayer(); }
  });
  await L.sleep(120);
  await P.evaluate(() => {
    const btn = document.getElementById('btn-v21-start-scoring');
    if (btn && !btn.disabled) btn.click();
    else if (window.startGame) window.startGame();
  });
  await L.sleep(700);
  const catan = await P.evaluate(() => {
    const dice = document.getElementById('dice-open-btn');
    const vis = (el) => !!(el && getComputedStyle(el).display !== 'none' && el.offsetParent !== null && el.getBoundingClientRect().height > 2);
    return {
      type: window.ScoreTracker.getState().currentGame && window.ScoreTracker.getState().currentGame.type,
      diceVisible: vis(dice),
      extras: !!document.getElementById('btn-extras')
    };
  });
  check('Catan scoring started without floating Dice', catan.type === 'catan' && !catan.diceVisible && catan.extras, catan);
  const catanDice = await P.evaluate(() => {
    const btn = document.getElementById('btn-dice');
    const r = btn && btn.getBoundingClientRect();
    return { visible: !!(btn && !btn.hidden && r && r.height > 2 && getComputedStyle(btn).display !== 'none') };
  });
  check('Catan header holds the Dice button', catanDice.visible, catanDice);
  await P.click('#btn-extras');
  await L.sleep(200);
  const catanExtras = await P.evaluate(() => {
    const menu = document.getElementById('tt-extras-menu');
    return {
      board: !!(menu && menu.querySelector('[data-tool="catan-board"]'))
    };
  });
  check('Catan Extras holds Board', catanExtras.board, catanExtras);
  await P.keyboard.press('Escape');
  await L.sleep(120);

  await P.evaluate(() => {
    window.selectCatanPlayer(0);
    window.catanStep(4);
  });
  await P.click('#v262-log');
  await L.sleep(250);
  await P.click('#btn-v21-end-save');
  await P.waitForSelector('#v58-recap-sheet:not([hidden]) .v58-recap-preview', { timeout: 8000 });
  const recap = await P.evaluate(() => {
    const sh = document.getElementById('v58-recap-sheet');
    const img = sh && sh.querySelector('.v58-recap-preview');
    return {
      open: !!(sh && !sh.hidden),
      preview: !!(img && (img.getAttribute('src') || img.src)),
      text: sh ? sh.innerText.slice(0, 200) : ''
    };
  });
  check('Logging a game opens Share Recap Option B celebration', recap.open && recap.preview, recap);
  await P.screenshot({ path: `${OUT}/v94_combined_recap.png`, fullPage: false });
  await P.evaluate(() => {
    const done = document.querySelector('#v58-recap-sheet [data-v58="done"], #v58-recap-sheet .v58-recap-x');
    if (done) done.click();
  });
  await L.sleep(300);

  await P.evaluate(() => { if (window.discardGame) window.discardGame(); window.showView('new'); });
  await L.sleep(220);
  await P.evaluate(() => window.selectGame && window.selectGame('betweentwocastles'));
  await L.sleep(280);
  await P.evaluate(() => {
    ['Audrey', 'Sam', 'Mia'].forEach((nm) => {
      const chips = [...document.querySelectorAll('#player-chips .player-chip, #player-chips .seat-row')];
      if (chips.some((c) => c.textContent.includes(nm))) return;
      const i = document.getElementById('new-player-name');
      if (i) { i.value = nm; window.addPlayer(); }
    });
  });
  await L.sleep(150);
  await P.evaluate(() => {
    const btn = document.getElementById('btn-v21-start-scoring');
    if (btn && !btn.disabled) btn.click();
    else if (window.startGame) window.startGame();
  });
  await L.sleep(700);
  await P.click('#btn-extras');
  await L.sleep(200);
  const btc = await P.evaluate(() => {
    const menu = document.getElementById('tt-extras-menu');
    const rows = document.querySelectorAll('#btc-rows .btc-row').length;
    const scanCard = document.getElementById('btc-scan-btn');
    return {
      type: window.ScoreTracker.getState().currentGame && window.ScoreTracker.getState().currentGame.type,
      rows,
      scanInMenu: !!(menu && /Scan Castle/.test(menu.textContent || '')),
      scanOnCard: !!(scanCard && scanCard.offsetParent !== null)
    };
  });
  check('Between Two Castles Extras still hosts Scan Castle', btc.type === 'betweentwocastles' && btc.rows === 15 && btc.scanInMenu && !btc.scanOnCard, btc);
  await P.screenshot({ path: `${OUT}/v94_combined_btc_extras.png`, fullPage: false });

  const overflow = await P.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('zero horizontal overflow at 402x874', overflow <= 0, { overflow });
  check('zero console/page errors', errs.length === 0, errs);

  await ctx.close();
  await b.close();
  srv.close();
  console.log(results.join('\n'));
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED', '(' + (results.length - failed) + '/' + results.length + ')');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

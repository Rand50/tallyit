// v93 Option B: Game-Themed Poster Recap after log + History Share Recap.
// Usage: cd pwtest && node v93_share_recap_option_b.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = +(process.env.PORT || 54993);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push(`${c ? 'PASS' : 'FAIL'} ${n}${!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 700) : ''}`);
  if (!c) failed++;
  console.log((c ? 'PASS' : 'FAIL') + ' ' + n);
};

const VPS = [
  { n: 'iphone402-4p', file: 'v93_recap_iphone402_4p.png', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34, players: ['Audrey', 'Kit', 'Maya'] },
  { n: 'iphone402-6p', file: 'v93_recap_iphone402_6p.png', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34, players: ['Audrey', 'Kit', 'Maya', 'Sam', 'Jules', 'Rio'] },
  { n: 'ipad768', file: 'v93_recap_ipad768.png', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20, players: ['Audrey', 'Kit', 'Maya'] },
  { n: 'desktop1440', file: 'v93_recap_desktop1440.png', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0, players: ['Audrey', 'Kit', 'Maya'] },
];

async function logCatan(P, extraNames) {
  await P.evaluate(() => window.showView('new'));
  await L.sleep(200);
  await P.click('#game-grid .game-card[data-game="catan"]');
  await L.sleep(300);
  await P.evaluate((names) => {
    names.forEach((nm) => {
      const chips = [...document.querySelectorAll('#player-chips .player-chip')];
      if (chips.some((c) => c.textContent.includes(nm))) return;
      const i = document.getElementById('new-player-name');
      if (i) { i.value = nm; window.addPlayer(); }
    });
  }, extraNames);
  await L.sleep(200);
  const start = await P.$('#btn-v21-start-scoring');
  if (start) await start.click();
  else await P.evaluate(() => { window.quickStart('catan'); window.startGame(); });
  await L.sleep(400);
  const dice = await P.$('#dice-open-btn');
  if (dice) {
    await dice.click();
    await L.sleep(200);
    for (const n of [8, 6, 8, 5, 9, 8, 4, 7, 6, 10, 8, 6]) {
      await P.click('.dice-phys-btn[data-sum="' + n + '"]');
      await L.sleep(30);
    }
    await P.click('#dice-close-btn');
    await L.sleep(150);
  }
  await P.evaluate((count) => {
    for (let i = 0; i < count; i++) {
      window.selectCatanPlayer(i);
      const bumps = Math.max(1, 5 - i);
      for (let k = 0; k < bumps; k++) window.catanStep(1);
    }
  }, extraNames.length + 1);
  await P.click('#v262-log');
  await L.sleep(250);
  await P.click('#btn-v21-end-save');
  await P.waitForSelector('#v58-recap-sheet:not([hidden]) .v58-recap-preview', { timeout: 8000 });
  await L.sleep(300);
}

(async () => {
  const server = L.serve(ROOT, PORT);
  const browser = await chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  let exported = false;

  for (const vp of VPS) {
    const { ctx, P, errs } = await L.open(browser, vp, PORT);
    await logCatan(P, vp.players);
    const logged = await P.evaluate(() => {
      const sh = document.getElementById('v58-recap-sheet');
      const img = sh && sh.querySelector('.v58-recap-preview');
      const btns = [...(sh ? sh.querySelectorAll('.v58-recap-btn, .v58-recap-x') : [])].map((b) => {
        const r = b.getBoundingClientRect();
        return { t: (b.textContent || b.getAttribute('aria-label') || '').trim(), w: Math.round(r.width), h: Math.round(r.height) };
      });
      return {
        open: !!(sh && !sh.hidden),
        title: (document.getElementById('v58-recap-title') || {}).textContent,
        preview: !!(img && img.naturalWidth === 1080 && img.naturalHeight === 1350),
        share: !!(sh && sh.querySelector('[data-v58="share"]')),
        save: !!(sh && [...sh.querySelectorAll('[data-v58="save"] span')].some((s) => s.textContent === 'Save Photo')),
        done: !!(sh && sh.querySelector('[data-v58="done"]')),
        btns,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        sat: getComputedStyle(document.documentElement).getPropertyValue('--tt-sat').trim()
      };
    });
    check(vp.n + ' Game logged sheet opens with Option B preview', logged.open && logged.title === 'Game logged' && logged.preview, logged);
    check(vp.n + ' Game logged actions are Share Image, Save Photo, Done', logged.share && logged.save && logged.done, logged);
    check(vp.n + ' logged sheet tap targets are at least 44px', logged.btns.every((b) => b.h >= 44 && b.w >= 44), logged.btns);
    check(vp.n + ' logged sheet has no sideways scroll', logged.overflow <= 0, logged);
    if (vp.n.indexOf('iphone402') === 0) check(vp.n + ' PWA safe-area top is 62px', logged.sat === '62px', logged);
    await P.screenshot({ path: path.join(OUT, vp.file), fullPage: false });

    if (!exported) {
      const dataUrl = await P.evaluate(() => {
        const rec = JSON.parse(JSON.stringify((window.ScoreTracker.getState().history || [])[0] || {}));
        const canvas = window.TallyItShareRecap.renderCard(window.TallyItShareRecap.normalizeRecap(rec));
        return { url: canvas.toDataURL('image/png'), w: canvas.width, h: canvas.height, dice: !!(rec.meta && rec.meta.diceStats && rec.meta.diceStats.totalRolls) };
      });
      check('exported Option B card is 1080x1350', dataUrl.w === 1080 && dataUrl.h === 1350, dataUrl);
      check('exported Catan card still has roll data', dataUrl.dice, dataUrl);
      fs.writeFileSync(path.join(OUT, 'v93_recap_card_export.png'), Buffer.from(dataUrl.url.replace(/^data:image\/png;base64,/, ''), 'base64'));
      exported = true;
    }

    await P.click('#v58-recap-sheet [data-v58="done"]');
    await L.sleep(200);
    await P.evaluate(() => window.showView('history'));
    await L.sleep(400);
    await P.click('#history-list .v27-hl-card');
    await P.waitForSelector('#v26-hist-sheet:not([hidden]) .v58-share-btn', { timeout: 8000 });
    await P.click('#v26-hist-sheet .v58-share-btn');
    await P.waitForSelector('#v58-recap-sheet:not([hidden]) .v58-recap-preview', { timeout: 8000 });
    await L.sleep(250);
    const hist = await P.evaluate(() => {
      const sh = document.getElementById('v58-recap-sheet');
      const img = sh.querySelector('.v58-recap-preview');
      return {
        title: (document.getElementById('v58-recap-title') || {}).textContent,
        preview: !!(img && img.naturalWidth === 1080 && img.naturalHeight === 1350),
        overflow: document.documentElement.scrollWidth - window.innerWidth
      };
    });
    check(vp.n + ' History Share Recap opens the same Option B poster', hist.title === 'Share Recap' && hist.preview, hist);
    check(vp.n + ' History recap has no sideways scroll', hist.overflow <= 0, hist);
    await P.screenshot({ path: path.join(OUT, vp.file.replace('.png', '_history.png')), fullPage: false });
    check(vp.n + ' no page errors', errs.length === 0, errs);
    await ctx.close();
  }

  fs.writeFileSync(path.join(OUT, 'v93_share_recap_results.txt'), results.join('\n'));
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED (' + results.length + ')');
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

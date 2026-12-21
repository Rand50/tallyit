// v58: Share Recap modal on History detail + exported 1080x1350 card.
// Usage: cd pwtest && node v58_share_recap.js
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = +(process.env.PORT || 54658);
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
  { n: 'iphone402', file: 'v58_recap_iphone402.png', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipad820', file: 'v58_recap_ipad820.png', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desktop1440', file: 'v58_recap_desktop1440.png', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 },
];

async function logCatan(P) {
  await P.evaluate(() => window.showView('new'));
  await L.sleep(200);
  await P.click('#game-grid .game-card[data-game="catan"]');
  await L.sleep(300);
  await P.evaluate(() => {
    const names = ['Audrey', 'Kit', 'Maya'];
    names.forEach((nm) => {
      const chips = [...document.querySelectorAll('#player-chips .player-chip')];
      if (chips.some((c) => c.textContent.includes(nm))) return;
      const i = document.getElementById('new-player-name');
      if (i) { i.value = nm; window.addPlayer(); }
    });
  });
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
  await P.evaluate(() => {
    window.selectCatanPlayer(0);
    window.catanStep(1); window.catanStep(1); window.catanStep(1);
    window.catanStep(1); window.catanStep(1);
    window.selectCatanPlayer(1);
    window.catanStep(1); window.catanStep(1); window.catanStep(1);
    window.selectCatanPlayer(2);
    window.catanStep(1); window.catanStep(1);
  });
  await P.click('#v262-log');
  await L.sleep(250);
  const note = await P.$('#v30-log-note, #v21-end-game-modal textarea, #v30-log-note');
  if (note) await note.fill('Longest Road swung twice on the last two rolls.');
  await P.click('#btn-v21-end-save');
  await L.sleep(700);
  await P.evaluate(() => {
    const st = window.ScoreTracker.getState();
    const h = st.history && st.history[0];
    if (!h) return;
    h.duration_seconds = 48 * 60;
    h.meta = Object.assign({}, h.meta || {}, { duration_seconds: 48 * 60, note: 'Longest Road swung twice on the last two rolls.' });
  });
}

(async () => {
  const server = L.serve(ROOT, PORT);
  const browser = await chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  let exported = false;

  for (const vp of VPS) {
    const { ctx, P, errs } = await L.open(browser, vp, PORT);
    await logCatan(P);
    await P.evaluate(() => window.showView('history'));
    await L.sleep(500);
    await P.click('#history-list .v27-hl-card');
    await P.waitForSelector('#v26-hist-sheet:not([hidden]) .v58-share-btn', { timeout: 8000 });
    const btn = await P.evaluate(() => {
      const b = document.querySelector('#v26-hist-sheet .v58-share-btn');
      const r = b.getBoundingClientRect();
      return { w: r.width, h: r.height, label: b.textContent.trim(), overflow: document.documentElement.scrollWidth - window.innerWidth };
    });
    check(vp.n + ' Share Recap button is at least 44px', btn.h >= 44 && btn.w >= 44, btn);
    check(vp.n + ' History detail has no sideways scroll', btn.overflow <= 0, btn);
    await P.click('#v26-hist-sheet .v58-share-btn');
    await P.waitForSelector('#v58-recap-sheet:not([hidden]) .v58-recap-preview', { timeout: 8000 });
    await L.sleep(300);
    const modal = await P.evaluate(() => {
      const sh = document.getElementById('v58-recap-sheet');
      const img = sh.querySelector('.v58-recap-preview');
      const btns = [...sh.querySelectorAll('.v58-recap-btn, .v58-recap-x')].map((b) => {
        const r = b.getBoundingClientRect();
        return { t: (b.textContent || b.getAttribute('aria-label') || '').trim(), w: Math.round(r.width), h: Math.round(r.height) };
      });
      return {
        open: !sh.hidden,
        title: (document.getElementById('v58-recap-title') || {}).textContent,
        preview: !!(img && img.naturalWidth === 1080 && img.naturalHeight === 1350),
        nw: img && img.naturalWidth, nh: img && img.naturalHeight,
        btns,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        share: !!sh.querySelector('[data-v58="share"]'),
        save: !!sh.querySelector('[data-v58="save"]'),
        copy: !!sh.querySelector('[data-v58="copy"]'),
        previewBottom: img.getBoundingClientRect().bottom,
        actionsTop: sh.querySelector('.v58-recap-actions').getBoundingClientRect().top,
        copyWrap: (() => { const b = sh.querySelector('[data-v58="copy"]'); return b.getBoundingClientRect().height; })()
      };
    });
    check(vp.n + ' Share Recap modal shows 1080x1350 preview and three actions', modal.open && modal.preview && modal.share && modal.save && modal.copy, modal);
    check(vp.n + ' modal tap targets are at least 44px', modal.btns.every((b) => b.h >= 44 && b.w >= 44), modal.btns);
    check(vp.n + ' modal has no sideways scroll', modal.overflow <= 0, modal);
    check(vp.n + ' preview sits above the action row', modal.previewBottom <= modal.actionsTop + 1, modal);
    check(vp.n + ' Copy Summary stays one line', modal.copyWrap <= 52, modal);
    await P.screenshot({ path: path.join(OUT, vp.file), fullPage: false });

    if (!exported) {
      const dataUrl = await P.evaluate(() => {
        const rec = JSON.parse(JSON.stringify(window.TallyItV26History._state().data.record));
        rec.duration_seconds = rec.duration_seconds || 48 * 60;
        rec.meta = Object.assign({}, rec.meta || {}, { note: rec.meta && rec.meta.note || 'Longest Road swung twice on the last two rolls.' });
        const canvas = window.TallyItShareRecap.renderCard(window.TallyItShareRecap.normalizeRecap(rec));
        return { url: canvas.toDataURL('image/png'), w: canvas.width, h: canvas.height, dice: !!(rec.meta && rec.meta.diceStats && rec.meta.diceStats.totalRolls) };
      });
      check('exported card is 1080x1350', dataUrl.w === 1080 && dataUrl.h === 1350, dataUrl);
      check('exported Catan card includes roll stats', dataUrl.dice, dataUrl);
      const b64 = dataUrl.url.replace(/^data:image\/png;base64,/, '');
      fs.writeFileSync(path.join(OUT, 'v58_recap_card_export.png'), Buffer.from(b64, 'base64'));
      exported = true;
    }

    // Feed detail uses the same History sheet; confirm the button is present after opening from Feed when the tab exists.
    await P.click('#v58-recap-sheet .v58-recap-x');
    await L.sleep(150);
    await P.evaluate(() => { const c = document.querySelector('#v26-hist-sheet [data-act="close"]'); if (c) c.click(); });
    await L.sleep(200);
    await P.evaluate(() => window.showView('social'));
    await L.sleep(400);
    const feedTab = await P.$('#soc-tab-feed');
    if (feedTab) {
      await feedTab.click();
      await L.sleep(500);
      const card = await P.$('.v30-fd-card, #soc-panel-feed .v27-hl-card');
      if (card) {
        await card.click();
        await L.sleep(600);
        const feedBtn = await P.$('#v26-hist-sheet:not([hidden]) .v58-share-btn');
        check(vp.n + ' Feed detail shows Share Recap', !!feedBtn);
      }
    }

    check(vp.n + ' no page errors', errs.length === 0, errs);
    await ctx.close();
  }

  fs.writeFileSync(path.join(OUT, 'v58_share_recap_results.txt'), results.join('\n'));
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED (' + results.length + ')');
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

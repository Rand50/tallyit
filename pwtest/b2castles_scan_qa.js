// Scan Castle QA screenshots for Between Two Castles.
// ROOT=<repo> PORT=<port> OUT=<dir> node b2castles_scan_qa.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54682);
const OUT = process.env.OUT || '/opt/cursor/artifacts/b2castles-scan-qa';
L.fs.mkdirSync(OUT, { recursive: true });

const MOCK = {
  confidence: 'high',
  tiles: [
    { row: 0, col: 0, category: 'throneRoom', name: 'Throne Room', wants: ['food', 'living'], spots: [{ row: 0, col: -1 }, { row: 0, col: 2 }], hanging: 'painting' },
    { row: 0, col: 1, category: 'throneRoom', name: 'Throne Room', wants: ['food', 'living'], spots: [{ row: 0, col: -1 }, { row: 0, col: 2 }], hanging: 'painting' },
    { row: 0, col: -1, category: 'food', name: 'Wine Room', wants: 'sleeping', axis: 'vertical', pointsEach: 2 },
    { row: 1, col: -1, category: 'sleeping', name: 'Solar' },
    { row: 0, col: 2, category: 'living', name: 'Map Room', wants: 'sleeping', pointsEach: 1 }
  ],
  warnings: ['Fountain tile is slightly glared on the right edge.']
};

async function addPlayer(P, name) {
  const has = await P.evaluate((n) => [...document.querySelectorAll('#player-chips .player-chip')].some((c) => c.textContent.includes(n)), name);
  if (!has) {
    await P.fill('#new-player-name', name);
    await P.click('#btn-add-player');
    await L.sleep(140);
  }
}

async function startCastles(P) {
  await P.evaluate(() => window.showView('new'));
  await L.sleep(350);
  await P.click('#game-grid .game-card[data-game="betweentwocastles"]');
  await L.sleep(400);
  for (const n of ['Rand', 'Audrey', 'Sam', 'Mia']) await addPlayer(P, n);
  await P.click('#btn-v21-start-scoring');
  await L.sleep(800);
}

async function shot(P, name) {
  await P.screenshot({ path: path.join(OUT, name), fullPage: false });
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  const fails = [];
  const check = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + JSON.stringify(x))); if (!c) fails.push(n); };

  {
    const vp = { n: 'phone402', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 0 };
    const { ctx, P } = await L.open(b, vp, PORT);
    await startCastles(P);
    const info = await P.evaluate(() => {
      const btn = document.getElementById('btc-scan-btn');
      const title = document.getElementById('btc-castle-title');
      const score = document.getElementById('btc-castle-score');
      const rows = document.querySelectorAll('#btc-rows .btc-row').length;
      const br = btn && btn.getBoundingClientRect();
      const tr = title && title.getBoundingClientRect();
      return {
        text: btn && btn.textContent.replace(/\s+/g, ' ').trim(),
        visible: !!(btn && br && br.width > 40 && br.height >= 40),
        noShift: !!(tr && br && br.left >= tr.right - 4),
        rows,
        overflow: document.documentElement.scrollWidth === innerWidth,
        score: score && score.textContent
      };
    });
    check('phone shows compact Scan Castle beside the castle header', info.visible && /Scan Castle/.test(info.text) && info.rows === 15 && info.overflow, info);
    await shot(P, '01-b2castles-phone-button.png');
    await ctx.close();
  }

  {
    const vp = { n: 'phone402pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 };
    const { ctx, P } = await L.open(b, vp, PORT);
    await startCastles(P);
    const info = await P.evaluate(() => {
      const hero = document.querySelector('.btc-hero');
      const pano = document.querySelector('.btc-panorama');
      const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
      const hr = hero && hero.getBoundingClientRect();
      const pr = pano && pano.getBoundingClientRect();
      const btn = document.getElementById('btc-scan-btn');
      return {
        sat,
        heroTop: hr && hr.top,
        panoTop: pr && pr.top,
        btn: !!(btn && btn.getBoundingClientRect().height >= 40),
        bg: pano && getComputedStyle(pano).backgroundImage,
        overflow: document.documentElement.scrollWidth === innerWidth
      };
    });
    check('PWA header art still bleeds to y=0 with 62px inset', info.heroTop <= 0.5 && info.panoTop <= 0.5 && info.sat >= 61 && info.btn && /b2castles-header-a/.test(info.bg || '') && info.overflow, info);
    await shot(P, '02-b2castles-phone-pwa.png');

    await P.evaluate((mock) => {
      const canvas = document.createElement('canvas');
      canvas.width = 240; canvas.height = 180;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#7eb4d8'; ctx.fillRect(0, 0, 240, 180);
      ctx.fillStyle = '#d4a017'; ctx.fillRect(28, 48, 70, 100);
      ctx.fillRect(142, 36, 70, 112);
      ctx.fillStyle = '#1d4f9c'; ctx.fillRect(98, 88, 44, 60);
      window.BetweenTwoCastlesUI.previewScan(mock, canvas.toDataURL('image/jpeg', 0.82));
    }, MOCK);
    await L.sleep(250);
    const review = await P.evaluate(() => {
      const sheet = document.getElementById('btc-scan-sheet');
      const apply = document.getElementById('btc-scan-apply');
      const rows = [...document.querySelectorAll('#btc-scan-rows .btc-scan-row')];
      const conf = document.getElementById('btc-scan-conf');
      const total = document.getElementById('btc-scan-total');
      const warn = document.getElementById('btc-scan-warn');
      return {
        open: sheet && !sheet.hidden,
        apply: apply && apply.textContent.trim(),
        tiles: document.querySelectorAll('#btc-scan-tiles .btc-scan-tile').length,
        counts: (document.getElementById('btc-scan-counts') || {}).textContent || '',
        rows: rows.length,
        labels: rows.map((r) => r.querySelector('.btc-scan-row-lab') && r.querySelector('.btc-scan-row-lab').textContent),
        conf: conf && conf.textContent,
        total: total && total.textContent,
        warn: warn && !warn.hidden && /Double-check/.test(warn.textContent || ''),
        applyVisible: !!(apply && apply.getBoundingClientRect().bottom <= innerHeight && apply.getBoundingClientRect().height >= 40),
        overflow: document.documentElement.scrollWidth === innerWidth,
        foodNoteClear: (() => {
          const food = rows[0];
          const living = rows[1];
          const note = food && food.querySelector('.btc-scan-row-note');
          const foodStep = food && food.querySelector('.btc-scan-step');
          const livingStep = living && living.querySelector('.btc-scan-step');
          if (!food || !living || !note || !foodStep || !livingStep) return false;
          const nr = note.getBoundingClientRect();
          const fr = food.getBoundingClientRect();
          const lr = living.getBoundingClientRect();
          const fs = foodStep.getBoundingClientRect();
          const ls = livingStep.getBoundingClientRect();
          return nr.bottom <= fr.bottom - 2 && nr.bottom < lr.top && ls.top - fs.bottom >= 6;
        })()
      };
    });
    check('Review Scan sheet shows 15 rows, confidence, total, and Apply', review.open && review.rows === 15 && review.labels[0] === 'Food' && review.labels[14] === 'Throne Room' && /High/.test(review.conf) && review.apply === 'Apply to Scorepad' && review.warn && review.applyVisible && review.foodNoteClear && review.overflow && review.tiles >= 4 && /Wine Room|Food|Detected rooms/.test(review.counts + ' ' + review.tiles), review);
    await shot(P, '03-b2castles-review-sheet-phone.png');
    await P.click('#btc-scan-apply');
    await L.sleep(300);
    const applied = await P.evaluate(() => {
      const g = window.ScoreTracker.getState().currentGame.btc;
      return { food: g.castles[0].scores.food, living: g.castles[0].scores.living, total: document.getElementById('btc-castle-total').textContent, sheetHidden: document.getElementById('btc-scan-sheet').hidden };
    });
    check('Apply to Scorepad writes the scanned castle scores', applied.food === 2 && applied.living === 0 && applied.sheetHidden && Number(applied.total) === 7, applied);
    await P.click('#v262-undo');
    await L.sleep(300);
    const undone = await P.evaluate(() => window.ScoreTracker.getState().currentGame.btc.castles[0].scores.food);
    check('Undo reverts the applied scan', undone === 0, { food: undone });
    await ctx.close();
  }

  {
    const vp = { n: 'ipadP', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 };
    const { ctx, P } = await L.open(b, vp, PORT);
    await startCastles(P);
    const info = await P.evaluate(() => {
      const btn = document.getElementById('btc-scan-btn');
      return { btn: !!(btn && /Scan Castle/.test(btn.textContent) && btn.getBoundingClientRect().height >= 40), overflow: document.documentElement.scrollWidth === innerWidth };
    });
    check('iPad shows Scan Castle without sideways scroll', info.btn && info.overflow, info);
    await shot(P, '04-b2castles-ipad.png');
    await ctx.close();
  }

  {
    const vp = { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 };
    const { ctx, P } = await L.open(b, vp, PORT);
    await startCastles(P);
    const info = await P.evaluate(() => {
      const btn = document.getElementById('btc-scan-btn');
      const card = document.getElementById('btc-card');
      const total = document.getElementById('btc-castle-total');
      const dock = document.getElementById('v262-ctl') || document.querySelector('.v262-ctl');
      const extras = document.getElementById('btn-extras');
      const cr = card && card.getBoundingClientRect();
      const tr = total && total.getBoundingClientRect();
      const timerTop = dock && dock.getBoundingClientRect().height > 0 ? dock.getBoundingClientRect().top : (extras ? innerHeight : innerHeight);
      return {
        btn: !!(btn && /Scan Castle/.test(btn.textContent) && btn.getBoundingClientRect().height >= 40),
        overflow: document.documentElement.scrollWidth === innerWidth,
        cardBottom: cr && cr.bottom,
        totalBottom: tr && tr.bottom,
        timerTop,
        unclipped: !!(cr && tr && cr.bottom <= timerTop - 2 && tr.bottom <= cr.bottom - 2 && tr.height >= 18)
      };
    });
    check('desktop shows Scan Castle without sideways scroll', info.btn && info.overflow, info);
    check('desktop Castle Total and card bottom sit fully above Timer', info.unclipped, info);
    await shot(P, '05-b2castles-desktop.png');
    await ctx.close();
  }

  await b.close();
  srv.close();
  if (fails.length) {
    console.log(fails.length + ' failed');
    process.exit(1);
  }
  console.log('screenshots in ' + OUT);
})().catch((e) => { console.error(e); process.exit(1); });

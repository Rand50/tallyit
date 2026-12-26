// v114 P0: dock clearance + key scoring flows. ROOT=<repo> PORT=<port> OUT=<dir> node v114_p0_scoring.js
'use strict';
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 55114);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: '390', w: 390, h: 844, s: 3, m: true, top: 59, bottom: 34 },
  { n: '500', w: 500, h: 720, s: 2, m: true, top: 0, bottom: 0 },
  { n: '1440', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('PASS', name); }
  else { fail++; console.log('FAIL', name, extra !== undefined ? ':: ' + JSON.stringify(extra).slice(0, 700) : ''); }
}

async function addPlayers(P, names) {
  for (const name of names) {
    const has = await P.evaluate((n) => [...document.querySelectorAll('#player-chips .player-chip')].some((c) => c.textContent.includes(n)), name);
    if (!has) {
      await P.fill('#new-player-name', name);
      await P.click('#btn-add-player');
      await L.sleep(80);
    }
  }
}

async function startGame(P, game, names) {
  await P.evaluate(() => window.showView && showView('new'));
  await L.sleep(250);
  const tile = '#game-grid .game-card[data-game="' + game + '"]';
  await P.click(tile);
  await L.sleep(300);
  await addPlayers(P, names);
  await P.click('#btn-v21-start-scoring');
  await L.sleep(500);
}

async function scrollBottom(P) {
  await P.evaluate(() => {
    const nodes = [document.scrollingElement, document.documentElement, document.body, document.getElementById('view-active'),
      document.querySelector('.az-body'), document.querySelector('.btc-body'), document.getElementById('qw-shell'),
      document.getElementById('ht-shell'), document.getElementById('nz-shell'), document.getElementById('sw-shell'),
      document.getElementById('hm-shell')];
    nodes.forEach((n) => { if (n) n.scrollTop = n.scrollHeight; });
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await L.sleep(150);
}

async function clearOfDock(P, selector) {
  return P.evaluate((sel) => {
    const el = document.querySelector(sel);
    const dock = document.getElementById('v262-ctl');
    if (!el || !dock || dock.hidden) return { ok: false, reason: 'missing', sel, dockHidden: !dock || dock.hidden };
    const a = el.getBoundingClientRect();
    const b = dock.getBoundingClientRect();
    const overlap = !(a.bottom <= b.top + 1 || a.top >= b.bottom - 1 || a.right <= b.left + 1 || a.left >= b.right - 1);
    return { ok: !overlap && a.bottom <= b.top + 1.5, overlap, elBottom: Math.round(a.bottom), dockTop: Math.round(b.top), sel };
  }, selector);
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const browser = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox'] });
  try {
    for (const vp of VPS) {
      const { ctx, P } = await L.open(browser, vp, PORT);
      const stamp = await P.evaluate(() => {
        const m = document.querySelector('meta[name="score-tracker-build"]');
        const el = document.getElementById('tt-build-stamp');
        return { meta: m ? m.getAttribute('content') : '', stamp: el ? el.textContent : '' };
      });
      check(vp.n + ' build stamp', stamp.meta === 'v114-p0-scoring-integrity-2026-12-26', stamp);

      await startGame(P, 'nertz', ['Ann', 'Bo']);
      await scrollBottom(P);
      const nz = await clearOfDock(P, '#nz-confirm');
      check(vp.n + ' Nertz Confirm clears dock', nz.ok, nz);
      await P.screenshot({ path: path.join(OUT, 'v114-nertz-confirm-' + vp.n + '.png'), fullPage: false });

      await startGame(P, 'hearts', ['Ann', 'Bo', 'Cy']);
      await scrollBottom(P);
      const ht = await clearOfDock(P, '#ht-btn-record');
      check(vp.n + ' Hearts Record Hand clears dock', ht.ok, ht);
      await P.screenshot({ path: path.join(OUT, 'v114-hearts-record-' + vp.n + '.png'), fullPage: false });

      await startGame(P, '7wonders', ['Ann', 'Bo', 'Cy']);
      await scrollBottom(P);
      const swp = await clearOfDock(P, '#sw-btn-prev');
      const swn = await clearOfDock(P, '#sw-btn-next');
      check(vp.n + ' 7 Wonders Prev clears dock', swp.ok, swp);
      check(vp.n + ' 7 Wonders Next clears dock', swn.ok, swn);
      await P.screenshot({ path: path.join(OUT, 'v114-7wonders-nav-' + vp.n + '.png'), fullPage: false });

      await startGame(P, 'qwirkle', ['Ann', 'Bo']);
      await scrollBottom(P);
      const qw = await clearOfDock(P, '#qw-chip-grid');
      check(vp.n + ' Qwirkle number buttons clear dock', qw.ok, qw);
      await P.screenshot({ path: path.join(OUT, 'v114-qwirkle-chips-' + vp.n + '.png'), fullPage: false });

      await startGame(P, 'azul', ['Ann', 'Bo']);
      await scrollBottom(P);
      const az = await clearOfDock(P, '#az-round-score');
      check(vp.n + ' Azul round score clears dock', az.ok, az);
      await P.screenshot({ path: path.join(OUT, 'v114-azul-round-' + vp.n + '.png'), fullPage: false });

      await startGame(P, 'harmonies', ['Ann', 'Bo']);
      await scrollBottom(P);
      const hm = await clearOfDock(P, '#hm-total');
      check(vp.n + ' Harmonies total clears dock', hm.ok, hm);
      await P.screenshot({ path: path.join(OUT, 'v114-harmonies-total-' + vp.n + '.png'), fullPage: false });

      await P.evaluate(() => window.showView && showView('new'));
      await L.sleep(200);
      await P.click('#btn-header-menu');
      await L.sleep(200);
      const menuStamp = await P.evaluate(() => (document.getElementById('tt-build-stamp') || {}).textContent || '');
      check(vp.n + ' Account menu shows v114 stamp', /v114-p0-scoring-integrity-2026-12-26/.test(menuStamp), menuStamp);
      if (vp.n === '390') await P.screenshot({ path: path.join(OUT, 'v114-account-stamp-390.png'), fullPage: false });

      await ctx.close();
    }
  } finally {
    await browser.close();
    srv.close();
  }
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

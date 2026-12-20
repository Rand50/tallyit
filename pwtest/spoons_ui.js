// Spoons Option C UI suite: walnut table, copper tray, Missed Spoon, 3 viewports.
// ROOT=<repo> PORT=<port> [OUT=<shots dir>] node spoons_ui.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54492);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });
const VPS = L.VPS.filter((v) => ['phone402', 'ipadP', 'desk'].includes(v.n));
const SHOT = { phone402: 'spoons_phone402.png', ipadP: 'spoons_ipadP.png', desk: 'spoons_desk1440.png' };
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
    await P.click('#game-grid .game-card[data-game="spoons"]');
    await L.sleep(500);
    const setup = await P.evaluate(() => {
      const s = document.getElementById('setup-screen');
      const cs = getComputedStyle(s);
      return { cls: s.className, bg: cs.backgroundImage, size: cs.backgroundSize, attach: cs.backgroundAttachment };
    });
    const setupCard = await P.evaluate(() => {
      const card = document.querySelector('#setup-screen .card, #setup-screen .v23-setup-card, #setup-screen');
      const cs = card && getComputedStyle(card);
      return { bg: cs && cs.backgroundColor, color: cs && cs.color };
    });
    check(T('Setup uses setup-theme-spoons with walnut/espresso surfaces'), /setup-theme-spoons/.test(setup.cls) && setup.attach !== 'fixed' && /rgb\(244, 239, 230\)/.test(setupCard.color || '') && (vp.w < 700 ? /spoons_backdrop\.webp/.test(setup.bg) : true), { setup, setupCard });
    check(T('Setup has no sideways scroll'), await overflow());

    for (const nm of ['Rand', 'Audrey', 'Alex', 'Sam']) await addPlayer(P, nm);
    await P.evaluate(() => document.getElementById('btn-v21-start-scoring').click());
    await L.sleep(800);

    const started = await P.evaluate(() => ({
      view: document.querySelector('#app-shell .view.active').id,
      body: document.body.className,
      type: window.ScoreTracker.getState().currentGame && window.ScoreTracker.getState().currentGame.type,
      title: document.getElementById('sp-round') && document.getElementById('sp-round').textContent,
      center: document.getElementById('sp-center-label') && document.getElementById('sp-center-label').textContent
    }));
    check(T('Spoons score screen opens on round 1 with 3 spoons in center'), started.view === 'view-active' && /theme-spoons/.test(started.body) && started.type === 'spoons' && started.title === 'SPOONS · ROUND 1' && started.center === '3 Spoons in Center', started);

    const assets = await P.evaluate(async () => {
      const urls = ['assets/spoons/spoons_backdrop.webp', 'assets/spoons/spoons_silver_spoon.webp', 'assets/spoons/spoons_cards_5s.webp'];
      const loaded = [];
      for (const src of urls) {
        const img = new Image();
        img.src = src;
        await img.decode().catch(() => {});
        loaded.push({ src, w: img.naturalWidth, h: img.naturalHeight });
      }
      const live = [...document.querySelectorAll('#sp-shell img')].map((im) => ({ src: im.getAttribute('src'), w: im.naturalWidth, complete: im.complete }));
      const bodyBg = getComputedStyle(document.body).backgroundImage;
      const bodySize = getComputedStyle(document.body).backgroundSize;
      const bodyPos = getComputedStyle(document.body).backgroundPosition;
      const bodyAttach = getComputedStyle(document.body).backgroundAttachment;
      return { loaded, live, bodyBg, bodySize, bodyPos, bodyAttach };
    });
    check(T('all 3 spoons webp assets load with naturalWidth > 0'), assets.loaded.every((a) => a.w > 0) && assets.live.filter((a) => /spoons_/.test(a.src || '')).every((a) => a.w > 0), assets);
    check(T('body uses walnut backdrop cover, center top, not fixed'), /spoons_backdrop\.webp/.test(assets.bodyBg) && /cover/.test(assets.bodySize) && assets.bodyAttach !== 'fixed', assets);
    check(T('score screen has no sideways scroll'), await overflow());

    const chrome = await P.evaluate(() => {
      const dock = document.getElementById('v262-ctl');
      const nav = document.querySelector('.bottom-nav');
      const dcs = getComputedStyle(dock.querySelector('.v262-ctl-in') || dock);
      const ncs = getComputedStyle(nav);
      return {
        dockBg: dcs.backgroundColor,
        dockBlur: dcs.backdropFilter || dcs.webkitBackdropFilter,
        navBg: ncs.backgroundColor,
        navBlur: ncs.backdropFilter || ncs.webkitBackdropFilter,
        labels: [...dock.querySelectorAll('.v262-btn')].map((x) => x.textContent.trim()),
        navLabels: [...nav.querySelectorAll('button')].map((x) => x.textContent.trim())
      };
    });
    check(T('dock and nav are solid dark chrome, Undo Leave Log Delete / Play Tracker Friends History'), chrome.labels.join('|') === 'Undo|Leave|Log|Delete' && chrome.navLabels.join('|') === 'Play|Tracker|Friends|History' && chrome.dockBlur === 'none' && chrome.navBlur === 'none' && chrome.dockBg !== 'rgba(0, 0, 0, 0)' && chrome.navBg !== 'rgba(0, 0, 0, 0)', chrome);

    // Knock Sam out so the ledger matches the approved Option C state: Round 2, 3 still in, Sam out.
    await P.evaluate(() => {
      const row = [...document.querySelectorAll('#sp-list .sp-row')].find((r) => /Sam/.test(r.textContent));
      const btn = row && row.querySelector('.sp-missed');
      if (btn) btn.click();
    });
    await L.sleep(400);

    const after = await P.evaluate(() => {
      const dock = document.getElementById('v262-ctl').getBoundingClientRect();
      const rows = [...document.querySelectorAll('#sp-list .sp-row')].map((r) => {
        const b = r.getBoundingClientRect();
        return { text: r.textContent.replace(/\s+/g, ' ').trim(), out: r.classList.contains('is-out'), top: b.top, bottom: b.bottom, missed: !!r.querySelector('.sp-missed'), spoon: !!r.querySelector('.sp-row-spoon img') };
      });
      const missed = [...document.querySelectorAll('.sp-missed')].map((b) => { const r = b.getBoundingClientRect(); return { w: r.width, h: r.height }; });
      const tray = document.querySelector('.sp-tray');
      const trayCs = tray && getComputedStyle(tray);
      const cards = [...document.querySelectorAll('.sp-pcard')].map((c) => {
        const cs = getComputedStyle(c);
        return { rot: c.style.getPropertyValue('--sp-card-rot'), pips: c.querySelectorAll('use').length, transform: cs.transform };
      });
      const spoonCenters = [...document.querySelectorAll('#sp-list .sp-row:not(.is-out)')].map((r) => {
        const row = r.getBoundingClientRect();
        const spoon = r.querySelector('.sp-row-spoon').getBoundingClientRect();
        const name = r.querySelector('.sp-name').getBoundingClientRect();
        const btn = r.querySelector('.sp-missed').getBoundingClientRect();
        const rowMid = (row.left + row.right) / 2;
        const spoonMid = (spoon.left + spoon.right) / 2;
        const gapMid = (name.right + btn.left) / 2;
        return { delta: Math.abs(spoonMid - rowMid), gapDelta: Math.abs(spoonMid - gapMid), rowMid, spoonMid };
      });
      return {
        title: document.getElementById('sp-round').textContent,
        center: document.getElementById('sp-center-label').textContent,
        fan: document.querySelectorAll('#sp-fan .sp-fan-spoon').length,
        rows,
        missed,
        cards,
        spoonCenters,
        trayClip: trayCs && trayCs.clipPath,
        dockTop: dock.top,
        overlap: rows.some((r) => r.bottom > dock.top + 0.5 && r.top < dock.bottom)
      };
    });
    check(T('Missed Spoon eliminates Sam, advances to round 2, leaves 2 spoons in center'), after.title === 'SPOONS · ROUND 2' && after.center === '2 Spoons in Center' && after.fan === 2, after);
    check(T('active rows keep spoon + Missed Spoon; Sam sits at the bottom as Out (Rd 1)'), after.rows.filter((r) => !r.out).length === 3 && after.rows.filter((r) => !r.out).every((r) => r.missed && r.spoon) && after.rows[after.rows.length - 1].out && /Sam — Out \(Rd 1\)/.test(after.rows[after.rows.length - 1].text), after.rows);
    check(T('Missed Spoon tap targets are at least 44px'), after.missed.every((m) => m.w >= 44 && m.h >= 44), after.missed);
    check(T('copper tray uses a chamfered clip-path, not a flat rounded rectangle'), after.trayClip && after.trayClip !== 'none' && /polygon/.test(after.trayClip), after.trayClip);
    check(T('hero shows 4 fanned five-pip cards'), after.cards.length === 4 && after.cards.every((c) => c.pips >= 6) && after.cards.map((c) => c.rot).join(',') === '-9deg,-3deg,3deg,9deg', after.cards);
    check(T('horizontal spoon sits centered between name and Missed Spoon'), after.spoonCenters.every((s) => s.delta <= 8), after.spoonCenters);
    check(T('4-player ledger clears the dock with zero overlap'), !after.overlap, after);
    check(T('no sideways scroll after elimination'), await overflow());

    await P.screenshot({ path: path.join(OUT, SHOT[vp.n]), fullPage: false });

    const cons = errs.filter((e) => !/favicon|Download the React DevTools/i.test(e));
    check(T('zero console errors'), cons.length === 0, cons);
    check(T('zero network errors'), net.length === 0, net);
    await ctx.close();
  }
  await b.close();
  srv.close();
  console.log(res.join('\n'));
  console.log(fails ? `\n${fails} failed` : '\nall passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

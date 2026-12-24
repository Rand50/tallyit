// Header scroll overlap QA for Azul, Between Two Cities, and Libertalia.
// ROOT=<repo> PORT=<port> [OUT=<shots>] node header_scroll_overlap_qa.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54710);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });

const GAMES = [
  { id: 'betweentwocities', n: 4, body: '.b2c-body', hero: '.b2c-hero', pano: '.b2c-panorama', input: '#b2c-rows .b2c-row[data-key="houses"] .b2c-val' },
  { id: 'libertalia', n: 4, body: '.lb-body', hero: '.lb-hero', pano: '.lb-panorama', input: '#lb-direct' },
  { id: 'azul', n: 4, body: '.az-body', hero: '.az-hero', pano: '.az-panorama', input: '#az-tiles-val' }
];
const VPS = [
  { n: 'safari', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 34 },
  { n: 'pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipad', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 700) : ''));
  if (!c) failed++;
};

async function startGame(P, game) {
  await P.evaluate(() => {
    if (window.discardGame) window.discardGame();
    window.showView('new');
  });
  await L.sleep(220);
  await P.evaluate((k) => window.selectGame && window.selectGame(k), game.id);
  await L.sleep(280);
  await P.evaluate(() => {
    [...document.querySelectorAll('#player-chips .player-chip button, #player-chips .chip-remove, #player-chips [aria-label*="Remove"]')].forEach((x) => x.click());
  });
  await L.sleep(80);
  const names = ['Rand', 'Audrey', 'Sam', 'Mia'];
  for (let i = 0; i < game.n; i++) {
    await P.fill('#new-player-name', names[i]);
    await P.click('#btn-add-player');
    await L.sleep(70);
  }
  await P.evaluate(() => {
    const btn = document.getElementById('btn-v21-start-scoring');
    if (btn && !btn.disabled) btn.click();
  });
  await L.sleep(800);
}

function scanOverlap() {
  const clip = (el) => {
    const r = el.getBoundingClientRect();
    let l = Math.max(0, r.left), t = Math.max(0, r.top), rr = Math.min(innerWidth, r.right), b = Math.min(innerHeight, r.bottom);
    for (let n = el.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      const c = getComputedStyle(n);
      if (c.overflowX === 'visible' && c.overflowY === 'visible') continue;
      const q = n.getBoundingClientRect();
      l = Math.max(l, q.left); t = Math.max(t, q.top); rr = Math.min(rr, q.right); b = Math.min(b, q.bottom);
    }
    return { l, t, r: rr, b };
  };
  const vis = (q) => q.r - q.l >= 1 && q.b - q.t >= 1;
  const ov = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1.5;
  const headerBtns = [...document.querySelectorAll('.app-header .app-header-actions button, .app-header .tt-extras-btn')]
    .filter((el) => getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden')
    .map((el) => ({ id: el.id || String(el.className).slice(0, 40), box: clip(el) }))
    .filter((x) => vis(x.box));
  const SEL = 'button,input:not([type=hidden]),select,textarea,[role=button],[role=tab]';
  const controls = [...document.querySelectorAll('#view-active ' + SEL)]
    .filter((el) => !el.closest('.app-header') && getComputedStyle(el).pointerEvents !== 'none')
    .map((el) => ({
      id: (el.id || (typeof el.className === 'string' ? el.className : el.tagName) || '').toString().slice(0, 70),
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 36),
      box: clip(el)
    }))
    .filter((x) => vis(x.box));
  const texts = [...document.querySelectorAll('#view-active *')]
    .filter((el) => {
      if (el.closest('.app-header') || el.closest('[aria-hidden="true"]')) return false;
      if (el.closest('.b2c-hero, .lb-hero, .az-hero')) return false;
      return [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    })
    .map((el) => ({
      id: (el.id || (typeof el.className === 'string' ? el.className : el.tagName) || '').toString().slice(0, 70),
      text: (el.textContent || '').trim().slice(0, 36),
      box: clip(el)
    }))
    .filter((x) => vis(x.box));
  const hits = [];
  for (const btn of headerBtns) {
    for (const t of controls) if (ov(btn.box, t.box)) hits.push({ kind: 'ctl', btn: btn.id, target: t.id, text: t.text });
    for (const t of texts) if (ov(btn.box, t.box)) hits.push({ kind: 'txt', btn: btn.id, target: t.id, text: t.text });
  }
  return { hits, headerCount: headerBtns.length, controlCount: controls.length };
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });

  for (const vp of VPS) {
    const { ctx, P, errs } = await L.open(b, vp, PORT);
    for (const game of GAMES) {
      const tag = vp.n + ' ' + game.id;
      await startGame(P, game);
      const top = await P.evaluate((g) => {
        const hero = document.querySelector(g.hero);
        const pano = document.querySelector(g.pano);
        const extras = document.getElementById('btn-extras');
        const sat = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tt-sat')) || 0;
        const er = extras ? extras.getBoundingClientRect() : null;
        return {
          view: (document.querySelector('.view.active') || {}).id,
          type: window.ScoreTracker.getState().currentGame && window.ScoreTracker.getState().currentGame.type,
          heroTop: hero ? hero.getBoundingClientRect().top : 99,
          panoTop: pano ? pano.getBoundingClientRect().top : 99,
          extrasTop: er ? er.top : -1,
          sat,
          scrollW: document.documentElement.scrollWidth,
          innerW: innerWidth,
          bodyScroll: document.querySelector(g.body) ? document.querySelector(g.body).scrollTop : -1
        };
      }, game);
      check(tag + ' scoring started', top.view === 'view-active' && top.type === game.id, top);
      check(tag + ' header art starts at y=0', top.heroTop <= 1 && top.panoTop <= 0.5, top);
      check(tag + ' no sideways overflow at top', top.scrollW <= top.innerW, top);
      if (vp.n === 'pwa') {
        check(tag + ' PWA --tt-sat is 62px', Math.round(top.sat) === 62, top);
        check(tag + ' Extras sits below the Dynamic Island', top.extrasTop >= 62, top);
      }
      const topScan = await P.evaluate(scanOverlap);
      check(tag + ' header buttons do not overlap scoring at top', topScan.hits.length === 0, topScan.hits);
      if (game.id === 'betweentwocities') {
        const tabsH = await P.evaluate(() => document.querySelector('.b2c-city-tabs').getBoundingClientRect().height);
        check(tag + ' city tabs keep their tap height', tabsH >= 40, tabsH);
      }
      if (game.id === 'azul') {
        const brand = await P.evaluate(() => {
          const el = document.querySelector('.az-brand');
          const r = el.getBoundingClientRect();
          const btns = [...document.querySelectorAll('.app-header .app-header-actions button, .app-header .tt-extras-btn')]
            .map((b) => b.getBoundingClientRect())
            .filter((b) => b.width > 2 && b.height > 2);
          const hits = btns.filter((b) => Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1.5 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1.5);
          return { top: r.top, bottom: r.bottom, hits: hits.length, panoTop: document.querySelector('.az-panorama').getBoundingClientRect().top };
        });
        check(tag + ' TallyIt wordmark does not overlap header buttons', brand.hits === 0, brand);
        if (vp.n === 'pwa') check(tag + ' TallyIt wordmark sits below y=112', brand.top >= 112, brand);
      }
      await P.screenshot({ path: path.join(OUT, 'overlap-' + game.id + '-' + vp.n + '-top.png') });

      await P.evaluate((sel) => {
        window.scrollTo(0, 1e7);
        const view = document.getElementById('view-active');
        if (view) view.scrollTop = view.scrollHeight;
        const body = document.querySelector(sel);
        if (body) body.scrollTop = body.scrollHeight;
      }, game.body);
      await L.sleep(180);
      const bottom = await P.evaluate((g) => {
        const body = document.querySelector(g.body);
        return {
          bodyScroll: body ? body.scrollTop : -1,
          bodyMax: body ? body.scrollHeight - body.clientHeight : -1,
          scrollW: document.documentElement.scrollWidth,
          innerW: innerWidth,
          headerTop: document.querySelector('.app-header').getBoundingClientRect().top
        };
      }, game);
      const botScan = await P.evaluate(scanOverlap);
      check(tag + ' header stays at y=0 after scrolling', Math.abs(bottom.headerTop) <= 1, bottom);
      check(tag + ' header buttons do not overlap scoring at bottom', botScan.hits.length === 0, botScan.hits);
      check(tag + ' no sideways overflow at bottom', bottom.scrollW <= bottom.innerW, bottom);
      await P.screenshot({ path: path.join(OUT, 'overlap-' + game.id + '-' + vp.n + '-bottom.png') });

      await P.evaluate((sel) => {
        const body = document.querySelector(sel);
        if (body) body.scrollTop = 0;
        window.scrollTo(0, 0);
      }, game.body);
      await L.sleep(80);

      await P.click('#btn-extras');
      await L.sleep(200);
      const opened = await P.evaluate(() => {
        const extras = document.getElementById('btn-extras');
        const menu = document.getElementById('tt-extras-menu');
        const badge = document.querySelector('#tt-extras-wrap .tt-extras-badge');
        const r = menu && !menu.hidden ? menu.getBoundingClientRect() : null;
        return {
          open: extras && extras.getAttribute('aria-expanded') === 'true',
          hidden: !menu || menu.hidden,
          box: r ? { l: r.left, r: r.right, t: r.top, b: r.bottom } : null,
          timer: menu && menu.querySelector('[data-ex="timer-live"]') ? menu.querySelector('[data-ex="timer-live"]').textContent : '',
          badgeHidden: !badge || badge.hidden
        };
      });
      check(tag + ' Extras dropdown opens in viewport', opened.open && opened.box && opened.box.l >= 0 && opened.box.r <= vp.w + 1 && opened.box.t >= 0, opened);
      await P.click('[data-ex="timer-toggle"]');
      await L.sleep(1100);
      await P.click('#btn-extras');
      await L.sleep(200);
      const running = await P.evaluate(() => {
        const badge = document.querySelector('#tt-extras-wrap .tt-extras-badge');
        return {
          badgeHidden: !badge || badge.hidden,
          badgeText: badge && !badge.hidden ? badge.textContent : ''
        };
      });
      check(tag + ' running timer badge is live', !running.badgeHidden && /\d:\d\d/.test(running.badgeText), running);
      await P.screenshot({ path: path.join(OUT, 'overlap-' + game.id + '-' + vp.n + '-extras.png') });
      await P.click('#btn-extras');
      await L.sleep(120);
      await P.click('[data-ex="timer-toggle"]');
      await L.sleep(80);
      await P.keyboard.press('Escape');
      await P.evaluate(() => { const b = document.getElementById('btn-extras'); if (b && b.getAttribute('aria-expanded') === 'true') b.click(); });
      await L.sleep(80);

      if (vp.w <= 600) {
        if (game.id === 'azul') {
          await P.click('#az-tiles-val');
          await L.sleep(80);
        }
        const field = await P.$(game.input);
        check(tag + ' score field exists for keyboard', !!field, game.input);
        if (field) {
          await field.click();
          await L.sleep(80);
          await field.fill('7');
          const kbOpen = await P.evaluate(() => document.body.classList.contains('tt-kb-open'));
          check(tag + ' typing sets body.tt-kb-open', kbOpen, kbOpen);
          await field.evaluate((el) => el.blur());
          await L.sleep(200);
          const kbClosed = await P.evaluate(() => document.body.classList.contains('tt-kb-open'));
          check(tag + ' blur clears body.tt-kb-open', !kbClosed, kbClosed);
        }
      }

      const pageErrs = errs.filter((e) => !/favicon|Download the React DevTools/i.test(e));
      check(tag + ' zero console or page errors', pageErrs.length === 0, pageErrs);
    }
    await ctx.close();
  }

  await b.close();
  srv.close();
  console.log(results.join('\n'));
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED', '(' + (results.length - failed) + '/' + results.length + ')');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

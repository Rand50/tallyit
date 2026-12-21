// v40 Feed reactions + comments. Usage: cd pwtest && node v40_feed_interactions.js
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright-core');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = +(process.env.PORT || 54650);
const OUT = process.env.OUT || path.join(__dirname, 'v40dev');
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'mock-v30.js'), 'utf8');
const results = []; let failed = 0;
const check = (n, c, x) => { results.push(`${c ? 'PASS' : 'FAIL'} ${n}${!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 900) : ''}`); if (!c) failed++; };
const T = require('./v30_seed.js');
const { ME, gid } = T;
fs.mkdirSync(OUT, { recursive: true });

async function open(b, { v40 = true, vp, pre } = {}) {
  const V = vp || { w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 };
  const ctx = await b.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.s, isMobile: V.m, hasTouch: V.m });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
  await ctx.addInitScript(T.init, [T.feedSeed(), true, true]);
  await ctx.addInitScript((on) => { if (on) sessionStorage.setItem('__v40', 'on'); }, v40);
  if (pre) await ctx.addInitScript(pre);
  const P = await ctx.newPage(); const errs = [];
  P.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  P.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  P.on('dialog', (d) => d.accept());
  const cdp = await ctx.newCDPSession(P);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: V.top || 0, bottom: V.bottom || 0, left: 0, right: 0 } });
  await P.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'networkidle' });
  await P.evaluate((u) => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: u, email: 'rand@example.com' } }), ME);
  await L.sleep(1800);
  return { ctx, P, errs };
}
const friends = async (P) => { await P.evaluate(() => window.showView('social')); await L.sleep(1600); };
const calls = (P, fn) => P.evaluate((fn) => window.__v30calls.filter((c) => !fn || c[0] === fn), fn);

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox'] });
  try {
    {
      const { ctx, P, errs } = await open(b, { v40: false }); await friends(P); await L.sleep(800);
      check('gating: v40 RPCs missing -> no reaction bar, no console errors', await P.evaluate(() => document.querySelectorAll('.v40-ix').length === 0) && errs.filter((e) => !/Failed to load resource/.test(e)).length === 0, errs);
      await ctx.close();
    }
    const sizes = [
      { n: 'iphone402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
      { n: 'ipadP', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 },
      { n: 'ipadL', w: 1180, h: 820, s: 2, m: true, top: 24, bottom: 20 },
      { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
    ];
    for (const vp of sizes) {
      const { ctx, P, errs } = await open(b, { vp }); await friends(P); await L.sleep(1200);
      const g = await P.evaluate(() => {
        const cards = [...document.querySelectorAll('#soc-panel-feed .v30-fd-card')];
        const bar = cards[0] && cards[0].querySelector('.v40-ix');
        const taps = bar ? [...bar.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), t: b.getAttribute('aria-label') || b.textContent }; }) : [];
        return {
          cards: cards.length, bars: document.querySelectorAll('#soc-panel-feed .v40-ix').length,
          rx: bar ? bar.querySelectorAll('[data-v40-rx]').length : 0,
          taps, sw: document.documentElement.scrollWidth, vw: innerWidth,
          overflow: document.documentElement.scrollWidth > innerWidth
        };
      });
      check(vp.n + ': one batch list_feed_interactions for the page', (await calls(P, 'list_feed_interactions')).length >= 1 && (await calls(P, 'list_feed_interactions')).some((c) => (c[1].p_game_ids || []).length === 10), await calls(P, 'list_feed_interactions'));
      check(vp.n + ': each visible card has 5 reactions + comment', g.cards === 10 && g.bars === 10 && g.rx === 5, g);
      check(vp.n + ': tap targets >= 44px', g.taps.length && g.taps.every((t) => t.w >= 43.5 && t.h >= 43.5), g.taps);
      check(vp.n + ': no sideways scroll', !g.overflow && g.sw <= g.vw, g);
      await P.screenshot({ path: path.join(OUT, vp.n + '-feed.png'), fullPage: false });

      const like = P.locator('#soc-panel-feed .v30-fd-card').first().locator('[data-v40-rx="like"]');
      await like.click(); await L.sleep(500);
      check(vp.n + ': optimistic like toggles on', await like.getAttribute('aria-pressed') === 'true');
      await like.click(); await L.sleep(500);
      check(vp.n + ': second tap toggles like off', await like.getAttribute('aria-pressed') === 'false');

      await P.locator('#soc-panel-feed .v30-fd-card').first().locator('[data-v40-act="comments"]').click(); await L.sleep(600);
      check(vp.n + ': comment thread opens with empty copy and 16px composer', await P.evaluate(() => {
        const th = document.querySelector('#soc-panel-feed .v40-thread'); const ta = th && th.querySelector('.v40-in');
        return !!(th && /No comments yet/.test(th.textContent) && ta && parseFloat(getComputedStyle(ta).fontSize) >= 16);
      }));
      const ta = P.locator('#soc-panel-feed .v40-thread .v40-in').first();
      await ta.fill('Nice game'); await P.locator('#soc-panel-feed .v40-thread .v40-send').first().click(); await L.sleep(600);
      check(vp.n + ': comment appears escaped in the thread', await P.evaluate(() => /Nice game/.test((document.querySelector('#soc-panel-feed .v40-thread') || {}).textContent || '')));
      await P.screenshot({ path: path.join(OUT, vp.n + '-comments.png'), fullPage: false });

      await P.locator('#soc-panel-feed .v30-fd-card').nth(1).click({ position: { x: 20, y: 20 } }); await L.sleep(1200);
      const det = await P.evaluate(() => {
        const r = document.getElementById('v26-hist-sheet');
        return r && !r.hidden ? { open: true, rx: r.querySelectorAll('[data-v40-rx]').length, thread: !!r.querySelector('.v40-thread'), compose: !!r.querySelector('.v40-in') } : { open: false };
      });
      check(vp.n + ': post detail shows reactions and comments', det.open && det.rx === 5 && det.thread && det.compose, det);
      await P.evaluate(() => { const s = document.querySelector('#v26-hist-sheet .v40-sec'); if (s) s.scrollIntoView({ block: 'center' }); });
      await L.sleep(200);
      await P.screenshot({ path: path.join(OUT, vp.n + '-detail.png'), fullPage: false });
      check(vp.n + ': no console errors', errs.filter((e) => !/Failed to load resource/.test(e)).length === 0, errs);
      await ctx.close();
    }

    {
      const { ctx, P, errs } = await open(b, { pre: () => sessionStorage.setItem('__v40_toggle_fail', '1') }); await friends(P); await L.sleep(1000);
      const like = P.locator('#soc-panel-feed .v30-fd-card').first().locator('[data-v40-rx="fire"]');
      check('toggle-fail run: reaction bar is present', await like.count() === 1);
      await like.click(); await L.sleep(600);
      check('failed toggle rolls back and shows a calm error', await like.getAttribute('aria-pressed') !== 'true' && await P.evaluate(() => /try again|offline|reconnect/i.test((document.querySelector('#soc-panel-feed .v40-err:not([hidden])') || {}).textContent || '')));
      check('fail run: no uncaught errors', errs.filter((e) => /pageerror/.test(e)).length === 0, errs);
      await ctx.close();
    }
  } catch (e) { check('suite crashed', false, String(e && e.stack || e)); }
  await b.close(); srv.close();
  console.log(results.join('\n')); console.log(failed ? failed + ' FAILED' : 'ALL PASSED (' + results.length + ' checks)');
  process.exit(failed ? 1 : 0);
})();

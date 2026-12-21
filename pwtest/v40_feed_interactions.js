// v40 Feed reactions + comments. Usage: cd pwtest && node v40_feed_interactions.js
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright-core');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = +(process.env.PORT || 54650);
const OUT = process.env.OUT || path.join(__dirname, 'v40dev');
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'mock-v30.js'), 'utf8');
let PHOTO = null;
const results = []; let failed = 0;
const check = (n, c, x) => { results.push(`${c ? 'PASS' : 'FAIL'} ${n}${!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 900) : ''}`); if (!c) failed++; };
const T = require('./v30_seed.js');
const { ME, gid } = T;
fs.mkdirSync(OUT, { recursive: true });

const lum = (hex) => { const n = parseInt(hex.slice(1), 16); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(n >> 16 & 255) + 0.7152 * f(n >> 8 & 255) + 0.0722 * f(n & 255); };
const hex = (c) => { const m = String(c).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/); if (!m) return null; return '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join(''); };
const contrast = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };

async function open(b, { v40 = true, vp, pre } = {}) {
  const V = vp || { w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 };
  const ctx = await b.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.s, isMobile: V.m, hasTouch: V.m });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
  await ctx.route('**/__v30photo/**', (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: fs.readFileSync(PHOTO) }));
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
const pillContrast = (P, sel) => P.evaluate((sel) => {
  const el = document.querySelector(sel); if (!el) return null;
  const cs = getComputedStyle(el);
  return { color: cs.color, bg: cs.backgroundColor, border: cs.borderTopColor, resize: cs.resize };
}, sel);

(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox'] });
  try {
    PHOTO = await T.makePhoto(b);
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
        const broken = [...document.querySelectorAll('#soc-panel-feed img.v30-fd-th')].filter((img) => img.naturalWidth === 0 && img.getAttribute('src'));
        return {
          cards: cards.length, bars: document.querySelectorAll('#soc-panel-feed .v40-ix').length,
          rx: bar ? bar.querySelectorAll('[data-v40-rx]').length : 0,
          taps, sw: document.documentElement.scrollWidth, vw: innerWidth,
          overflow: document.documentElement.scrollWidth > innerWidth,
          headerRefresh: !!document.querySelector('#btn-refresh-social'),
          feedRefresh: !!document.querySelector('[data-fd="refresh"]'),
          broken: broken.length,
          thumbs: document.querySelectorAll('#soc-panel-feed img.v30-fd-th, #soc-panel-feed .v30-fd-th.ph').length
        };
      });
      check(vp.n + ': one batch list_feed_interactions for the page', (await calls(P, 'list_feed_interactions')).length >= 1 && (await calls(P, 'list_feed_interactions')).some((c) => (c[1].p_game_ids || []).length === 10), await calls(P, 'list_feed_interactions'));
      check(vp.n + ': each visible card has 5 reactions + comment', g.cards === 10 && g.bars === 10 && g.rx === 5, g);
      check(vp.n + ': tap targets >= 44px', g.taps.length && g.taps.every((t) => t.w >= 43.5 && t.h >= 43.5), g.taps);
      check(vp.n + ': no sideways scroll', !g.overflow && g.sw <= g.vw, g);
      check(vp.n + ': one header Refresh, no Feed-strip Refresh', g.headerRefresh && !g.feedRefresh, g);
      check(vp.n + ': no broken photo thumbnails', g.broken === 0, g);

      const catan = P.locator(`#soc-panel-feed .v30-fd-card[data-game-id="${gid(21)}"]`);
      await catan.locator('[data-v40-rx="like"]').click(); await L.sleep(400);
      await catan.locator('[data-v40-rx="gg"]').click(); await L.sleep(500);
      const likeOn = await pillContrast(P, `#soc-panel-feed .v30-fd-card[data-game-id="${gid(21)}"] [data-v40-rx="like"].is-on`);
      const likeHex = likeOn && hex(likeOn.color), likeBg = likeOn && hex(likeOn.bg);
      check(vp.n + ': Catan active Like/GG stay dark-on-parchment at >= 4.5:1', likeHex && likeBg && contrast(likeHex, likeBg) >= 4.5 && await catan.locator('[data-v40-rx="like"]').getAttribute('aria-pressed') === 'true' && /1/.test(await catan.locator('[data-v40-rx="like"]').innerText()) && /1/.test(await catan.locator('[data-v40-rx="gg"]').innerText()), { likeOn, cr: likeHex && likeBg ? contrast(likeHex, likeBg) : null });
      await catan.scrollIntoViewIfNeeded();
      await P.screenshot({ path: path.join(OUT, vp.n + '-catan-active.png'), fullPage: false });

      const nertz = P.locator(`#soc-panel-feed .v30-fd-card[data-game-id="${gid(16)}"]`);
      await nertz.scrollIntoViewIfNeeded();
      await nertz.locator('[data-v40-rx="like"]').click(); await L.sleep(400);
      await nertz.locator('[data-v40-rx="gg"]').click(); await L.sleep(500);
      const nertzOn = await pillContrast(P, `#soc-panel-feed .v30-fd-card[data-game-id="${gid(16)}"] [data-v40-rx="like"].is-on`);
      const nHex = nertzOn && hex(nertzOn.color), nBg = nertzOn && hex(nertzOn.bg);
      check(vp.n + ': Nertz active Like/GG stay light-on-dark at >= 4.5:1', nHex && nBg && contrast(nHex, nBg) >= 4.5 && await nertz.locator('[data-v40-rx="gg"]').getAttribute('aria-pressed') === 'true', { nertzOn, cr: nHex && nBg ? contrast(nHex, nBg) : null });
      await P.screenshot({ path: path.join(OUT, vp.n + '-nertz-active.png'), fullPage: false });

      await catan.scrollIntoViewIfNeeded();
      await catan.locator('[data-v40-act="comments"]').click(); await L.sleep(700);
      const thread = await P.evaluate((id) => {
        const card = document.querySelector(`#soc-panel-feed .v30-fd-card[data-game-id="${id}"]`);
        const btn = card && card.querySelector('.v40-cbtn.is-on');
        const send = card && card.querySelector('.v40-send');
        const ta = card && card.querySelector('.v40-in');
        const bcs = btn ? getComputedStyle(btn) : {};
        const scs = send ? getComputedStyle(send) : {};
        const tcs = ta ? getComputedStyle(ta) : {};
        return {
          open: !!(card && card.querySelector('.v40-thread')),
          empty: /No comments yet/.test((card && card.textContent) || ''),
          font: ta ? parseFloat(tcs.fontSize) : 0,
          resize: tcs.resize,
          sendDisabled: !!(send && send.disabled),
          btn: { color: bcs.color, bg: bcs.backgroundColor },
          send: { color: scs.color, bg: scs.backgroundColor }
        };
      }, gid(21));
      const btnC = hex(thread.btn.color), btnB = hex(thread.btn.bg), sendC = hex(thread.send.color), sendB = hex(thread.send.bg);
      check(vp.n + ': Catan expanded comments: active Comment + disabled Send meet 4.5:1, textarea resize none', thread.open && thread.empty && thread.font >= 16 && thread.resize === 'none' && thread.sendDisabled && btnC && btnB && contrast(btnC, btnB) >= 4.5 && sendC && sendB && contrast(sendC, sendB) >= 4.5, { thread, btn: btnC && btnB ? contrast(btnC, btnB) : null, send: sendC && sendB ? contrast(sendC, sendB) : null });
      await P.screenshot({ path: path.join(OUT, vp.n + '-catan-comments.png'), fullPage: false });

      const ta = catan.locator('.v40-in');
      await ta.fill('Nice game'); await catan.locator('.v40-send').click(); await L.sleep(600);
      check(vp.n + ': comment appears escaped in the thread', await P.evaluate((id) => /Nice game/.test((document.querySelector(`#soc-panel-feed .v30-fd-card[data-game-id="${id}"] .v40-thread`) || {}).textContent || ''), gid(21)));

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

    {
      const { ctx, P } = await open(b); await friends(P); await L.sleep(1000);
      await P.evaluate(() => { const img = document.querySelector('#soc-panel-feed img.v30-fd-th'); if (img) { img.src = '/broken-thumb-404.jpg'; } });
      await L.sleep(500);
      check('broken thumb URL falls back to the camera placeholder', await P.evaluate(() => !document.querySelector('#soc-panel-feed img.v30-fd-th[src*="broken-thumb-404"]') && !!document.querySelector('#soc-panel-feed .v30-fd-th.ph')));
      await ctx.close();
    }
  } catch (e) { check('suite crashed', false, String(e && e.stack || e)); }
  await b.close(); srv.close();
  console.log(results.join('\n')); console.log(failed ? failed + ' FAILED' : 'ALL PASSED (' + results.length + ' checks)');
  process.exit(failed ? 1 : 0);
})();

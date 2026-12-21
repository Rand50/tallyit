// v42 per-player sharing layout + screenshots. Usage: cd pwtest && node v42_sharing.js
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright-core');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = +(process.env.PORT || 54642);
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'mock-v30.js'), 'utf8');
const T = require('./v30_seed.js');
const { ME, gid } = T;
const ART = process.env.ART || '/opt/cursor/artifacts';
const results = []; let failed = 0;
const check = (n, c, x) => { results.push(`${c ? 'PASS' : 'FAIL'} ${n}${!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 900) : ''}`); if (!c) failed++; };

const VPS = [
  { name: 'iphone402', w: 402, h: 874, s: 3, m: true },
  { name: 'ipad820', w: 820, h: 1180, s: 2, m: true },
  { name: 'desktop1440', w: 1440, h: 900, s: 1, m: false }
];

async function open(b, vp, data) {
  const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: vp.m, hasTouch: vp.m });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
  await ctx.route('**/__v30photo/**', (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64') }));
  await ctx.addInitScript(T.init, [data || T.feedSeed(), true, true]);
  const P = await ctx.newPage(); const errs = [];
  P.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  P.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await P.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'networkidle' });
  await P.evaluate((u) => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: u, email: 'rand@example.com' } }), ME);
  await L.sleep(1800);
  return { ctx, P, errs };
}

(async () => {
  fs.mkdirSync(ART, { recursive: true });
  const srv = L.serve(ROOT, PORT);
  const b = await chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox'] });
  try {
    for (const vp of VPS) {
      const { ctx, P, errs } = await open(b, vp);
      await T.start(P, 'catan');
      await P.evaluate(() => window.openEndGameModal()); await L.sleep(500);
      const log = await P.evaluate(() => {
        const m = document.getElementById('v21-end-game-modal');
        const btns = [...m.querySelectorAll('button')].filter((x) => x.checkVisibility()).map((x) => ((x.querySelector('.v21-sheet-btn-title') || x).textContent.trim() || x.getAttribute('aria-label')));
        const post = document.getElementById('btn-v30-log-post'), save = document.getElementById('btn-v21-end-save');
        const pr = post && post.getBoundingClientRect(), sr = save && save.getBoundingClientRect();
        return { hidden: m.hidden, btns, postW: pr && Math.round(pr.width), saveW: sr && Math.round(sr.width), postH: pr && Math.round(pr.height), saveH: sr && Math.round(sr.height),
          sw: document.documentElement.scrollWidth, vw: innerWidth, hint: (document.getElementById('v30-log-hint') || {}).textContent || '' };
      });
      check(vp.name + ' Log sheet: Share with friends | Players only, 1 tap, no sideways scroll',
        !log.hidden && log.btns.includes('Share with friends') && log.btns.includes('Players only') && log.postH >= 52 && log.saveH >= 52 && Math.abs(log.postW - log.saveW) < 2 && log.sw <= log.vw + 1 && /Share with friends/.test(log.hint), log);
      await P.screenshot({ path: path.join(ART, 'v42_log_sheet_' + vp.name + '.png'), fullPage: false });
      await P.evaluate(() => window.closeEndGameModal && closeEndGameModal()); await L.sleep(200);

      await P.evaluate(() => window.showView('social')); await L.sleep(1600);
      await P.waitForSelector('.v30-fd-card', { timeout: 8000 }).catch(() => {});
      await L.sleep(600);
      const feed = await P.evaluate((sid) => {
        const card = document.querySelector('.v30-fd-card[data-game-id="' + sid + '"]');
        const pill = card && card.querySelector('[data-v42-act="toggle"]');
        const r = pill && pill.getBoundingClientRect();
        return { card: !!card, pill: !!pill, label: pill ? pill.textContent.replace(/\s+/g, ' ').trim() : '', h: r ? Math.round(r.height) : 0,
          sw: document.documentElement.scrollWidth, vw: innerWidth };
      }, gid(2));
      check(vp.name + ' Feed: participant card has Share with my friends toggle >= 44px', feed.card && feed.pill && /Share with my friends/.test(feed.label) && feed.h >= 44 && feed.sw <= feed.vw + 1, feed);
      await P.evaluate((sid) => { const c = document.querySelector('.v30-fd-card[data-game-id="' + sid + '"]'); if (c) { c.scrollIntoView({ block: 'center' }); const p = document.getElementById('soc-panel-feed'); if (p) p.scrollTop = Math.max(0, c.offsetTop - 80); } }, gid(2));
      await L.sleep(300);
      await P.screenshot({ path: path.join(ART, 'v42_feed_share_' + vp.name + '.png'), fullPage: false });

      await P.evaluate((sid) => window.TallyItV26History.open(sid), gid(2)); await L.sleep(1200);
      const hist = await P.evaluate(() => {
        const r = document.getElementById('v26-hist-sheet');
        const pill = r && r.querySelector('[data-v42-act="toggle"]');
        return { open: r && !r.hidden, pill: !!pill, text: r ? r.innerText : '', sw: document.documentElement.scrollWidth, vw: innerWidth };
      });
      check(vp.name + ' History: participant sees Share with my friends', hist.open && hist.pill && /Share with my friends/.test(hist.text) && hist.sw <= hist.vw + 1, hist);
      await P.screenshot({ path: path.join(ART, 'v42_history_share_' + vp.name + '.png'), fullPage: false });

      await P.click('#v26-hist-sheet [data-v42-act="toggle"]'); await L.sleep(700);
      const off = await P.evaluate(() => {
        const r = document.getElementById('v26-hist-sheet');
        const pill = r && r.querySelector('[data-v42-act="toggle"]');
        return { pressed: pill && pill.getAttribute('aria-pressed'), hint: !!(r && /Hidden from your friends/.test(r.innerText)) };
      });
      check(vp.name + ' History: turning share Off shows Hidden from your friends', off.pressed === 'false' && off.hint, off);

      check(vp.name + ' zero console / page errors', errs.length === 0, errs);
      await ctx.close();
    }
  } finally {
    await b.close(); srv.close();
  }
  console.log(results.join('\n'));
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

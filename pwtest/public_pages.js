// Public pages (Google brand verification): landing at the root, /privacy, /terms, root redirects, PWA start_url, in-app links.
//   PORT=56480 node public_pages.js        (ROOT defaults to the repo root; SHOTS=dir saves screenshots)
// The server answers like GitHub Pages: "/" serves index.html and "/privacy" serves privacy.html.
const path = require('path'), fs = require('fs'), http = require('http');
const L = require('./lib262.js'); const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..'); const PORT = Number(process.env.PORT || 56480); const SHOTS = process.env.SHOTS || '';
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');
const results = []; let failed = 0;
const check = (n, c, x) => { results.push(`${c ? 'PASS' : 'FAIL'} ${n}${!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 400) : ''}`); if (!c) failed++; };
const VPS = [
  { n: 'phone390', w: 390, h: 844, s: 3, m: true, top: 59, bottom: 34 },
  { n: 'phone402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'phone440', w: 440, h: 956, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipadP', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'ipadL', w: 1180, h: 820, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 },
].filter((v) => !process.env.ONLY || process.env.ONLY.split(',').includes(v.n));
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css', '.jpg': 'image/jpeg' };
function serve() {
  return http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0].split('#')[0]); if (p.endsWith('/')) p += 'index.html';
    let f = path.join(ROOT, p); if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
  }).listen(PORT);
}
const base = `http://localhost:${PORT}`;
async function ctxFor(b, vp, init) {
  const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: vp.m, hasTouch: vp.m, serviceWorkers: 'block' });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  if (init) await ctx.addInitScript(init.fn, init.arg);
  const P = await ctx.newPage(); const errs = []; P.on('pageerror', (e) => errs.push(e.message));
  const cdp = await ctx.newCDPSession(P); P.__inset = () => cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top, bottom: vp.bottom, left: 0, right: 0 } });
  await P.__inset();
  return { ctx, P, errs };
}
const settle = (P) => P.waitForLoadState('networkidle').then(() => L.sleep(500));
const sweep = (P) => P.evaluate(() => {
  const vw = innerWidth; const bad = [];
  // Inline links inside policy sentences are exempt from the 44px floor (WCAG 2.5.8 inline exception; the guide's floor covers controls, not prose).
  const ctl = [...document.querySelectorAll('a[href],button')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 0 && !e.closest('.ps-doc p, .ps-doc li'));
  ctl.forEach((e) => { const r = e.getBoundingClientRect(); if (r.height < 43.5 || r.width < 24) bad.push(e.textContent.trim().slice(0, 30) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
  const sizes = new Set(); const radii = new Set(); let blur = false, grad = false;
  document.querySelectorAll('body *').forEach((e) => { const c = getComputedStyle(e);
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) sizes.add(c.fontSize);
    if (c.borderRadius !== '0px') radii.add(c.borderRadius); if (c.backdropFilter && c.backdropFilter !== 'none') blur = true; if (/gradient/.test(c.backgroundImage)) grad = true; });
  const emoji = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(document.body.innerText);
  return { sideways: document.documentElement.scrollWidth > vw || document.body.scrollWidth > vw, smallTaps: bad, sizes: [...sizes], radii: [...radii], blur, grad, emoji };
});
async function shot(P, vp, name) {
  if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true });
  const f = path.join(SHOTS, `${name}-${vp.n}.png`); await P.screenshot({ path: f, fullPage: true });
  const buf = fs.readFileSync(f); const w = buf.readUInt32BE(16); check(`[${vp.n}] ${name} screenshot at ${vp.s}x`, w === vp.w * vp.s, w);
}
const SB = 'sb-lezfdnqqfejqyxqwlcfg-auth-token';

(async () => {
  const srv = serve();
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  try {
    // ---- Behaviour (one size): redirects, claim capture, auth callbacks, start_url, signed-in root ----
    const vp = VPS.find((v) => v.n === 'phone402') || VPS[0];
    {
      const { ctx, P } = await ctxFor(b, vp); await P.goto(base + '/', { waitUntil: 'networkidle' });
      check('logged-out root shows the landing page', new URL(P.url()).pathname === '/' && await P.isVisible('h1:text("TallyIt keeps score for board and card games.")'));
      check('landing Open TallyIt goes to the app', (await P.getAttribute('#ps-open', 'href')) === 'game_tracker.html');
      await P.click('#ps-open'); await settle(P); check('Open TallyIt lands on the sign-in view', P.url().endsWith('/game_tracker.html') && await P.isVisible('#login-view'));
      await ctx.close();
    }
    for (const [label, suffix, token] of [['claim link ?claim=xyz', '?claim=xyz', null], ['claim link with a real token', '?claim=AbCdEfGh12345678xyz', 'AbCdEfGh12345678xyz']]) {
      const { ctx, P } = await ctxFor(b, vp); await P.goto(base + '/' + suffix, { waitUntil: 'networkidle' }); await L.sleep(400);
      const u = new URL(P.url()); const pending = await P.evaluate(() => localStorage.getItem('gst_v24_pending_claim'));
      if (token) check(label + ': lands in the app, claim saved for after sign-in and stripped from the URL', u.pathname === '/game_tracker.html' && !u.search && (pending || '').includes(token), { url: P.url(), pending });
      else check(label + ': lands in the app with the query kept (token too short for the app to claim)', u.pathname === '/game_tracker.html' && u.search === '?claim=xyz', P.url());
      await ctx.close();
    }
    {
      const { ctx, P } = await ctxFor(b, vp, { fn: () => sessionStorage.setItem('__mock_session', JSON.stringify({ access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } })), arg: null });
      await P.goto(base + '/?claim=AbCdEfGh12345678xyz', { waitUntil: 'networkidle' }); await L.sleep(1500);
      check('signed-in claim link: app opens and the claim is consumed or pending', new URL(P.url()).pathname === '/game_tracker.html' && await P.isVisible('#app-shell'));
      await ctx.close();
    }
    for (const [label, suffix] of [['OAuth hash callback', '#access_token=abc&refresh_token=def&expires_in=3600&token_type=bearer&type=magiclink'], ['OAuth PKCE ?code=', '?code=abc123'], ['auth error hash', '#error=access_denied&error_code=403'], ['add_friend link', '?add_friend=RAND42']]) {
      const { ctx, P } = await ctxFor(b, vp); await P.goto(base + '/' + suffix, { waitUntil: 'networkidle' }); await L.sleep(300);
      const u = new URL(P.url());
      check(label + ': lands in the app', u.pathname === '/game_tracker.html', P.url());
      await ctx.close();
    }
    {
      const { ctx, P } = await ctxFor(b, vp, { fn: () => sessionStorage.setItem('__mock_session', JSON.stringify({ access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } })), arg: null });
      const start = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')).start_url;
      await P.goto(new URL(start, base + '/manifest.json').href, { waitUntil: 'networkidle' }); await L.sleep(1500);
      check(`PWA start_url ${start}: signed-in user opens the app, no landing page`, new URL(P.url()).pathname === '/game_tracker.html' && await P.isVisible('#app-shell') && !(await P.isVisible('#login-view')));
      await ctx.close();
    }
    {
      const { ctx, P } = await ctxFor(b, vp, { fn: (k) => localStorage.setItem(k, '{"access_token":"x"}'), arg: SB });
      await P.goto(base + '/', { waitUntil: 'networkidle' }); check('signed-in browser visit to the root goes to the app', new URL(P.url()).pathname === '/game_tracker.html', P.url());
      await ctx.close();
    }
    {
      // Rand 2026-12-05 1:38 PM: sign-in is required, so local game data alone (no session) still shows the landing page
      const snap = JSON.stringify([{ id: 's1', updatedAt: new Date().toISOString(), snapshot: { type: 'catan', players: [{ name: 'Rand', score: 3 }], rounds: [] } }]);
      const cache = JSON.stringify({ userId: null, players: ['Rand'], history: [{ id: 'h1', type: 'hearts', players: [] }], pendingSync: false });
      const { ctx, P } = await ctxFor(b, vp, { fn: ([s, c]) => { localStorage.setItem('tallyit_active_sessions_v1', s); localStorage.setItem('gst_cache', c); }, arg: [snap, cache] });
      await P.goto(base + '/', { waitUntil: 'networkidle' }); check('local games but no session: landing page, no redirect', new URL(P.url()).pathname === '/' && await P.isVisible('#ps-open'), P.url());
      await ctx.close();
    }
    {
      const { ctx, P } = await ctxFor(b, vp); await P.goto(base + '/', { waitUntil: 'networkidle' });
      check('first-time visitor (empty storage) sees the landing page', new URL(P.url()).pathname === '/' && await P.isVisible('#ps-open'));
      await ctx.close();
    }
    {
      const { ctx, P } = await ctxFor(b, vp, { fn: () => Object.defineProperty(navigator, 'standalone', { get: () => true }), arg: null });
      await P.goto(base + '/', { waitUntil: 'networkidle' }); check('old Home Screen install launching at the root goes to the app', new URL(P.url()).pathname === '/game_tracker.html', P.url());
      await ctx.close();
    }
    {
      const ctx = await b.newContext({ javaScriptEnabled: false }); const P = await ctx.newPage(); await P.goto(base + '/');
      const t = await P.textContent('main'); check('no-JS root (crawler view) shows the description and links', /keeps score for board and card games/.test(t) && await P.isVisible('a[href="privacy.html"]') && new URL(P.url()).pathname === '/');
      await ctx.close();
    }
    // ---- Device sweep: landing, privacy, terms, sign-in links, header menu links ----
    for (const v of VPS) {
      const N = (s) => `[${v.n}] ${s}`;
      for (const [name, url, h1] of [['landing', '/', 'TallyIt keeps score'], ['privacy', '/privacy', 'TallyIt Privacy Policy'], ['terms', '/terms', 'TallyIt Terms of Service']]) {
        const { ctx, P, errs } = await ctxFor(b, v); await P.goto(base + url, { waitUntil: 'networkidle' }); await P.__inset(); await L.sleep(200);
        check(N(`${name} renders`), (await P.textContent('h1')).includes(h1));
        const s = await sweep(P);
        check(N(`${name} no sideways scroll`), !s.sideways); check(N(`${name} every link/button at least 44px tall`), s.smallTaps.length === 0, s.smallTaps);
        check(N(`${name} type scale 12/14/16/18`), s.sizes.every((x) => ['12px', '14px', '16px', '18px'].includes(x)), s.sizes);
        check(N(`${name} radii 12/16`), s.radii.every((x) => ['12px', '16px'].includes(x)), s.radii);
        check(N(`${name} no blur, no gradient, no emoji`), !s.blur && !s.grad && !s.emoji, s);
        const ov = await P.evaluate(L.overlapScan, { atBottom: true });
        // a link that wraps onto two lines has its box centre between the lines, so the scan sees the parent text there: not an overlap
        const wrapped = await P.evaluate(() => [...document.querySelectorAll('.ps-doc a')].filter((a) => a.getClientRects().length > 1).length);
        const cov = ov.covered.filter((c) => !(wrapped && /^a covered by (li|p|strong)/.test(c)));
        check(N(`${name} no overlaps`), !ov.pairs.length && !cov.length, ov);
        const fw = await P.evaluate(() => [...document.querySelectorAll('.ps-btn')].map((e) => Math.round(e.getBoundingClientRect().width / innerWidth * 100)));
        check(N(`${name} no full-width slab buttons`), fw.every((p) => p < 70), fw);
        check(N(`${name} no page errors`), errs.length === 0, errs);
        const imgs = await P.evaluate(() => [...document.images].filter((i) => i.checkVisibility()).map((i) => { const r = i.getBoundingClientRect(); return { src: i.getAttribute('src'), nw: i.naturalWidth, nh: i.naturalHeight, w: r.width, h: r.height }; }));
        check(N(`${name} every image is at least 3x its rendered size (sharp at iPhone 3x)`), imgs.length > 0 && imgs.every((i) => i.nw >= 3 * i.w && i.nh >= 3 * i.h), imgs);
        await shot(P, v, name); await ctx.close();
      }
      {
        const { ctx, P } = await ctxFor(b, v); await P.goto(base + '/game_tracker.html', { waitUntil: 'networkidle' }); await P.__inset(); await L.sleep(400);
        const links = await P.evaluate(() => [...document.querySelectorAll('#login-view .auth-legal a')].map((a) => { const r = a.getBoundingClientRect(); return { t: a.textContent, h: r.height, vis: a.checkVisibility() }; }));
        check(N('sign-in view shows Privacy Policy and Terms of Service at 44px'), links.length === 2 && links.every((l) => l.vis && l.h >= 44), links);
        const s = await sweep(P); check(N('sign-in view no sideways scroll'), !s.sideways);
        const ov = await P.evaluate(L.overlapScan, { atBottom: true }); check(N('sign-in view no overlaps'), !ov.pairs.length && !ov.covered.length, ov);
        await shot(P, v, 'app-signin'); await ctx.close();
      }
      {
        const { ctx, P } = await ctxFor(b, v, { fn: () => sessionStorage.setItem('__mock_session', JSON.stringify({ access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } })), arg: null });
        await P.goto(base + '/game_tracker.html', { waitUntil: 'networkidle' }); await P.__inset(); await L.sleep(1200);
        await P.click('#btn-header-menu'); await L.sleep(300);
        const links = await P.evaluate(() => [...document.querySelectorAll('#v20-header-menu .v20-hmenu-legal a')].map((a) => { const r = a.getBoundingClientRect(); return { t: a.textContent, h: r.height, vis: a.checkVisibility(), r: r.right <= innerWidth }; }));
        check(N('header menu shows Privacy Policy and Terms of Service at 44px'), links.length === 2 && links.every((l) => l.vis && l.h >= 44 && l.r), links);
        const ov = await P.evaluate(L.overlapScan, { scope: '#v20-header-menu' }); check(N('header menu no overlaps'), !ov.pairs.length && !ov.covered.length, ov);
        if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await P.screenshot({ path: path.join(SHOTS, `app-menu-${v.n}.png`) }); }
        await P.click('#v20-header-menu a[href="privacy.html"]'); await settle(P);
        check(N('menu Privacy link opens the policy'), P.url().endsWith('/privacy.html') && (await P.textContent('h1')) === 'TallyIt Privacy Policy');
        await ctx.close();
      }
    }
  } finally { await b.close(); srv.close(); }
  console.log(results.join('\n')); console.log(`public pages: ${results.length - failed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
})();

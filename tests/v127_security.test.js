/* v127 security hardening: pinned self-hosted supabase-js, referrer + CSP meta on
   every served HTML page, and zero securitypolicyviolation events when those
   pages load. Run: node tests/v127_security.test.js
   Optional: BROWSER=webkit|chromium (default chromium). */
'use strict';
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const BUILD = 'v127-security-2027-01-01';
const SB_VERSION = '2.121.0';
const SB_FILE = 'vendor/supabase-js-' + SB_VERSION + '.min.js';
const SB_SRC = '<script src="' + SB_FILE + '"></script>';
const REFERRER = '<meta name="referrer" content="strict-origin-when-cross-origin">';
const SERVED = ['index.html', 'game_tracker.html', 'privacy.html', 'terms.html', 'auth.html'];
const PUBLIC_PAGES = ['index.html', 'privacy.html', 'terms.html'];
const APP_PAGES = ['game_tracker.html', 'auth.html'];

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}
async function ta(name, fn) {
  try { await fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

function cspOf(html) {
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  return m ? m[1] : '';
}

t('BUILD and CACHE_NAME are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
});

t('supabase-js ' + SB_VERSION + ' is self-hosted and recorded', () => {
  const vendor = path.join(ROOT, SB_FILE);
  assert.ok(fs.existsSync(vendor), 'missing ' + SB_FILE);
  const src = fs.readFileSync(vendor, 'utf8');
  assert.ok(src.includes('supabase-js ' + SB_VERSION), 'vendor file must record the version');
  assert.ok(src.includes('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@' + SB_VERSION + '/dist/umd/supabase.js'), 'vendor file must record the source URL');
  assert.ok(/var supabase=/.test(src) || /createClient/.test(src), 'vendor file must be the UMD build');
  for (const f of ['v3/shell.html', 'auth.html', 'game_tracker.html']) {
    const html = read(f);
    assert.ok(html.includes(SB_SRC), f + ' must load ' + SB_FILE);
    assert.ok(!html.includes('cdn.jsdelivr.net/npm/@supabase/supabase-js'), f + ' must not load supabase-js from the CDN');
  }
  assert.ok(!read('index.html').includes('supabase-js'), 'landing page does not load supabase-js');
});

t('service worker precaches the vendored supabase-js', () => {
  assert.ok(read('sw.js').includes("'./" + SB_FILE + "'"), 'sw.js ASSETS must include the vendored script');
});

t('every served HTML page has referrer and CSP meta, and no XFO/HSTS/frame-ancestors', () => {
  for (const f of SERVED) {
    const html = read(f);
    assert.ok(html.includes(REFERRER), f + ' missing referrer meta');
    const csp = cspOf(html);
    assert.ok(csp, f + ' missing CSP meta');
    assert.ok(/object-src 'none'/.test(csp), f + ' CSP must set object-src none');
    assert.ok(/base-uri 'self'/.test(csp), f + ' CSP must set base-uri self');
    assert.ok(/form-action 'self'/.test(csp), f + ' CSP must set form-action self');
    assert.ok(/connect-src /.test(csp), f + ' CSP must set connect-src');
    assert.ok(!/frame-ancestors/.test(csp), f + ' meta CSP cannot enforce frame-ancestors');
    assert.ok(!/X-Frame-Options/i.test(html), f + ' must not add X-Frame-Options meta');
    assert.ok(!/Strict-Transport-Security/i.test(html), f + ' must not add HSTS meta');
    assert.ok(!/http-equiv="X-Frame-Options"/i.test(html), f + ' must not add X-Frame-Options');
  }
});

t('app CSP allows Supabase, fonts, data/blob images, and the service worker', () => {
  const csp = cspOf(read('game_tracker.html'));
  assert.ok(csp.includes('https://lezfdnqqfejqyxqwlcfg.supabase.co'), 'connect/img must allow the Supabase host');
  assert.ok(csp.includes('wss://lezfdnqqfejqyxqwlcfg.supabase.co'), 'connect-src must allow the realtime websocket');
  assert.ok(csp.includes('https://fonts.googleapis.com'), 'style-src must allow Google Fonts CSS');
  assert.ok(csp.includes('https://fonts.gstatic.com'), 'font-src must allow Google font files');
  assert.ok(/img-src[^;]*data:/.test(csp), 'img-src must allow data:');
  assert.ok(/img-src[^;]*blob:/.test(csp), 'img-src must allow blob:');
  assert.ok(/worker-src[^;]*'self'/.test(csp), 'worker-src must allow the service worker');
  assert.ok(!/cdn\.jsdelivr\.net/.test(csp), 'CSP must not allow the jsDelivr CDN');
});

function mime(file) {
  return {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.css': 'text/css',
    '.webmanifest': 'application/manifest+json'
  }[path.extname(file)] || 'application/octet-stream';
}

function serve(root) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent((req.url || '/').split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(root, p);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        res.writeHead(404); return res.end('nf');
      }
      res.writeHead(200, { 'Content-Type': mime(f) });
      res.end(fs.readFileSync(f));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

function loadPlaywright() {
  const candidates = [
    path.join(ROOT, 'pwtest/node_modules/playwright-core'),
    'playwright-core',
    'playwright'
  ];
  for (const c of candidates) {
    try { return require(c); } catch (_) {}
  }
  throw new Error('playwright-core is required to load the built pages');
}

function chromePath() {
  const list = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  for (const c of list) if (fs.existsSync(c)) return c;
  return list[0];
}

(async () => {
  await ta('built pages load with zero CSP violations', async () => {
    const pw = loadPlaywright();
    const browserName = (process.env.BROWSER || 'chromium').toLowerCase();
    const launcher = browserName === 'webkit' ? pw.webkit : pw.chromium;
    const launchOpts = { headless: true };
    if (browserName !== 'webkit') {
      launchOpts.executablePath = chromePath();
      launchOpts.args = ['--no-sandbox'];
    }
    const browser = await launcher.launch(launchOpts);
    const srv = await serve(ROOT);
    const port = srv.address().port;
    const violations = [];
    try {
      for (const pageName of SERVED) {
        const ctx = await browser.newContext({ serviceWorkers: 'allow' });
        const page = await ctx.newPage();
        await page.addInitScript(() => {
          window.__cspViolations = [];
          document.addEventListener('securitypolicyviolation', (e) => {
            window.__cspViolations.push({
              directive: e.violatedDirective,
              blocked: e.blockedURI,
              source: e.sourceFile,
              line: e.lineNumber
            });
          });
        });
        page.on('console', (msg) => {
          const text = msg.text();
          if (/Content Security Policy|securitypolicyviolation|Refused to/i.test(text)) {
            violations.push({ page: pageName, console: text });
          }
        });
        await page.goto('http://127.0.0.1:' + port + '/' + pageName, { waitUntil: 'networkidle', timeout: 30000 }).catch(async () => {
          await page.goto('http://127.0.0.1:' + port + '/' + pageName, { waitUntil: 'load', timeout: 30000 });
        });
        await page.waitForTimeout(1500);
        const found = await page.evaluate(() => window.__cspViolations || []);
        for (const v of found) violations.push(Object.assign({ page: pageName }, v));
        if (APP_PAGES.includes(pageName) && pageName === 'game_tracker.html') {
          const buttons = await page.evaluate(() => ({
            google: !!document.querySelector('#btn-google-signin, #btn-google, [data-auth="google"], button'),
            email: !!document.querySelector('#btn-email-signin, #magic-link-form')
          }));
          assert.ok(buttons.email, 'sign-in email control should render on game_tracker.html');
        }
        await ctx.close();
      }
    } finally {
      await browser.close();
      srv.close();
    }
    assert.strictEqual(violations.length, 0, 'CSP violations: ' + JSON.stringify(violations.slice(0, 8)));
  });

  console.log('v127 security: ' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });

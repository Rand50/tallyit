// History player filter must keep the caret when editing mid-string.
// ROOT=<repo> PORT=<port> node v123_history_player_caret.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const { webkit } = require('playwright-core');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54971);
const HIST = [
  { id: 'h1', type: 'catan', gameName: 'Catan', endTime: '2026-12-30T18:00:00.000Z', winner: 'Mia', players: [{ name: 'Mia', score: 10 }, { name: 'Ann', score: 7 }] }
];

(async () => {
  const srv = L.serve(ROOT, PORT);
  let failed = 0;
  for (const engine of ['chromium', 'webkit']) {
    const b = engine === 'webkit'
      ? await webkit.launch({ headless: true })
      : await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
    const ctx = await b.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript((hist) => {
      localStorage.setItem('gst_cache', JSON.stringify({ userId: 'user-dev-1', players: ['Mia', 'Ann'], history: hist, pendingSync: false }));
    }, HIST);
    const MOCK = L.fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');
    await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
    const P = await ctx.newPage();
    await P.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'domcontentloaded' });
    await P.waitForFunction(() => typeof window.__fireAuth === 'function');
    await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } }));
    await L.sleep(1100);
    await P.click('#nav-history');
    await L.sleep(300);
    await P.click('#v27-hl-fbtn');
    await L.sleep(200);
    await P.click('#v27-hl-player');
    await P.fill('#v27-hl-player', 'mia');
    await L.sleep(220);
    await P.evaluate(() => {
      const el = document.getElementById('v27-hl-player');
      el.focus();
      el.setSelectionRange(1, 1);
    });
    await P.keyboard.type('x');
    await L.sleep(220);
    await P.keyboard.type('y');
    await L.sleep(220);
    const got = await P.evaluate(() => {
      const el = document.getElementById('v27-hl-player');
      return { value: el.value, start: el.selectionStart, end: el.selectionEnd, focused: document.activeElement === el };
    });
    const ok = got.value === 'mxyia' && got.start === 3 && got.end === 3 && got.focused;
    console.log((ok ? 'PASS ' : 'FAIL ') + engine + ' player filter mid-string caret', JSON.stringify(got));
    if (!ok) failed++;
    await ctx.close();
    await b.close();
  }
  srv.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

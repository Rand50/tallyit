const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = __dirname;
const OUT = process.env.OUT || '/opt/cursor/artifacts';
const PORT = 8765;

function serve() {
  return http.createServer((req, res) => {
    const p = decodeURIComponent((req.url || '/').split('?')[0]);
    const f = path.join(ROOT, p === '/' ? 'a.html' : p.replace(/^\//, ''));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      res.writeHead(404); return res.end('nf');
    }
    const ext = path.extname(f);
    const t = ext === '.html' ? 'text/html' : ext === '.css' ? 'text/css' : ext === '.js' ? 'application/javascript' : ext === '.svg' ? 'image/svg+xml' : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': t });
    res.end(fs.readFileSync(f));
  }).listen(PORT);
}

const shots = [
  { dir: 'A', file: 'a.html', live: 'a-live.html' },
  { dir: 'B', file: 'b.html', live: 'b-live.html' },
  { dir: 'C', file: 'c.html', live: 'c-live.html' },
];

const views = [
  { key: '402', w: 402, h: 874, s: 3, sat: 62, sab: 34, mobile: true },
  { key: 'ipad', w: 820, h: 1180, s: 2, sat: 24, sab: 20, mobile: true },
  { key: 'desk', w: 1440, h: 900, s: 1, sat: 0, sab: 0, mobile: false },
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = serve();
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/local/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  for (const shot of shots) {
    for (const vp of views) {
      const ctx = await browser.newContext({
        viewport: { width: vp.w, height: vp.h },
        deviceScaleFactor: vp.s,
        isMobile: vp.mobile,
        hasTouch: vp.mobile,
      });
      const page = await ctx.newPage();
      await page.goto(`http://127.0.0.1:${PORT}/${shot.file}`, { waitUntil: 'networkidle' });
      await page.evaluate(({ sat, sab }) => {
        document.documentElement.style.setProperty('--tt-sat', sat + 'px');
        document.documentElement.style.setProperty('--tt-sab', sab + 'px');
      }, { sat: vp.sat, sab: vp.sab });
      await page.waitForTimeout(400);
      const name = `skyjo_${shot.dir}_${vp.key}.png`;
      await page.screenshot({ path: path.join(OUT, name), fullPage: false });
      await ctx.close();
      console.log('wrote', name);
    }
    const ctx = await browser.newContext({
      viewport: { width: 402, height: 874 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${PORT}/${shot.live}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      document.documentElement.style.setProperty('--tt-sat', '62px');
      document.documentElement.style.setProperty('--tt-sab', '34px');
    });
    await page.waitForTimeout(400);
    const name = `skyjo_${shot.dir}_live.png`;
    await page.screenshot({ path: path.join(OUT, name), fullPage: false });
    await ctx.close();
    console.log('wrote', name);
  }
  await browser.close();
  server.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});

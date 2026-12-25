// Option B History: Matches | Stats | Rivals.
// ROOT=<repo> PORT=<port> [OUT=<shots>] node history_stats_option_b_qa.js
const path = require('path');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54812);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
L.fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: 'safari', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 34 },
  { n: 'pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipad', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const UID = 'user-dev-1';
const HIST = [
  { id: 'hs-1', type: 'catan', endTime: '2026-12-20T20:00:00.000Z', winner: 'Rand', createdBy: UID,
    players: [{ name: 'Rand', userId: UID, score: 10, isWinner: true }, { name: 'Audrey', userId: 'u-audrey', score: 8 }, { name: 'Sam', userId: 'u-sam', score: 6 }] },
  { id: 'hs-2', type: 'catan', endTime: '2026-12-21T20:00:00.000Z', winner: 'Audrey', createdBy: UID,
    players: [{ name: 'Rand', userId: UID, score: 8 }, { name: 'Audrey', userId: 'u-audrey', score: 11, isWinner: true }, { name: 'Sam', userId: 'u-sam', score: 7 }] },
  { id: 'hs-3', type: 'flip7', endTime: '2026-12-22T20:00:00.000Z', winner: 'Rand', createdBy: UID,
    players: [{ name: 'Rand', userId: UID, score: 200, isWinner: true }, { name: 'Audrey', userId: 'u-audrey', score: 140 }] },
  { id: 'hs-4', type: 'wingspan', endTime: '2026-12-23T20:00:00.000Z', winner: 'Rand', createdBy: UID,
    players: [{ name: 'Rand', userId: UID, score: 92, isWinner: true }, { name: 'Mia', userId: 'u-mia', score: 80 }] },
  { id: 'hs-5', type: 'hearts', endTime: '2026-12-24T20:00:00.000Z', winner: 'Rand', createdBy: UID,
    players: [{ name: 'Rand', userId: UID, score: 24, isWinner: true }, { name: 'Audrey', userId: 'u-audrey', score: 41 }, { name: 'Sam', userId: 'u-sam', score: 55 }] },
  { id: 'hs-6', type: 'catan', endTime: '2026-12-24T22:00:00.000Z', winner: 'Rand', createdBy: UID,
    players: [{ name: 'Rand', userId: UID, score: 12, isWinner: true }, { name: 'Audrey', userId: 'u-audrey', score: 9 }] }
];

const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 700) : ''));
  if (!c) failed++;
};

function contrastScan() {
  const lin = (c) => { c = c / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const parse = (s) => {
    const m = String(s).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] == null ? 1 : Number(m[4])] : null;
  };
  const bgOf = (el) => {
    for (let n = el; n; n = n.parentElement) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c && c[3] > 0.9) return c;
    }
    return [12, 13, 16, 1];
  };
  const ratio = (a, b) => {
    const L1 = lum(a), L2 = lum(b);
    const hi = Math.max(L1, L2), lo = Math.min(L1, L2);
    return (hi + 0.05) / (lo + 0.05);
  };
  const sels = ['.ps-streak-l', '.ps-strip-l', '.ps-best-sub', '.ps-best-k', '.ps-best-rate-k', '.ps-hl-sub', '.ps-rival-sub', '.ps-rival-pct', '.ps-empty-s', '.ps-seg-btn:not(.is-on)', '.ps-muted'];
  const out = [];
  sels.forEach((sel) => {
    [...document.querySelectorAll(sel)].forEach((el) => {
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return;
      const fg = parse(getComputedStyle(el).color);
      const bg = bgOf(el);
      if (!fg) return;
      const r = ratio(fg, bg);
      if (r < 4.5) out.push({ sel, text: (el.textContent || '').trim().slice(0, 40), ratio: Math.round(r * 100) / 100, fg: getComputedStyle(el).color, bg: getComputedStyle(el.parentElement).backgroundColor });
    });
  });
  return out;
}

async function seed(P, history) {
  await P.evaluate((h) => {
    localStorage.setItem('gst_cache', JSON.stringify({ userId: 'user-dev-1', players: ['Rand', 'Audrey', 'Sam', 'Mia'], history: h, pendingSync: false }));
  }, history);
  await P.reload({ waitUntil: 'networkidle' });
  await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com', user_metadata: { full_name: 'Rand' } } }));
  await L.sleep(900);
}

async function openHistory(P) {
  await P.evaluate(() => window.showView && window.showView('history'));
  await L.sleep(400);
  await P.evaluate(() => window.TallyItPlayerStats && window.TallyItPlayerStats.refresh());
  await L.sleep(250);
}

async function shot(P, name) {
  await P.screenshot({ path: path.join(OUT, name), fullPage: false });
}

(async () => {
  const server = L.serve(ROOT, PORT);
  const browser = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--disable-gpu'] });
  try {
    for (const vp of VPS) {
      const seeded = await L.open(browser, vp, PORT);
      await seed(seeded.P, HIST);
      await openHistory(seeded.P);

      const matches = await seeded.P.evaluate(() => {
        const seg = document.getElementById('ps-hist-seg');
        const labels = seg ? [...seg.querySelectorAll('[data-ps-mode]')].map((b) => b.textContent.trim()) : [];
        const on = seg && seg.querySelector('.ps-seg-btn.is-on');
        return {
          labels,
          on: on && on.textContent.trim(),
          tools: !!(document.getElementById('v27-hl-tools') && !document.getElementById('v27-hl-tools').hidden),
          cards: document.querySelectorAll('#history-list .v27-hl-card').length,
          overflow: document.documentElement.scrollWidth - innerWidth,
          histW: Math.round(document.getElementById('view-history').getBoundingClientRect().width)
        };
      });
      check(vp.n + ' Matches is default 3-way control', matches.labels.join('|') === 'Matches|Stats|Rivals' && matches.on === 'Matches', matches);
      check(vp.n + ' Matches stays uncluttered', matches.tools && matches.cards >= 4, matches);
      check(vp.n + ' Matches no horizontal overflow', matches.overflow <= 1, matches);
      if (vp.n === 'ipad') check('iPad History is not a trapped phone column', matches.histW >= 680, matches);
      if (vp.n === 'desk') check('Desktop History is not a trapped phone column', matches.histW >= 1000, matches);
      if (vp.n === 'safari' || vp.n === 'desk') await shot(seeded.P, 'history_matches_' + vp.n + '_seeded.png');

      await seeded.P.click('#ps-hist-seg [data-ps-mode="stats"]');
      await L.sleep(300);
      const stats = await seeded.P.evaluate(() => {
        const panel = document.getElementById('ps-stats-panel');
        const tools = document.getElementById('v27-hl-tools');
        return {
          hiddenPanel: !panel || panel.hidden,
          toolsHidden: !tools || tools.hidden || getComputedStyle(tools).display === 'none',
          text: panel ? panel.innerText : '',
          overflow: document.documentElement.scrollWidth - innerWidth,
          contrast: null
        };
      });
      const contrastStats = await seeded.P.evaluate(contrastScan);
      check(vp.n + ' Stats shows streak, strip, Personal Bests, rivals highlight',
        !stats.hiddenPanel && stats.toolsHidden
        && /Current win streak/.test(stats.text) && /Best streak/.test(stats.text)
        && /Games/.test(stats.text) && /Wins/.test(stats.text) && /Win %/.test(stats.text)
        && /Personal Bests/.test(stats.text) && /Best VP/.test(stats.text)
        && /See all rivals/.test(stats.text) && /Audrey/.test(stats.text),
        stats.text.slice(0, 400));
      check(vp.n + ' Stats no horizontal overflow', stats.overflow <= 1, stats);
      check(vp.n + ' Stats secondary text contrast >= 4.5', contrastStats.length === 0, contrastStats);
      await shot(seeded.P, 'history_stats_' + vp.n + '_seeded.png');

      await seeded.P.click('.ps-see-rivals');
      await L.sleep(300);
      const rivals = await seeded.P.evaluate(() => {
        const panel = document.getElementById('ps-rivals-panel');
        const on = document.querySelector('#ps-hist-seg .ps-seg-btn.is-on');
        return {
          on: on && on.textContent.trim(),
          hidden: !panel || panel.hidden,
          text: panel ? panel.innerText : '',
          rows: panel ? panel.querySelectorAll('.ps-rival').length : 0,
          overflow: document.documentElement.scrollWidth - innerWidth
        };
      });
      check(vp.n + ' See all rivals opens Rivals leaderboard', rivals.on === 'Rivals' && !rivals.hidden && rivals.rows >= 3 && /Audrey/.test(rivals.text) && /games together/.test(rivals.text), rivals);
      check(vp.n + ' Rivals no horizontal overflow', rivals.overflow <= 1, rivals);

      await seeded.P.click('.ps-rival-btn');
      await L.sleep(250);
      const expanded = await seeded.P.evaluate(() => {
        const open = document.querySelector('.ps-rival.is-open');
        return { open: !!open, text: open ? open.innerText : '' };
      });
      check(vp.n + ' tapping a rival expands shared matches', expanded.open && /Shared matches/.test(expanded.text), expanded);
      const contrastRivals = await seeded.P.evaluate(contrastScan);
      check(vp.n + ' Rivals secondary text contrast >= 4.5', contrastRivals.length === 0, contrastRivals);
      await shot(seeded.P, 'history_rivals_' + vp.n + '_seeded.png');

      await seeded.P.evaluate(() => window.showView && window.showView('social'));
      await L.sleep(400);
      await seeded.P.evaluate(() => {
        const friendsTab = document.getElementById('soc-tab-friends');
        if (friendsTab) friendsTab.click();
      });
      await L.sleep(250);
      const viewStats = await seeded.P.$('#ps-view-stats');
      check(vp.n + ' Friends View Stats button is present', !!viewStats);
      if (viewStats) {
        await viewStats.click();
        await L.sleep(400);
        const after = await seeded.P.evaluate(() => {
          const on = document.querySelector('#ps-hist-seg .ps-seg-btn.is-on');
          const panel = document.getElementById('ps-stats-panel');
          const header = document.querySelector('.app-header');
          const title = document.querySelector('#view-history h2');
          const seg = document.getElementById('ps-hist-seg');
          const y = (el) => el ? Math.round(el.getBoundingClientRect().top) : null;
          return {
            view: document.getElementById('view-history') && document.getElementById('view-history').classList.contains('active'),
            on: on && on.textContent.trim(),
            stats: panel && !panel.hidden,
            headerY: y(header),
            titleY: y(title),
            segY: y(seg),
            scrollY: Math.round(window.scrollY)
          };
        });
        check(vp.n + ' View Stats opens History Stats', after.on === 'Stats' && after.stats, after);
        check(vp.n + ' View Stats keeps History header and switcher at y >= 0',
          after.headerY != null && after.headerY >= 0 && after.titleY != null && after.titleY >= 0 && after.segY != null && after.segY >= 0,
          after);
        if (vp.n === 'pwa' || vp.n === 'safari') await shot(seeded.P, 'history_stats_' + vp.n + '_from_friends.png');
      }

      const noise = seeded.errs.filter((e) => !/favicon|Download the React DevTools|net::ERR_/.test(e));
      check(vp.n + ' seeded console is clean', noise.length === 0, noise);
      await seeded.ctx.close();

      const empty = await L.open(browser, vp, PORT);
      await seed(empty.P, []);
      await openHistory(empty.P);
      await empty.P.click('#ps-hist-seg [data-ps-mode="stats"]');
      await L.sleep(250);
      const emptyStats = await empty.P.evaluate(() => (document.getElementById('ps-stats-panel') || {}).innerText || '');
      check(vp.n + ' empty Stats has unlock copy and Play', /Log your first game to unlock win streaks, Personal Bests, and Head-to-Head records/.test(emptyStats) && /Play/.test(emptyStats), emptyStats);
      await shot(empty.P, 'history_stats_' + vp.n + '_empty.png');
      await empty.P.click('#ps-hist-seg [data-ps-mode="rivals"]');
      await L.sleep(250);
      const emptyRivals = await empty.P.evaluate(() => (document.getElementById('ps-rivals-panel') || {}).innerText || '');
      check(vp.n + ' empty Rivals has unlock copy and Play', /Log your first game to unlock win streaks, Personal Bests, and Head-to-Head records/.test(emptyRivals) && /Play/.test(emptyRivals), emptyRivals);
      if (vp.n === 'safari' || vp.n === 'desk') await shot(empty.P, 'history_rivals_' + vp.n + '_empty.png');
      await empty.P.click('#ps-rivals-panel [data-ps="play"]');
      await L.sleep(300);
      const play = await empty.P.evaluate(() => document.getElementById('view-new') && document.getElementById('view-new').classList.contains('active'));
      check(vp.n + ' empty Play button opens Play', !!play);
      const emptyNoise = empty.errs.filter((e) => !/favicon|Download the React DevTools|net::ERR_/.test(e));
      check(vp.n + ' empty console is clean', emptyNoise.length === 0, emptyNoise);
      await empty.ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  console.log(results.join('\n'));
  console.log((failed ? failed + ' FAILED, ' : '') + (results.length - failed) + ' passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

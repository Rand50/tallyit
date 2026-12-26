// v109 Admin Stats: Warm Editorial Tabletop.
// Chromium + WebKit × 4 viewports (iPhone Safari, iPhone PWA --tt-sat 62px, iPad, Desktop).
// ROOT=<repo> PORT=<port> [OUT=<shots>] node v109_admin_stats_editorial.js
'use strict';
const path = require('path');
const fs = require('fs');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const { webkit } = require('playwright-core');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 55109);
const OUT = process.env.OUT || '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: 'phone-safari', file: 'v109_phone_safari', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 0 },
  { n: 'phone-pwa', file: 'v109_iphone_pwa', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipad', file: 'v109_ipad', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desktop', file: 'v109_desktop', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

const CREAM = [246, 242, 234];
const CARD = [251, 248, 243];
const results = [];
let failed = 0;
const check = (n, c, x) => {
  results.push((c ? 'PASS ' : 'FAIL ') + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 900) : ''));
  console.log((c ? 'PASS' : 'FAIL') + ' ' + n + (!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 500) : ''));
  if (!c) failed++;
};

function parseRgb(s) {
  const m = String(s || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
function near(a, b, tol) {
  if (!a || !b) return false;
  return Math.abs(a[0] - b[0]) <= (tol || 8) && Math.abs(a[1] - b[1]) <= (tol || 8) && Math.abs(a[2] - b[2]) <= (tol || 8);
}
function lum(rgb) {
  const a = rgb.map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
}
function contrast(fg, bg) {
  const A = parseRgb(fg), B = parseRgb(bg);
  if (!A || !B) return 0;
  const L1 = lum(A), L2 = lum(B);
  const hi = Math.max(L1, L2), lo = Math.min(L1, L2);
  return (hi + 0.05) / (lo + 0.05);
}
function isCream(s) { return near(parseRgb(s), CREAM, 8); }
function isCard(s) { return near(parseRgb(s), CARD, 10) || isCream(s); }
function isDarkSlate(s) {
  const rgb = parseRgb(s);
  if (!rgb) return false;
  return rgb[0] < 50 && rgb[1] < 55 && rgb[2] < 70;
}

const MOCK_SOCIAL = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');
const MOCK_ADMIN_BASE = fs.readFileSync(path.join(__dirname, 'mock-admin.js'), 'utf8');
const MOCK_V38 = fs.readFileSync(path.join(__dirname, 'mock-v38.js'), 'utf8');
const MOCK_ADMIN = `
;(function(){
  const mk = window.supabase.createClient;
  window.supabase.createClient = function(){
    const c = mk.apply(this, arguments);
    const rpc0 = c.rpc;
    const now = Date.now();
    const iso = (d) => new Date(now - d * 86400000).toISOString();
    const mode = () => sessionStorage.getItem('__admin_stats_mode') || 'full';
    const delay = () => Number(sessionStorage.getItem('__admin_stats_delay') || 0);
    const daily = Array.from({length: 30}, (_, i) => ({
      date: new Date(now - (29 - i) * 86400000).toISOString().slice(0, 10),
      play_count: [0,1,2,4,3,1,0,2,5,3,2,1,4,6,2,1,0,3,4,2,1,5,3,2,4,1,2,3,2,4][i]
    }));
    const full = {
      generated_at: new Date().toISOString(),
      totals: {
        total_plays: 1284, plays_7d: 46, plays_30d: 188, users_total: 312,
        friendships_accepted: 84, groups_total: 17, game_requests_total: 9, game_requests_new: 3,
        community_variations_total: 2
      },
      by_game: [
        { game_key: 'catan', play_count: 312, plays_7d: 11, plays_30d: 48, avg_players: 3.6 },
        { game_key: 'flip7', play_count: 248, plays_7d: 9, plays_30d: 41, avg_players: 4.1 },
        { game_key: 'wingspan', play_count: 176, plays_7d: 6, plays_30d: 22, avg_players: 3.2 },
        { game_key: 'azul', play_count: 141, plays_7d: 4, plays_30d: 18, avg_players: 2.8 },
        { game_key: 'cascadia', play_count: 97, plays_7d: 3, plays_30d: 14, avg_players: 2.4 }
      ],
      by_variation: [
        { game_key: 'catan', variation_key: 'standard', play_count: 210, plays_7d: 8, plays_30d: 30 },
        { game_key: 'catan', variation_key: 'cities_knights', play_count: 102, plays_7d: 3, plays_30d: 18 },
        { game_key: 'flip7', variation_count: 1, variation_key: 'standard', play_count: 248, plays_7d: 9, plays_30d: 41 }
      ],
      daily_plays_30d: daily,
      recent_game_requests: [
        { id: 'rq1', game_name: 'Sky Team', website_url: 'https://www.scorpionmasque.com/en/skyteam', status: 'new', created_at: iso(1), requester_email: 'kit@example.com' },
        { id: 'rq2', game_name: 'The Crew', website_url: 'https://boardgamegeek.com/boardgame/284083/the-crew-the-quest-for-planet-nine', status: 'new', created_at: iso(2), requester_email: 'audrey@example.com' },
        { id: 'rq3', game_name: 'Faraway', website_url: '', status: 'reviewing', created_at: iso(4), requester_email: 'zoe@example.com' },
        { id: 'rq4', game_name: 'Harmonies', website_url: 'https://www.libellud.com/', status: 'planned', created_at: iso(8), requester_email: '' },
        { id: 'rq5', game_name: 'Azul', website_url: '', status: 'built', created_at: iso(20), requester_email: 'rand@example.com' }
      ],
      community_variations: [
        { id: 'cv1', game_key: 'catan', name: 'Friendly robber', author_name: 'Kit', created_at: iso(3), differences: ['Robber starts off'], is_hidden: false },
        { id: 'cv2', game_key: 'flip7', name: 'Quiet bust', author_name: 'Zoe', created_at: iso(9), differences: ['No steal'], is_hidden: true }
      ]
    };
    const empty = {
      generated_at: new Date().toISOString(),
      totals: { total_plays: 0, plays_7d: 0, plays_30d: 0, users_total: 0, friendships_accepted: 0, groups_total: 0, game_requests_total: 0, game_requests_new: 0, community_variations_total: 0 },
      by_game: [], by_variation: [], daily_plays_30d: daily.map((d) => ({ date: d.date, play_count: 0 })),
      recent_game_requests: [], community_variations: []
    };
    c.rpc = function(fn, args){
      if (fn === 'is_admin') return Promise.resolve({ data: true, error: null });
      if (fn === 'get_variation_popularity') return Promise.resolve({ data: [], error: null });
      if (fn === 'get_admin_stats') {
        const wait = delay();
        const run = () => {
          if (mode() === 'error') return { data: null, error: { message: 'Could not load Admin Stats. Tap refresh to try again.' } };
          if (mode() === 'empty') return { data: empty, error: null };
          return { data: full, error: null };
        };
        if (wait > 0) return new Promise((resolve) => setTimeout(() => resolve(run()), wait));
        return Promise.resolve(run());
      }
      if (fn === 'admin_list_community_variations') return Promise.resolve({ data: { ok: true, rows: full.community_variations, total: 2, limit: 50, offset: 0, has_more: false }, error: null });
      if (fn === 'admin_list_feedback' || fn === 'admin_update_feedback') return rpc0.apply(this, arguments);
      if (fn === 'admin_list_game_requests') {
        const rows = [
          { id: 'rq1', created_at: iso(1), game_name: 'Sky Team', status: 'new', requester_name: 'Kit', requester_email: 'kit@example.com', website_url: 'https://www.scorpionmasque.com/en/skyteam' },
          { id: 'rq2', created_at: iso(2), game_name: 'The Crew', status: 'new', requester_name: 'Audrey', requester_email: 'audrey@example.com', website_url: 'https://boardgamegeek.com/boardgame/284083/the-crew-the-quest-for-planet-nine' }
        ];
        return Promise.resolve({ data: { ok: true, rows, total: rows.length, limit: 50, offset: 0, has_more: false }, error: null });
      }
      if (/^admin_list_/.test(fn) || fn === 'admin_drilldown') {
        const rows = [
          { id: 'u1', display_name: 'Rand', email: 'randw50@gmail.com', signed_up_at: iso(40), last_active_at: iso(0), plays_count: 22, friends_count: 6 },
          { id: 'u2', display_name: 'Audrey', email: 'audrey@example.com', signed_up_at: iso(30), last_active_at: iso(1), plays_count: 18, friends_count: 4 }
        ];
        return Promise.resolve({ data: { ok: true, rows, total: rows.length, limit: 50, offset: 0, has_more: false }, error: null });
      }
      return rpc0.apply(this, arguments);
    };
    return c;
  };
})();
`;
const MOCK = MOCK_SOCIAL + '\n' + MOCK_ADMIN_BASE + '\n' + MOCK_V38 + '\n' + MOCK_ADMIN;

async function applySafeArea(P, vp, cdp) {
  if (cdp) {
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top || 0, bottom: vp.bottom || 0, left: 0, right: 0 } });
  }
  await P.evaluate(({ top, bottom }) => {
    const r = document.documentElement;
    r.style.setProperty('--tt-sat', top + 'px');
    r.style.setProperty('--tt-sab', bottom + 'px');
    r.style.setProperty('--tt-sat-c', (top > 30 ? 100 : top) + 'px');
  }, { top: vp.top || 0, bottom: vp.bottom || 0 });
}

async function seed(P) {
  await P.evaluate(() => {
    localStorage.setItem('gst_cache', JSON.stringify({
      userId: 'user-dev-1',
      players: ['Rand', 'Audrey'],
      history: [],
      pendingSync: false
    }));
    localStorage.removeItem('tallyit_active_sessions_v1');
    localStorage.removeItem('tallyit_focused_session_id_v1');
    localStorage.setItem('tt_install_tip_dismissed', '1');
    sessionStorage.setItem('__admin', '1');
    sessionStorage.setItem('__v38', 'on');
    sessionStorage.setItem('__social_mode', 'migrated');
    sessionStorage.setItem('__v38db', JSON.stringify({
      rows: [
        { id: 'fb1', game_key: 'catan', rating: 5, message: 'Longest road scoring felt clear.', build: 'v109', device: 'phone', game_id: null, status: 'new', admin_note: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), user_id: 'user-dev-1', display_name: 'Rand', is_test_account: false },
        { id: 'fb2', game_key: 'flip7', rating: 4, message: 'Bust banner could stay up a beat longer.', build: 'v109', device: 'phone', game_id: null, status: 'read', admin_note: null, created_at: new Date(Date.now() - 86400000).toISOString(), updated_at: new Date().toISOString(), user_id: 'u2', display_name: 'Audrey', is_test_account: false }
      ]
    }));
  });
  await P.evaluate(async () => {
    if (!navigator.serviceWorker) return;
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
  });
}

async function openEngine(engine, vp) {
  if (engine === 'chromium') {
    const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
    const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: vp.m, hasTouch: vp.m });
    await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
    await ctx.addInitScript(() => {
      sessionStorage.setItem('__admin', '1');
      sessionStorage.setItem('__v38', 'on');
      sessionStorage.setItem('__social_mode', 'migrated');
    });
    const P = await ctx.newPage();
    const errs = [];
    P.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    P.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    P.on('dialog', (d) => d.accept());
    const cdp = await ctx.newCDPSession(P);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top || 0, bottom: vp.bottom || 0, left: 0, right: 0 } });
    await P.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'domcontentloaded' });
    await applySafeArea(P, vp, cdp);
    return { browser: b, ctx, P, errs, cdp };
  }
  const b = await webkit.launch({ headless: true });
  const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: vp.m, hasTouch: vp.m });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
  await ctx.addInitScript(() => {
    sessionStorage.setItem('__admin', '1');
    sessionStorage.setItem('__v38', 'on');
    sessionStorage.setItem('__social_mode', 'migrated');
  });
  const P = await ctx.newPage();
  const errs = [];
  P.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  P.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  P.on('dialog', (d) => d.accept());
  await P.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'domcontentloaded' });
  await applySafeArea(P, vp, null);
  return { browser: b, ctx, P, errs, cdp: null };
}

async function signInAdmin(P) {
  await P.waitForFunction(() => typeof window.__fireAuth === 'function', null, { timeout: 15000 });
  await P.evaluate(() => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'randw50@gmail.com' } }));
  await L.sleep(1100);
}

async function openAdmin(P) {
  await P.evaluate(() => window.openAdminScreen && openAdminScreen());
  await P.waitForFunction(() => {
    const scr = document.getElementById('admin-screen');
    return scr && !scr.hidden && document.getElementById('kpi-games-total') && document.getElementById('kpi-games-total').textContent !== '—';
  }, null, { timeout: 8000 }).catch(() => {});
  await L.sleep(400);
}

async function probe(P) {
  return P.evaluate(() => {
    const scr = document.getElementById('admin-screen');
    const title = document.querySelector('#admin-screen .v20-admin-title');
    const back = document.getElementById('btn-admin-back');
    const refresh = document.getElementById('btn-admin-refresh');
    const grid = document.getElementById('admin-kpi-grid');
    const cards = [...document.querySelectorAll('#admin-kpi-grid .v20-kpi-card')];
    const firstCard = cards[0];
    const val = document.getElementById('kpi-games-total');
    const label = firstCard && firstCard.querySelector('.v20-kpi-label');
    const foot = firstCard && firstCard.querySelector('.v20-kpi-foot');
    const chart = document.getElementById('admin-daily-chart');
    const bar = document.querySelector('#admin-daily-chart .v20-chart-bar:not(.is-zero)');
    const track = document.querySelector('#admin-top-games .v20-bk-track');
    const fill = document.querySelector('#admin-top-games .v20-bk-fill');
    const stat = document.querySelector('#admin-top-games .v20-bk-stat');
    const req = document.querySelector('#admin-requests-list .v20-req-item');
    const y0 = document.elementFromPoint(Math.floor(innerWidth / 2), 0);
    const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length : 0;
    const broken = [...document.images].filter((img) => img.naturalWidth === 0 && img.getClientRects().length).map((img) => img.src);
    const blurNodes = [...document.querySelectorAll('#admin-screen, #admin-screen *, .v25-admin-overlay, .v25-admin-overlay *, #tt-fbx-inbox, #tt-fbx-inbox *')].filter((el) => {
      const cs = getComputedStyle(el);
      return (cs.backdropFilter && cs.backdropFilter !== 'none') || (cs.webkitBackdropFilter && cs.webkitBackdropFilter !== 'none');
    }).length;
    return {
      editorial: document.body.classList.contains('v109-admin-editorial'),
      v106: document.body.classList.contains('v106-editorial-tab'),
      bodyBg: getComputedStyle(document.body).backgroundColor,
      htmlBg: getComputedStyle(document.documentElement).backgroundColor,
      y0bg: y0 ? getComputedStyle(y0).backgroundColor : '',
      screenBg: scr ? getComputedStyle(scr).backgroundColor : '',
      title: title ? title.textContent.trim() : '',
      titleFont: title ? getComputedStyle(title).fontFamily : '',
      titleColor: title ? getComputedStyle(title).color : '',
      titleTop: title ? title.getBoundingClientRect().top : -1,
      backTop: back ? back.getBoundingClientRect().top : -1,
      refreshTop: refresh ? refresh.getBoundingClientRect().top : -1,
      headerPad: getComputedStyle(document.querySelector('.app-header')).paddingTop,
      cols,
      cardBg: firstCard ? getComputedStyle(firstCard).backgroundColor : '',
      cardBorder: firstCard ? getComputedStyle(firstCard).borderTopColor : '',
      val: val ? val.textContent : '',
      valColor: val ? getComputedStyle(val).color : '',
      valBg: firstCard ? getComputedStyle(firstCard).backgroundColor : '',
      labelColor: label ? getComputedStyle(label).color : '',
      footColor: foot ? getComputedStyle(foot).color : '',
      chartH: chart ? chart.getBoundingClientRect().height : 0,
      barBg: bar ? getComputedStyle(bar).backgroundColor : '',
      trackBg: track ? getComputedStyle(track).backgroundColor : '',
      fillBg: fill ? getComputedStyle(fill).backgroundColor : '',
      statAlign: stat ? getComputedStyle(stat).textAlign : '',
      reqBg: req ? getComputedStyle(req).backgroundColor : '',
      games: document.getElementById('kpi-games-total') && document.getElementById('kpi-games-total').textContent,
      topGame: (document.querySelector('#admin-top-games .v20-bk-name') || {}).textContent || '',
      reqs: [...document.querySelectorAll('#admin-requests-list .v20-req-item-name')].map((e) => e.textContent),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
      scrollX,
      broken,
      blurNodes,
      loading: scr && scr.classList.contains('is-loading'),
      emptyGames: (document.querySelector('#admin-top-games .v20-empty-note') || {}).textContent || '',
      emptyReqs: (document.querySelector('#admin-requests-list .v20-empty-note') || {}).textContent || ''
    };
  });
}

async function contrastPairs(P) {
  return P.evaluate(() => {
    const pick = (sel) => {
      const el = document.querySelector(sel);
      if (!el || !el.getClientRects().length) return null;
      const cs = getComputedStyle(el);
      let bg = cs.backgroundColor;
      if (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') {
        let n = el.parentElement;
        while (n) {
          const b = getComputedStyle(n).backgroundColor;
          if (b && b !== 'rgba(0, 0, 0, 0)' && b !== 'transparent') { bg = b; break; }
          n = n.parentElement;
        }
        if (!bg || bg === 'rgba(0, 0, 0, 0)') bg = getComputedStyle(document.body).backgroundColor;
      }
      return { sel, color: cs.color, bg };
    };
    return [
      '#admin-screen .v20-admin-title',
      '#admin-screen .v20-admin-sub',
      '#admin-kpi-grid .v20-kpi-label',
      '#kpi-games-total',
      '#admin-kpi-grid .v20-kpi-foot',
      '#admin-screen .v20-admin-card-title',
      '#admin-top-games .v20-bk-name',
      '#admin-top-games .v20-bk-sub',
      '#admin-top-games .v20-bk-stat',
      '#admin-requests-list .v20-req-item-name',
      '#admin-requests-list .v20-req-item-meta',
      '#admin-req-filters .v20-filter-pill.is-active',
      '.app-header h1'
    ].map(pick).filter(Boolean);
  });
}

async function runViewport(engine, vp) {
  const tag = engine + ' ' + vp.n;
  const { browser, ctx, P, errs, cdp } = await openEngine(engine, vp);
  try {
    await seed(P);
    await P.reload({ waitUntil: 'domcontentloaded' });
    await applySafeArea(P, vp, cdp);
    await signInAdmin(P);
    await P.evaluate(() => {
      sessionStorage.setItem('__v38', 'on');
      if (typeof window.__v38seed === 'function') {
        const now = new Date().toISOString();
        window.__v38seed([
          { id: 'fb1', game_key: 'catan', rating: 5, message: 'Longest road scoring felt clear.', build: 'v109', device: 'phone', game_id: null, status: 'new', admin_note: null, created_at: now, updated_at: now, user_id: 'user-dev-1', display_name: 'Rand', is_test_account: false },
          { id: 'fb2', game_key: 'flip7', rating: 4, message: 'Bust banner could stay up a beat longer.', build: 'v109', device: 'phone', game_id: null, status: 'read', admin_note: null, created_at: now, updated_at: now, user_id: 'u2', display_name: 'Audrey', is_test_account: false }
        ]);
      }
    });
    await applySafeArea(P, vp, cdp);

    await P.evaluate(() => {
      sessionStorage.setItem('__admin_stats_mode', 'full');
      sessionStorage.setItem('__admin_stats_delay', '900');
    });
    await P.evaluate(() => window.openAdminScreen && openAdminScreen());
    await L.sleep(180);
    const loading = await P.evaluate(() => {
      const scr = document.getElementById('admin-screen');
      const sk = document.getElementById('admin-skel');
      return {
        loading: !!(scr && scr.classList.contains('is-loading')),
        skelVisible: !!(sk && sk.getClientRects().length && getComputedStyle(sk).display !== 'none'),
        kpiHidden: getComputedStyle(document.getElementById('admin-kpi-grid')).display === 'none'
      };
    });
    check(tag + ' loading skeleton matches the KPI layout', loading.loading && loading.skelVisible && loading.kpiHidden, loading);

    await P.waitForFunction(() => {
      const el = document.getElementById('kpi-games-total');
      const scr = document.getElementById('admin-screen');
      return el && /1,?284/.test(el.textContent) && scr && !scr.classList.contains('is-loading');
    }, null, { timeout: 8000 });
    await applySafeArea(P, vp, cdp);
    await L.sleep(250);

    const shotName = vp.n === 'phone-pwa' ? 'v109_iphone_pwa_admin_stats.png'
      : vp.n === 'ipad' ? 'v109_ipad_admin_stats.png'
      : vp.n === 'desktop' ? 'v109_desktop_admin_stats.png'
      : null;
    if (engine === 'chromium' && shotName) {
      await P.screenshot({ path: path.join(OUT, shotName), fullPage: false });
    }

    const p = await probe(P);
    check(tag + ' Admin Stats uses the editorial class and cream canvas', p.editorial && isCream(p.bodyBg) && isCream(p.screenBg), p);
    check(tag + ' paper bleeds to y=0', isCream(p.y0bg) || isCream(p.htmlBg) || isCream(p.bodyBg), { y0bg: p.y0bg, htmlBg: p.htmlBg, bodyBg: p.bodyBg });
    check(tag + ' title is Fraunces ink on cream', /Admin Stats/.test(p.title) && /Fraunces|Palatino|Georgia|serif/i.test(p.titleFont) && contrast(p.titleColor, p.screenBg) >= 4.5, p);
    const sat = vp.top || 0;
    const headerTop = await P.evaluate(() => {
      const h1 = document.querySelector('.app-header h1');
      return h1 ? h1.getBoundingClientRect().top : -1;
    });
    check(tag + ' header, back, and refresh clear the safe area', headerTop >= sat - 1 && p.backTop >= sat - 1 && p.refreshTop >= sat - 1 && p.titleTop >= sat - 1, { headerTop, backTop: p.backTop, refreshTop: p.refreshTop, titleTop: p.titleTop, sat });
    const expectCols = vp.w >= 700 ? 3 : 2;
    check(tag + ' KPI grid is ' + expectCols + ' columns', p.cols === expectCols, { cols: p.cols, expectCols });
    check(tag + ' KPI cards are elevated cream with hairline', isCard(p.cardBg), { cardBg: p.cardBg, cardBorder: p.cardBorder });
    check(tag + ' populated KPIs and lists render', /1,?284/.test(p.games) && p.topGame === 'Catan' && p.reqs.includes('Sky Team'), p);
    const links = await P.evaluate(() => [...document.querySelectorAll('#admin-requests-list .v20-req-link')].map((a) => {
      const cs = getComputedStyle(a);
      return { href: a.getAttribute('href'), color: cs.color, deco: cs.textDecorationLine || cs.textDecoration, decoColor: cs.textDecorationColor };
    }));
    check(tag + ' Game Requests external links use editorial ink', links.length >= 1 && links.every((l) => l.color !== 'rgb(0, 0, 238)' && near(parseRgb(l.color), [26, 24, 22], 12)), links);
    check(tag + ' chart and breakdown bars use warm tracks', p.chartH >= 100 && near(parseRgb(p.barBg), [26, 24, 22], 12) && parseRgb(p.trackBg) && near(parseRgb(p.trackBg), [235, 228, 214], 12), { chartH: p.chartH, barBg: p.barBg, trackBg: p.trackBg, fillBg: p.fillBg });
    check(tag + ' no sideways scroll', p.scrollWidth <= p.innerWidth + 1 && p.scrollX === 0, { scrollWidth: p.scrollWidth, innerWidth: p.innerWidth, scrollX: p.scrollX });
    check(tag + ' zero broken images', p.broken.length === 0, p.broken);
    check(tag + ' zero backdrop blur on admin surfaces', p.blurNodes === 0, p.blurNodes);
    check(tag + ' no leftover dark-slate canvas', !isDarkSlate(p.bodyBg) && !isDarkSlate(p.screenBg) && !isDarkSlate(p.cardBg), p);

    const pairs = await contrastPairs(P);
    for (const pair of pairs) {
      const ratio = contrast(pair.color, pair.bg);
      check(tag + ' contrast ' + pair.sel + ' >= 4.5', ratio >= 4.5, { ratio: Number(ratio.toFixed(2)), color: pair.color, bg: pair.bg });
    }

    async function openDrill(kpiId) {
      await P.evaluate((id) => {
        const el = document.getElementById(id);
        const box = el && (el.closest('.v20-kpi-card, .v25-admin-box') || el);
        if (box) box.click();
      }, kpiId);
      await L.sleep(500);
    }
    async function visibleSelects(scope) {
      return P.evaluate((scope) => {
        const root = scope ? document.querySelector(scope) : document;
        if (!root) return [];
        return [...root.querySelectorAll('select')].filter((el) => el.getClientRects().length).map((el) => {
          const cs = getComputedStyle(el);
          return { id: el.id || el.className, repeat: cs.backgroundRepeat, size: cs.backgroundSize, padRight: cs.paddingRight };
        });
      }, scope);
    }

    await openDrill('kpi-games-total');
    const drill = await P.evaluate(() => {
      const ov = document.getElementById('v25-admin-drill');
      const panel = ov && ov.querySelector('.v25-admin-panel');
      const input = document.getElementById('v25-admin-search');
      return {
        open: !!(ov && !ov.hidden),
        panelBg: panel ? getComputedStyle(panel).backgroundColor : '',
        inputBg: input ? getComputedStyle(input).backgroundColor : '',
        inputColor: input ? getComputedStyle(input).color : '',
        kb: typeof window.TallyItKbClearance === 'object' || typeof window.TallyItKbClearance === 'function'
      };
    });
    check(tag + ' drill-down sheet is cream editorial', drill.open && isCream(drill.panelBg), drill);
    if (drill.open) {
      await P.focus('#v25-admin-search');
      await P.fill('#v25-admin-search', 'Rand');
      const kbOk = await P.evaluate(() => !!(window.TallyItKbClearance));
      check(tag + ' drill-down search is present and keyboard clearance is available', kbOk && drill.inputColor, drill);
      const gamesSelects = await visibleSelects('#v25-admin-drill');
      check(tag + ' All-Time Games selects keep a single chevron', gamesSelects.length >= 1 && gamesSelects.every((s) => s.repeat === 'no-repeat'), gamesSelects);
      await P.evaluate(() => { const c = document.getElementById('v25-admin-close'); if (c) c.click(); });
      await L.sleep(250);
    }

    await openDrill('kpi-users-total');
    const usersSelects = await visibleSelects('#v25-admin-drill');
    check(tag + ' Registered Users selects keep a single chevron', usersSelects.length >= 1 && usersSelects.every((s) => s.repeat === 'no-repeat'), usersSelects);
    await P.evaluate(() => { const c = document.getElementById('v25-admin-close'); if (c) c.click(); });
    await L.sleep(250);

    await openDrill('kpi-requests-total');
    const reqSelects = await visibleSelects('#v25-admin-drill');
    check(tag + ' Game Requests selects keep a single chevron', reqSelects.length >= 1 && reqSelects.every((s) => s.repeat === 'no-repeat'), reqSelects);
    const drillLinks = await P.evaluate(() => [...document.querySelectorAll('.v25-admin-panel a[href^="http"]')].map((a) => ({ href: a.getAttribute('href'), color: getComputedStyle(a).color })));
    check(tag + ' Game Requests drill-down external links use editorial ink', drillLinks.length >= 1 && drillLinks.every((l) => l.color === 'rgb(26, 24, 22)'), drillLinks);
    await P.evaluate(() => { const c = document.getElementById('v25-admin-close'); if (c) c.click(); });
    await L.sleep(250);

    await P.waitForFunction(() => {
      const tile = document.getElementById('tt-fbx-tile');
      return tile && !tile.hidden && tile.getClientRects().length;
    }, null, { timeout: 5000 }).catch(() => {});
    const tile = await P.$('#tt-fbx-tile');
    const tileVis = tile && await tile.isVisible();
    if (tileVis) {
      await tile.click();
      await L.sleep(500);
      const inbox = await P.evaluate(() => {
        const box = document.getElementById('tt-fbx-inbox');
        const panel = box && box.querySelector('.tt-fbx-panel');
        const row = box && box.querySelector('.tt-fbx-row');
        return {
          open: !!(box && !box.hidden),
          panelBg: panel ? getComputedStyle(panel).backgroundColor : '',
          rowBg: row ? getComputedStyle(row).backgroundColor : '',
          rows: box ? box.querySelectorAll('.tt-fbx-row').length : 0,
          tile: (document.getElementById('tt-fbx-tile') || {}).textContent || ''
        };
      });
      check(tag + ' feedback inbox is cream editorial', inbox.open && isCream(inbox.panelBg) && inbox.rows >= 1, inbox);
      const fbSelects = await visibleSelects('#tt-fbx-inbox');
      check(tag + ' Feedback Inbox selects keep a single chevron', fbSelects.length >= 1 && fbSelects.every((s) => s.repeat === 'no-repeat') && fbSelects.some((s) => s.id === 'tt-fbx-game'), fbSelects);
      await P.evaluate(() => { const b = document.querySelector('#tt-fbx-inbox [data-x="close"]'); if (b) b.click(); });
      await L.sleep(200);
    } else {
      check(tag + ' feedback tile is present for admin', false, 'missing #tt-fbx-tile');
    }

    await P.evaluate(() => window.closeAdminScreen && closeAdminScreen());
    await L.sleep(250);
    await P.evaluate(() => { window.showView('new'); window.selectGame('catan'); });
    await L.sleep(250);
    const setup = await P.evaluate(() => ({
      editorialAdmin: document.body.classList.contains('v109-admin-editorial'),
      theme: (document.getElementById('setup-screen') || {}).className || '',
      bodyBg: getComputedStyle(document.body).backgroundColor
    }));
    check(tag + ' Catan Setup is not restyled as Admin editorial', !setup.editorialAdmin, setup);

    await P.evaluate(() => {
      sessionStorage.setItem('__admin_stats_delay', '0');
      sessionStorage.setItem('__admin_stats_mode', 'empty');
    });
    await openAdmin(P);
    const empty = await probe(P);
    check(tag + ' empty Admin Stats keeps cream canvas and empty copy', empty.editorial && isCream(empty.screenBg) && /No logged games yet/.test(empty.emptyGames) && /No game requests yet/.test(empty.emptyReqs), empty);
    check(tag + ' empty state has no sideways scroll', empty.scrollWidth <= empty.innerWidth + 1, empty);

    await P.evaluate(() => {
      sessionStorage.setItem('__admin_stats_delay', '0');
      sessionStorage.setItem('__admin_stats_mode', 'error');
    });
    await P.evaluate(() => window.closeAdminScreen && closeAdminScreen());
    await L.sleep(200);
    await P.evaluate(() => window.openAdminScreen && openAdminScreen());
    await P.waitForFunction(() => {
      const b = document.getElementById('admin-status-banner');
      return b && !b.hidden && /Could not load Admin Stats/.test(b.textContent || '');
    }, null, { timeout: 8000 }).catch(() => {});
    const errState = await P.evaluate(() => ({
      banner: (document.getElementById('admin-status-banner') || {}).textContent || '',
      games: (document.getElementById('admin-top-games') || {}).textContent || '',
      vars: (document.getElementById('admin-top-variations') || {}).textContent || ''
    }));
    check(tag + ' error state replaces breakdown Loading copy', /Could not load Admin Stats/.test(errState.banner) && !/Loading/i.test(errState.games) && !/Loading/i.test(errState.vars) && /Could not load game breakdown/.test(errState.games) && /Could not load variations breakdown/.test(errState.vars), errState);

    const realErrs = errs.filter((e) => !/favicon|Download the React DevTools|net::ERR_|Failed to load resource|supabase|fonts.googleapis|fonts.gstatic/i.test(e));
    check(tag + ' no page errors', realErrs.length === 0, realErrs.slice(0, 8));
  } finally {
    await ctx.close();
    await browser.close();
  }
}

(async () => {
  const srv = L.serve(ROOT, PORT);
  try {
    for (const engine of ['chromium', 'webkit']) {
      for (const vp of VPS) {
        await runViewport(engine, vp);
      }
    }
  } finally {
    srv.close();
  }
  console.log('\n' + results.join('\n'));
  console.log('\n' + (results.length - failed) + '/' + results.length + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

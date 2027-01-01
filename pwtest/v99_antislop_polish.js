// v99 anti-slop polish: exceptions-only sync badges, no nested History overlays,
// full-row In Progress resume, layout-matched skeletons, Flip 7 inline reset,
// and the iOS horizontal scroll lock.
// ROOT=<repo> PORT=<port> node v99_antislop_polish.js
'use strict';
const { chromium, webkit } = require('playwright-core');
const chromePath = require('./chrome_path');
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 54999);
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-social.js'), 'utf8');

let pass = 0, fail = 0;
const fails = [];
function check(name, cond, extra) {
  if (cond) { pass++; console.log('PASS', name); }
  else { fail++; fails.push(name); console.log('FAIL', name, extra !== undefined ? ':: ' + JSON.stringify(extra).slice(0, 800) : ''); }
}

function serve() {
  return http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    const t = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': t });
    res.end(fs.readFileSync(f));
  }).listen(PORT);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const GUEST_MOCK = `
(function(){
  const listeners = [];
  function sess(){ try { return JSON.parse(sessionStorage.getItem('__mock_session')); } catch(_) { return null; } }
  function setSess(s){ if (s) sessionStorage.setItem('__mock_session', JSON.stringify(s)); else sessionStorage.removeItem('__mock_session'); }
  window.__fireAuth = function(evt, s){ setSess(s); listeners.forEach(cb => cb(evt, s)); };
  (function armGuard() {
    var n = 0, t = setInterval(function () {
      n++;
      if (window.TallyAuthGuard && window.TallyAuthGuard.setVerified) {
        if (!window.TallyAuthGuard.__testArmed) { window.TallyAuthGuard.__testArmed = 1; window.TallyAuthGuard.setVerified(false); }
        clearInterval(t);
      } else if (n > 200) clearInterval(t);
    }, 0);
  })();
  window.supabase = { createClient(){ return {
    auth: { getSession: async () => ({ data: { session: sess() } }), onAuthStateChange(cb){ listeners.push(cb); return { data: { subscription: { unsubscribe(){} } } }; } },
    rpc: async (name) => {
      if (name === 'live_table_join') {
        await new Promise((r) => setTimeout(r, 700));
        return { data: { room_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', code: 'K7MP2Q', game_type: 'catan', status: 'open', version: 1, updated_at: '2026-12-25T16:00:00.000Z',
          snapshot: { gameTitle: 'Catan', gameType: 'catan', roundLabel: 'Turn 2', status: 'open',
            players: [{ name: 'Rand', score: 6, place: 1, isWinner: true, status: 'winner' }, { name: 'Audrey', score: 4, place: 2, isWinner: false, status: 'playing' }] } }, error: null };
      }
      return { data: null, error: { code: 'PGRST202', message: 'missing' } };
    },
    from(){ const api = { select(){return api;}, insert(){return api;}, update(){return api;}, upsert(){return api;}, delete(){return api;}, eq(){return api;}, neq(){return api;}, in(){return api;}, or(){return api;}, order(){return api;}, limit(){return api;}, single(){return api;}, maybeSingle(){return api;}, then(res){ return Promise.resolve({ data: [], error: null }).then(res); } }; return api; },
    channel(){ const api = { on(){ return api; }, subscribe(cb){ if (cb) setTimeout(() => cb('SUBSCRIBED'), 0); return api; }, track(){ return Promise.resolve('ok'); }, send(){ return Promise.resolve('ok'); }, presenceState(){ return {}; } }; return api; },
    removeChannel(){}
  }; } };
})();`;

function visExpr() {
  return `(el) => { if (!el) return false; const cs = getComputedStyle(el), r = el.getBoundingClientRect(); return !el.hidden && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; }`;
}

async function launch(engine) {
  if (engine === 'chromium') {
    return chromium.launch({ executablePath: chromePath(), headless: true, args: ['--no-sandbox'] });
  }
  return webkit.launch({ headless: true });
}

async function openApp(browser, mock) {
  const ctx = await browser.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: mock }));
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('dialog', (d) => d.dismiss());
  return { ctx, page, errs };
}

async function signIn(page) {
  await page.evaluate(() => {
    sessionStorage.setItem('__social_mode', 'migrated');
    window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id: 'user-dev-1', email: 'rand@example.com' } });
  });
  await sleep(900);
}

async function startAndPark(page, gameId) {
  await page.evaluate((id) => { window.showView('new'); window.selectGame(id); }, gameId);
  await sleep(220);
  await page.evaluate(() => {
    const names = ['Rand', 'Audrey'];
    names.forEach((n) => {
      const chips = [...document.querySelectorAll('#player-chips .player-chip')];
      if (chips.some((c) => c.textContent.includes(n))) return;
      const inp = document.getElementById('new-player-name');
      if (inp) { inp.value = n; window.addPlayer && window.addPlayer(); }
    });
    const btn = document.getElementById('btn-v21-start-scoring');
    if (btn && !btn.disabled) btn.click();
    else if (window.startGame) window.startGame();
  });
  await sleep(350);
  await page.evaluate(() => window.pauseGame && window.pauseGame());
  await sleep(250);
}

async function runEngine(engine) {
  const tag = engine;
  const browser = await launch(engine);
  const { ctx, page, errs } = await openApp(browser, MOCK);
  await page.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'networkidle' });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); sessionStorage.setItem('__social_mode', 'migrated'); });
  await page.reload({ waitUntil: 'networkidle' });
  await signIn(page);

  // Rule 21: Synced badge hidden in header and menu
  const synced = await page.evaluate((visSrc) => {
    const vis = eval(visSrc);
    const dot = document.getElementById('sync-status');
    return {
      hidden: !vis(dot),
      text: (dot && dot.textContent) || '',
      state: dot && dot.dataset.state
    };
  }, visExpr());
  check(tag + ' synced header indicator is hidden', synced.hidden, synced);

  await page.click('#btn-header-menu');
  await sleep(150);
  const menuSynced = await page.evaluate((visSrc) => {
    const vis = eval(visSrc);
    const sync = document.getElementById('v20-hmenu-sync');
    const dot = document.getElementById('v20-hmenu-dot');
    const name = document.getElementById('v20-hmenu-name');
    return {
      syncVis: vis(sync),
      syncText: (sync && sync.textContent) || '',
      dotVis: vis(dot),
      name: (name && name.textContent) || '',
      menuText: (document.getElementById('v20-header-menu') || {}).innerText || ''
    };
  }, visExpr());
  check(tag + ' synced menu hides Synced badge and keeps the name', !menuSynced.syncVis && !/Synced/.test(menuSynced.menuText) && menuSynced.name.length > 0, menuSynced);
  await page.keyboard.press('Escape');
  await sleep(80);

  await page.evaluate(() => {
    const s = document.getElementById('sync-status');
    s.hidden = false;
    s.textContent = 'Offline — using local data';
    s.dataset.state = 'error';
  });
  await sleep(80);
  const offline = await page.evaluate((visSrc) => {
    const vis = eval(visSrc);
    const dot = document.getElementById('sync-status');
    return { vis: vis(dot), title: dot.getAttribute('title'), w: Math.round(dot.getBoundingClientRect().width) };
  }, visExpr());
  check(tag + ' offline header indicator is shown', offline.vis && /Offline/.test(offline.title || ''), offline);

  await page.click('#btn-header-menu');
  await sleep(120);
  const menuOff = await page.evaluate((visSrc) => {
    const vis = eval(visSrc);
    const sync = document.getElementById('v20-hmenu-sync');
    return { vis: vis(sync), text: (sync && sync.textContent) || '' };
  }, visExpr());
  check(tag + ' offline menu shows the exception badge', menuOff.vis && /Offline/.test(menuOff.text), menuOff);
  await page.keyboard.press('Escape');

  await page.evaluate(() => {
    const s = document.getElementById('sync-status');
    s.hidden = false;
    s.textContent = 'Syncing';
    s.dataset.state = 'ok';
  });
  await sleep(80);
  const syncing = await page.evaluate((visSrc) => eval(visSrc)(document.getElementById('sync-status')), visExpr());
  check(tag + ' Syncing header indicator is shown', syncing);

  await page.evaluate(() => {
    const s = document.getElementById('sync-status');
    s.hidden = false;
    s.textContent = 'Sync error';
    s.dataset.state = 'error';
  });
  await sleep(80);
  const syncErr = await page.evaluate((visSrc) => {
    const vis = eval(visSrc);
    const dot = document.getElementById('sync-status');
    return { vis: vis(dot), title: dot.getAttribute('title') };
  }, visExpr());
  check(tag + ' Sync error header indicator is shown', syncErr.vis && /Sync error/.test(syncErr.title || ''), syncErr);

  await page.evaluate(() => {
    const s = document.getElementById('sync-status');
    s.textContent = '';
    s.dataset.state = 'ok';
    s.hidden = true;
  });
  await sleep(50);

  // Rule 25: Friends skeletons during delayed first load
  await page.evaluate(() => {
    const client = window.sb;
    if (!client || typeof client.rpc !== 'function' || client.rpc.__v99) return;
    const orig = client.rpc.bind(client);
    const wrapped = async (fn, args) => {
      if (fn === 'list_my_friends' || fn === 'list_my_games') await new Promise((r) => setTimeout(r, 800));
      return orig(fn, args);
    };
    wrapped.__v99 = true;
    client.rpc = wrapped;
  });
  await page.evaluate(() => {
    const st = window.ScoreTracker && ScoreTracker.getState && ScoreTracker.getState();
    if (st && st.social) st.social.ready = false;
    window.showView('social');
  });
  await sleep(80);
  const friendsLoad = await page.evaluate(() => {
    const list = document.getElementById('soc-friends-list');
    const banner = document.getElementById('soc-loading-banner');
    const html = (list && list.innerHTML) || '';
    return {
      skel: list ? list.querySelectorAll('.soc-skel').length : 0,
      empty: /No friends yet/.test(html),
      banner: !!(banner && !banner.hidden && getComputedStyle(banner).display !== 'none'),
      bannerText: (banner && banner.textContent) || ''
    };
  });
  check(tag + ' Friends loading shows 3 row skeletons and no empty/banner flash', friendsLoad.skel === 3 && !friendsLoad.empty && !friendsLoad.banner, friendsLoad);
  await sleep(1200);
  const friendsDone = await page.evaluate(() => {
    const list = document.getElementById('soc-friends-list');
    return { skel: list ? list.querySelectorAll('.soc-skel').length : 0, empty: /No friends yet/.test((list && list.textContent) || ''), rows: list ? list.querySelectorAll('.soc-row:not(.soc-skel)').length : 0 };
  });
  check(tag + ' Friends loading swaps skeletons for rows or the empty state', friendsDone.skel === 0 && (friendsDone.empty || friendsDone.rows >= 0), friendsDone);

  // Rule 25: Activity skeletons
  const actLoad = await page.evaluate(async () => {
    const api = window.TallyItActivityInbox;
    if (!api) return { missing: true };
    const client = window.sb;
    if (client && typeof client.rpc === 'function') {
      const orig = client.rpc.bind(client);
      client.rpc = async (fn, args) => { await new Promise((r) => setTimeout(r, 500)); return orig(fn, args); };
    }
    api.open();
    await new Promise((r) => setTimeout(r, 40));
    const body = document.getElementById('tt-act-body');
    const html = (body && body.innerHTML) || '';
    return { missing: false, skel: body ? body.querySelectorAll('.tt-act-skel').length : 0, plain: /Loading activity\.\.\./.test(html) };
  });
  check(tag + ' Activity loading shows row skeletons', !actLoad.missing && actLoad.skel >= 3 && !actLoad.plain, actLoad);
  await page.evaluate(() => window.TallyItActivityInbox && TallyItActivityInbox.close());
  await sleep(80);

  // Seed history and open detail for recap/delete/skeleton
  await page.evaluate(() => {
    localStorage.setItem('gst_cache', JSON.stringify({
      userId: 'user-dev-1',
      players: ['Rand', 'Audrey'],
      history: [{
        id: 'hs-v99-1', type: 'flip7', gameName: 'Flip 7', endTime: '2026-12-24T22:00:00.000Z', winner: 'Rand', createdBy: 'user-dev-1',
        players: [{ name: 'Rand', userId: 'user-dev-1', score: 120, isWinner: true }, { name: 'Audrey', score: 90 }]
      }],
      pendingSync: false
    }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await signIn(page);
  await page.evaluate(() => window.showView('history'));
  await sleep(300);

  const histSkel = await page.evaluate(async () => {
    const H = window.TallyItV26History;
    if (!H) return { missing: true };
    const p = H.open('hs-v99-1');
    const sheet = document.getElementById('v26-hist-sheet');
    const html = (sheet && sheet.innerHTML) || '';
    const snap = { missing: false, skel: sheet ? sheet.querySelectorAll('.v26-hist-skel, .v26-hist-skel-row').length : 0, plain: /Loading game\.\.\./.test(html), hidden: !sheet || sheet.hidden };
    await p;
    return snap;
  });
  check(tag + ' History detail loading uses a layout-matched skeleton', !histSkel.missing && histSkel.skel > 0 && !histSkel.plain && !histSkel.hidden, histSkel);
  await sleep(400);

  // Rule 22: Share Recap never stacks on History detail
  const recapOpen = await page.evaluate(async () => {
    const btn = document.querySelector('#v26-hist-sheet .v58-share-btn');
    if (btn) btn.click();
    else if (window.TallyItShareRecap) await TallyItShareRecap.openSheet();
    await new Promise((r) => setTimeout(r, 500));
    const vis = (el) => !!(el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0);
    const hist = document.getElementById('v26-hist-sheet');
    const recap = document.getElementById('v58-recap-sheet');
    return { hist: vis(hist), recap: vis(recap), stacked: vis(hist) && vis(recap) };
  });
  check(tag + ' Share Recap from History never stacks two overlays', recapOpen.recap && !recapOpen.stacked, recapOpen);

  const recapClose = await page.evaluate(async () => {
    if (window.TallyItShareRecap) TallyItShareRecap.closeSheet();
    await new Promise((r) => setTimeout(r, 400));
    const vis = (el) => !!(el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0);
    const hist = document.getElementById('v26-hist-sheet');
    const recap = document.getElementById('v58-recap-sheet');
    return { hist: vis(hist), recap: vis(recap), stacked: vis(hist) && vis(recap) };
  });
  check(tag + ' closing Recap never leaves two overlays visible', !recapClose.stacked && (recapClose.hist || !recapClose.recap), recapClose);

  if (!(await page.evaluate(() => { const h = document.getElementById('v26-hist-sheet'); return h && !h.hidden; }))) {
    await page.evaluate(() => window.TallyItV26History && TallyItV26History.open('hs-v99-1'));
    await sleep(400);
  }

  const delInline = await page.evaluate(async () => {
    const del = document.querySelector('#v26-hist-sheet [data-act="delete"]');
    if (del) del.click();
    await new Promise((r) => setTimeout(r, 80));
    const vis = (el) => !!(el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0);
    const sheet = document.getElementById('v26-hist-sheet');
    const dlg = document.getElementById('tt-dlg');
    return {
      prompt: /Delete this game from history\?/.test((sheet && sheet.innerText) || ''),
      cancel: !!(sheet && sheet.querySelector('[data-act="delete-cancel"]')),
      confirm: !!(sheet && sheet.querySelector('[data-act="delete-confirm"]')),
      dlg: vis(dlg),
      stacked: vis(sheet) && vis(dlg)
    };
  });
  check(tag + ' History Delete confirms inline with zero stacked modal', delInline.prompt && delInline.cancel && delInline.confirm && !delInline.dlg && !delInline.stacked, delInline);
  await page.evaluate(() => { const c = document.querySelector('#v26-hist-sheet [data-act="delete-cancel"]'); if (c) c.click(); });
  await sleep(80);
  await page.evaluate(() => window.TallyItV26History && TallyItV26History.close());

  const THEME_GAMES = [
    'flip7', '7wonders', 'carcassonne', 'catan', 'ohhell', 'hearts', 'nertz', 'rummikub', 'qwirkle', 'spoons',
    'aeonsend', 'backgammon', 'tickettoride', 'terraformingmars', 'euchre', 'wingspan', 'harmonies', 'cascadia',
    'azul', 'yahtzee', 'liarsdice', 'betweentwocastles', 'betweentwocities', 'wyrmspan', 'viticulture', 'libertalia', 'skyjo', 'other'
  ];
  await page.evaluate(() => window.TallyItV26History && TallyItV26History.open('hs-v99-1'));
  await sleep(350);
  await page.evaluate(() => { const del = document.querySelector('#v26-hist-sheet [data-act="delete"]'); if (del) del.click(); });
  await sleep(80);
  const contrastFails = [];
  const THEME_CLASS = {
    flip7: 'theme-flip7', '7wonders': 'theme-seven-wonders', carcassonne: 'theme-carcassonne', catan: 'theme-catan',
    ohhell: 'theme-ohhell', hearts: 'theme-hearts', nertz: 'theme-nertz', rummikub: 'theme-rummikub', qwirkle: 'theme-qwirkle',
    spoons: 'theme-spoons', backgammon: 'theme-backgammon', tickettoride: 'theme-tickettoride', terraformingmars: 'theme-terraformingmars',
    euchre: 'theme-euchre', wingspan: 'theme-wingspan', harmonies: 'theme-harmonies', cascadia: 'theme-cascadia', azul: 'theme-azul',
    yahtzee: 'theme-yahtzee', liarsdice: 'theme-liars-dice', betweentwocastles: 'theme-betweentwocastles',
    betweentwocities: 'theme-betweentwocities', wyrmspan: 'theme-wyrmspan', viticulture: 'theme-viticulture', libertalia: 'theme-libertalia'
  };
  for (const type of THEME_GAMES) {
    const row = await page.evaluate(({ gameType, themeClass }) => {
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
      [...document.body.classList].filter((c) => c.indexOf('theme-') === 0).forEach((c) => document.body.classList.remove(c));
      if (themeClass) document.body.classList.add(themeClass);
      const msg = document.querySelector('#v26-hist-sheet .v26-hist-del-msg');
      if (!msg) return { type: gameType, missing: true, ratio: 0 };
      const fg = parse(getComputedStyle(msg).color);
      const bg = bgOf(msg);
      const r = fg && bg ? ratio(fg, bg) : 0;
      return { type: gameType, missing: false, ratio: Math.round(r * 100) / 100, fg: fg && fg.slice(0, 3), bg: bg && bg.slice(0, 3) };
    }, { gameType: type, themeClass: THEME_CLASS[type] || '' });
    if (row.missing || row.ratio < 4.5) contrastFails.push(row);
  }
  check(tag + ' History Delete prompt contrast is >= 4.5:1 on all 28 game themes', contrastFails.length === 0, contrastFails);
  await page.evaluate(() => { const c = document.querySelector('#v26-hist-sheet [data-act="delete-cancel"]'); if (c) c.click(); window.TallyItV26History && TallyItV26History.close(); });
  await sleep(80);

  // Rule 24: In Progress full-row tap
  await startAndPark(page, 'flip7');
  await startAndPark(page, 'catan');
  await page.evaluate(() => window.showView('new'));
  await sleep(250);
  const cards = await page.evaluate(() => [...document.querySelectorAll('#v21-active-games-list .v21-active-card')].map((c) => ({
    id: c.dataset.sessionId, role: c.getAttribute('role'), tab: c.getAttribute('tabindex'), cursor: getComputedStyle(c).cursor,
    chev: !!c.querySelector('.v21-active-chevron, .v21-btn-resume'), trash: !!c.querySelector('.v21-btn-discard')
  })));
  check(tag + ' In Progress row is a keyboard-accessible full-row button with chevron', cards.length >= 1 && cards[0].role === 'button' && cards[0].tab === '0' && cards[0].cursor === 'pointer' && cards[0].chev && cards[0].trash, cards);

  const resumeId = cards[0] && cards[0].id;
  await page.click(`#v21-active-games-list .v21-active-card[data-session-id="${resumeId}"] .v21-active-info`);
  await sleep(350);
  const resumed = await page.evaluate(() => ({ view: window.ScoreTracker.getState().currentView, game: !!(window.ScoreTracker.getState().currentGame) }));
  check(tag + ' tapping the In Progress row resumes that game', resumed.view === 'active' && resumed.game, resumed);

  await page.evaluate(() => window.pauseGame && window.pauseGame());
  await sleep(250);
  const trash = await page.evaluate(() => {
    const card = document.querySelector('#v21-active-games-list .v21-active-card');
    const btn = card && card.querySelector('.v21-btn-discard');
    if (btn) btn.click();
    return { view: window.ScoreTracker.getState().currentView, confirming: !!(btn && btn.classList.contains('is-confirming')), game: !!(window.ScoreTracker.getState().currentGame), cards: document.querySelectorAll('#v21-active-games-list .v21-active-card').length };
  });
  check(tag + ' trash tap stays independent and does not resume', trash.view !== 'active' && trash.confirming && !trash.game, trash);

  // Rule 22: Flip 7 inline reset
  await page.evaluate(() => {
    const open = (window.ScoreTracker.listOpenGames && ScoreTracker.listOpenGames()) || [];
    const f7 = open.find((s) => (s.gameKey || (s.snapshot && s.snapshot.type)) === 'flip7');
    if (f7 && window.resumeGame) resumeGame(f7.id);
  });
  await sleep(300);
  const f7ready = await page.evaluate(() => {
    const st = window.ScoreTracker.getState();
    if (st.currentGame && st.currentGame.players && st.currentGame.players[0]) st.currentGame.players[0].score = 12;
    window.f7OpenSheet && f7OpenSheet('opts');
    const btn = document.getElementById('f7-opt-reset');
    if (btn) btn.click();
    return { type: st.currentGame && st.currentGame.type, view: st.currentView, reset: !!btn, sheetHidden: !!(document.getElementById('f7-sheet') || {}).hidden };
  });
  check(tag + ' Flip 7 Game Options opens for the inline reset check', f7ready.reset && f7ready.type === 'flip7', f7ready);
  await sleep(80);
  const f7 = await page.evaluate(() => {
    const vis = (el) => !!(el && !el.hidden && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0);
    const sheet = document.getElementById('f7-sheet');
    const dlg = document.getElementById('tt-dlg');
    return {
      sheet: vis(sheet),
      msg: /Reset every player to 0\? \(You can Undo this\.\)/.test((sheet && sheet.innerText) || ''),
      cancel: !!(sheet && sheet.querySelector('#f7-reset-cancel')),
      confirm: !!(sheet && sheet.querySelector('#f7-reset-confirm') && /reset to 0/i.test(sheet.innerText || '')),
      dlg: vis(dlg),
      stacked: vis(sheet) && vis(dlg)
    };
  });
  check(tag + ' Flip 7 Reset Scores confirms inline inside #f7-sheet with 0 stacked modals', f7.sheet && f7.msg && f7.cancel && f7.confirm && !f7.dlg && !f7.stacked, f7);
  await page.click('#f7-reset-cancel');
  await sleep(80);
  const f7back = await page.evaluate(() => !!document.getElementById('f7-opt-reset'));
  check(tag + ' Flip 7 Reset Cancel restores Game Options', f7back);
  await page.evaluate(() => window.f7CloseSheet && f7CloseSheet());

  // Horizontal scroll lock still holds
  const lock = await page.evaluate(() => {
    const html = document.documentElement, body = document.body;
    window.scrollTo(80, window.scrollY);
    const forced = window.scrollX;
    window.scrollTo(0, window.scrollY);
    return {
      htmlOx: getComputedStyle(html).overflowX,
      bodyOx: getComputedStyle(body).overflowX,
      obx: getComputedStyle(html).overscrollBehaviorX,
      pan: getComputedStyle(html).touchAction,
      forced,
      sw: html.scrollWidth,
      vw: innerWidth
    };
  });
  check(tag + ' horizontal scroll lock still holds', (lock.htmlOx === 'clip' || lock.htmlOx === 'hidden') && (lock.bodyOx === 'clip' || lock.bodyOx === 'hidden') && lock.forced === 0 && lock.sw <= lock.vw + 1, lock);

  check(tag + ' no page errors', errs.filter((e) => !/favicon|Failed to load resource/.test(e)).length === 0, errs);
  await ctx.close();

  // Live Table guest skeletons
  const gctx = await browser.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await gctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: GUEST_MOCK }));
  const gp = await gctx.newPage();
  const gerrs = [];
  gp.on('pageerror', (e) => gerrs.push(e.message));
  await gp.goto(`http://localhost:${PORT}/game_tracker.html?join=K7MP2Q`, { waitUntil: 'domcontentloaded' });
  await sleep(120);
  const guestLoad = await gp.evaluate(() => {
    const board = document.getElementById('lt-guest-board');
    const info = document.getElementById('lt-guest-actions');
    return {
      skel: board ? board.querySelectorAll('.lt-row.lt-skel').length : 0,
      real: board ? board.querySelectorAll('.lt-row:not(.lt-skel)').length : 0,
      infoTop: info ? Math.round(info.getBoundingClientRect().top) : 0
    };
  });
  check(tag + ' Live Table guest board shows 3-4 score-row skeletons while joining', guestLoad.skel >= 3 && guestLoad.skel <= 4 && guestLoad.real === 0 && guestLoad.infoTop > 200, guestLoad);
  await sleep(900);
  const guestDone = await gp.evaluate(() => {
    const board = document.getElementById('lt-guest-board');
    const info = document.getElementById('lt-guest-actions');
    return {
      skel: board ? board.querySelectorAll('.lt-row.lt-skel').length : 0,
      real: board ? board.querySelectorAll('.lt-row:not(.lt-skel)').length : 0,
      boardH: board ? Math.round(board.getBoundingClientRect().height) : 0,
      infoTop: info ? Math.round(info.getBoundingClientRect().top) : 0
    };
  });
  check(tag + ' Live Table guest board swaps skeletons for real scores without collapsing', guestDone.skel === 0 && guestDone.real >= 2 && guestDone.boardH > 80 && guestDone.infoTop > 200, { guestLoad, guestDone });
  check(tag + ' Live Table guest no page errors', gerrs.length === 0, gerrs);
  await gctx.close();
  await browser.close();
}

(async () => {
  const srv = serve();
  try {
    for (const engine of ['chromium', 'webkit']) {
      console.log('== ' + engine);
      await runEngine(engine);
    }
  } finally {
    srv.close();
  }
  console.log('v99 antislop polish playwright: ' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });

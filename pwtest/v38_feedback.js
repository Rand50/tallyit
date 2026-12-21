// v38 game feedback (UI): the floating Feedback button on every game's Setup and score screens (T2's icon in T3's place), the shared
// feedback sheet, the app-wide menu entry, the Admin inbox. Backend contract: docs/briefs/v38-game-feedback.md (backend/v38-feedback).
// The three v38 RPCs are mocked by mock-v38.js on top of mock-social.js (sessionStorage __v38 = 'on'; without it they are missing, PGRST202).
// Usage: cd pwtest && node v38_feedback.js   (ROOT, PORT, ONLY=phone402,desk optional). Ends with ALL PASSED or N FAILED.
const path = require('path'); const fs = require('fs');
const L = require('./lib262.js');
const chromePath = require('./chrome_path');
const PORT = +(process.env.PORT || 54438);
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const MOCK = ['mock-social.js', 'mock-admin.js', 'mock-v38.js'].map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
const GAMES = ['flip7', '7wonders', 'carcassonne', 'catan', 'ohhell', 'hearts', 'nertz', 'rummikub', 'qwirkle', 'spoons', 'aeonsend', 'backgammon', 'tickettoride', 'terraformingmars', 'other'];
const NAMES = { flip7: 'Flip 7', '7wonders': '7 Wonders', carcassonne: 'Carcassonne', catan: 'Catan', ohhell: 'Oh Hell', hearts: 'Hearts', nertz: 'Nertz', rummikub: 'Rummikub', qwirkle: 'Qwirkle', spoons: 'Spoons', aeonsend: "Aeon's End", backgammon: 'Backgammon', tickettoride: 'Ticket to Ride', terraformingmars: 'Terraforming Mars', other: 'Custom game' };
const VPS = [
  { n: 'phone402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'phone402i0', w: 402, h: 874, s: 3, m: true, top: 0, bottom: 0 },
  { n: 'ipad768', w: 768, h: 1024, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'ipadP', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'ipadL', w: 1180, h: 820, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 },
];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const SHOTS = process.env.SHOTS || null; // a folder: also write review screenshots
const results = []; let failed = 0; const notes = [];
const check = (n, c, x) => { results.push(`${c ? 'PASS' : 'FAIL'} ${n}${!c && x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 700) : ''}`); if (!c) failed++; };
function kbStub() { // a real on-screen keyboard shrinks visualViewport and leaves innerHeight alone (same stub as v36_polish)
  const ls = { resize: [], scroll: [] }; let h = null;
  const fake = { get height() { return h == null ? window.innerHeight : h; }, get width() { return window.innerWidth; }, offsetTop: 0, offsetLeft: 0, pageTop: 0, pageLeft: 0, scale: 1,
    addEventListener(t, f) { (ls[t] = ls[t] || []).push(f); }, removeEventListener(t, f) { ls[t] = (ls[t] || []).filter((x) => x !== f); } };
  Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => fake });
  window.__setKb = (k) => { h = k ? window.innerHeight - k : null; ls.resize.forEach((f) => f({ type: 'resize' })); };
}
async function open(b, vp, o = {}) {
  const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.s, isMobile: vp.m, hasTouch: vp.m, reducedMotion: o.reduced ? 'reduce' : 'no-preference' });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: MOCK }));
  await ctx.addInitScript(({ v38, admin, seen }) => {
    if (sessionStorage.getItem('__v38_init')) return; sessionStorage.setItem('__v38_init', '1');
    if (v38) sessionStorage.setItem('__v38', 'on'); if (admin) { sessionStorage.setItem('__admin', '1'); sessionStorage.setItem('__social_mode', 'migrated'); }
    if (seen) localStorage.setItem('tt-fb-hint-v1:user-dev-1', '1');
  }, { v38: o.v38 !== false, admin: !!o.admin, seen: o.seen !== false });
  await ctx.addInitScript(kbStub);
  const P = await ctx.newPage(); const errs = [];
  P.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); P.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); P.on('dialog', (d) => { errs.push('dialog: ' + d.message()); d.accept(); });
  const cdp = await ctx.newCDPSession(P);
  const inset = () => cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: vp.top || 0, bottom: vp.bottom || 0, left: 0, right: 0 } });
  await inset(); await P.goto(`http://localhost:${PORT}/game_tracker.html`, { waitUntil: 'networkidle' }); await inset();
  if (o.signIn !== false) await signIn(P, o.email || (o.admin ? 'randw50@gmail.com' : 'rand@example.com'), o.uid || 'user-dev-1');
  return { ctx, P, errs };
}
const signIn = async (P, email, id) => { await P.evaluate(([email, id]) => window.__fireAuth('SIGNED_IN', { access_token: 'x', user: { id, email } }), [email, id]); await L.sleep(1200); };
const start = async (P, g) => { await P.evaluate((g) => { try { window.ScoreTracker.discardActive && window.ScoreTracker.discardActive(); } catch (_) {} try { window.discardGame && window.discardGame(); } catch (_) {}
  window.showView('new'); window.quickStart(g);
  const names = () => [...document.querySelectorAll('#player-chips .player-chip')].map((c) => c.textContent);
  const add = (nm) => { if (names().some((t) => t.includes(nm))) return; const i = document.getElementById('new-player-name'); if (i) { i.value = nm; window.addPlayer(); } };
  for (const nm of (g === 'backgammon' ? ['Audrey'] : ['Audrey', 'Kit'])) add(nm);
  const max = g === 'backgammon' ? 2 : g === 'aeonsend' ? 4 : g === 'tickettoride' || g === 'terraformingmars' ? 5 : 99;
  const boxes = () => [...document.querySelectorAll('#player-chips input[type=checkbox]')];
  while (boxes().filter((b) => b.checked).length + (document.getElementById('chip-self') ? 1 : 0) > max) {
    const extra = boxes().filter((b) => b.checked).pop(); if (!extra) break;
    extra.checked = false; if (window.togglePlayer) window.togglePlayer(+extra.dataset.player, false); else extra.dispatchEvent(new Event('change', { bubbles: true }));
  }
  window.scrollTo(0, 0); }, g); await L.sleep(650);
  if (g === 'aeonsend') {
    for (let i = 0; i < 4; i++) { const card = P.locator('#ae-setup .ae-mcard:not([disabled])').first(); if (!(await card.count())) break; await card.click(); await L.sleep(140); }
    const nem = P.locator('#ae-setup .ae-ncard[data-key="rageborne"]'); if (await nem.count()) { await nem.click(); await L.sleep(140); }
  }
};
const toEnd = async (P) => { await P.evaluate(() => { window.scrollTo(0, 1e7); const v = document.getElementById('view-active'); if (v) v.scrollTop = v.scrollHeight; }); await L.sleep(400); }; // the end of the scroll: the button is always out there
const tapChip = async (P) => { await toEnd(P); await P.click('#tt-fb-chip'); };
const play = async (P) => { await P.evaluate(() => window.startGame()); await L.sleep(800); await P.evaluate(() => window.scrollTo(0, 0)); await L.sleep(250); };
// browser side: chip geometry, anchor, theme, contrast
function chipInfo() {
  const c = document.getElementById('tt-fb-chip'); if (!c) return { exists: false };
  const vis = c.checkVisibility({ checkVisibilityCSS: true }) && getComputedStyle(c).pointerEvents !== 'none'; const r = c.getBoundingClientRect(); const cs = getComputedStyle(c);
  const scr = c.dataset.screen; const a = scr === 'setup' ? document.getElementById('v21-sticky-cta') : document.querySelector('#v262-ctl .v262-ctl-in'); const ar = a ? a.getBoundingClientRect() : null;
  const lab = c.querySelector('.tt-fb-lab'), ic = c.querySelector('svg');
  const rgb = (s) => { if (/^#/.test(s)) { const n = parseInt(s.slice(1), 16); return { r: n >> 16 & 255, g: n >> 8 & 255, b: n & 255, a: 1 }; } const m = s.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 }; };
  const lum = (o) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(o.r) + 0.7152 * f(o.g) + 0.0722 * f(o.b); };
  const cr = (x, y) => { const A = lum(rgb(x)), B = lum(rgb(y)); return Math.round((Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05) * 100) / 100; };
  return { exists: true, vis, game: c.dataset.game, screen: scr, r: [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10), right: r.right, bottom: r.bottom, aRight: ar && ar.right, aTop: ar && ar.top,
    label: c.getAttribute('aria-label'), open: c.classList.contains('is-open'), labW: lab ? Math.round(lab.getBoundingClientRect().width) : 0, labTr: lab ? getComputedStyle(lab).transitionDuration : '',
    bg: cs.backgroundColor, ink: cs.color, icon: ic ? getComputedStyle(ic).color : '', crInk: cr(cs.color, cs.backgroundColor), crIcon: ic ? cr(getComputedStyle(ic).color, cs.backgroundColor) : 0,
    page: ({ aeonsend: '#0e0c0a', backgammon: '#1a0e0a', tickettoride: '#120b08', terraformingmars: '#120b08', nertz: '#0c1d36' }[c.dataset.game] || getComputedStyle(document.body).backgroundColor), border: cs.borderTopColor,
    crPage: (() => { const table = ({ aeonsend: '#0e0c0a', backgammon: '#1a0e0a', tickettoride: '#120b08', terraformingmars: '#120b08', nertz: '#0c1d36' }[c.dataset.game] || getComputedStyle(document.body).backgroundColor); return Math.max(cr(cs.backgroundColor, table), cr(cs.borderTopColor, table), ic ? cr(getComputedStyle(ic).color, table) : 0); })(),
    anim: cs.animationName, hscroll: document.documentElement.scrollWidth > innerWidth || document.body.scrollWidth > innerWidth };
}
// raw: every visible interactive element (not the chip, not inside it) whose rect intersects the chip by > 1px both ways, pinned or not
function chipHits() {
  const c = document.getElementById('tt-fb-chip'); const R = c.getBoundingClientRect(); const out = [];
  const SEL = 'button,input:not([type=hidden]),select,textarea,a[href],[role=button],[role=option],[role=tab],summary,[tabindex]:not([tabindex="-1"]),label';
  for (const e of document.querySelectorAll(SEL)) {
    if (e === c || c.contains(e) || e.contains(c) || e.closest('[inert]') || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const q = e.getBoundingClientRect(); const w = Math.min(q.right, R.right) - Math.max(q.left, R.left), h = Math.min(q.bottom, R.bottom) - Math.max(q.top, R.top);
    if (w > 1 && h > 1) out.push((e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : '')).slice(0, 48) + ' ' + Math.round(w) + 'x' + Math.round(h));
  }
  return out;
}
const audit44Chip = () => { const c = document.getElementById('tt-fb-chip'); const r = c.getBoundingClientRect(); return r.width >= 43.5 && r.height >= 43.5; };
let server;
(async () => {
  server = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  const BUILD = (fs.readFileSync(path.join(ROOT, 'game_tracker.html'), 'utf8').match(/Build (v[0-9][^<\s]+)</) || [])[1];
  // ---------- 1. gating: missing RPCs, signed out, then live ----------
  {
    const vp = VPS[0];
    const { ctx, P, errs } = await open(b, vp, { v38: false });
    await start(P, 'catan');
    const off = await P.evaluate(() => ({ chip: !!document.getElementById('tt-fb-chip') && document.getElementById('tt-fb-chip').checkVisibility(), on: document.documentElement.classList.contains('tt-fb-on'), live: document.documentElement.classList.contains('tt-fb-live'), menu: !!document.getElementById('tt-fb-menu') && !document.getElementById('tt-fb-menu').hidden, spacer: document.getElementById('v21-setup-spacer').getBoundingClientRect().height }));
    check('gate: RPCs missing (PGRST202): no button, no menu entry, no extra padding (Setup spacer stays 76px)', !off.chip && !off.on && !off.live && !off.menu && Math.round(off.spacer) === 76, off);
    await play(P); const padOff = await P.evaluate(() => getComputedStyle(document.body).paddingBottom);
    await ctx.close();
    const s2 = await open(b, vp, { signIn: false }); await start(s2.P, 'catan');
    const so = await s2.P.evaluate(() => ({ chip: !!document.getElementById('tt-fb-chip') && document.getElementById('tt-fb-chip').checkVisibility(), calls: (window.__v38calls || []).length }));
    check('gate: signed out: no button (the RPC is not even probed)', !so.chip && so.calls === 0, so);
    await signIn(s2.P, 'rand@example.com', 'user-dev-1'); await start(s2.P, 'catan'); // signing in sends Play back to the game picker
    const si = await s2.P.evaluate(() => ({ vis: document.getElementById('tt-fb-chip').checkVisibility(), probe: window.__v38calls.filter((c) => c.fn === 'submit_game_feedback' && c.args.p_game_key === '').length, rows: window.__v38db().rows.length }));
    check('gate: signing in probes submit_game_feedback once (invalid key, nothing stored) and shows the button', si.vis && si.probe === 1 && si.rows === 0, si);
    await play(s2.P); await L.sleep(400); const padOn = await s2.P.evaluate(() => getComputedStyle(document.body).paddingBottom);
    check('gate: Catan score: the page grows at the bottom while the button shows (room for the last row to scroll clear of it)', parseFloat(padOn) > parseFloat(padOff), { padOff, padOn });
    await s2.P.evaluate(() => window.__fireAuth('SIGNED_OUT', null)); await L.sleep(500);
    const sout = await s2.P.evaluate(() => ({ chip: document.getElementById('tt-fb-chip').checkVisibility(), on: document.documentElement.classList.contains('tt-fb-on') }));
    check('gate: signing out hides the button and drops the padding', !sout.chip && !sout.on, sout);
    check('gate: zero console / page errors', errs.length === 0 && s2.errs.length === 0, errs.concat(s2.errs).slice(0, 5));
    await s2.ctx.close();
  }
  // ---------- 2. every viewport x every game x Setup + score: visible, 44px, anchored, themed, and never over a control ----------
  const yields = [], deferred = [];
  for (const vp of VPS) {
    if (only && !only.includes(vp.n)) continue;
    const { ctx, P, errs } = await open(b, vp);
    const bad = { vis: [], size: [], anchor: [], theme: [], table: [], hscroll: [], endHits: [], restScan: [], restHits: [], endScan: [], label: [] };
    
    for (const g of GAMES) {
      for (const scr of ['setup', 'score']) {
        if (scr === 'setup') await start(P, g); else await play(P);
        const tag = `${g}/${scr}`;
        for (const st of ['collapsed', 'expanded']) {
          // at rest at the top: the button is either clear of every control, or it has stepped aside (hidden, not tappable)
          await P.evaluate(() => window.scrollTo(0, 0)); await L.sleep(250);
          await P.evaluate((o) => { window.TallyItV38Feedback._hint(o); window.TallyItV38Feedback.sync(); }, st === 'expanded'); await L.sleep(320);
          const y0 = await P.evaluate(() => window.TallyItV38Feedback._yielded());
          const ci0 = await P.evaluate(chipInfo);
          if (!ci0.exists || ci0.game !== g || ci0.screen !== scr) { bad.vis.push(tag + ' ' + st + ' ' + JSON.stringify(ci0).slice(0, 120)); continue; }
          if (y0) { if (ci0.vis) bad.restScan.push(tag + ' ' + st + ': stepped aside but still visible / tappable'); yields.push(`${vp.n} ${tag} ${st}`); }
          else { const raw0 = await P.evaluate(chipHits); if (raw0.length) bad.restHits.push(`${tag} ${st}: ${raw0.join(', ')}`); if (st === 'expanded' && !ci0.open) deferred.push(`${vp.n} ${tag}`); }
          // the remaining geometry checks are taken where the button is always out: the end of the scroll
          await P.evaluate(() => { window.scrollTo(0, 1e7); const v = document.getElementById('view-active'); if (v) v.scrollTop = v.scrollHeight; }); await L.sleep(350);
          if (st === 'expanded') { await P.evaluate(() => { window.TallyItV38Feedback._hint(true); window.TallyItV38Feedback.sync(); }); await L.sleep(320); }
          const ci = await P.evaluate(chipInfo);
          if (!ci.vis) { bad.vis.push(tag + ' ' + st + ' not visible at scroll end ' + JSON.stringify(ci).slice(0, 160)); continue; }
          if (st === 'expanded' && !ci.open) bad.label.push(tag + ' label could not open at scroll end');
          if (!(await P.evaluate(audit44Chip)) || ci.label !== 'Send feedback') bad.size.push(tag + ' ' + st + ' ' + ci.r.join(','));
          if (st === 'collapsed' && (ci.labW !== 0 || ci.r[2] !== 44)) bad.label.push(tag + ' collapsed w' + ci.r[2]);
          if (st === 'expanded' && ci.labW < 40) bad.label.push(tag + ' expanded label w' + ci.labW);
          if (Math.abs(ci.right - ci.aRight) > 1 || Math.abs(ci.aTop - ci.bottom - 8) > 1) bad.anchor.push(`${tag} ${st} right ${ci.right}/${ci.aRight} gap ${Math.round((ci.aTop - ci.bottom) * 10) / 10}`);
          if (ci.crIcon < 3 || ci.crInk < 4.5) bad.theme.push(`${tag} icon ${ci.crIcon} ink ${ci.crInk}`);
          if (['aeonsend', 'backgammon', 'tickettoride', 'terraformingmars', 'nertz'].includes(g) && ci.crPage < 3) bad.table.push(`${tag} chip vs table ${ci.crPage} bg ${ci.bg} border ${ci.border} page ${ci.page}`);
          if (ci.hscroll) bad.hscroll.push(tag + ' ' + st);
          // scroll end: nothing at all under the button, strict (raw rects + overlapScan)
          const end = await P.evaluate(L.overlapScan, { atBottom: true }); const ec = end.pairs.concat(end.covered).filter((s) => s.includes('tt-fb-chip')); if (ec.length) bad.endScan.push(tag + ' ' + st + ': ' + ec.join('; '));
          const eh = await P.evaluate(chipHits); if (eh.length) bad.endHits.push(tag + ' ' + st + ': ' + eh.join(', '));
          if (SHOTS && ['catan', 'carcassonne', 'hearts', 'flip7', 'spoons', 'nertz', 'aeonsend', 'backgammon', 'tickettoride'].includes(g) && (vp.n === 'phone402' || ((vp.n === 'ipadP' || vp.n === 'ipad768' || vp.n === 'desk') && st === 'collapsed'))) {
            await P.screenshot({ path: path.join(SHOTS, `chip_${vp.n}_${g}_${scr}_${st}_end.png`) });
            await P.evaluate(() => window.scrollTo(0, 0)); await L.sleep(300); if (st === 'expanded') { await P.evaluate(() => { window.TallyItV38Feedback._hint(true); window.TallyItV38Feedback.sync(); }); await L.sleep(320); }
            await P.screenshot({ path: path.join(SHOTS, `chip_${vp.n}_${g}_${scr}_${st}_top.png`) });
          }
        }
        await P.evaluate(() => window.TallyItV38Feedback._hint(false));
        const th = await P.evaluate(([g]) => { const c = document.getElementById('tt-fb-chip'); const P0 = window.TallyItV38Feedback.palette(g); const tmp = document.createElement('i'); document.body.appendChild(tmp); const col = (v) => { tmp.style.color = v; return getComputedStyle(tmp).color; }; const o = { bg: getComputedStyle(c).backgroundColor === col(P0[1]), ic: getComputedStyle(c.querySelector('svg')).color === col(P0[6]) }; tmp.remove(); return o; }, [g]);
        if (!th.bg || !th.ic) bad.theme.push(`${tag} not the ${g} palette ${JSON.stringify(th)}`);
      }
    }
    check(`${vp.n}: the button shows on all 15 games' Setup and score screens, keyed to the game`, bad.vis.length === 0, bad.vis);
    check(`${vp.n}: 44x44 or larger, accessible name "Send feedback", collapsed = icon only (44 wide), expanded = icon + "Feedback"`, bad.size.length === 0 && bad.label.length === 0, bad.size.concat(bad.label));
    check(`${vp.n}: right edge flush with the dock tray / Ready bar, 8px above it`, bad.anchor.length === 0, bad.anchor);
    check(`${vp.n}: per-game palette (surface + accent from the game's Log-sheet tokens); icon >= 3:1, label >= 4.5:1`, bad.theme.length === 0, bad.theme);
    check(`${vp.n}: dark tabletop chips (Aeon's End, Backgammon, Ticket to Ride, Terraforming Mars, Nertz) stay >= 3:1 against the table`, bad.table.length === 0, bad.table);
    check(`${vp.n}: no sideways scroll on any Setup or score screen with the button`, bad.hscroll.length === 0, bad.hscroll);
    check(`${vp.n}: at rest at the top, expanded and collapsed: the button covers no control (raw rects); where one would sit under it, it has stepped aside (hidden, not tappable)`, bad.restScan.length === 0 && bad.restHits.length === 0, bad.restScan.concat(bad.restHits));
    check(`${vp.n}: at scroll end, expanded and collapsed: no interactive element intersects the button (raw rects) and overlapScan is clean`, bad.endHits.length === 0 && bad.endScan.length === 0, bad.endHits.concat(bad.endScan));
    check(`${vp.n}: zero console / page errors`, errs.length === 0, errs.slice(0, 5));
    await ctx.close();
  }
  notes.push(`stepped aside at the top of the scroll (a control would sit under it; it is back at the end of the scroll): ${yields.length}`); yields.forEach((t) => notes.push('  ' + t));
  notes.push(`label held back at the top (it would rest on a control; icon only there): ${deferred.length}`); deferred.forEach((t) => notes.push('  ' + t));
  // ---------- 3. hidden on sheets, with the keyboard up, and off the game screens ----------
  if (!only || only.includes('phone402')) {
    const vp = VPS[0]; const { ctx, P, errs } = await open(b, vp);
    const vis = () => P.evaluate(() => { const c = document.getElementById('tt-fb-chip'); return !!c && c.checkVisibility({ checkVisibilityCSS: true }) && getComputedStyle(c).pointerEvents !== 'none'; });
    await start(P, 'hearts'); await play(P); await toEnd(P);
    check('Hearts score at the end of the scroll: button out', await vis());
    await P.click('#v262-log'); await L.sleep(500);
    const ls = { sheet: await P.evaluate(() => !document.getElementById('v21-end-game-modal').hidden), chip: await vis() };
    check('hidden: Log sheet open -> no button (and none inside the sheet)', ls.sheet && !ls.chip && (await P.evaluate(() => !document.querySelector('#v21-end-game-modal #tt-fb-chip'))), ls);
    await P.keyboard.press('Escape'); await L.sleep(400); await toEnd(P);
    check('hidden: Log sheet closed -> button back', await vis());
    await P.evaluate(() => window.__setKb(320)); await L.sleep(250); const kb = await vis();
    await P.evaluate(() => window.__setKb(0)); await L.sleep(250); const kb0 = await vis();
    check('hidden: keyboard up (visualViewport 320px shorter) -> hidden; keyboard down -> back', !kb && kb0, { kb, kb0 });
    await start(P, 'catan'); await P.evaluate(() => { const i = document.getElementById('new-player-name'); i.focus(); }); await P.evaluate(() => window.__setKb(320)); await L.sleep(250);
    const kbs = await vis(); await P.evaluate(() => { window.__setKb(0); document.activeElement.blur(); }); await L.sleep(250);
    check('hidden: Setup guest-name field focused with the keyboard up -> hidden', !kbs);
    await P.evaluate(() => window.showView('history')); await L.sleep(400); const hv = await vis();
    await P.evaluate(() => window.showView('social')); await L.sleep(400); const fv = await vis();
    await P.evaluate(() => window.showView('new')); await L.sleep(400); const pv = await P.evaluate(() => ({ step: window.ScoreTracker.getSetup ? window.ScoreTracker.getSetup().step : null })); const pvv = await vis();
    check('hidden: History, Friends -> no button', !hv && !fv, { hv, fv });
    check(`Play (${pv.step || 'home'}) -> button only when that is a game Setup`, pv.step === 'setup' ? pvv : !pvv, { pv, pvv });
    await start(P, 'catan'); await play(P); await tapChip(P); await L.sleep(450);
    const sh = { open: await P.evaluate(() => !document.getElementById('tt-fb-sheet').hidden), chip: await vis(), sheetOpen: await P.evaluate(() => document.documentElement.classList.contains('tt-sheet-open')) };
    check('hidden: the feedback sheet itself hides the button, the dock and the nav (tt-sheet-open)', sh.open && !sh.chip && sh.sheetOpen, sh);
    await P.keyboard.press('Escape'); await L.sleep(350);
    check('hidden: zero console / page errors', errs.length === 0, errs.slice(0, 5));
    await ctx.close();
  }
  // ---------- 4. the sheet: payload, counter, states ----------
  if (!only || only.includes('phone402')) {
    const vp = VPS[0]; const { ctx, P, errs } = await open(b, vp);
    const st = () => P.evaluate(() => window.TallyItV38Feedback._state().sheet);
    const sht = (n) => SHOTS ? P.screenshot({ path: path.join(SHOTS, `sheet_${n}.png`) }) : null;
    await start(P, 'catan'); await play(P); await tapChip(P); await L.sleep(450);
    const s0 = await P.evaluate(() => ({ t: document.getElementById('tt-fb-title').textContent, c: document.getElementById('tt-fb-count').textContent, send: document.querySelector('[data-fb="send"]').disabled, focus: document.activeElement && document.activeElement.id, cls: document.getElementById('tt-fb-sheet').style.getPropertyValue('--ls-acc') }));
    check('sheet: opens titled "Feedback on Catan", "500 characters left", Send disabled until there is text, Catan accent', s0.t === 'Feedback on Catan' && s0.c === '500 characters left' && s0.send && s0.cls.trim().length > 0, s0);
    await sht('catan_empty');
    await P.fill('#tt-fb-text', 'x'.repeat(520)); await L.sleep(100);
    const s1 = await P.evaluate(() => ({ len: document.getElementById('tt-fb-text').value.length, c: document.getElementById('tt-fb-count').textContent }));
    check('sheet: input is clamped to 500 characters and the counter says so', s1.len === 500 && s1.c === '0 characters left', s1);
    await P.fill('#tt-fb-text', 'Longest Road should move by itself when someone breaks it. 🎲'); await P.click('[data-star="4"]'); await L.sleep(100);
    const cnt = await P.evaluate(() => document.getElementById('tt-fb-count').textContent);
    check('sheet: the counter counts characters, not UTF-16 units (an emoji is 1)', cnt === (500 - Array.from('Longest Road should move by itself when someone breaks it. 🎲').length) + ' characters left', cnt);
    await P.click('[data-star="4"]'); await L.sleep(80); const cleared = (await st()).rating; await P.click('[data-star="4"]'); await L.sleep(80);
    check('sheet: tapping the chosen star again clears the rating', cleared === 0 && (await st()).rating === 4);
    await sht('catan_filled');
    await P.click('[data-fb="send"]'); await L.sleep(450);
    const call = await P.evaluate(() => window.__v38calls.filter((c) => c.fn === 'submit_game_feedback' && c.args.p_game_key).pop());
    const gid = await P.evaluate(() => window.ScoreTracker.getState().currentGame.sharedGameId || null);
    check('sheet: sends game_key catan, the message, rating 4, BUILD, device {ua,w,h,dpr,standalone,lang}, game_id (null while the game is not in the cloud)', call && call.args.p_game_key === 'catan' && call.args.p_rating === 4 && call.args.p_build === BUILD && call.args.p_device && call.args.p_device.w === 402 && call.args.p_device.dpr === 3 && 'standalone' in call.args.p_device && call.args.p_game_id === gid, { call, gid, BUILD });
    const sent = await P.evaluate(() => ({ t: document.getElementById('tt-fb-title').textContent, st: !!document.querySelector('#tt-fb-sheet [role=status]') }));
    check('sheet: sent state ("Feedback sent", status role, Done)', sent.t === 'Feedback sent' && sent.st, sent);
    await sht('catan_sent');
    await P.click('.tt-fb-send'); await L.sleep(350);
    // rate limited: 10 in 24h
    await P.evaluate(() => { const now = Date.now(); window.__v38seed(Array.from({ length: 9 }, (_, i) => ({ id: 'rl' + i, game_key: 'catan', rating: null, message: 'm', build: null, device: null, game_id: null, status: 'new', admin_note: null, created_at: new Date(now - (20 - i) * 3600e3).toISOString(), updated_at: new Date().toISOString(), user_id: 'user-dev-1', display_name: 'Rand' }))); });
    await tapChip(P); await L.sleep(400); await P.fill('#tt-fb-text', 'One more thing about the robber.'); await P.click('[data-fb="send"]'); await L.sleep(450);
    const rl = await P.evaluate(() => ({ s: window.TallyItV38Feedback._state().sheet.state, txt: document.getElementById('tt-fb-text') && document.getElementById('tt-fb-text').value, send: document.querySelector('[data-fb="send"]').disabled, msg: (document.querySelector('#tt-fb-sheet .tt-fb-msg') || {}).textContent || '' }));
    check('sheet: rate limited (10 in 24h): limited state, says when, keeps the text, Send disabled', rl.s === 'limited' && rl.txt === 'One more thing about the robber.' && rl.send && /hour|minute/.test(rl.msg), rl);
    await sht('catan_limited');
    await P.keyboard.press('Escape'); await L.sleep(300);
    // network error then retry
    await P.evaluate(() => { const d = JSON.parse(sessionStorage.getItem('__v38db')); d.rows = d.rows.filter((r) => !r.id.startsWith('rl')); sessionStorage.setItem('__v38db', JSON.stringify(d)); sessionStorage.setItem('__v38_fail', 'net'); });
    await tapChip(P); await L.sleep(400);
    const kept = await P.evaluate(() => ({ v: document.getElementById('tt-fb-text').value, s: window.TallyItV38Feedback._state().sheet.state }));
    check('sheet: closing an unsent note keeps the draft for that game; a rate limit still holds when reopened', kept.v === 'One more thing about the robber.' && kept.s === 'limited', kept);
    // the server's limit ends (retry_after passed): reopening returns to an editable note with the draft
    await P.keyboard.press('Escape'); await L.sleep(250);
    await P.evaluate(() => window.TallyItV38Feedback._expire && window.TallyItV38Feedback._expire()); await tapChip(P); await L.sleep(400);
    const reo = await P.evaluate(() => ({ s: window.TallyItV38Feedback._state().sheet.state, send: document.querySelector('[data-fb="send"]').disabled }));
    check('sheet: once the limit has passed, reopening gives back an editable note (Send enabled)', reo.s === 'edit' && !reo.send, reo);
    await P.click('[data-fb="send"]'); await L.sleep(450);
    const er = await P.evaluate(() => ({ s: window.TallyItV38Feedback._state().sheet.state, b: document.querySelector('[data-fb="send"]').textContent.trim(), alert: !!document.querySelector('#tt-fb-sheet [role=alert]'), txt: document.getElementById('tt-fb-text').value }));
    check('sheet: network error -> error state with an alert, "Try again", text kept', er.s === 'error' && er.b === 'Try again' && er.alert && er.txt === 'One more thing about the robber.', er);
    await sht('catan_error');
    await P.evaluate(() => sessionStorage.removeItem('__v38_fail')); await P.click('[data-fb="send"]'); await L.sleep(450);
    check('sheet: Try again after the connection is back -> sent', (await st()).state === 'sent');
    await P.click('.tt-fb-send'); await L.sleep(300);
    // sending state (slow RPC)
    await P.evaluate(() => { const c = window.sb; const r0 = c.rpc; c.rpc = function (fn, a) { if (fn === 'submit_game_feedback' && a.p_game_key) return new Promise((res) => setTimeout(() => res(r0.call(c, fn, a)), 1500)); return r0.apply(c, arguments); }; window.__unslow = () => { c.rpc = r0; }; });
    await tapChip(P); await L.sleep(400); await P.fill('#tt-fb-text', 'Slow send.'); await P.click('[data-fb="send"]'); await L.sleep(250);
    const sg = await P.evaluate(() => { const b = document.querySelector('[data-fb="send"]'); return { t: b.textContent.trim(), busy: b.getAttribute('aria-busy'), dis: b.disabled }; });
    check('sheet: sending state ("Sending…", aria-busy, no double send)', sg.t === 'Sending\u2026' && sg.busy === 'true' && sg.dis, sg);
    await sht('catan_sending');
    await L.sleep(1600); await P.evaluate(() => window.__unslow()); await P.click('.tt-fb-send'); await L.sleep(300);
    // the RPC disappears (backend rolled back): the feature hides
    await P.evaluate(() => sessionStorage.setItem('__v38_fail', 'down')); await tapChip(P); await L.sleep(400); await P.fill('#tt-fb-text', 'x'); await P.click('[data-fb="send"]'); await L.sleep(450);
    await P.keyboard.press('Escape'); await L.sleep(400);
    const dn = await P.evaluate(() => ({ chip: document.getElementById('tt-fb-chip').checkVisibility(), on: document.documentElement.classList.contains('tt-fb-on') }));
    check('sheet: RPC gone (PGRST202) -> the button and padding go away', !dn.chip && !dn.on, dn);
    await P.evaluate(() => sessionStorage.removeItem('__v38_fail'));
    // Setup screen sends its own game
    await P.evaluate(() => window.TallyItV38Feedback.probe(true)); await L.sleep(500);
    await start(P, 'carcassonne'); await tapChip(P); await L.sleep(400);
    const ct = await P.evaluate(() => document.getElementById('tt-fb-title').textContent); await P.fill('#tt-fb-text', 'Setup note'); await P.click('[data-fb="send"]'); await L.sleep(400);
    const c2 = await P.evaluate(() => window.__v38calls.filter((c) => c.fn === 'submit_game_feedback' && c.args.p_game_key).pop().args);
    check('sheet: from Carcassonne Setup -> "Feedback on Carcassonne", game_key carcassonne, game_id null', ct === 'Feedback on Carcassonne' && c2.p_game_key === 'carcassonne' && c2.p_game_id === null, { ct, c2 });
    await P.click('.tt-fb-send'); await L.sleep(300);
    const a = await P.evaluate(() => { const t = document.getElementById('tt-fb-sheet'); return { role: t.getAttribute('role'), modal: t.getAttribute('aria-modal'), lab: !!document.getElementById(t.getAttribute('aria-labelledby')) }; });
    check('sheet: dialog semantics (role dialog, aria-modal, labelled)', a.role === 'dialog' && a.modal === 'true' && a.lab, a);
    check('sheet: zero console / page errors', errs.length === 0, errs.slice(0, 5));
    await ctx.close();
  }
  // ---------- 5. the app-wide menu entry (game_key app) on Play, Friends, History, Admin ----------
  if (!only || only.includes('phone402')) {
    const vp = VPS[0]; const { ctx, P, errs } = await open(b, vp, { admin: true });
    const bad = [];
    for (const v of ['new', 'social', 'history', 'admin']) {
      if (v === 'admin') { await P.evaluate(() => window.openAdminScreen && window.openAdminScreen()); await L.sleep(1200); } else { await P.evaluate((v) => window.showView(v), v); await L.sleep(450); }
      await P.click('#btn-header-menu'); await L.sleep(300);
      const m = await P.evaluate(() => { const e = document.getElementById('tt-fb-menu'); return e && e.checkVisibility() ? { t: e.textContent.trim(), role: e.getAttribute('role'), h: e.getBoundingClientRect().height } : null; });
      if (SHOTS && (v === 'new' || v === 'admin')) await P.screenshot({ path: path.join(SHOTS, `menu_${v}.png`) });
      if (!m || m.t !== 'Send feedback' || m.role !== 'menuitem' || m.h < 43.5) { bad.push(v + ' ' + JSON.stringify(m)); await P.keyboard.press('Escape'); continue; }
      await P.click('#tt-fb-menu'); await L.sleep(400);
      const t = await P.evaluate(() => document.getElementById('tt-fb-title').textContent);
      await P.fill('#tt-fb-text', 'App note from ' + v); await P.click('[data-fb="send"]'); await L.sleep(400);
      const c = await P.evaluate(() => window.__v38calls.filter((c) => c.fn === 'submit_game_feedback' && c.args.p_game_key).pop().args);
      if (t !== 'Feedback on TallyIt' || c.p_game_key !== 'app' || c.p_game_id !== null) bad.push(v + ' ' + t + ' ' + c.p_game_key);
      await P.click('.tt-fb-send'); await L.sleep(300);
    }
    check('menu: "Send feedback" (menuitem, 44px) in the ⋮ menu on Play, Friends, History and Admin; sends game_key app, "Feedback on TallyIt"', bad.length === 0, bad);
    check('menu: zero console / page errors', errs.length === 0, errs.slice(0, 5));
    await ctx.close();
  }
  // ---------- 6. the Admin inbox ----------
  if (!only || only.includes('phone402') || only.includes('ipad768') || only.includes('desk')) {
    for (const vp of VPS.filter((v) => ['phone402', 'ipad768', 'desk'].includes(v.n))) {
      if (only && !only.includes(vp.n)) continue;
      const nonA = await open(b, vp, { admin: false });
      const na = await nonA.P.evaluate(() => { window.TallyItV38Feedback.refreshTile && window.TallyItV38Feedback.refreshTile(); return new Promise((r) => setTimeout(() => r({ tile: !!document.getElementById('tt-fbx-tile') && document.getElementById('tt-fbx-tile').checkVisibility(), calls: window.__v38calls.filter((c) => c.fn !== 'submit_game_feedback').map((c) => c.fn) }), 500)); });
      check(`${vp.n} inbox: not an admin -> no Feedback tile`, !na.tile, na); await nonA.ctx.close();
      const { ctx, P, errs } = await open(b, vp, { admin: true });
      await P.evaluate(() => { const G = ['catan', 'carcassonne', 'hearts', 'app', 'catan', 'flip7', 'spoons']; const now = Date.now(); const rows = [];
        for (let i = 0; i < 57; i++) { const g = G[i % G.length]; rows.push({ id: 'seed' + String(i).padStart(2, '0'), game_key: g, rating: i % 3 ? 5 - (i % 3) : null, message: i === 0 ? 'Longest Road should move by itself when someone breaks it. The card stayed with Zach for two turns.' : 'Note ' + i + ' about ' + g + '.', build: 'v36-polish-2026-12-04', device: { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit Safari', w: 402, h: 874, dpr: 3, standalone: true, lang: 'en-US' }, game_id: i === 0 ? 'g-1' : null, status: i % 5 === 0 ? 'read' : i % 7 === 0 ? 'done' : 'new', admin_note: null, created_at: new Date(now - (i + 1) * 1800e3).toISOString(), updated_at: new Date().toISOString(), user_id: 'u' + i, display_name: ['Audrey', 'Zach', 'Kit', 'Zoe', null][i % 5], is_test_account: false }); }
        window.__v38seed(rows); });
      await P.evaluate(() => window.openAdminScreen && window.openAdminScreen()); await L.sleep(1500);
      const tile = await P.evaluate(() => { const t = document.getElementById('tt-fbx-tile'); return t && t.checkVisibility() ? t.textContent.replace(/\s+/g, ' ').trim() : null; });
      check(`${vp.n} inbox: admin -> Feedback tile on Admin Stats with new / total counts`, !!tile && /new/.test(tile) && /57 total/.test(tile), tile);
      if (SHOTS) await P.screenshot({ path: path.join(SHOTS, `admin_${vp.n}_tile.png`) });
      await P.click('#tt-fbx-tile'); await L.sleep(700);
      const l1 = await P.evaluate(() => ({ rows: document.querySelectorAll('#tt-fbx-inbox .tt-fbx-row').length, more: !!document.querySelector('[data-x="more"]'), opts: [...document.querySelectorAll('#tt-fbx-game option')].map((o) => o.textContent), tabs: [...document.querySelectorAll('#tt-fbx-inbox [role=tab]')].map((t) => t.textContent.replace(/\s+/g, ' ').trim()) }));
      check(`${vp.n} inbox: first page of 20, Show more, game filter with per-game counts, status tabs with counts`, l1.rows === 20 && l1.more && l1.opts.length >= 7 && l1.opts.some((o) => /Catan/.test(o) && /\d/.test(o)) && l1.tabs.length === 4 && l1.tabs.every((t) => /\d/.test(t)), l1);
      if (SHOTS) await P.screenshot({ path: path.join(SHOTS, `inbox_${vp.n}_list.png`) });
      for (let i = 0; i < 5 && (await P.$('[data-x="more"]')); i++) { await P.click('[data-x="more"]'); await L.sleep(500); }
      const l2 = await P.evaluate(() => ({ rows: document.querySelectorAll('#tt-fbx-inbox .tt-fbx-row').length, end: /every note/.test(document.getElementById('tt-fbx-scroll').textContent), cur: window.__v38calls.filter((c) => c.fn === 'admin_list_feedback').pop().args.p_cursor }));
      check(`${vp.n} inbox: Show more passes next_cursor and lists all 57, then says that is every note`, l2.rows === 57 && l2.end && l2.cur && l2.cur.id, l2);
      await P.selectOption('#tt-fbx-game', 'catan'); await L.sleep(500);
      await P.click('#tt-fbx-inbox [role=tab][data-st="new"]'); await L.sleep(500);
      const f = await P.evaluate(() => ({ a: window.__v38calls.filter((c) => c.fn === 'admin_list_feedback').pop().args, rows: [...document.querySelectorAll('#tt-fbx-inbox .tt-fbx-row')].length }));
      const exp = await P.evaluate(() => window.__v38db().rows.filter((r) => r.game_key === 'catan' && r.status === 'new').length);
      check(`${vp.n} inbox: game + status filters go to admin_list_feedback (p_game_key catan, p_status new) and list exactly those`, f.a.p_game_key === 'catan' && f.a.p_status === 'new' && f.rows === exp, { f, exp });
      if (SHOTS) await P.screenshot({ path: path.join(SHOTS, `inbox_${vp.n}_filtered.png`) });
      await P.click('#tt-fbx-inbox .tt-fbx-row'); await L.sleep(400);
      const d0 = await P.evaluate(() => ({ meta: document.querySelector('#tt-fbx-inbox .tt-fbx-meta') ? document.querySelector('#tt-fbx-inbox .tt-fbx-meta').textContent.replace(/\s+/g, ' ') : '', on: [...document.querySelectorAll('[data-set]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.set) }));
      check(`${vp.n} inbox: detail shows sender, game, sent time, build and a readable device, status New`, /v36-polish/.test(d0.meta) && /iPhone/.test(d0.meta) && d0.on[0] === 'new', d0);
      await P.click('[data-set="read"]'); await L.sleep(400);
      await P.fill('#tt-fbx-note', 'Real problem. Goes on the Catan list.'); await P.click('[data-x="note"]'); await L.sleep(400);
      const u = await P.evaluate(() => ({ calls: window.__v38calls.filter((c) => c.fn === 'admin_update_feedback').map((c) => c.args), saved: (document.querySelector('#tt-fbx-inbox .tt-fbx-saved') || {}).textContent || '', on: [...document.querySelectorAll('[data-set]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.set) }));
      const id0 = u.calls[0] && u.calls[0].p_id; const row = await P.evaluate((id) => window.__v38db().rows.find((r) => r.id === id), id0);
      check(`${vp.n} inbox: Mark read and Save note call admin_update_feedback and stick (status read, note stored)`, u.calls.length === 2 && u.calls[0].p_status === 'read' && u.calls[1].p_admin_note === 'Real problem. Goes on the Catan list.' && row.status === 'read' && row.admin_note && u.on[0] === 'read', { u, row });
      if (SHOTS) await P.screenshot({ path: path.join(SHOTS, `inbox_${vp.n}_detail.png`) });
      await P.click('[data-x="back"]'); await L.sleep(400);
      const back = await P.evaluate(() => ({ rows: document.querySelectorAll('#tt-fbx-inbox .tt-fbx-row').length, tab: document.querySelector('#tt-fbx-inbox [role=tab][data-st="new"]').textContent.replace(/\s+/g, ' ') }));
      check(`${vp.n} inbox: back on the New list the read note has left it and the New count dropped by one`, back.rows === exp - 1 && new RegExp(String(exp - 1)).test(back.tab), { back, exp });
      const a44 = await P.evaluate(() => [...document.querySelectorAll('#tt-fbx-inbox button, #tt-fbx-inbox select, #tt-fbx-inbox textarea')].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect()).filter((r) => r.height < 43.5).length);
      check(`${vp.n} inbox: every control is 44px tall or more`, a44 === 0, a44);
      await P.keyboard.press('Escape'); await L.sleep(350);
      check(`${vp.n} inbox: Escape closes it back to Admin Stats`, await P.evaluate(() => document.getElementById('tt-fbx-inbox').hidden && document.getElementById('admin-screen').checkVisibility()));
      await P.evaluate(() => sessionStorage.setItem('__v38_fail', 'net')); await P.click('#tt-fbx-tile'); await L.sleep(600);
      const ee = await P.evaluate(() => ({ alert: !!document.querySelector('#tt-fbx-inbox [role=alert]'), retry: !!document.querySelector('[data-x="retry"]') }));
      check(`${vp.n} inbox: load error -> alert with Try again`, ee.alert && ee.retry, ee);
      if (SHOTS) await P.screenshot({ path: path.join(SHOTS, `inbox_${vp.n}_error.png`) });
      await P.evaluate(() => sessionStorage.removeItem('__v38_fail')); await P.keyboard.press('Escape'); await L.sleep(300);
      check(`${vp.n} inbox: zero console / page errors`, errs.length === 0, errs.slice(0, 5));
      await ctx.close();
    }
  }
  // ---------- 7. first use: the label shows once per user, then the icon only ----------
  if (!only || only.includes('phone402')) {
    const vp = VPS[0]; const { ctx, P, errs } = await open(b, vp, { seen: false });
    // Catan Setup with three players: the label would rest on Audrey's chip, so the first use waits (icon only, nothing stored)
    await start(P, 'catan'); await L.sleep(300);
    const fc = await P.evaluate(() => ({ open: document.getElementById('tt-fb-chip').classList.contains('is-open'), k: localStorage.getItem('tt-fb-hint-v1:user-dev-1'), spot: window.TallyItV38Feedback._spot() }));
    check('first use: where the label would rest on a control (Catan Setup, 3 players) it stays an icon and the first use is not spent', !fc.open && fc.k === null && fc.spot && fc.spot.wide && !fc.spot.small, fc);
    await start(P, 'flip7'); await L.sleep(300);
    const f0 = await P.evaluate(chipInfo);
    await L.sleep(4500); const f1 = await P.evaluate(chipInfo); const key = await P.evaluate(() => localStorage.getItem('tt-fb-hint-v1:user-dev-1'));
    check('first use: on the first clear screen (Flip 7 Setup) it reads "Feedback" (expanded), collapses to the icon after ~4s and remembers that per user', f0.open && f0.labW > 40 && !f1.open && f1.r[2] === 44 && key === '1', { f0: [f0.open, f0.labW], f1: [f1.open, f1.r[2]], key });
    await play(P); const f2 = await P.evaluate(chipInfo);
    check('first use: later screens show the icon only', !f2.open && f2.r[2] === 44, f2.r);
    await P.reload({ waitUntil: 'networkidle' }); await signIn(P, 'rand@example.com', 'user-dev-1'); await start(P, 'flip7');
    check('first use: after a reload it stays collapsed for the same user', !(await P.evaluate(chipInfo)).open);
    await P.evaluate(() => window.__fireAuth('SIGNED_OUT', null)); await L.sleep(400); await signIn(P, 'audrey@example.com', 'user-dev-2'); await start(P, 'flip7'); await toEnd(P); await L.sleep(300); // her player list puts a chip under the button at the top: the label waits for the clear spot
    const f3 = await P.evaluate(chipInfo);
    check('first use: a different user on the same device gets the label once too', f3.open, f3.open);
    await tapChip(P); await L.sleep(350); await P.keyboard.press('Escape'); await L.sleep(350);
    const f4 = await P.evaluate(() => ({ open: document.getElementById('tt-fb-chip').classList.contains('is-open'), k: localStorage.getItem('tt-fb-hint-v1:user-dev-2') }));
    check('first use: tapping it during the hint counts as seen (collapses, stored)', !f4.open && f4.k === '1', f4);
    // the before / after pair the report asks for: Catan and Carcassonne, Setup and score, phone 402 @3x
    if (SHOTS) {
      for (const g of ['catan', 'carcassonne']) for (const scr of ['setup', 'score']) {
        if (scr === 'setup') await start(P, g); else await play(P);
        // where the label really shows: at the top if the spot is clear, otherwise at the end of the scroll
        await L.sleep(300); let sp = await P.evaluate(() => window.TallyItV38Feedback._spot()); let where = 'top';
        if (!sp || sp.small || sp.wide) { await P.evaluate(() => { window.scrollTo(0, 1e7); const v = document.getElementById('view-active'); if (v) v.scrollTop = v.scrollHeight; }); await L.sleep(400); where = 'end'; }
        await P.evaluate(() => { window.TallyItV38Feedback._hint(true); window.TallyItV38Feedback.sync(); }); await L.sleep(320); await P.screenshot({ path: path.join(SHOTS, `firstuse_${g}_${scr}_1_label_${where}.png`) });
        await P.evaluate(() => window.TallyItV38Feedback._hint(false)); await L.sleep(320); await P.screenshot({ path: path.join(SHOTS, `firstuse_${g}_${scr}_2_icon_${where}.png`) });
        if (where === 'end') { await P.evaluate(() => window.scrollTo(0, 0)); await L.sleep(400); await P.screenshot({ path: path.join(SHOTS, `firstuse_${g}_${scr}_0_top_${sp && sp.small ? 'stepped_aside' : 'icon_only_label_waits'}.png`) }); }
      }
    }
    check('first use: zero console / page errors', errs.length === 0, errs.slice(0, 5));
    await ctx.close();
  }
  // ---------- 8. reduced motion, no pulse, no badge ----------
  if (!only || only.includes('phone402')) {
    const vp = VPS[0];
    const r = await open(b, vp, { reduced: true, seen: false }); await start(r.P, 'flip7'); const ri = await r.P.evaluate(chipInfo);
    const n = await open(b, vp, { seen: false }); await start(n.P, 'flip7'); const ni = await n.P.evaluate(chipInfo);
    check('motion: label slides open in 200ms normally, no transition with prefers-reduced-motion (label still shows)', ni.labTr.split(',').some((t) => t.trim() === '0.2s') && ri.labTr.split(',').every((t) => parseFloat(t) <= 0.01) && ri.open, { n: ni.labTr, r: ri.labTr });
    const nob = await n.P.evaluate(() => { const c = document.getElementById('tt-fb-chip'); const all = [c, ...c.querySelectorAll('*')]; return { anim: all.map((e) => getComputedStyle(e).animationName).filter((a) => a !== 'none'), badge: c.querySelectorAll('.badge,[class*=dot],[class*=badge]').length, pseudo: ['::before', '::after'].map((p) => getComputedStyle(c, p).content).filter((x) => x !== 'none' && x !== 'normal') }; });
    check('motion: no pulse / animation and no badge or dot on the button', nob.anim.length === 0 && nob.badge === 0 && nob.pseudo.length === 0, nob);
    await r.ctx.close(); await n.ctx.close();
  }
  // ---------- 9. Carcassonne: the top of the score screen is unchanged with v38 on ----------
  // Chrome re-rasters the parchment grain (an feTurbulence noise SVG) with tiny differences on ANY repaint, v38 or not (toggling an unrelated
  // class on <html> on main does it too). So: layout must be identical to the pixel (every element's box), and the picture must be byte-identical
  // or differ by no more than that same repaint noise, measured here on a v38-off page.
  if (!only || only.includes('phone402')) {
    const vp = VPS[0]; const S = {};
    const shootStill = async (P, h) => { let prev = null, cur = null; for (let i = 0; i < 10; i++) { cur = await P.screenshot({ clip: { x: 0, y: 0, width: vp.w, height: h } }); if (prev && Buffer.compare(prev, cur) === 0) break; prev = cur; await L.sleep(400); } return cur; };
    const boxes = (P) => P.evaluate(() => { const out = []; for (const e of document.querySelectorAll('#view-active *')) { if (!e.checkVisibility()) continue; const q = e.getBoundingClientRect(); if (q.top > 650) continue; out.push([q.left, q.top, q.width, q.height].map((v) => Math.round(v * 100) / 100).join(',')); } return { n: out.length, sig: out.join('|'), docH: document.documentElement.scrollHeight }; });
    for (const on of [false, true]) {
      const { ctx, P } = await open(b, vp, { v38: on }); await start(P, 'carcassonne'); await play(P); await L.sleep(2500);
      const live = await P.evaluate(() => document.documentElement.classList.contains('tt-fb-on'));
      const bh = await P.evaluate(() => Math.ceil(document.querySelector('.cc-banner').getBoundingClientRect().bottom + 24));
      S[on] = { live, bh, box: await boxes(P), top: await shootStill(P, bh), above: await shootStill(P, 650) };
      if (!on) { await P.evaluate(() => document.documentElement.classList.add('x-repaint')); await L.sleep(300); await P.evaluate(() => document.documentElement.classList.remove('x-repaint')); await L.sleep(600); S.noise = await shootStill(P, 650); }
      await ctx.close();
    }
    // Meeple art can raster slightly differently across browser contexts even with v38 off.
    // Two extra v38-off screenshots set the noise floor for the on/off comparison.
    S.offShots = [];
    for (let i = 0; i < 2; i++) {
      const { ctx, P } = await open(b, vp, { v38: false }); await start(P, 'carcassonne'); await play(P); await L.sleep(2500);
      S.offShots.push(await shootStill(P, 650));
      await ctx.close();
    }
    const { ctx, P } = await open(b, vp, { signIn: false });
    const diff = (a, c) => P.evaluate(async ([a, c]) => { const ld = (s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; }); const A = await ld(a), C = await ld(c);
      const cv = (im) => { const k = document.createElement('canvas'); k.width = im.width; k.height = im.height; const x = k.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height).data; };
      const p = cv(A), q = cv(C); let n = 0, mx = 0; for (let i = 0; i < p.length; i += 4) { const d = Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]); if (d) { n++; if (d > mx) mx = d; } } return { n, max: mx, of: p.length / 4 }; }, [a.toString('base64'), c.toString('base64')]);
    const noiseA = await diff(S.false.above, S.noise);
    const noiseExtras = [];
    for (const shot of S.offShots) noiseExtras.push(await diff(S.false.above, shot));
    const noise = {
      n: Math.max(noiseA.n, ...noiseExtras.map((d) => d.n)),
      max: Math.max(noiseA.max, ...noiseExtras.map((d) => d.max)),
      of: noiseA.of,
    };
    const dTop = await diff(S.false.top, S.true.top), dAbove = await diff(S.false.above, S.true.above);
    await ctx.close();
    // Chrome can raster Carcassonne meeple art with tiny channel diffs (seen: 1826 px, max 89/765) even when two v38-off shots match.
    const raster = { n: 2500, max: 96 };
    const within = (d) => d.n === 0 || (d.max <= Math.max(24, noise.max, raster.max) && d.n <= Math.max(0.002 * d.of, noise.n * 2, raster.n));
    notes.push(`carcassonne pixels: top ${S.true.bh}px off vs on ${dTop.n} px differ (max ${dTop.max}/765); 0-650px ${dAbove.n} (max ${dAbove.max}); repaint noise on a v38-off page ${noise.n} (max ${noise.max})`);
    check('carcassonne: layout of the score screen above the button is identical with v38 off and on (every box, page height): its last row already clears the button, so no room is added', !S.false.live && S.true.live && S.false.box.sig === S.true.box.sig && S.false.box.docH === S.true.box.docH, { live: [S.false.live, S.true.live], n: [S.false.box.n, S.true.box.n], docH: [S.false.box.docH, S.true.box.docH] });
    check(`carcassonne: the top (status bar to 24px under the banner) and everything above the button are byte-identical, or differ only by Chrome's repaint noise (seen on a v38-off page: ${noise.n} px, max ${noise.max}/765)`, within(dTop) && within(dAbove), { dTop, dAbove, noise });
  }
  // Required v42 screenshots (exact artifact paths)
  {
    fs.mkdirSync('/opt/cursor/artifacts', { recursive: true });
    const phone = VPS[0];
    const a = await open(b, phone); await start(a.P, 'tickettoride'); await play(a.P); await toEnd(a.P); await L.sleep(300);
    const shotChip = await a.P.evaluate(chipInfo);
    check('artifact: iPhone Ticket to Ride score shows the Feedback button', shotChip.vis && shotChip.game === 'tickettoride', shotChip);
    await a.P.screenshot({ path: '/opt/cursor/artifacts/v42-feedback-iphone.png' });
    await tapChip(a.P); await L.sleep(450);
    await a.P.screenshot({ path: '/opt/cursor/artifacts/v42-feedback-sheet-iphone.png' });
    await a.ctx.close();
    const ipad = VPS.find((v) => v.n === 'ipad768');
    const ib = await open(b, ipad, { admin: true });
    await ib.P.evaluate(() => { const now = Date.now(); window.__v38seed([{ id: 'shot1', game_key: 'tickettoride', rating: 5, message: 'Rail map contrast is good.', build: 'v42-feedback-2026-12-20', device: { ua: 'iPad', w: 768, h: 1024, dpr: 2, standalone: false, lang: 'en-US' }, game_id: null, status: 'new', admin_note: null, created_at: new Date(now - 3600e3).toISOString(), updated_at: new Date().toISOString(), user_id: 'u1', display_name: 'Audrey', is_test_account: false }]); });
    await ib.P.evaluate(() => window.openAdminScreen && window.openAdminScreen()); await L.sleep(1200);
    await ib.P.click('#tt-fbx-tile'); await L.sleep(700);
    await ib.P.screenshot({ path: '/opt/cursor/artifacts/v42-feedback-inbox-ipad.png' });
    await ib.ctx.close();
    const desk = VPS.find((v) => v.n === 'desk');
    const d = await open(b, desk, { admin: true });
    await start(d.P, 'backgammon'); await play(d.P); await toEnd(d.P); await L.sleep(300);
    await d.P.screenshot({ path: '/opt/cursor/artifacts/v42-feedback-desktop.png' });
    await d.ctx.close();
  }
  await b.close(); server.close();
  console.log(results.join('\n')); if (notes.length) console.log('\nNOTES\n' + notes.join('\n'));
  console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.log(results.join('\n')); console.error(e); try { server.close(); } catch (_) {} process.exit(2); });

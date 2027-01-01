/* TallyIt v38 per-game feedback, UI (window.TallyItV38Feedback). Rand 2026-12-05.
   - Entry: a 44px speech-bubble icon button that floats 8px above the bottom controls, right-aligned to them, on every game's Setup
     (above the Ready bar) and score screen (above the dock). Rand 2:23 PM ET: "a combo of T2's icon in T3's location". The label
     "Feedback" shows once (first use, per signed-in user, localStorage), then the button collapses to the icon. Accessible name
     "Send feedback". No badge, no pulse. Hidden while any sheet is open (html.tt-sheet-open) or the keyboard is up (visualViewport).
     While it is on screen the page bottom grows by 52px (html.tt-fb-on, v38_feedback.css) so the last control scrolls clear of it.
   - App-wide entry: "Send feedback" in the header menu, game_key 'app'.
   - Sheet (option A): optional 1-5 stars, message (500 characters max, counted like the server's char_length), Send / Cancel.
     States: sending, sent, rate-limited (10 per 24 h, retry_after_seconds), error (text kept, Try again).
   - Admin (option A): Feedback tile on Admin Stats -> inbox: Game select (counts per game), status tabs (counts), rows, detail with
     Mark read / Mark done / New and a private admin note (admin_list_feedback, admin_update_feedback).
   Gating: nothing shows unless the user is signed in and submit_game_feedback exists (probe: an empty game key, which the server
   refuses during validation, before the rate limit). A missing function (PGRST202 / 42883) hides everything; probe again after 30 s.
   ADDING A GAME = one line in GAMES below (key = game.type). Without a line a game still gets the chip in the neutral app colours.
   UI only: no engine.js edit, no scoring math. Reads ScoreTracker.getState() / getSetup() and TallyItV26HistoryEngine.user(). */
(function (global) {
  'use strict';

  // ---------------- registry: one line per game (key = game.type) ----------------
  // [name, surface, ink, muted, line, field, accent, accent ink, heading font] = the game's Log-sheet palette (v30_notes.css --ls-*).
  const SYS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, system-ui, sans-serif";
  const SERIF = "Georgia, 'Times New Roman', serif";
  const CINZEL = "'Cinzel', Georgia, serif";
  const PALATINO = "'Palatino Linotype', Palatino, Georgia, serif";
  const GAMES = {
    catan: ['Catan', '#f4e6c4', '#3b2814', '#6a4d2a', 'rgba(59,40,20,.22)', '#fffaf0', '#8a3418', '#fff4dc', SERIF],
    '7wonders': ['7 Wonders', '#f8f0df', '#382515', '#7a5e42', 'rgba(56,37,21,.18)', '#fffaf0', '#9e4822', '#fff7ea', SERIF],
    flip7: ['Flip 7', '#f5f1e4', '#223266', '#5a6690', 'rgba(34,50,102,.18)', '#ffffff', '#c41e8d', '#ffffff', SYS],
    carcassonne: ['Carcassonne', '#faf3e0', '#23160a', '#6c5537', 'rgba(35,22,10,.18)', '#fffaf0', '#4f371c', '#faf3e0', SYS],
    nertz: ['Nertz', '#0c1d36', '#faf3e1', '#b9ad8f', 'rgba(230,198,119,.22)', '#081529', '#e6c677', '#0f1b2d', SERIF],
    rummikub: ['Rummikub', '#faf6ec', '#0f1f3d', '#55637c', 'rgba(15,31,61,.16)', '#ffffff', '#13469e', '#ffffff', SYS],
    hearts: ['Hearts', '#fcf9f3', '#1f1c18', '#5c554c', 'rgba(79,74,68,.2)', '#ffffff', '#9a1b22', '#ffffff', SERIF],
    ohhell: ['Oh Hell', '#fcf9f3', '#1f1c18', '#555a53', 'rgba(62,77,68,.2)', '#ffffff', '#115539', '#ffffff', SERIF],
    qwirkle: ['Qwirkle', '#ffffff', '#0e1a3a', '#5b6480', 'rgba(14,26,58,.14)', '#ffffff', '#7b4fd6', '#ffffff', SYS],
    spoons: ['Spoons', '#1a100c', '#f4efe6', '#cbbba6', 'rgba(196,120,58,.4)', '#120b08', '#c4783a', '#1a100c', SYS],
    aeonsend: ["Aeon's End", '#241e18', '#f3e9da', '#c9b9a2', '#c9b9a2', '#1b1713', '#ffc45c', '#1d1206', CINZEL],
    backgammon: ['Backgammon', '#3b2216', '#f6ead4', '#d8c4a4', '#c4a15a', '#2a1810', '#c4a15a', '#2a1810', PALATINO],
    tickettoride: ['Ticket to Ride', '#2a1810', '#f6ead4', '#d8c4a4', '#d4b06a', '#1a100c', '#d4b06a', '#1a100c', PALATINO],
    terraformingmars: ['Terraforming Mars', '#24160f', '#f7f1e6', '#d8c4a8', '#e0b15a', '#140c09', '#c45a28', '#fff6ea', SYS],
    euchre: ['Euchre', '#143322', '#f7f1e4', '#c9d4c8', 'rgba(247,241,228,.22)', '#0e2418', '#f7f1e4', '#143322', SERIF],
    wingspan: ['Wingspan', '#FFFDF8', '#1E3338', '#4E646A', 'rgba(59,109,120,.22)', '#FAF8F3', '#3B6D78', '#F7FBFC', SERIF],
    harmonies: ['Harmonies', '#FFFDF8', '#1A3340', '#4E646A', 'rgba(28,92,104,.22)', '#FBF6EA', '#1C5C68', '#F7FBFC', SERIF],
    cascadia: ['Cascadia', '#FFFAF0', '#22333B', '#4D5D64', 'rgba(23,92,110,.22)', '#F8F3E6', '#2F6B45', '#F7FBFC', SERIF],
    azul: ['Azul', '#FFF8EA', '#4A2312', '#6A3B24', 'rgba(74,35,18,.22)', '#FAF2E1', '#C84B18', '#FFF8EA', SERIF],
    yahtzee: ['Yahtzee', '#FFFDF8', '#2A1A12', '#6A4330', 'rgba(42,26,18,.18)', '#FFF6E8', '#E31C23', '#FFFFFF', SYS],
    liarsdice: ["Liar's Dice", '#F7EFE1', '#172A40', '#5C4C3A', 'rgba(23,42,64,.22)', '#EFE4D0', '#B83227', '#FFF8F4', SERIF],
    betweentwocastles: ['Between Two Castles', '#FBF6EA', '#2C2418', '#6A5840', 'rgba(44,36,24,.18)', '#F3EAD6', '#1D4F9C', '#FFFFFF', SERIF],
    betweentwocities: ['Between Two Cities', '#FBF6EA', '#2C2418', '#6A5840', 'rgba(44,36,24,.18)', '#F6EFE0', '#2F5A38', '#F7F1E4', SERIF],
    wyrmspan: ['Wyrmspan', '#FBF6EC', '#2A2118', '#6A5840', 'rgba(42,33,24,.18)', '#F3E6CC', '#8A5A12', '#FFF8EA', SERIF],
    viticulture: ['Viticulture', '#FBF6EA', '#3A2414', '#6A4A30', 'rgba(90,48,28,.22)', '#F3E6CC', '#7A1F2B', '#FFF8EA', SERIF],
    libertalia: ['Libertalia', '#F6E7C4', '#3A2A16', '#6B5330', 'rgba(58,42,22,.2)', '#EFE0B8', '#8A6414', '#FFFAF0', SERIF],
    skyjo: ['Skyjo', '#FFFDF8', '#12324A', '#1B4A6B', 'rgba(27,74,107,.22)', '#E7F4FC', '#1E6FA8', '#F4FBFF', SYS],
    other: ['Custom game', '#14161b', '#f4f1ea', '#a3a9b3', 'rgba(255,255,255,.16)', '#0c0d10', '#d4a853', '#1a1405', SYS]
  };
  const APP = ['TallyIt', '#14161b', '#f4f1ea', '#a3a9b3', 'rgba(255,255,255,.16)', '#0c0d10', '#d4a853', '#1a1405', SYS];

  // ---------------- pure helpers (Node tests: v3/tests/v38_feedback_tests.js) ----------------
  const MSG_MAX = 500, NOTE_MAX = 1000, HINT_MS = 4000, REPROBE_MS = 30000, KEY_RE = /^[a-z0-9_]{1,40}$/;
  const cpLen = (s) => Array.from(String(s == null ? '' : s)).length;
  const clampMsg = (s, max) => { const a = Array.from(String(s == null ? '' : s)); return a.length > (max || MSG_MAX) ? a.slice(0, max || MSG_MAX).join('') : String(s == null ? '' : s); };
  const leftText = (s) => { const n = MSG_MAX - cpLen(s); return n === 1 ? '1 character left' : n + ' characters left'; };
  function palette(key) { return key === 'app' ? APP : (GAMES[key] || APP); }
  function gameName(key) { if (key === 'app') return 'TallyIt'; const g = GAMES[key]; return g ? g[0] : String(key || 'this game'); }
  function lsVars(key) {
    const p = palette(key);
    return { '--ls-surf': p[1], '--ls-mat': 'none', '--ls-ink': p[2], '--ls-muted': p[3], '--ls-line': p[4], '--ls-field': p[5], '--ls-acc': p[6], '--ls-acc-ink': p[7], '--ls-head-font': p[8], '--ls-body-font': SYS };
  }
  function chipVars(key) { const p = palette(key); return { '--fb-surf': p[1], '--fb-ink': p[2], '--fb-line': p[4], '--fb-acc': p[6] }; }
  function device(w) {
    w = w || global; const n = w.navigator || {};
    let standalone = false; try { standalone = !!(w.matchMedia && w.matchMedia('(display-mode: standalone)').matches) || n.standalone === true; } catch (_) {}
    return { ua: String(n.userAgent || '').slice(0, 200), w: Math.round(w.innerWidth || 0), h: Math.round(w.innerHeight || 0), dpr: Math.round((w.devicePixelRatio || 1) * 100) / 100, standalone, lang: String(n.language || '').slice(0, 20) };
  }
  // the RPC arguments for submit_game_feedback (contract names); trimming and length rules mirror the server
  function payload(o) {
    const key = String(o.gameKey || '').trim().toLowerCase();
    const msg = String(o.message == null ? '' : o.message).trim();
    const r = Number(o.rating);
    return { p_game_key: key, p_message: msg, p_rating: r >= 1 && r <= 5 && Math.floor(r) === r ? r : null, p_build: o.build ? String(o.build).slice(0, 80) : null, p_device: o.device || null, p_game_id: o.gameId ? String(o.gameId) : null };
  }
  function validate(o) {
    const p = payload(o);
    if (!KEY_RE.test(p.p_game_key)) return 'invalid_game_key';
    if (!cpLen(p.p_message)) return 'message_required';
    if (cpLen(p.p_message) > MSG_MAX) return 'message_too_long';
    return null;
  }
  function waitText(sec) {
    sec = Math.max(0, Math.ceil(Number(sec) || 0)); if (!sec) return 'later today';
    const h = Math.floor(sec / 3600), m = Math.ceil((sec % 3600) / 60);
    if (h && m === 60) return (h + 1) + ' h'; if (h) return h + ' h' + (m ? ' ' + m + ' min' : ''); return Math.max(1, m) + ' min';
  }
  function hintKey(uid) { return 'tt-fb-hint-v1:' + (uid || 'anon'); }
  // where the chip goes: right edge on the anchor's right edge, bottom 8px above the anchor's top (layout viewport px)
  function place(anchor, vw, vh) { return { right: Math.max(0, Math.round(vw - anchor.right)), bottom: Math.round(vh - anchor.top + 8) }; }
  function classify(res) { // probe answer -> true (live) / false (not migrated) / null (unknown)
    if (!res || typeof res !== 'object') return null;
    const e = res.error;
    if (e) { const c = String(e.code || '').toUpperCase(), m = String(e.message || '').toLowerCase(); if (c === 'PGRST202' || c === '42883' || m.includes('could not find the function')) return false; return null; }
    return res.data && typeof res.data === 'object' && Object.prototype.hasOwnProperty.call(res.data, 'ok') ? true : null;
  }
  function relTime(iso, now) {
    const t = new Date(iso).getTime(); if (!isFinite(t)) return '';
    const s = Math.max(0, Math.round(((now == null ? Date.now() : now) - t) / 1000));
    if (s < 60) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago';
    const d = Math.round(s / 86400); return d === 1 ? 'yesterday' : d + ' days ago';
  }
  function deviceText(d) {
    if (!d || typeof d !== 'object') return 'Not sent';
    const ua = String(d.ua || ''); const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Other';
    const br = /CriOS|Chrome\//.test(ua) && !/Edg/.test(ua) ? 'Chrome' : /Edg/.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'Browser';
    const parts = [os, d.standalone ? 'Home Screen app' : br];
    if (d.w && d.h) parts.push(d.w + ' \u00d7 ' + d.h + (d.dpr ? ' @' + d.dpr + 'x' : ''));
    if (d.lang) parts.push(d.lang);
    return parts.join(', ');
  }
  // Bottom room the page needs so its lowest row can scroll clear of the button: the document must reach
  // lowest-content-bottom + gap + (viewport - button top). Returns the new extra padding (px, never below 0).
  // grow-only while the screen stays the same (no feedback loop); a new screen or size starts again from 0.
  function needPad(o) { const want = Math.ceil(o.lb + o.gap + (o.vh - o.chipTop)); const deficit = want - Math.max(o.vh, o.docH); return Math.max(0, deficit > 0 ? o.cur + deficit : o.cur); }
  const PURE = { needPad, GAMES, APP, MSG_MAX, NOTE_MAX, HINT_MS, cpLen, clampMsg, leftText, palette, gameName, lsVars, chipVars, device, payload, validate, waitText, hintKey, place, classify, relTime, deviceText };
  if (typeof module !== 'undefined' && module.exports) module.exports = PURE;
  const doc = global.document;
  if (!doc || !doc.createElement) return;

  // ---------------- small utils ----------------
  const $ = (s, r) => (r || doc).querySelector(s);
  const byId = (id) => doc.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const root = doc.documentElement;
  const client = () => global.sb || null;
  const ENG = () => global.TallyItV26HistoryEngine || null;
  const user = () => { const E = ENG(); try { return (E && E.user && E.user()) || null; } catch (_) { return null; } };
  const ST = () => global.ScoreTracker || null;
  const build = () => { const m = $('meta[name="score-tracker-build"]'); return m ? m.getAttribute('content') : null; };
  const vis = (el) => !!el && el.isConnected && !el.hidden && (!el.checkVisibility || el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
  const P = (d) => `<path d="${d}"/>`;
  const I = {
    msg: P('M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'),
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    check: '<circle cx="12" cy="12" r="9"/><polyline points="8.5 12.5 11 15 15.5 9.5"/>',
    alert: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12.5"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
    clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    chev: '<polyline points="9 6 15 12 9 18"/>', back: '<polyline points="15 18 9 12 15 6"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
    inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>'
  };
  const svg = (k, cls) => `<svg class="${cls || 'tt-fb-ic'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;
  const setVars = (el, vars) => { Object.keys(vars).forEach((k) => { if (el.style.getPropertyValue(k) !== vars[k]) el.style.setProperty(k, vars[k]); }); };

  // ---------------- adapter: SocialAPI (v3/social_auth.js) when present, the same calls inline otherwise ----------------
  function fbErr(error) {
    const code = String(error.code || '').toUpperCase(), msg = String(error.message || '').toLowerCase();
    if (code === 'PGRST202' || code === '42883' || msg.includes('could not find the function')) return { ok: false, unavailable: true };
    return { ok: false, error: error.message || 'error', retry: true };
  }
  async function call(fn, args) {
    const c = client(); if (!c || typeof c.rpc !== 'function') return { ok: false, error: 'offline', retry: true };
    try { const { data, error } = await c.rpc(fn, args); if (error) return fbErr(error); return data && typeof data === 'object' ? data : { ok: false, error: 'error', retry: true }; }
    catch (e) { return { ok: false, error: (e && e.message) || 'offline', retry: true }; }
  }
  const API = {
    submit: (o) => { const p = payload(o), S = global.SocialAPI; if (S && S.submitGameFeedback) return S.submitGameFeedback({ gameKey: p.p_game_key, message: p.p_message, rating: p.p_rating, build: p.p_build, device: p.p_device, gameId: p.p_game_id }); return call('submit_game_feedback', p); },
    list: (o) => { const S = global.SocialAPI; if (S && S.adminListFeedback) return S.adminListFeedback(o); return call('admin_list_feedback', { p_game_key: o.gameKey || null, p_status: o.status || null, p_limit: o.limit || 50, p_cursor: o.cursor || null }); },
    update: (id, o) => { const S = global.SocialAPI; if (S && S.adminUpdateFeedback) return S.adminUpdateFeedback(id, o); return call('admin_update_feedback', { p_id: id, p_status: o.status == null ? null : o.status, p_admin_note: o.note == null ? null : o.note }); }
  };

  // ---------------- gating: signed in + submit_game_feedback exists ----------------
  let AV = null, AVuid = null, probing = null, lastProbe = 0;
  function on() { const u = user(); return AV === true && !!u && AVuid === u.id && !!client(); }
  function setAv(v, uid) { AV = v; AVuid = uid; root.classList.toggle('tt-fb-live', on()); schedule(); }
  function probe(force) {
    const u = user(), c = client();
    if (!u || !c || typeof c.rpc !== 'function') { if (AV !== null || AVuid !== null) setAv(null, null); return Promise.resolve(false); }
    if (!force && AVuid === u.id && AV === true) return Promise.resolve(true);
    if (!force && AVuid === u.id && AV === false && Date.now() - lastProbe < REPROBE_MS) return Promise.resolve(false);
    if (probing) return probing;
    lastProbe = Date.now();
    probing = (async () => {
      let r = null; try { r = await c.rpc('submit_game_feedback', { p_game_key: '', p_message: '' }); } catch (_) { r = null; }
      const v = classify(r); probing = null;
      setAv(v === true, u.id); return v === true;
    })();
    return probing;
  }
  function markUnavailable() { const u = user(); setAv(false, u ? u.id : null); lastProbe = Date.now(); }

  // ---------------- where are we: Setup step or a score screen, and which game ----------------
  function context() {
    const S = ST(); if (!S) return null;
    let st = null, su = null; try { st = S.getState(); su = S.getSetup ? S.getSetup() : null; } catch (_) { return null; }
    const admin = byId('admin-screen'); if (admin && vis(admin)) return null;
    if (st && st.currentView === 'active' && st.currentGame && st.currentGame.type) {
      const a = $('#v262-ctl .v262-ctl-in'); if (!vis(a)) return null;
      return { screen: 'score', key: String(st.currentGame.type), anchor: a, gameId: st.currentGame.sharedGameId || null };
    }
    if (st && st.currentView === 'new' && su && su.step === 'setup' && su.game) {
      const a = byId('v21-sticky-cta'); if (!vis(a)) return null;
      return { screen: 'setup', key: String(su.game), anchor: a, gameId: null };
    }
    return null;
  }
  function keyboardUp() { const v = global.visualViewport; return !!(v && global.innerHeight - v.height > 120); }

  // ---------------- the chip ----------------
  let chip = null, hintT = 0, ctx = null;
  function ensureChip() {
    if (chip) return chip;
    chip = doc.createElement('button'); chip.type = 'button'; chip.id = 'tt-fb-chip'; chip.className = 'tt-fb-chip'; chip.hidden = true;
    chip.setAttribute('aria-label', 'Send feedback'); chip.title = 'Send feedback';
    chip.innerHTML = svg('msg', '') + '<span class="tt-fb-lab" aria-hidden="true">Feedback</span>';
    chip.addEventListener('click', () => { collapse(true); if (ctx) openSheet({ key: ctx.key, gameId: ctx.gameId }); });
    doc.body.appendChild(chip); return chip;
  }
  function hintSeen() { const u = user(); try { return global.localStorage.getItem(hintKey(u && u.id)) === '1'; } catch (_) { return true; } }
  function setHintSeen() { const u = user(); try { global.localStorage.setItem(hintKey(u && u.id), '1'); } catch (_) {} }
  function collapse(save) { if (hintT) { clearTimeout(hintT); hintT = 0; } if (chip && chip.classList.contains('is-open')) { chip.classList.remove('is-open'); if (save !== false) setHintSeen(); } }
  // ---- the button never rests on a control: when the page puts a button, field or row under it (long screens at the top of the scroll,
  //      e.g. Catan's tally), it steps aside (hidden, not tappable) and comes back once the page is still and the spot is clear.
  //      The bottom room (fitPad) guarantees the spot is clear at the end of every scroll. YIELD = false makes it pass over content like the dock.
  const YIELD = true, IDLE_MS = 160, CTL = 'button,input:not([type=hidden]),select,textarea,a[href],[role=button],[role=tab],[role=option],summary,label,[tabindex]:not([tabindex="-1"])';
  let yieldT = 0, deferHint = false;
  function hitsAt(L0, T0, R0, B0) {
    const view = ctx && (ctx.screen === 'setup' ? byId('view-new') : byId('view-active')); if (!view) return false;
    for (const e of view.querySelectorAll(CTL)) {
      const q = e.getBoundingClientRect(); if (q.width < 1 || q.height < 1) continue;
      if (Math.min(q.right, R0) - Math.max(q.left, L0) <= 1 || Math.min(q.bottom, B0) - Math.max(q.top, T0) <= 1) continue;
      if (e.closest('[inert]') || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      let pin = false; for (let n = e; n && n !== doc.body; n = n.parentElement) { const p = getComputedStyle(n).position; if (p === 'fixed' || p === 'sticky') { pin = true; break; } }
      if (!pin) return true;
    }
    return false;
  }
  function spot() { // {small, wide}: does a control sit under the icon-only button / under the expanded "Feedback" footprint
    const cr = chip.getBoundingClientRect(), lab = $('.tt-fb-lab', chip), wide = 44 + (lab ? lab.scrollWidth + 8 : 0);
    return { small: hitsAt(cr.right - 44, cr.top, cr.right, cr.bottom), wide: hitsAt(cr.right - Math.max(wide, cr.width), cr.top, cr.right, cr.bottom) };
  }
  function setYield(v) { if (chip.classList.contains('is-yield') !== v) chip.classList.toggle('is-yield', v); if (v) collapse(false); }
  function checkSpot(fromScroll) {
    if (!YIELD || !chip || chip.hidden || !ctx) return;
    const y = chip.classList.contains('is-yield');
    if (!y) { const s = spot(); if (s.small) { setYield(true); return; } if (s.wide && chip.classList.contains('is-open')) { collapse(false); deferHint = true; } return; }
    if (yieldT) clearTimeout(yieldT);
    yieldT = setTimeout(() => { yieldT = 0; if (!chip || chip.hidden) return; const s = spot(); if (!s.small) { setYield(false); maybeHint(); } }, fromScroll ? IDLE_MS : 0);
  }
  function maybeHint() {
    if (!chip || chip.hidden || chip.classList.contains('is-yield') || hintT || chip.classList.contains('is-open') || hintSeen()) return;
    if (YIELD && spot().wide) { deferHint = true; return; } // the label would rest on a control here: stay an icon, show it on a clearer screen
    deferHint = false;
    chip.classList.add('is-open'); hintT = setTimeout(() => { hintT = 0; collapse(true); }, HINT_MS);
  }
  function syncChip() {
    ctx = on() ? context() : null;
    const show = !!ctx;
    root.classList.toggle('tt-fb-on', show);
    root.classList.toggle('tt-fb-setup', show && ctx.screen === 'setup');
    root.classList.toggle('tt-fb-kb', show && keyboardUp());
    if (!show) { if (chip) { if (!chip.hidden) chip.hidden = true; collapse(false); chip.classList.remove('is-yield'); } if (padSig) { padSig = ''; padE = 0; root.style.removeProperty('--tt-fb-pad'); } return; }
    ensureChip();
    setVars(chip, chipVars(ctx.key)); chip.dataset.game = ctx.key; chip.dataset.screen = ctx.screen;
    const typing = !!(doc.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(doc.activeElement.tagName));
    if (!typing) {
      const r = ctx.anchor.getBoundingClientRect(), pos = place(r, root.clientWidth || global.innerWidth, global.innerHeight);
      const right = pos.right + 'px', bottom = pos.bottom + 'px';
      if (chip.style.right !== right) chip.style.right = right;
      if (chip.style.bottom !== bottom) chip.style.bottom = bottom;
    }
    if (chip.hidden) chip.hidden = false;
    checkSpot(false); maybeHint(); if (!typing) fitPad();
  }
  // ---- bottom room, sized to the real footprint: the expanded button (icon + "Feedback") plus an 8px gap, measured against the
  //      lowest row under it. Screens whose last row already clears it get 0 (their layout, and backgrounds sized to the page, stay put).
  let padE = 0, padSig = '', padT = 0;
  function fitPad() { if (padT) return; padT = setTimeout(() => { padT = 0; try { measurePad(); } catch (_) {} }, 120); }
  function measurePad() {
    if (!ctx || !chip || chip.hidden) return;
    const vw = root.clientWidth || global.innerWidth, vh = global.innerHeight;
    const sig = ctx.screen + '|' + ctx.key + '|' + vw + 'x' + vh;
    if (sig !== padSig) { padSig = sig; padE = 0; root.style.setProperty('--tt-fb-pad', '0px'); }
    const cr = chip.getBoundingClientRect(), lab = $('.tt-fb-lab', chip);
    const footW = 44 + (lab ? lab.scrollWidth + 8 : 0), L0 = cr.right - footW, R0 = cr.right;
    const view = ctx.screen === 'setup' ? byId('view-new') : byId('view-active'); if (!view) return;
    let lb = 0; const sy = global.scrollY || 0;
    const pinnedCache = new Map();
    const pinned = (e) => { for (let n = e; n && n !== doc.body; n = n.parentElement) { if (pinnedCache.has(n)) return pinnedCache.get(n); const p = getComputedStyle(n).position; if (p === 'fixed' || p === 'sticky') { pinnedCache.set(n, true); return true; } } return false; };
    for (const e of view.querySelectorAll('*')) {
      if (e.closest('svg') && e.tagName.toLowerCase() !== 'svg') continue;
      const q = e.getBoundingClientRect(); if (q.width < 1 || q.height < 1 || q.right <= L0 || q.left >= R0) continue;
      const ctl = e.matches('button,input:not([type=hidden]),select,textarea,a[href],[role=button],[role=tab],[role=option],summary,label');
      const txt = !ctl && ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || e.tagName === 'IMG' || (e.tagName.toLowerCase() === 'svg' && q.width >= 12));
      if (!ctl && !txt) continue;
      if (q.bottom + sy <= lb || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || pinned(e)) continue;
      lb = q.bottom + sy;
    }
    const docH = root.scrollHeight;
    const next = needPad({ lb, gap: 8, vh, chipTop: cr.top, docH, cur: padE });
    if (next !== padE) { padE = next; root.style.setProperty('--tt-fb-pad', padE + 'px'); }
  }

  // ---------------- the sheet (option A) ----------------
  let sheet = null, S0 = null, lastFocus = null;
  function ensureSheet() {
    if (sheet) return sheet;
    sheet = doc.createElement('div'); sheet.id = 'tt-fb-sheet'; sheet.className = 'v30-ls'; sheet.hidden = true;
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'tt-fb-title');
    sheet.addEventListener('click', (e) => { if (e.target === sheet && (!S0 || S0.state !== 'sending')) closeSheet(); });
    // Escape on the window (capture) so it still closes the sheet when focus fell to <body> (a button that just went disabled)
    doc.body.appendChild(sheet); return sheet;
  }
  function openSheet(o) {
    ensureSheet(); lastFocus = doc.activeElement;
    const keep = S0 && S0.key === o.key && S0.state !== 'sent' ? S0 : null; // an unsent note is kept until it goes out
    S0 = keep || { key: o.key, gameId: o.gameId || null, rating: 0, text: '', state: 'edit', err: null, wait: 0 };
    S0.gameId = o.gameId || S0.gameId || null; if (S0.state === 'sending' || S0.state === 'error') { S0.state = 'edit'; S0.err = null; }
    if (S0.state === 'limited') { const left = Math.ceil(((S0.until || 0) - Date.now()) / 1000); if (left > 0) S0.wait = left; else S0.state = 'edit'; } // the limit holds until the server said it ends
    setVars(sheet, lsVars(o.key)); sheet.dataset.game = o.key;
    renderSheet(); sheet.hidden = false;
    const t = $('.tt-fb-text', sheet); setTimeout(() => { try { (t || $('.v21-modal-close', sheet)).focus({ preventScroll: true }); } catch (_) {} }, 30);
    schedule();
  }
  function closeSheet() {
    if (!sheet || sheet.hidden) return; sheet.hidden = true;
    if (S0 && S0.state === 'sent') S0 = null;
    try { if (lastFocus && lastFocus.focus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true }); } catch (_) {}
    schedule();
  }
  function renderSheet() {
    const s = S0, name = gameName(s.key), sent = s.state === 'sent', busy = s.state === 'sending';
    const title = sent ? 'Feedback sent' : s.key === 'app' ? 'Feedback on TallyIt' : 'Feedback on ' + name;
    const sub = sent ? 'Thanks for helping tune ' + name + '.' : 'Sent with your app version and device type.';
    const head = `<div class="v21-modal-handle" aria-hidden="true"></div><header class="v21-modal-head"><div><h3 id="tt-fb-title" class="v21-modal-title">${esc(title)}</h3><p class="v21-modal-sub">${esc(sub)}</p></div><button type="button" class="v21-modal-close" data-fb="close" aria-label="Close"${busy ? ' disabled' : ''}>${svg('x', '')}</button></header>`;
    let body;
    if (sent) {
      body = `<div class="tt-fb-body"><div class="tt-fb-sent" role="status">${svg('check')}<p>It is in the developer's inbox.</p><p class="tt-fb-fine">You can't edit it after sending. If you forgot something, send another note.</p></div></div><div class="tt-fb-actions"><button type="button" class="tt-fb-send" data-fb="close">Done</button></div>`;
    } else {
      const stars = [1, 2, 3, 4, 5].map((i) => `<button type="button" class="tt-fb-star${s.rating >= i ? ' is-on' : ''}" data-star="${i}" aria-pressed="${s.rating === i}" aria-label="${i} of 5"${busy ? ' disabled' : ''}>${svg('star', '')}</button>`).join('');
      let msg = '';
      if (s.state === 'limited') msg = `<p class="tt-fb-msg" role="alert">${svg('clock')}<span><b>That is 10 notes in 24 hours, the limit.</b> You can send another in ${esc(waitText(s.wait))}. Your text stays here until then.</span></p>`;
      else if (s.state === 'error') msg = `<p class="tt-fb-msg" role="alert">${svg('alert')}<span><b>Couldn't send.</b> ${esc(s.err || 'The connection dropped before it reached us.')} Your note is still here, so try again.</span></p>`;
      const empty = !cpLen(String(s.text).trim());
      const label = busy ? 'Sending\u2026' : s.state === 'error' ? 'Try again' : 'Send feedback';
      body = `<div class="tt-fb-body">
        <div><div class="tt-fb-rate-top"><p class="tt-fb-lab2" id="tt-fb-rate-l">Rating, optional</p><span class="tt-fb-readout">${s.rating ? s.rating + ' of 5' : 'Not rated'}</span></div><div class="tt-fb-stars" role="group" aria-labelledby="tt-fb-rate-l">${stars}</div></div>
        <div><label class="tt-fb-sr" for="tt-fb-text">Your feedback</label><textarea id="tt-fb-text" class="tt-fb-text" rows="5" aria-describedby="tt-fb-count" placeholder="${esc(s.key === 'app' ? 'What should we fix or add in TallyIt?' : 'What should we fix or add in ' + name + '?')}"${busy ? ' disabled' : ''}>${esc(s.text)}</textarea><p id="tt-fb-count" class="tt-fb-count" aria-live="polite">${esc(leftText(s.text))}</p></div>
        ${msg}</div>
        <div class="tt-fb-actions"><button type="button" class="tt-fb-send" data-fb="send"${busy || empty || s.state === 'limited' ? ' disabled' : ''}${busy ? ' aria-busy="true"' : ''}>${label}</button><button type="button" class="tt-fb-ghost" data-fb="close"${busy ? ' disabled' : ''}>Cancel</button></div>`;
    }
    sheet.innerHTML = `<div class="v21-modal-sheet">${head}${body}</div>`;
    sheet.querySelectorAll('[data-fb="close"]').forEach((b) => b.addEventListener('click', closeSheet));
    const send = $('[data-fb="send"]', sheet); if (send) send.addEventListener('click', submit);
    sheet.querySelectorAll('[data-star]').forEach((b) => b.addEventListener('click', () => { const n = Number(b.dataset.star); S0.rating = S0.rating === n ? 0 : n; rerender(); }));
    const ta = $('.tt-fb-text', sheet);
    if (ta) ta.addEventListener('input', () => {
      const v = clampMsg(ta.value); if (v !== ta.value) { const p = ta.selectionStart; ta.value = v; try { ta.setSelectionRange(Math.min(p, v.length), Math.min(p, v.length)); } catch (_) {} }
      S0.text = ta.value; $('#tt-fb-count', sheet).textContent = leftText(S0.text);
      const b = $('[data-fb="send"]', sheet); if (b && S0.state !== 'limited') b.disabled = !cpLen(S0.text.trim());
    });
  }
  // a re-render replaces the buttons: if focus fell out of the sheet, put it back on the next useful control (screen readers and Escape)
  function keepFocus() { if (!sheet || sheet.hidden || sheet.contains(doc.activeElement)) return; const t = $('.tt-fb-send:not([disabled])', sheet) || $('#tt-fb-text:not([disabled])', sheet) || $('[data-fb="close"]', sheet); if (t) t.focus({ preventScroll: true }); }
  function rerender() { const a = doc.activeElement, star = a && a.dataset && a.dataset.star; renderSheet(); const f = star ? $('[data-star="' + star + '"]', sheet) : null; if (f) f.focus({ preventScroll: true }); }
  async function submit() {
    const s = S0; if (!s || s.state === 'sending') return;
    const o = { gameKey: s.key, message: s.text, rating: s.rating || null, build: build(), device: device(), gameId: s.gameId };
    const bad = validate(o); if (bad) { s.state = 'error'; s.err = bad === 'message_required' ? 'Write a few words first.' : 'That note is too long.'; renderSheet(); keepFocus(); return; }
    s.state = 'sending'; renderSheet(); keepFocus();
    const r = await API.submit(o);
    if (S0 !== s) return;
    if (r && r.ok) { s.state = 'sent'; renderSheet(); const d = $('[data-fb="close"].tt-fb-send', sheet); if (d) d.focus({ preventScroll: true }); return; }
    if (r && r.unavailable) { s.state = 'error'; s.err = 'Feedback is switched off right now.'; renderSheet(); keepFocus(); markUnavailable(); return; }
    if (r && r.error === 'rate_limited') { s.state = 'limited'; s.wait = r.retry_after_seconds || 0; s.until = Date.now() + s.wait * 1000; renderSheet(); keepFocus(); return; }
    s.state = 'error';
    s.err = r && r.error === 'not_signed_in' ? 'You are signed out. Sign in, then send it.' : r && (r.error === 'message_too_long' || r.error === 'message_required') ? (r.message || 'Check the note and try again.') : (r && r.error === 'offline') ? 'You look offline.' : 'The connection dropped before it reached us.';
    renderSheet(); keepFocus();
  }

  // ---------------- app-wide entry: header menu ----------------
  function ensureMenuItem() {
    const menu = byId('v20-header-menu'); if (!menu) return null;
    let b = byId('tt-fb-menu');
    if (!b) {
      b = doc.createElement('button'); b.type = 'button'; b.id = 'tt-fb-menu'; b.className = 'v20-hmenu-item'; b.setAttribute('role', 'menuitem'); b.hidden = true;
      b.innerHTML = svg('msg', '') .replace(' class=""', '') + '<span>Send feedback</span>';
      b.addEventListener('click', () => { if (global.closeHeaderMenu) global.closeHeaderMenu(); openSheet({ key: 'app' }); });
      const before = byId('btn-menu-fullscreen'); menu.insertBefore(b, before && before.parentNode === menu ? before : null);
    }
    return b;
  }
  function syncMenu() { const b = ensureMenuItem(); if (b && b.hidden !== !on()) b.hidden = !on(); }

  // ---------------- Admin: tile + inbox ----------------
  const ADM = { ok: null, key: '', status: 'all', items: [], cursor: null, counts: null, byGame: [], loading: false, err: null, view: 'list', cur: null, saving: false, saved: '', noteErr: '' };
  let tile = null, inbox = null, admT = 0;
  const STL = { new: 'New', read: 'Read', done: 'Done' };
  const xic = (k, extra) => svg(k, 'x-ic' + (extra ? ' ' + extra : ''));
  function stHTML(s) { return `<span class="tt-fbx-st ${esc(s)}">${s === 'new' ? '<span class="dot" aria-hidden="true"></span>' : s === 'done' ? xic('check') : xic('eye')}${esc(STL[s] || s)}</span>`; }
  function ensureTile() {
    const grid = byId('admin-kpi-grid'); if (!grid) return null;
    if (!tile || !tile.isConnected) {
      tile = doc.createElement('button'); tile.type = 'button'; tile.id = 'tt-fbx-tile'; tile.className = 'tt-fbx tt-fbx-kpi'; tile.hidden = true;
      tile.addEventListener('click', () => openInbox());
      grid.appendChild(tile);
    }
    return tile;
  }
  function tileText() {
    const c = ADM.counts || { total: 0, new: 0 }, top = (ADM.byGame || []).filter((g) => g.new > 0).slice(0, 2).map((g) => gameName(g.game_key) + ' ' + g.new + ' new');
    return `<span class="k">Feedback</span><span class="v">${c.new ? '<em>' + c.new + ' new</em> \u00b7 ' : ''}${c.total} total</span><span class="f">${esc(top.length ? top.join(' \u00b7 ') : c.total ? 'Nothing new' : 'No feedback yet')}</span>${xic('chev')}`;
  }
  async function refreshTile() {
    const t = ensureTile(); if (!t) return;
    if (!on()) { t.hidden = true; return; }
    const r = await API.list({ gameKey: null, status: null, limit: 1 });
    if (r && r.ok) { ADM.ok = true; ADM.counts = r.counts; ADM.byGame = r.by_game || []; t.innerHTML = tileText(); t.hidden = false; return; }
    if (r && r.unavailable) markUnavailable();
    ADM.ok = r && r.error === 'forbidden' ? false : ADM.ok; t.hidden = true;
  }
  function syncAdmin() { const a = byId('admin-screen'); const shown = a && vis(a); if (shown && !admT) { admT = 1; refreshTile(); } if (!shown) admT = 0; }

  function ensureInbox() {
    if (inbox) return inbox;
    inbox = doc.createElement('div'); inbox.id = 'tt-fbx-inbox'; inbox.className = 'tt-fbx'; inbox.hidden = true;
    inbox.setAttribute('role', 'dialog'); inbox.setAttribute('aria-modal', 'true'); inbox.setAttribute('aria-labelledby', 'tt-fbx-title');
    inbox.innerHTML = `<section class="tt-fbx-panel"><header class="tt-fbx-head"><button type="button" class="tt-fbx-ib" data-x="back" aria-label="Back to the list" hidden>${xic('back')}</button><div class="ht"><h2 id="tt-fbx-title">Feedback</h2><p id="tt-fbx-sub" role="status" aria-live="polite"></p></div><button type="button" class="tt-fbx-ib" data-x="refresh" aria-label="Refresh feedback">${xic('refresh')}</button><button type="button" class="tt-fbx-ib" data-x="close" aria-label="Close">${xic('x')}</button></header>
      <div class="tt-fbx-bar"><label class="tt-fbx-field"><span class="tt-fbx-flab">Game</span><select class="tt-fbx-select" id="tt-fbx-game" aria-label="Game"></select></label><div class="tt-fbx-tabs" role="tablist" aria-label="Filter by status"></div></div>
      <div class="tt-fbx-scroll" id="tt-fbx-scroll"></div></section>`;
    inbox.addEventListener('click', (e) => { if (e.target === inbox) closeInbox(); });

    $('[data-x="close"]', inbox).addEventListener('click', closeInbox);
    $('[data-x="back"]', inbox).addEventListener('click', backToList);
    $('[data-x="refresh"]', inbox).addEventListener('click', () => { if (ADM.view === 'detail') backToList(); loadList(true); });
    $('#tt-fbx-game', inbox).addEventListener('change', (e) => { ADM.key = e.target.value; loadList(true); });
    doc.body.appendChild(inbox); return inbox;
  }
  function openInbox() { ensureInbox(); lastFocus = doc.activeElement; ADM.view = 'list'; inbox.hidden = false; renderInbox(); loadList(true); setTimeout(() => { try { $('[data-x="close"]', inbox).focus({ preventScroll: true }); } catch (_) {} }, 30); schedule(); }
  function closeInbox() { if (!inbox || inbox.hidden) return; inbox.hidden = true; try { if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); } catch (_) {} refreshTile(); schedule(); }
  function backToList() { ADM.view = 'list'; ADM.cur = null; if (ADM.status !== 'all') ADM.items = ADM.items.filter((x) => x.status === ADM.status); renderInbox(); } // a note marked read leaves the New list, matching the count
  async function loadList(reset) {
    if (reset) { ADM.items = []; ADM.cursor = null; }
    ADM.loading = true; ADM.err = null; renderInbox();
    const r = await API.list({ gameKey: ADM.key || null, status: ADM.status === 'all' ? null : ADM.status, limit: 20, cursor: reset ? null : ADM.cursor });
    ADM.loading = false;
    if (r && r.ok) { ADM.items = (reset ? [] : ADM.items).concat(r.items || []); ADM.cursor = r.next_cursor || null; ADM.counts = r.counts || ADM.counts; if (Array.isArray(r.by_game)) ADM.byGame = r.by_game; }
    else { if (r && r.unavailable) markUnavailable(); ADM.err = r && r.error === 'forbidden' ? 'forbidden' : 'error'; }
    renderInbox();
  }
  function gameOptions() {
    const all = (ADM.byGame || []).reduce((a, g) => ({ t: a.t + (g.total || 0), n: a.n + (g.new || 0) }), { t: 0, n: 0 });
    const opt = (v, label) => `<option value="${esc(v)}"${ADM.key === v ? ' selected' : ''}>${esc(label)}</option>`;
    let h = opt('', `All games \u00b7 ${all.t} ${all.t === 1 ? 'note' : 'notes'}, ${all.n} new`);
    (ADM.byGame || []).forEach((g) => { h += opt(g.game_key, `${gameName(g.game_key)} \u00b7 ${g.total} ${g.total === 1 ? 'note' : 'notes'}, ${g.new} new${g.avg_rating != null ? ', ' + Number(g.avg_rating).toFixed(1) + ' avg' : ''}`); });
    if (ADM.key && !(ADM.byGame || []).some((g) => g.game_key === ADM.key)) h += opt(ADM.key, gameName(ADM.key) + ' \u00b7 0 notes');
    return h;
  }
  function rowHTML(it) {
    const who = it.display_name || (it.user_id ? 'Player' : 'Deleted player');
    return `<button type="button" class="tt-fbx-row" data-id="${esc(it.id)}"><span class="tt-fbx-r1"><span class="tt-fbx-game">${esc(gameName(it.game_key))}</span>${it.rating ? `<span class="tt-fbx-rt" aria-label="${it.rating} of 5">${xic('star', 'fill')}${it.rating}</span>` : ''}<span class="tt-fbx-time">${esc(relTime(it.created_at))}</span></span><span class="tt-fbx-msg">${esc(it.message)}</span><span class="tt-fbx-r3"><span class="who">${esc(who)}${it.game_id ? ' \u00b7 linked game' : ''}${it.is_test_account ? ' \u00b7 test account' : ''}</span>${stHTML(it.status)}</span></button>`;
  }
  function renderInbox() {
    if (!inbox || inbox.hidden) return;
    const sc = $('#tt-fbx-scroll', inbox), bar = $('.tt-fbx-bar', inbox), back = $('[data-x="back"]', inbox), title = $('#tt-fbx-title', inbox), sub = $('#tt-fbx-sub', inbox);
    const c = ADM.counts || { total: 0, new: 0, read: 0, done: 0 };
    if (ADM.view === 'detail' && ADM.cur) { renderDetail(sc, bar, back, title, sub); return; }
    back.hidden = true; bar.hidden = false; title.textContent = ADM.key ? gameName(ADM.key) + ' feedback' : 'Feedback';
    sub.textContent = `${c.total} ${c.total === 1 ? 'note' : 'notes'} \u00b7 ${c.new} new`;
    $('#tt-fbx-game', inbox).innerHTML = gameOptions();
    $('.tt-fbx-tabs', inbox).innerHTML = [['all', 'All', c.total], ['new', 'New', c.new], ['read', 'Read', c.read], ['done', 'Done', c.done]].map(([k, l, n]) => `<button type="button" role="tab" class="tt-fbx-tab${ADM.status === k ? ' is-on' : ''}" aria-selected="${ADM.status === k}" data-st="${k}">${l}<span class="n">${n == null ? 0 : n}</span></button>`).join('');
    $('.tt-fbx-tabs', inbox).querySelectorAll('[data-st]').forEach((b) => b.addEventListener('click', () => { ADM.status = b.dataset.st; loadList(true); }));
    let h = '';
    if (ADM.loading && !ADM.items.length) h = '<p class="tt-fbx-load" role="status">Loading feedback\u2026</p>';
    else if (ADM.err === 'forbidden') h = `<div class="tt-fbx-empty" role="alert">${xic('alert')}<b>Admins only</b><span>This inbox opens for the TallyIt admin account. Sign in with it to read feedback.</span></div>`;
    else if (ADM.err) h = `<div class="tt-fbx-empty" role="alert">${xic('alert')}<b>Couldn't load feedback</b><span>The connection dropped. Nothing was lost. Check your signal, then try again.</span><button type="button" class="tt-fbx-btn" data-x="retry">Try again</button></div>`;
    else if (!ADM.items.length) {
      const g = ADM.key ? gameName(ADM.key) : '';
      h = ADM.status === 'all' && !ADM.key ? `<div class="tt-fbx-empty">${xic('inbox')}<b>No feedback yet</b><span>Notes show up here when a player taps Send feedback in a game or in the menu. You'll see the game, the rating and the app version.</span></div>`
        : `<div class="tt-fbx-empty">${xic('check')}<b>Nothing ${ADM.status === 'all' ? '' : esc(STL[ADM.status].toLowerCase()) + ' '}${g ? 'in ' + esc(g) : 'here'}</b><span>${ADM.status === 'new' ? 'Every note is read or done.' : 'No notes match this filter.'} Switch to All to look back.</span><button type="button" class="tt-fbx-btn" data-x="all">Show all ${g ? esc(g) + ' ' : ''}notes</button></div>`;
    } else {
      h = '<div class="tt-fbx-list">' + ADM.items.map(rowHTML).join('') + (ADM.cursor ? `<button type="button" class="tt-fbx-more" data-x="more"${ADM.loading ? ' disabled' : ''}>${ADM.loading ? 'Loading\u2026' : 'Show more notes'}</button>` : '<p class="tt-fbx-end">That is every note for this filter.</p>') + '</div>';
    }
    sc.innerHTML = h;
    const rt = $('[data-x="retry"]', sc); if (rt) rt.addEventListener('click', () => loadList(true));
    const al = $('[data-x="all"]', sc); if (al) al.addEventListener('click', () => { ADM.status = 'all'; loadList(true); });
    const mo = $('[data-x="more"]', sc); if (mo) mo.addEventListener('click', () => loadList(false));
    sc.querySelectorAll('.tt-fbx-row').forEach((b) => b.addEventListener('click', () => { ADM.cur = ADM.items.find((x) => String(x.id) === b.dataset.id) || null; ADM.view = 'detail'; ADM.saved = ''; ADM.noteErr = ''; renderInbox(); sc.scrollTop = 0; }));
  }
  function renderDetail(sc, bar, back, title, sub) {
    const it = ADM.cur; bar.hidden = true; back.hidden = false;
    title.textContent = gameName(it.game_key) + ' feedback';
    sub.textContent = 'From ' + (it.display_name || (it.user_id ? 'Player' : 'Deleted player')) + ' \u00b7 ' + relTime(it.created_at);
    const stars = it.rating ? `<span class="tt-fbx-stars-ro" aria-label="${it.rating} of 5">${[1, 2, 3, 4, 5].map((i) => xic('star', i <= it.rating ? 'fill' : 'off')).join('')}<span class="lbl" aria-hidden="true">${it.rating} of 5</span></span>` : '<span class="tt-fbx-st" style="margin:0">Not rated</span>';
    const sent = new Date(it.created_at); const sentTxt = isFinite(sent.getTime()) ? sent.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + sent.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    sc.innerHTML = `<div class="tt-fbx-det"><div class="tt-fbx-card">${stars}<p class="tt-fbx-bigmsg">${esc(it.message)}</p></div>
      <div class="tt-fbx-card"><dl class="tt-fbx-meta"><dt>From</dt><dd>${esc(it.display_name || (it.user_id ? 'Player' : 'Deleted player'))}${it.is_test_account ? ' (test account)' : ''}</dd><dt>Game</dt><dd>${esc(gameName(it.game_key))}${it.game_id ? ', linked to a saved game' : ''}</dd><dt>Sent</dt><dd>${esc(sentTxt)}</dd><dt>Build</dt><dd>${esc(it.build || 'Not sent')}</dd><dt>Device</dt><dd>${esc(deviceText(it.device))}</dd></dl></div>
      <div style="display:grid;gap:8px"><h4 class="tt-fbx-h" id="tt-fbx-stl">Status</h4><div class="tt-fbx-seg" role="group" aria-labelledby="tt-fbx-stl">${['new', 'read', 'done'].map((s) => `<button type="button" class="tt-fbx-tab${it.status === s ? ' is-on' : ''}" aria-pressed="${it.status === s}" data-set="${s}"${ADM.saving ? ' disabled' : ''}>${s === 'new' ? 'New' : s === 'read' ? 'Mark read' : 'Mark done'}</button>`).join('')}</div></div>
      <div style="display:grid;gap:8px"><h4 class="tt-fbx-h"><label for="tt-fbx-note">Your note, private</label></h4><textarea id="tt-fbx-note" class="tt-fbx-note" maxlength="${NOTE_MAX}" placeholder="Only you see this. What did you decide?">${esc(it.admin_note || '')}</textarea><div class="tt-fbx-noterow"><span class="tt-fbx-err" role="alert">${esc(ADM.noteErr)}</span><span class="sv" role="status">${esc(ADM.saved)}</span><button type="button" class="tt-fbx-btn" data-x="note"${ADM.saving ? ' disabled' : ''}>Save note</button></div></div></div>`;
    sc.querySelectorAll('[data-set]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.set !== it.status) update(it, { status: b.dataset.set }); }));
    $('[data-x="note"]', sc).addEventListener('click', () => update(it, { note: $('#tt-fbx-note', sc).value }));
  }
  async function update(it, o) {
    ADM.saving = true; ADM.saved = ''; ADM.noteErr = ''; const note = o.note; renderInbox();
    const r = await API.update(it.id, { status: o.status == null ? null : o.status, note: note == null ? null : note });
    ADM.saving = false;
    if (r && r.ok && r.item) {
      const was = it.status; Object.assign(it, r.item); ADM.cur = it;
      if (ADM.counts && o.status && was !== it.status) { ADM.counts[was] = Math.max(0, (ADM.counts[was] || 0) - 1); ADM.counts[it.status] = (ADM.counts[it.status] || 0) + 1; }
      ADM.saved = o.status ? (it.status === 'done' ? 'Marked done' : it.status === 'read' ? 'Marked read' : 'Marked new') : 'Note saved';
    } else {
      if (r && r.unavailable) markUnavailable();
      ADM.noteErr = r && r.error === 'note_too_long' ? 'Notes stop at 1,000 characters.' : r && r.error === 'not_found' ? 'This note is gone. Refresh the list.' : r && r.error === 'forbidden' ? 'Admins only.' : 'Couldn\u2019t save. Check your signal and try again.';
      if (note != null) it.admin_note = note; // keep what was typed
    }
    renderInbox();
  }

  // ---------------- one scheduler ----------------
  let raf = 0, lastUid = null;
  function run() {
    raf = 0;
    const u = user(), uid = u ? u.id : null;
    if (uid !== lastUid) { lastUid = uid; if (chip) collapse(false); if (!uid) { if (sheet) closeSheet(); if (inbox) closeInbox(); S0 = null; } probe(true); }
    else if (uid && AV !== true) probe(false);
    syncChip(); syncMenu(); syncAdmin();
  }
  function schedule() { if (!raf) raf = global.requestAnimationFrame ? global.requestAnimationFrame(run) : setTimeout(run, 16); }
  function init() {
    const mo = new MutationObserver(schedule);
    mo.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    doc.addEventListener('click', schedule, true);
    global.addEventListener('resize', schedule); global.addEventListener('pageshow', schedule);
    if (global.visualViewport) global.visualViewport.addEventListener('resize', schedule);
    let sRaf = 0;
    global.addEventListener('scroll', () => { if (hintT) collapse(true); if (!sRaf) sRaf = (global.requestAnimationFrame || setTimeout)(() => { sRaf = 0; checkSpot(true); }); }, { passive: true });
    global.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (sheet && !sheet.hidden) { e.stopPropagation(); e.preventDefault(); if (!S0 || S0.state !== 'sending') closeSheet(); }
      else if (inbox && !inbox.hidden) { e.stopPropagation(); e.preventDefault(); if (ADM.view === 'detail') backToList(); else closeInbox(); }
    }, true);
    run();
  }
  global.TallyItV38Feedback = Object.assign({}, PURE, {
    isOn: on, sync: run, probe: () => probe(true), openSheet, closeSheet, openInbox, closeInbox, refreshTile,
    _state: () => ({ AV, ctx: ctx && { screen: ctx.screen, key: ctx.key }, sheet: S0 && Object.assign({}, S0), adm: Object.assign({}, ADM, { items: ADM.items.length }) }),
    _spot: () => (chip && !chip.hidden ? spot() : null), _yielded: () => !!(chip && chip.classList.contains('is-yield')),
    _expire: () => { if (S0) S0.until = 0; }, // tests: the server's retry_after has passed
    _hint: (open) => { if (!chip) return; if (open) { chip.classList.add('is-open'); } else collapse(false); }
  });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);

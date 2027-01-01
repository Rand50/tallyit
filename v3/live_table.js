/* TallyIt v101 Live Table Scoreboard (Option A).
   Host: Extras -> Live Table. Guest: ?join=CODE, no sign-up.
   Snapshot is a sanitized scoreboard only. Node tests: v3/tests/live_table_tests.js */
(function (global) {
  'use strict';

  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
  const STORE_KEY = 'tallyit_live_table_v1';
  const PENDING_SAVE_KEY = 'tallyit_live_table_pending_save_v1';
  const JOIN_ORIGIN = 'https://tallyit.fun/';
  const DEBOUNCE_MS = 400;
  const POLL_MS = 5000;
  const PII_KEYS = [
    'userId', 'user_id', 'email', 'note', 'notes', 'photo', 'photo_path', 'photoPath',
    'thumb', 'thumb_path', 'undo', 'undoStack', 'undoHistory', 'customUndo', 'members',
    'created_by', 'createdBy', 'ownerId', 'host_user_id'
  ];

  function normalizeCode(raw) {
    return String(raw == null ? '' : raw).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function isValidCode(code) {
    return CODE_RE.test(String(code || ''));
  }

  function joinCodeFromUrl(href) {
    try {
      const u = new URL(String(href || ''), 'https://tallyit.fun/');
      if (!u.searchParams.has('join')) return null;
      return normalizeCode(u.searchParams.get('join'));
    } catch (_) {
      return null;
    }
  }

  function hasJoinParam(href) {
    try {
      const u = new URL(String(href || ''), 'https://tallyit.fun/');
      return u.searchParams.has('join');
    } catch (_) {
      return /[?&]join=/i.test(String(href || ''));
    }
  }

  function joinUrl(code) {
    return JOIN_ORIGIN + '?join=' + encodeURIComponent(normalizeCode(code));
  }

  function displayCode(code) {
    return normalizeCode(code).split('').join(' ');
  }

  function displayLink(code) {
    return 'tallyit.fun/?join=' + normalizeCode(code);
  }

  function channelName(roomId) {
    return 'live-table-' + String(roomId || '');
  }

  const THEME_KEYS = {
    flip7: 1, '7wonders': 1, carcassonne: 1, catan: 1, ohhell: 1, hearts: 1, nertz: 1, rummikub: 1,
    qwirkle: 1, spoons: 1, aeonsend: 1, backgammon: 1, tickettoride: 1, terraformingmars: 1, euchre: 1,
    wingspan: 1, harmonies: 1, cascadia: 1, azul: 1, yahtzee: 1, liarsdice: 1, betweentwocities: 1,
    betweentwocastles: 1, wyrmspan: 1, viticulture: 1, libertalia: 1, skyjo: 1, other: 1
  };

  function themeKey(raw) {
    let k = String(raw || '').trim().toLowerCase();
    if (k === 'liars-dice' || k === 'liar\'sdice') k = 'liarsdice';
    if (k === 'custom' || k === 'custom game') k = 'other';
    return THEME_KEYS[k] ? k : 'other';
  }

  function applyLiveTheme(el, raw) {
    if (!el) return 'other';
    const key = themeKey(raw);
    el.setAttribute('data-game', key);
    try {
      const art = (global.getComputedStyle(el).getPropertyValue('--lt-art') || '').trim();
      el.classList.toggle('lt-has-art', !!(art && art !== 'none'));
    } catch (_) {}
    return key;
  }

  function stripPii(value) {
    if (Array.isArray(value)) return value.map(stripPii);
    if (!value || typeof value !== 'object') return value;
    const out = {};
    Object.keys(value).forEach((k) => {
      if (PII_KEYS.indexOf(k) >= 0) return;
      if (/email|userid|user_id|photo|note|undo/i.test(k)) return;
      out[k] = stripPii(value[k]);
    });
    return out;
  }

  function playerStatus(p, gameKey) {
    if (gameKey === 'spoons') {
      if (p && p.eliminatedRound != null) return 'out';
      if (p && p.isWinner) return 'winner';
      return 'in';
    }
    if (p && p.isWinner) return 'winner';
    return 'playing';
  }

  function roundLabelOf(desc, record) {
    const rec = record || {};
    if (rec.endTime || rec.ended_at) return 'Final';
    const rounds = desc && Array.isArray(desc.rounds) ? desc.rounds : [];
    if (rounds.length) {
      const last = rounds[rounds.length - 1];
      if (last && last.label) return String(last.label);
      return 'Round ' + rounds.length;
    }
    if (Array.isArray(rec.rounds) && rec.rounds.length) return 'Round ' + rec.rounds.length;
    if (desc && desc.mode === 'eliminations' && desc.extra && Array.isArray(desc.extra.eliminations)) {
      return 'Round ' + desc.extra.eliminations.length;
    }
    return 'In progress';
  }

  function rankedPlayers(desc) {
    const rows = (desc && Array.isArray(desc.players) ? desc.players : []).map((p) => ({
      name: String((p && p.name) || 'Player').slice(0, 80),
      score: Number(p && p.score) || 0,
      place: Number(p && p.place) || 0,
      isWinner: !!(p && p.isWinner),
      status: playerStatus(p, desc && desc.gameKey)
    }));
    rows.sort((a, b) => (a.place - b.place) || (b.score - a.score) || a.name.localeCompare(b.name));
    return rows;
  }

  function buildSnapshot(record, describeFn) {
    const rec = record || {};
    let desc = null;
    try {
      if (typeof describeFn === 'function') desc = describeFn(rec);
    } catch (_) { desc = null; }
    if (!desc) {
      const players = Array.isArray(rec.players) ? rec.players : [];
      desc = {
        gameKey: rec.type || rec.game_type || 'other',
        gameName: rec.gameName || rec.game_name || 'Game',
        players: players.map((p, i) => ({
          name: (p && p.name) || ('Player ' + (i + 1)),
          score: Number(p && p.score) || 0,
          place: i + 1,
          isWinner: false
        })),
        rounds: Array.isArray(rec.rounds) ? rec.rounds.map((r, i) => ({ label: 'Round ' + (i + 1) })) : []
      };
    }
    const ended = !!(rec.endTime || rec.ended_at);
    const snap = {
      gameTitle: String(desc.gameName || rec.gameName || 'Game').slice(0, 80),
      gameType: String(desc.gameKey || rec.type || 'other').slice(0, 40),
      roundLabel: roundLabelOf(desc, rec),
      status: ended ? 'ended' : 'open',
      updatedAt: new Date().toISOString(),
      players: rankedPlayers(desc)
    };
    return sanitizeSnapshot(snap);
  }

  function sanitizeSnapshot(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const playersIn = Array.isArray(src.players) ? src.players : [];
    const players = [];
    playersIn.forEach((p) => {
      if (!p || typeof p !== 'object') return;
      const name = String(p.name || p.displayName || p.display_name || '').trim().slice(0, 80);
      if (!name) return;
      players.push({
        name: name,
        score: Number(p.score) || 0,
        place: Number(p.place) || 0,
        isWinner: !!(p.isWinner || p.winner),
        status: String(p.status || (p.isWinner ? 'winner' : 'playing')).slice(0, 24)
      });
    });
    const st = String(src.status || 'open').toLowerCase();
    return {
      gameTitle: String(src.gameTitle || src.game_title || src.gameName || '').slice(0, 80),
      gameType: String(src.gameType || src.game_type || src.type || '').slice(0, 40),
      roundLabel: String(src.roundLabel || src.round_label || '').slice(0, 80),
      status: (st === 'ended' || st === 'final') ? 'ended' : 'open',
      updatedAt: String(src.updatedAt || src.updated_at || ''),
      players: players
    };
  }

  function snapshotHasPii(snap) {
    const json = JSON.stringify(snap || {});
    if (/"userId"|"user_id"|"email"|"photo"|"notes"|"undo/i.test(json)) return true;
    const walk = (v) => {
      if (!v || typeof v !== 'object') return false;
      if (Array.isArray(v)) return v.some(walk);
      return Object.keys(v).some((k) => PII_KEYS.indexOf(k) >= 0 || /email|userid|user_id|photo|note|undo/i.test(k) || walk(v[k]));
    };
    return walk(snap);
  }

  function historyRecordFromSnapshot(snap, code) {
    const s = sanitizeSnapshot(snap);
    const winners = s.players.filter((p) => p.isWinner).map((p) => p.name);
    return {
      id: 'live-' + normalizeCode(code || 'table') + '-' + Date.now(),
      type: s.gameType || 'other',
      gameName: s.gameTitle || 'Game',
      players: s.players.map((p) => ({ name: p.name, score: p.score })),
      winner: winners.join(', '),
      endTime: s.updatedAt || new Date().toISOString(),
      liveTableImport: true,
      liveTableCode: normalizeCode(code || '')
    };
  }

  const PURE = {
    ALPHABET, CODE_RE, STORE_KEY, PENDING_SAVE_KEY, JOIN_ORIGIN, DEBOUNCE_MS, POLL_MS, PII_KEYS,
    normalizeCode, isValidCode, joinCodeFromUrl, hasJoinParam, joinUrl, displayCode, displayLink, channelName,
    stripPii, buildSnapshot, sanitizeSnapshot, snapshotHasPii, historyRecordFromSnapshot, rankedPlayers,
    themeKey, applyLiveTheme
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PURE;

  const doc = global.document;
  if (!doc || !doc.createElement) return;

  function byId(id) { return doc.getElementById(id); }
  function sb() { return global.sb || null; }
  function currentGame() {
    try {
      const st = global.ScoreTracker && ScoreTracker.getState ? ScoreTracker.getState() : null;
      return st && st.currentGame ? st.currentGame : null;
    } catch (_) { return null; }
  }
  function sessionIdOf(g) { return g ? String(g.sessionId || g.id || '') : ''; }
  function describeFn() {
    return global.TallyItRecordTools && typeof TallyItRecordTools.describeRecord === 'function'
      ? TallyItRecordTools.describeRecord
      : null;
  }

  function readStore() {
    try {
      const raw = global.localStorage && localStorage.getItem(STORE_KEY);
      const o = raw ? JSON.parse(raw) : null;
      return o && typeof o === 'object' ? o : null;
    } catch (_) { return null; }
  }
  function writeStore(v) {
    try {
      if (!global.localStorage) return;
      if (!v) localStorage.removeItem(STORE_KEY);
      else localStorage.setItem(STORE_KEY, JSON.stringify(v));
    } catch (_) {}
  }

  let host = readStore();
  let hostChannel = null;
  let guestChannel = null;
  let publishTimer = 0;
  let pollTimer = 0;
  let guestState = null;
  let watchers = 0;
  let presenceOn = false;
  let lastScores = {};

  async function rpc(name, args) {
    const client = sb();
    if (!client || typeof client.rpc !== 'function') return { data: null, error: { message: 'offline' } };
    try { return await client.rpc(name, args || {}); }
    catch (e) { return { data: null, error: { message: (e && e.message) || 'rpc_failed' } }; }
  }

  function ensureHostSheet() {
    let el = byId('lt-host-sheet');
    if (el) return el;
    el = doc.createElement('section');
    el.id = 'lt-host-sheet';
    el.className = 'lt-sheet';
    el.hidden = true;
    el.setAttribute('data-game', 'other');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'lt-host-title');
    el.innerHTML =
      '<div class="lt-sheet-card">' +
        '<div class="lt-grab" aria-hidden="true"></div>' +
        '<header class="lt-sheet-head">' +
          '<h2 id="lt-host-title">Live Table</h2>' +
          '<p class="lt-help">Everyone scans this with their phone camera to follow the scores. No account needed.</p>' +
          '<button type="button" class="lt-icon-btn" data-lt="close" aria-label="Close">×</button>' +
        '</header>' +
        '<div class="lt-host-loading" id="lt-host-loading" hidden>' +
          '<p class="lt-host-loading-msg">Starting Live Table…</p>' +
        '</div>' +
        '<div class="lt-host-error" id="lt-host-error" hidden>' +
          '<p class="lt-host-error-msg" id="lt-host-error-msg">Could not start a live table. Check your connection and try again.</p>' +
          '<button type="button" class="lt-host-retry" data-lt="retry">Try Again</button>' +
        '</div>' +
        '<div class="lt-host-live" id="lt-host-live" hidden>' +
          '<div class="lt-qr" id="lt-host-qr" aria-hidden="true"></div>' +
          '<p class="lt-code" id="lt-host-code"></p>' +
          '<p class="lt-code-cap">Or type this code at tallyit.fun</p>' +
          '<div class="lt-linkbar">' +
            '<p class="lt-link" id="lt-host-link"></p>' +
            '<button type="button" class="lt-copy" data-lt="copy">Copy</button>' +
          '</div>' +
          '<button type="button" class="lt-share" data-lt="share">Share Link</button>' +
          '<p class="lt-status" id="lt-host-status">Live · Updating automatically</p>' +
          '<button type="button" class="lt-host-end" data-lt="end" id="lt-host-end">End Live Table</button>' +
          '<button type="button" class="lt-host-done" data-lt="done" id="lt-host-done" hidden>Done</button>' +
          '<p class="lt-fine" id="lt-host-fine"></p>' +
        '</div>' +
      '</div>';
    doc.body.appendChild(el);
    el.addEventListener('click', onHostClick);
    return el;
  }

  function resetCopyState() {
    const fine = byId('lt-host-fine');
    if (fine) fine.textContent = '';
  }

  function setHostMode(mode) {
    const live = byId('lt-host-live');
    const err = byId('lt-host-error');
    const loading = byId('lt-host-loading');
    if (live) live.hidden = mode !== 'live';
    if (err) err.hidden = mode !== 'error';
    if (loading) loading.hidden = mode !== 'loading';
  }

  function showHostSheet() {
    const sheet = ensureHostSheet();
    const g = currentGame();
    applyLiveTheme(sheet, g && g.type);
    sheet.hidden = false;
    doc.documentElement.classList.add('tt-sheet-open');
    return sheet;
  }

  function paintHost() {
    if (!host) return;
    const sheet = showHostSheet();
    setHostMode('live');
    const codeEl = byId('lt-host-code');
    const linkEl = byId('lt-host-link');
    const qr = byId('lt-host-qr');
    const status = byId('lt-host-status');
    const endBtn = byId('lt-host-end');
    const doneBtn = byId('lt-host-done');
    const url = joinUrl(host.code);
    const ended = host.status === 'ended';
    if (codeEl) codeEl.textContent = displayCode(host.code);
    if (linkEl) linkEl.textContent = displayLink(host.code);
    if (qr) {
      try {
        const qrInk = (sheet && (getComputedStyle(sheet).getPropertyValue('--lt-qr').trim() || getComputedStyle(sheet).getPropertyValue('--lt-ink').trim())) || '#1A1816';
        qr.innerHTML = global.ScoreQR ? ScoreQR.renderSvg(url, { fg: qrInk, bg: '#ffffff', ariaLabel: 'Live table QR code' }) : '';
      }
      catch (_) { qr.innerHTML = ''; }
    }
    if (status) {
      if (ended) status.textContent = 'Final · Standings locked';
      else if (presenceOn && watchers > 0) status.textContent = watchers + (watchers === 1 ? ' phone watching' : ' phones watching');
      else status.textContent = 'Live · Updating automatically';
    }
    if (endBtn) endBtn.hidden = ended;
    if (doneBtn) doneBtn.hidden = !ended;
    sheet.hidden = false;
    doc.documentElement.classList.add('tt-sheet-open');
  }

  function closeHostSheet() {
    const sheet = byId('lt-host-sheet');
    if (sheet) sheet.hidden = true;
    setHostMode('');
    resetCopyState();
    if (!byId('lt-guest') || byId('lt-guest').hidden) doc.documentElement.classList.remove('tt-sheet-open');
  }

  async function copyText(text) {
    try {
      if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    try {
      const ta = doc.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      doc.body.appendChild(ta);
      ta.select();
      const ok = doc.execCommand('copy');
      ta.remove();
      return ok;
    } catch (_) { return false; }
  }

  async function shareLink(url, code) {
    try {
      if (global.navigator && typeof navigator.share === 'function') {
        await navigator.share({ title: 'TallyIt Live Table', text: 'Join live table ' + code, url: url });
        return;
      }
    } catch (_) {}
    await copyText(url);
  }

  function onHostClick(e) {
    const t = e.target.closest && e.target.closest('[data-lt]');
    if (!t) {
      if (e.target && e.target.id === 'lt-host-sheet') closeHostSheet();
      return;
    }
    const k = t.getAttribute('data-lt');
    if (k === 'close' || k === 'done') { closeHostSheet(); return; }
    if (k === 'retry') { openHost(); return; }
    if (!host) return;
    const url = joinUrl(host.code);
    if (k === 'copy') {
      copyText(url).then((ok) => {
        const fine = byId('lt-host-fine');
        if (fine) fine.textContent = ok ? 'Link copied' : 'Could not copy';
      });
      return;
    }
    if (k === 'share') { shareLink(url, host.code); return; }
    if (k === 'end') { endHost(true); }
  }

  function subscribeHost(roomId) {
    const client = sb();
    if (!client || typeof client.channel !== 'function' || !roomId) return;
    try {
      if (hostChannel && typeof client.removeChannel === 'function') client.removeChannel(hostChannel);
    } catch (_) {}
    try {
      hostChannel = client.channel(channelName(roomId), { config: { presence: { key: 'host' }, broadcast: { self: false } } });
      hostChannel.on('presence', { event: 'sync' }, () => {
        try {
          const state = hostChannel.presenceState ? hostChannel.presenceState() : {};
          let n = 0;
          Object.keys(state || {}).forEach((k) => { if (k !== 'host') n += (state[k] || []).length || 1; });
          watchers = n;
          presenceOn = true;
          if (byId('lt-host-sheet') && !byId('lt-host-sheet').hidden) paintHost();
        } catch (_) {}
      });
      hostChannel.subscribe((st) => {
        presenceOn = st === 'SUBSCRIBED';
        if (presenceOn && hostChannel.track) {
          try { hostChannel.track({ role: 'host' }); } catch (_) {}
        }
      });
    } catch (_) {
      hostChannel = null;
      presenceOn = false;
    }
  }

  function broadcastSnap(snap) {
    if (!hostChannel || !host) return;
    try {
      hostChannel.send({ type: 'broadcast', event: 'snapshot', payload: { snapshot: snap, status: host.status, version: host.version } });
    } catch (_) {}
  }

  let hostOpening = false;

  async function openHost() {
    const g = currentGame();
    if (!g) return;
    if (hostOpening) return;
    hostOpening = true;
    resetCopyState();
    ensureHostSheet();
    setHostMode('loading');
    showHostSheet();
    const sid = sessionIdOf(g);
    const snap = buildSnapshot(g, describeFn());
    try {
      const res = await rpc('live_table_create', { p_session_id: sid, p_game_type: String(g.type || 'other'), p_snapshot: snap });
      const sheet = byId('lt-host-sheet');
      if (!sheet || sheet.hidden) return;
      if (res.error || !res.data) {
        setHostMode('error');
        showHostSheet();
        return;
      }
      const data = res.data;
      host = {
        roomId: data.room_id,
        code: data.code,
        status: data.status || 'open',
        version: data.version || 1,
        sessionId: sid,
        expiresAt: data.expires_at
      };
      writeStore(host);
      subscribeHost(host.roomId);
      paintHost();
      schedulePublish();
    } finally {
      hostOpening = false;
    }
  }

  function schedulePublish() {
    if (!host || host.status === 'ended') return;
    if (publishTimer) global.clearTimeout(publishTimer);
    publishTimer = global.setTimeout(() => { publishTimer = 0; publishNow(); }, DEBOUNCE_MS);
  }

  async function publishNow() {
    if (!host || host.status === 'ended') return;
    const g = currentGame();
    if (!g) return;
    if (sessionIdOf(g) && host.sessionId && sessionIdOf(g) !== host.sessionId) return;
    const snap = buildSnapshot(g, describeFn());
    const res = await rpc('live_table_publish', { p_room_id: host.roomId, p_snapshot: snap, p_status: 'open' });
    if (res.data && res.data.version) host.version = res.data.version;
    writeStore(host);
    broadcastSnap(snap);
  }

  async function endHost(fromButton) {
    if (!host) { closeHostSheet(); return; }
    const g = currentGame();
    const snap = g ? buildSnapshot(g, describeFn()) : (host.lastSnap || sanitizeSnapshot({ status: 'ended' }));
    snap.status = 'ended';
    snap.roundLabel = snap.roundLabel || 'Final';
    await rpc('live_table_end', { p_room_id: host.roomId, p_final_snapshot: snap });
    host.status = 'ended';
    host.lastSnap = snap;
    writeStore(host);
    broadcastSnap(snap);
    if (fromButton) paintHost();
    else {
      closeHostSheet();
      host = null;
      writeStore(null);
    }
  }

  function onPersist(game) {
    if (!host || host.status === 'ended') return;
    if (!game) return;
    const sid = sessionIdOf(game);
    if (host.sessionId && sid && sid !== host.sessionId) return;
    schedulePublish();
  }

  function onGameLogged(record) {
    if (!host) return;
    const snap = buildSnapshot(record || currentGame() || {}, describeFn());
    snap.status = 'ended';
    snap.roundLabel = 'Final';
    rpc('live_table_end', { p_room_id: host.roomId, p_final_snapshot: snap }).then(() => {
      broadcastSnap(snap);
      host = null;
      writeStore(null);
      closeHostSheet();
    });
  }

  function onGameDeleted() {
    if (!host) return;
    endHost(false);
  }

  function ensureGuest() {
    let el = byId('lt-guest');
    if (el) return el;
    el = doc.createElement('main');
    el.id = 'lt-guest';
    el.className = 'lt-guest';
    el.hidden = true;
    el.setAttribute('data-game', 'other');
    el.innerHTML =
      '<div class="lt-guest-art" aria-hidden="true"></div>' +
      '<div class="lt-guest-wrap">' +
        '<header class="lt-guest-head">' +
          '<div class="lt-brand-row">' +
            '<div class="lt-mark" aria-hidden="true"></div>' +
            '<p class="lt-brand">TallyIt</p>' +
          '</div>' +
          '<span class="lt-pill is-live" id="lt-guest-pill">LIVE</span>' +
        '</header>' +
        '<div class="lt-guest-live" id="lt-guest-live">' +
          '<p class="lt-kicker" id="lt-guest-kicker">Live Table</p>' +
          '<h1 class="lt-hero" id="lt-guest-hero">Live Scores</h1>' +
          '<p class="lt-round" id="lt-guest-round"></p>' +
          '<div class="lt-frost">' +
            '<span id="lt-guest-watch">Updating live</span>' +
            '<span id="lt-guest-code"></span>' +
          '</div>' +
          '<ol class="lt-board" id="lt-guest-board"></ol>' +
          '<section class="lt-info" id="lt-guest-actions">' +
            '<h2>Scores update on their own</h2>' +
            '<p>Keep this page open or check back anytime — scores sync live from the host.</p>' +
            '<button type="button" class="lt-save" data-ltg="save">Save to my History</button>' +
            '<p class="lt-save-hint" id="lt-save-hint">Available when the game ends</p>' +
          '</section>' +
        '</div>' +
        '<section class="lt-error" id="lt-guest-error" hidden>' +
          '<h1>This live table has ended or wasn\'t found</h1>' +
          '<a class="lt-save" href="https://tallyit.fun/">Go to TallyIt</a>' +
        '</section>' +
        '<p class="lt-foot">Just watching · No account needed</p>' +
      '</div>';
    doc.body.appendChild(el);
    el.addEventListener('click', onGuestClick);
    return el;
  }

  function showGuestShell() {
    const login = byId('login-view');
    const app = byId('app-shell');
    if (login) {
      login.hidden = true;
      login.classList.add('auth-hidden');
      login.style.setProperty('display', 'none', 'important');
    }
    if (app) {
      app.hidden = true;
      app.classList.add('auth-hidden', 'hidden');
      app.style.setProperty('display', 'none', 'important');
    }
    const g = ensureGuest();
    g.hidden = false;
    doc.body.classList.add('lt-guest-on');
    applyLiveTheme(g, g.getAttribute('data-game') || 'other');
    applyLiveTheme(doc.body, g.getAttribute('data-game') || 'other');
  }

  function paintGuest(payload) {
    showGuestShell();
    const err = byId('lt-guest-error');
    const live = byId('lt-guest-live');
    const board = byId('lt-guest-board');
    const saveBtn = doc.querySelector('[data-ltg="save"]');
    const hint = byId('lt-save-hint');
    if (!payload) {
      if (err) err.hidden = false;
      if (live) live.hidden = true;
      if (board) board.innerHTML = '';
      const pill = byId('lt-guest-pill');
      if (pill) { pill.hidden = true; pill.classList.remove('is-live', 'is-final'); }
      return;
    }
    if (err) err.hidden = true;
    if (live) live.hidden = false;
    const pillOn = byId('lt-guest-pill');
    if (pillOn) pillOn.hidden = false;
    const snap = sanitizeSnapshot(payload.snapshot || payload);
    const gameId = snap.gameType || payload.game_type || payload.gameType || '';
    applyLiveTheme(byId('lt-guest'), gameId);
    applyLiveTheme(doc.body, gameId);
    const ended = (payload.status || snap.status) === 'ended';
    const kicker = byId('lt-guest-kicker');
    const hero = byId('lt-guest-hero');
    const pill = byId('lt-guest-pill');
    const codeEl = byId('lt-guest-code');
    const round = byId('lt-guest-round');
    const watch = byId('lt-guest-watch');
    const gameName = snap.gameTitle || 'Game';
    if (kicker) kicker.textContent = 'Live Table · ' + gameName;
    if (hero) hero.textContent = gameId === 'skyjo' ? 'SKYJO' : (ended ? 'Final Scores' : 'Live Scores');
    if (pill) {
      pill.textContent = ended ? 'FINAL' : 'LIVE';
      pill.classList.toggle('is-live', !ended);
      pill.classList.toggle('is-final', ended);
    }
    if (codeEl) codeEl.textContent = 'Table code ' + (payload.code || '');
    if (round) {
      round.hidden = false;
      round.textContent = snap.roundLabel || (ended ? 'Final' : 'In progress');
    }
    if (watch) watch.textContent = ended ? 'Final standings' : 'Updating live';
    const scores = snap.players.map((p) => Number(p.score) || 0);
    const leadScore = scores.length ? Math.max.apply(null, scores.map(Math.abs)) : 0;
    const minScore = scores.length ? Math.min.apply(null, scores) : 0;
    const lead = snap.players.find((p) => p.place === 1);
    const lowWins = !!(lead && scores.length > 1 && lead.score === minScore && lead.score !== Math.max.apply(null, scores));
    if (board) {
      board.innerHTML = snap.players.map((p) => {
        const prev = lastScores[p.name];
        const changed = prev != null && Number(prev) !== Number(p.score);
        lastScores[p.name] = p.score;
        const leadCls = p.place === 1 ? ' is-lead' : '';
        const flash = changed ? ' is-changed' : '';
        let pct = 0;
        if (lowWins) {
          const span = Math.max.apply(null, scores) - minScore;
          pct = span <= 0 ? 100 : Math.round(((Math.max.apply(null, scores) - p.score) / span) * 100);
        } else {
          pct = leadScore <= 0 ? 0 : Math.round((Math.abs(p.score) / leadScore) * 100);
        }
        pct = Math.max(8, Math.min(100, pct || 8));
        return '<li class="lt-row' + leadCls + flash + '">' +
          '<span class="lt-place">' + (p.place || '') + '</span>' +
          '<span class="lt-name"></span>' +
          '<span class="lt-score">' + p.score + '</span>' +
          '<span class="lt-bar" aria-hidden="true"><span style="width:' + pct + '%"></span></span>' +
          '</li>';
      }).join('');
      const names = board.querySelectorAll('.lt-name');
      snap.players.forEach((p, i) => { if (names[i]) names[i].textContent = p.name; });
      board.removeAttribute('aria-busy');
      board.removeAttribute('aria-label');
    }
    if (saveBtn) {
      saveBtn.disabled = !ended;
      saveBtn.textContent = 'Save to my History';
    }
    if (hint) hint.hidden = !!ended;
    guestState = { payload: payload, snap: snap, ended: ended };
  }

  async function fetchJoin(code) {
    const res = await rpc('live_table_join', { p_code: code });
    if (res.error || !res.data || !res.data.room_id) return null;
    return res.data;
  }

  function subscribeGuest(roomId) {
    const client = sb();
    if (!client || typeof client.channel !== 'function' || !roomId) return;
    try {
      if (guestChannel && typeof client.removeChannel === 'function') client.removeChannel(guestChannel);
    } catch (_) {}
    try {
      guestChannel = client.channel(channelName(roomId), { config: { presence: { key: 'guest-' + Math.random().toString(36).slice(2, 8) } } });
      guestChannel.on('broadcast', { event: 'snapshot' }, (msg) => {
        const payload = msg && (msg.payload || msg);
        if (!payload) return;
        const next = Object.assign({}, guestState && guestState.payload, {
          snapshot: payload.snapshot || payload,
          status: payload.status || (payload.snapshot && payload.snapshot.status) || 'open',
          version: payload.version
        });
        paintGuest(next);
      });
      guestChannel.subscribe((st) => {
        if (st === 'SUBSCRIBED' && guestChannel.track) {
          try { guestChannel.track({ role: 'guest' }); } catch (_) {}
        }
      });
    } catch (_) { guestChannel = null; }
  }

  async function pollGuest(code) {
    const data = await fetchJoin(code);
    if (!data) { paintGuest(null); return; }
    paintGuest(data);
    if (data.room_id) subscribeGuest(data.room_id);
  }

  function guestBoardSkeleton() {
    const row = '<li class="lt-row lt-skel" aria-hidden="true"><span class="lt-place"></span><span class="lt-name"><span class="lt-skel-bar"></span></span><span class="lt-score"><span class="lt-skel-pill"></span></span><span class="lt-bar"><span></span></span></li>';
    return row + row + row;
  }

  function paintGuestSkeletons() {
    const board = byId('lt-guest-board');
    if (!board || board.querySelector('.lt-row:not(.lt-skel)')) return;
    board.innerHTML = guestBoardSkeleton();
    board.setAttribute('aria-busy', 'true');
    board.setAttribute('aria-label', 'Loading scores');
  }

  function startGuest(code) {
    showGuestShell();
    const norm = normalizeCode(code);
    const codeEl = byId('lt-guest-code');
    if (codeEl) codeEl.textContent = isValidCode(norm) ? ('Table code ' + norm) : '';
    if (!isValidCode(norm)) { paintGuest(null); return; }
    paintGuestSkeletons();
    pollGuest(norm);
    if (pollTimer) global.clearInterval(pollTimer);
    pollTimer = global.setInterval(() => { pollGuest(norm); }, POLL_MS);
    doc.addEventListener('visibilitychange', () => {
      if (doc.visibilityState === 'visible') pollGuest(norm);
    });
  }

  function currentUserId() {
    try {
      if (global.ScoreAuth && ScoreAuth.getUser) return null;
    } catch (_) {}
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (/^sb-[a-z0-9]+-auth-token$/.test(k)) {
          const v = JSON.parse(localStorage.getItem(k) || 'null');
          if (v && v.user && v.user.id) return v.user.id;
        }
      }
    } catch (_) {}
    return null;
  }

  function saveHistoryLocal(rec) {
    try {
      const raw = localStorage.getItem('gst_cache');
      const cache = raw ? JSON.parse(raw) : { players: [], history: [] };
      cache.history = Array.isArray(cache.history) ? cache.history : [];
      cache.history.unshift(rec);
      cache.pendingSync = true;
      cache.updatedAt = new Date().toISOString();
      localStorage.setItem('gst_cache', JSON.stringify(cache));
      return true;
    } catch (_) { return false; }
  }

  async function onGuestClick(e) {
    const t = e.target.closest && e.target.closest('[data-ltg]');
    if (!t) return;
    if (t.getAttribute('data-ltg') !== 'save') return;
    if (!guestState || !guestState.snap || !guestState.ended) return;
    const rec = historyRecordFromSnapshot(guestState.snap, guestState.payload && guestState.payload.code);
    const uid = currentUserId();
    if (!uid) {
      try { sessionStorage.setItem(PENDING_SAVE_KEY, JSON.stringify(rec)); } catch (_) {}
      const login = byId('login-view');
      const guest = byId('lt-guest');
      if (guest) guest.hidden = true;
      if (login) {
        login.dataset.ltSave = '1';
        login.hidden = false;
        login.classList.remove('auth-hidden');
        login.classList.add('active');
        login.style.display = 'flex';
      }
      doc.body.classList.remove('lt-guest-on');
      doc.body.removeAttribute('data-game');
      return;
    }
    saveHistoryLocal(rec);
    t.textContent = 'Saved to History';
    t.disabled = true;
  }

  function maybeFinishPendingSave() {
    try {
      const raw = sessionStorage.getItem(PENDING_SAVE_KEY);
      if (!raw) return;
      const rec = JSON.parse(raw);
      if (rec && currentUserId()) {
        saveHistoryLocal(rec);
        sessionStorage.removeItem(PENDING_SAVE_KEY);
      }
    } catch (_) {}
  }

  function isLiveJoinVisit() {
    return hasJoinParam(global.location && global.location.href);
  }

  function mountGuestIfNeeded() {
    if (!isLiveJoinVisit()) return false;
    const code = joinCodeFromUrl(global.location.href) || '';
    startGuest(code);
    return true;
  }

  const api = Object.assign({}, PURE, {
    openHost, closeHostSheet, onPersist, onGameLogged, onGameDeleted,
    mountGuestIfNeeded, isLiveJoinVisit, startGuest, paintGuest, maybeFinishPendingSave,
    getHost: () => host
  });
  global.TallyItLiveTable = api;

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', maybeFinishPendingSave);
  else maybeFinishPendingSave();
})(typeof window !== 'undefined' ? window : globalThis);

/* TallyIt v57 - one-tap Rematch from History detail. window.TallyItRematch
   Builds a fresh start payload from a finished game: same type, version/mode,
   and players in order with linked user_ids. Scores, timer, dice stats, and
   any generated Catan board are never copied. Aeon's End stays on Setup
   because each mage and the nemesis still have to be picked. */
(function (global) {
  'use strict';

  const PLAYABLE = ['catan', 'flip7', 'carcassonne', 'nertz', 'rummikub', '7wonders', 'hearts', 'ohhell', 'qwirkle', 'spoons', 'aeonsend', 'backgammon', 'tickettoride', 'terraformingmars', 'euchre', 'wingspan', 'harmonies', 'cascadia', 'azul', 'yahtzee', 'liarsdice', 'betweentwocities', 'betweentwocastles', 'wyrmspan', 'viticulture', 'libertalia', 'skyjo', 'other'];
  const NAMES = {
    catan: 'Catan', flip7: 'Flip 7', carcassonne: 'Carcassonne', nertz: 'Nertz', rummikub: 'Rummikub',
    '7wonders': '7 Wonders', hearts: 'Hearts', ohhell: 'Oh Hell', qwirkle: 'Qwirkle', spoons: 'Spoons',
    aeonsend: "Aeon's End", backgammon: 'Backgammon', tickettoride: 'Ticket to Ride',
    terraformingmars: 'Terraforming Mars', euchre: 'Euchre', wingspan: 'Wingspan', harmonies: 'Harmonies', cascadia: 'Cascadia', azul: 'Azul', yahtzee: 'Yahtzee', liarsdice: "Liar's Dice", betweentwocities: 'Between Two Cities', betweentwocastles: 'Between Two Castles', wyrmspan: 'Wyrmspan', viticulture: 'Viticulture', libertalia: 'Libertalia', other: 'Custom'
  };

  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function gameType(rec) {
    const t = String((rec && (rec.type || rec.game_type || rec.game_key || rec.gameKey)) || '').trim();
    if (t === 'custom') return 'other';
    return t;
  }
  function isPlayable(rec) { return PLAYABLE.indexOf(gameType(rec)) >= 0; }
  function gameName(type) { return NAMES[type] || 'Game'; }
  function uidOf(p) { return (p && (p.userId || p.user_id)) || null; }
  function nameOf(p) {
    if (p == null) return '';
    if (typeof p === 'string') return String(p).trim();
    return String(p.name || p.display_name || p.displayName || '').trim();
  }
  function seatOf(p, selfId) {
    const name = nameOf(p);
    if (!name) return null;
    const userId = typeof p === 'object' ? uidOf(p) : null;
    const isSelf = !!(p && p.isSelf) || !!(selfId && userId && String(userId) === String(selfId));
    const o = { name: name, userId: userId, user_id: userId };
    if (isSelf) o.isSelf = true;
    if (p && (p.handle || p.friendCode || p.friend_code)) o.handle = p.handle || p.friendCode || p.friend_code;
    if (p && (p.avatar || p.avatar_url)) o.avatar = p.avatar || p.avatar_url;
    if (p && (p.displayName || p.display_name)) o.displayName = p.displayName || p.display_name;
    return o;
  }
  function seatsFromRecord(rec, selfId) {
    const raw = (rec && (rec.players || rec.participants || rec.game_participants)) || [];
    const out = [];
    (Array.isArray(raw) ? raw : []).forEach((p) => {
      if (p && typeof p === 'object') {
        const team = p.partners || p.members;
        if (Array.isArray(team) && team.length) {
          team.forEach((m) => { const s = seatOf(m, selfId); if (s) out.push(s); });
          return;
        }
      }
      const s = seatOf(p, selfId);
      if (s) out.push(s);
    });
    return out;
  }
  function versionOf(rec) {
    if (!rec) return '';
    const v = rec.version || (rec.payload && rec.payload.version) || rec.v22VariationName || '';
    return String(v || '').trim();
  }
  function nertzModeOf(rec) {
    if (!rec) return 'solo';
    if (rec.nertzMode === 'teams' || rec.nertz_mode === 'teams') return 'teams';
    const players = rec.players || [];
    if (players.some((p) => p && (p.isTeam || (Array.isArray(p.partners) && p.partners.length) || (Array.isArray(p.members) && p.members.length)))) return 'teams';
    return 'solo';
  }
  function nertzTeamsOf(rec, selfId) {
    if (nertzModeOf(rec) !== 'teams') return null;
    return (rec.players || []).map((t) => {
      const members = (t && (t.partners || t.members)) || [];
      return {
        name: nameOf(t) || 'Team',
        partners: members.map((m) => seatOf(m, selfId)).filter(Boolean)
      };
    }).filter((t) => t.partners.length);
  }
  function needsSetup(type) { return type === 'aeonsend'; }

  function buildPayload(rec, opts) {
    opts = opts || {};
    const type = gameType(rec);
    if (!isPlayable(rec)) return { ok: false, error: 'unsupported' };
    const selfId = opts.selfId || null;
    const players = seatsFromRecord(rec, selfId);
    if (!players.length) return { ok: false, error: 'no_players' };
    const version = versionOf(rec);
    const payload = {
      ok: true,
      type: type,
      gameName: gameName(type),
      version: version,
      players: players,
      nertzMode: type === 'nertz' ? nertzModeOf(rec) : null,
      nertzTeams: type === 'nertz' ? nertzTeamsOf(rec, selfId) : null,
      needsSetup: needsSetup(type),
      houseRules: rec.houseRules ? clone(rec.houseRules) : null,
      v22VariationKey: rec.v22VariationKey || null,
      v22VariationName: rec.v22VariationName || null,
      lowWins: typeof rec.lowWins === 'boolean' ? rec.lowWins : null,
      target: rec.target != null ? rec.target : (rec.payload && rec.payload.target) || null
    };
    return payload;
  }

  // Fresh session shape used by tests: never copies scores, rounds, timer, dice, or board.
  function freshSession(payload, nowIso) {
    const p = payload && payload.ok ? payload : payload;
    if (!p || !p.type) return null;
    const startTime = nowIso || new Date().toISOString();
    return {
      type: p.type,
      version: p.version || null,
      startTime: startTime,
      endTime: null,
      winner: null,
      players: (p.players || []).map((pt) => {
        const row = { name: pt.name, score: 0 };
        if (pt.userId || pt.user_id) row.userId = pt.userId || pt.user_id;
        if (pt.isSelf) row.isSelf = true;
        return row;
      }),
      rounds: [],
      duration_seconds: 0,
      meta: {},
      diceStats: null,
      catanBoard: null
    };
  }

  const PURE = {
    PLAYABLE, NAMES, gameType, isPlayable, gameName, seatsFromRecord, versionOf,
    nertzModeOf, nertzTeamsOf, needsSetup, buildPayload, freshSession
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = PURE;

  const doc = global.document;
  if (!doc || !doc.createElement) return;

  const STYLE_ID = 'tt-rematch-css';
  const CSS = [
    '.tt-rematch-wrap{margin:14px 0 4px}',
    '#v26-hist-sheet .tt-rematch-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:48px;padding:0 16px;',
    'border-radius:12px;border:1px solid var(--v26-accent,#f4f1ea);background:var(--v26-accent,#f4f1ea);color:var(--v26-accent-ink,#0c0d10);font-family:inherit;font-size:16px;font-weight:700;line-height:1;cursor:pointer}',
    '.tt-rematch-btn:active{transform:translateY(1px)}',
    '.tt-rematch-btn svg{width:20px;height:20px;flex:none}',
    '#v26-hist-sheet[data-mode="edit"] .tt-rematch-wrap,#v26-hist-sheet[data-mode="review"] .tt-rematch-wrap{display:none}'
  ].join('');

  function ensureCss() {
    if (doc.getElementById(STYLE_ID)) return;
    const s = doc.createElement('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    doc.head.appendChild(s);
  }

  function selfId() {
    try {
      const E = global.TallyItV26HistoryEngine;
      const u = E && E.user && E.user();
      return u && (u.id || u.user_id) || null;
    } catch (_) { return null; }
  }

  function currentRecord() {
    try {
      const H = global.TallyItV26History;
      const st = H && H._state && H._state();
      if (st && st.data && st.data.ok && st.data.record) return st.data.record;
    } catch (_) {}
    return null;
  }

  function btnHtml() {
    return '<div class="tt-rematch-wrap"><button type="button" class="tt-rematch-btn" data-tt-rematch="1" aria-label="Rematch">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/></svg><span>Rematch</span></button></div>';
  }

  function decorate(root) {
    const host = root || doc.getElementById('v26-hist-sheet');
    if (!host || host.hidden) return;
    if (host.getAttribute('data-mode') && host.getAttribute('data-mode') !== 'view') return;
    if (host.querySelector('[data-tt-rematch]')) return;
    const rec = currentRecord();
    if (!rec || !isPlayable(rec)) return;
    const payload = buildPayload(rec, { selfId: selfId() });
    if (!payload.ok) return;
    const head = host.querySelector('.v26-hist-head');
    if (!head || !head.parentNode) return;
    head.insertAdjacentHTML('afterend', btnHtml());
  }

  function closeHistory() {
    try { if (global.TallyItV26History && TallyItV26History.close) TallyItV26History.close(); } catch (_) {}
  }

  function restoreNertzTeams(payload) {
    if (!payload || payload.type !== 'nertz' || payload.nertzMode !== 'teams') return;
    try {
      const st = global.ScoreTracker && ScoreTracker.getState && ScoreTracker.getState();
      const g = st && st.currentGame;
      const N = global.NertzLogic;
      if (!g || !N || typeof N.nzSetMode !== 'function') return;
      N.nzSetMode(g, 'teams', { groupMembers: g.nzRoster || payload.players });
      if (payload.nertzTeams && payload.nertzTeams.length && Array.isArray(g.players)) {
        payload.nertzTeams.forEach((team, i) => {
          if (!g.players[i] || !team.partners) return;
          g.players[i].partners = team.partners.map((p) => ({ name: p.name, userId: p.userId || null, isSelf: !!p.isSelf }));
          if (team.name) g.players[i].name = team.name;
        });
      }
      if (ScoreTracker.persistActive) ScoreTracker.persistActive();
      if (typeof global.renderNertz === 'function') global.renderNertz();
    } catch (_) {}
  }

  function freshCatanBoard(payload) {
    if (!payload || payload.type !== 'catan') return;
    try {
      const Board = global.TallyItCatanBoard;
      const Logged = global.TallyItCatanLogged;
      const st = global.ScoreTracker && ScoreTracker.getState && ScoreTracker.getState();
      const g = st && st.currentGame;
      if (!Board || typeof Board.generateBoard !== 'function' || !g) return;
      const size = /5-6|56/.test(String(payload.version || g.version || '')) ? '56' : '34';
      const board = Board.generateBoard({ size: size, mode: 'balanced' });
      if (Logged && typeof Logged.attachToGame === 'function') Logged.attachToGame(g, board);
      else {
        g.meta = Object.assign({}, g.meta || {}, { catanBoard: board });
      }
      if (g.meta) { delete g.meta.diceStats; }
      if (ScoreTracker.persistActive) ScoreTracker.persistActive();
    } catch (_) {}
  }

  function clearCarriedStats() {
    try {
      const st = global.ScoreTracker && ScoreTracker.getState && ScoreTracker.getState();
      const g = st && st.currentGame;
      if (!g) return;
      (g.players || []).forEach((p) => { if (p) p.score = 0; });
      g.rounds = [];
      g.winner = null;
      g.endTime = null;
      g.duration_seconds = 0;
      if (g.meta) {
        delete g.meta.diceStats;
        delete g.meta.duration_seconds;
      }
      if (global.TallyItGameTimer && typeof TallyItGameTimer.clearSession === 'function') {
        try { TallyItGameTimer.clearSession(g.sessionId || g.id); } catch (_) {}
      }
      if (typeof global.resetDiceRolls === 'function') {
        try { global.resetDiceRolls(); } catch (_) {}
      }
    } catch (_) {}
  }

  function start(rec) {
    const payload = buildPayload(rec || currentRecord(), { selfId: selfId() });
    if (!payload.ok) return payload;
    closeHistory();
    const apply = (global.ScoreTracker && ScoreTracker.applyRematchSetup) || global.applyRematchSetup;
    if (typeof apply !== 'function') return { ok: false, error: 'unavailable' };
    const applied = apply({ type: payload.type, version: payload.version, players: payload.players });
    if (!applied) return { ok: false, error: 'setup_failed' };
    if (payload.needsSetup) return { ok: true, started: false, payload: payload };
    let game = null;
    try { game = typeof global.startGame === 'function' ? global.startGame() : null; } catch (_) { game = null; }
    if (!game) return { ok: true, started: false, payload: payload };
    clearCarriedStats();
    restoreNertzTeams(payload);
    freshCatanBoard(payload);
    try { if (global.ScoreTracker && ScoreTracker.persistActive) ScoreTracker.persistActive(); } catch (_) {}
    return { ok: true, started: true, payload: payload, game: game };
  }

  function onClick(e) {
    const btn = e.target && e.target.closest && e.target.closest('[data-tt-rematch]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    start(currentRecord());
  }

  function init() {
    ensureCss();
    doc.addEventListener('click', onClick, true);
    const kick = () => { try { decorate(); } catch (_) {} };
    if (global.MutationObserver) {
      const obs = new MutationObserver(kick);
      obs.observe(doc.body, { childList: true, subtree: true });
    }
    kick();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init, { once: true });
  else init();

  global.TallyItRematch = {
    buildPayload, freshSession, start, decorate, isPlayable, PLAYABLE, pure: PURE
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* ==========================================================================
   TallyIt — Wyrmspan end-of-game scoring (window.WyrmspanLogic + module.exports)
   Pure functions: every mutator returns { ok, state, error } and leaves the
   input untouched. Highest total wins. Tied leaders break on visible dragons.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'wyrmspan';
  const MIN_PLAYERS = 1;
  const MAX_PLAYERS = 5;
  const DEFAULT_PLAYERS = 2;
  const MAX_SCORE = 999;
  const CATEGORIES = [
    { key: 'guild', label: 'Dragon Guild' },
    { key: 'dragons', label: 'Dragons' },
    { key: 'abilities', label: 'End-Game Abilities' },
    { key: 'eggs', label: 'Eggs' },
    { key: 'cached', label: 'Cached Resources' },
    { key: 'tucked', label: 'Tucked Cards' },
    { key: 'objectives', label: 'Public Objectives' },
    { key: 'leftovers', label: 'Coins & Items' }
  ];
  const ALL_KEYS = CATEGORIES.map((c) => c.key);
  const CAT_BY_KEY = {};
  CATEGORIES.forEach((c) => { CAT_BY_KEY[c.key] = c; });

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nameOf(p) { return typeof p === 'string' ? p : (p && (p.name || p.display_name)) || ''; }
  function fail(state, error) { return { ok: false, state: state, error: error }; }
  function ok(state) { return { ok: true, state: state, error: null }; }
  function int(v) { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? n : NaN; }
  function clampScore(v) {
    const n = int(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(MAX_SCORE, n));
  }

  function snapshot(state) {
    const s = clone(state);
    delete s.undoStack;
    return s;
  }
  function pushUndo(state) {
    const next = clone(state);
    next.undoStack = (state.undoStack || []).concat([snapshot(state)]);
    if (next.undoStack.length > 80) next.undoStack = next.undoStack.slice(-80);
    return next;
  }

  function leftoverVp(coins, items) {
    const c = Math.max(0, int(coins) || 0);
    const i = Math.max(0, int(items) || 0);
    return c + Math.floor(i / 4);
  }

  function emptyPlayer(name) {
    const row = { name: name, score: 0, visibleDragons: 0, coins: 0, items: 0 };
    ALL_KEYS.forEach((k) => { row[k] = 0; });
    return row;
  }

  function playerTotal(state, playerIndex) {
    const p = state && state.players && state.players[playerIndex];
    if (!p) return 0;
    return ALL_KEYS.reduce((s, k) => s + clampScore(p[k]), 0);
  }

  function refreshScores(state) {
    state.players.forEach((p, i) => { p.score = playerTotal(state, i); });
    const ranked = standings(state);
    const names = ranked.filter((r) => r.isWinner).map((r) => r.name);
    state.winner = names.join(', ');
    state.winnerNames = names;
    return state;
  }

  function seatIndex(state, playerIndex) {
    const idx = Number(playerIndex);
    if (!state || !Number.isInteger(idx) || idx < 0 || idx >= state.players.length) return -1;
    return idx;
  }

  function createGame(players, opts) {
    opts = opts || {};
    const src = Array.isArray(players) ? players : [];
    if (src.length < MIN_PLAYERS || src.length > MAX_PLAYERS) {
      return fail(null, 'Wyrmspan needs 1 to 5 players');
    }
    const names = src.map((p, i) => String(nameOf(p) || '').trim() || ('Player ' + (i + 1)));
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return fail(null, 'Duplicate player name');
    const state = {
      id: opts.id || null,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: opts.version || 'Base Game',
      startTime: opts.startTime || new Date().toISOString(),
      endTime: null,
      target: null,
      lowWins: false,
      winner: null,
      winnerNames: [],
      selected: 0,
      players: src.map((p, i) => {
        const row = emptyPlayer(names[i]);
        if (p && typeof p === 'object') {
          if (p.userId) row.userId = p.userId;
          if (p.isSelf) row.isSelf = true;
        }
        return row;
      }),
      rounds: [],
      undoStack: []
    };
    return ok(refreshScores(state));
  }

  function normalizePlayer(src, fallbackName) {
    const raw = src && typeof src === 'object' ? src : { name: src };
    const row = emptyPlayer(String(nameOf(raw) || fallbackName || 'Player').trim() || 'Player');
    ALL_KEYS.forEach((k) => { row[k] = clampScore(raw[k]); });
    row.visibleDragons = clampScore(raw.visibleDragons);
    row.coins = clampScore(raw.coins);
    row.items = clampScore(raw.items);
    if (raw.userId) row.userId = raw.userId;
    if (raw.isSelf) row.isSelf = true;
    return row;
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return createGame(['Player 1', 'Player 2']);
    const names = Array.isArray(raw.players) ? raw.players : [];
    const started = createGame(names.length >= 1 ? names : ['Player 1', 'Player 2'], {
      id: raw.id, startTime: raw.startTime, version: raw.version
    });
    if (!started.ok) return started;
    const state = started.state;
    state.players = names.map((p, i) => normalizePlayer(p, 'Player ' + (i + 1)));
    if (Number.isInteger(raw.selected) && raw.selected >= 0 && raw.selected < state.players.length) {
      state.selected = raw.selected;
    }
    return ok(refreshScores(state));
  }

  function logAction(state, playerIndex, mode, detail) {
    state.rounds = (state.rounds || []).concat([{
      ts: new Date().toISOString(),
      by: playerIndex,
      mode: mode,
      detail: detail
    }]);
  }

  function setScore(state, playerIndex, key, value) {
    if (!state) return fail(state, 'No Wyrmspan game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    if (!CAT_BY_KEY[key]) return fail(state, 'Unknown Wyrmspan category');
    const n = int(value);
    if (!Number.isFinite(n) || n < 0) return fail(state, 'Score must be a whole number 0 or higher');
    if (n > MAX_SCORE) return fail(state, 'Score is too high');
    const next = pushUndo(state);
    next.players[idx][key] = n;
    next.selected = idx;
    logAction(next, idx, 'category', { key: key, value: n, who: next.players[idx].name });
    refreshScores(next);
    return ok(next);
  }

  function adjustScore(state, playerIndex, key, delta) {
    if (!state) return fail(state, 'No Wyrmspan game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    if (!CAT_BY_KEY[key]) return fail(state, 'Unknown Wyrmspan category');
    const cur = clampScore(state.players[idx][key]);
    const d = int(delta);
    if (!Number.isFinite(d)) return fail(state, 'Score change must be a number');
    return setScore(state, idx, key, Math.max(0, cur + d));
  }

  function setLeftovers(state, playerIndex, coins, items) {
    if (!state) return fail(state, 'No Wyrmspan game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const c = int(coins);
    const i = int(items);
    if (!Number.isFinite(c) || c < 0 || !Number.isFinite(i) || i < 0) {
      return fail(state, 'Coins and items must be whole numbers 0 or higher');
    }
    if (c > MAX_SCORE || i > MAX_SCORE) return fail(state, 'Score is too high');
    const next = pushUndo(state);
    next.players[idx].coins = c;
    next.players[idx].items = i;
    next.players[idx].leftovers = leftoverVp(c, i);
    next.selected = idx;
    logAction(next, idx, 'leftovers', { coins: c, items: i, value: next.players[idx].leftovers, who: next.players[idx].name });
    refreshScores(next);
    return ok(next);
  }

  function setVisibleDragons(state, playerIndex, value) {
    if (!state) return fail(state, 'No Wyrmspan game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const n = int(value);
    if (!Number.isFinite(n) || n < 0) return fail(state, 'Visible dragons must be a whole number 0 or higher');
    if (n > MAX_SCORE) return fail(state, 'Score is too high');
    const next = pushUndo(state);
    next.players[idx].visibleDragons = n;
    logAction(next, idx, 'tiebreak', { visibleDragons: n, who: next.players[idx].name });
    refreshScores(next);
    return ok(next);
  }

  function selectPlayer(state, playerIndex) {
    if (!state) return fail(state, 'No Wyrmspan game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const next = clone(state);
    next.selected = idx;
    return ok(next);
  }

  function canUndo(state) { return !!(state && Array.isArray(state.undoStack) && state.undoStack.length); }

  function undo(state) {
    if (!canUndo(state)) return fail(state, 'Nothing to undo');
    const next = clone(state);
    const prev = next.undoStack.pop();
    Object.keys(next).forEach((k) => { if (k !== 'undoStack') delete next[k]; });
    Object.assign(next, prev);
    next.undoStack = state.undoStack.slice(0, -1);
    refreshScores(next);
    return ok(next);
  }

  function leaderScore(state) {
    if (!state || !state.players || !state.players.length) return 0;
    return state.players.reduce((m, p, i) => Math.max(m, playerTotal(state, i)), 0);
  }

  function needsTiebreak(state) {
    if (!state || !Array.isArray(state.players) || state.players.length < 2) return false;
    const best = leaderScore(state);
    return state.players.filter((p, i) => playerTotal(state, i) === best).length > 1;
  }

  function standings(state) {
    if (!state || !Array.isArray(state.players)) return [];
    const rows = state.players.map((p, i) => ({
      index: i,
      name: p.name,
      score: playerTotal(state, i),
      visibleDragons: clampScore(p.visibleDragons),
      userId: p.userId || null
    }));
    const best = rows.reduce((m, r) => Math.max(m, r.score), 0);
    const leaders = rows.filter((r) => r.score === best);
    const dragonBreak = leaders.length > 1;
    const bestDragons = dragonBreak ? leaders.reduce((m, r) => Math.max(m, r.visibleDragons), 0) : 0;
    rows.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (dragonBreak && a.score === best && b.score === best && b.visibleDragons !== a.visibleDragons) {
        return b.visibleDragons - a.visibleDragons;
      }
      return a.index - b.index;
    });
    rows.forEach((r, k) => {
      if (k === 0) r.place = 1;
      else {
        const prev = rows[k - 1];
        const sameScore = r.score === prev.score;
        const sameDragons = !dragonBreak || r.score !== best || r.visibleDragons === prev.visibleDragons;
        r.place = (sameScore && sameDragons) ? prev.place : k + 1;
      }
      r.isWinner = r.score === best && (!dragonBreak || r.visibleDragons === bestDragons);
    });
    return rows;
  }

  function finish(state) {
    if (!state) return { ok: false, record: null, error: 'No Wyrmspan game' };
    const ranked = standings(state);
    const winners = ranked.filter((r) => r.isWinner).map((r) => r.name);
    const record = {
      id: state.id,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: state.version || 'Base Game',
      startTime: state.startTime,
      endTime: new Date().toISOString(),
      target: null,
      lowWins: false,
      winner: winners.join(', '),
      winnerNames: winners,
      players: state.players.map((p, i) => {
        const row = ranked.find((r) => r.index === i);
        const out = {
          name: p.name,
          score: playerTotal(state, i),
          place: row ? row.place : i + 1,
          isWinner: !!(row && row.isWinner),
          visibleDragons: clampScore(p.visibleDragons),
          coins: clampScore(p.coins),
          items: clampScore(p.items)
        };
        ALL_KEYS.forEach((k) => { out[k] = clampScore(p[k]); });
        if (p.userId) out.userId = p.userId;
        if (p.isSelf) out.isSelf = true;
        return out;
      }),
      rounds: clone(state.rounds || []),
      meta: {
        game_key: GAME_KEY,
        wyrmspan: {
          categories: ALL_KEYS.slice(),
          tiebreak: 'visibleDragons'
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  function recordToState(rec) {
    const names = (rec && rec.players) || [];
    const started = createGame(names.length >= 1 ? names : ['Player 1', 'Player 2'], {
      id: rec && rec.id,
      startTime: rec && rec.startTime,
      version: rec && rec.version
    });
    if (!started.ok) return started;
    return normalize({
      id: rec && rec.id,
      startTime: rec && rec.startTime,
      version: rec && rec.version,
      players: names
    });
  }

  const api = {
    GAME_KEY, MIN_PLAYERS, MAX_PLAYERS, DEFAULT_PLAYERS, MAX_SCORE,
    CATEGORIES, ALL_KEYS,
    leftoverVp, createGame, init: createGame, normalize,
    playerTotal, setScore, adjustScore, setLeftovers, setVisibleDragons,
    selectPlayer, canUndo, undo, needsTiebreak, standings, finish, recordToState
  };
  global.WyrmspanLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

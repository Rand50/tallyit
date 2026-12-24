/* ==========================================================================
   TallyIt — Viticulture: Essential Edition
   (window.ViticultureLogic + module.exports)
   Fast VP tracking. Default target 20 VP; optional Tuscany target 25 VP.
   Reaching the target starts the final year; scores may exceed the target.
   Highest VP wins. Ties break on Lira, then Cellar, then Grapes.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'viticulture';
  const MIN_PLAYERS = 1;
  const MAX_PLAYERS = 6;
  const DEFAULT_PLAYERS = 4;
  const TARGET_ESSENTIAL = 20;
  const TARGET_TUSCANY = 25;
  const MAX_VP = 99;
  const MAX_TIE = 99;
  const VP_STEPS = [-1, 1, 2, 3, 5];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nameOf(p) { return typeof p === 'string' ? p : (p && (p.name || p.display_name)) || ''; }
  function fail(state, error) { return { ok: false, state: state, error: error }; }
  function ok(state) { return { ok: true, state: state, error: null }; }
  function int(v) { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? n : NaN; }
  function clampVp(v) {
    const n = int(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(MAX_VP, n));
  }
  function clampTie(v) {
    if (v == null || v === '') return null;
    const n = int(v);
    if (!Number.isFinite(n)) return null;
    return Math.max(0, Math.min(MAX_TIE, n));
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

  function tuscanyOf(opts, houseRules) {
    if (opts && typeof opts.tuscany === 'boolean') return opts.tuscany;
    if (opts && Number(opts.target) === TARGET_TUSCANY) return true;
    if (houseRules && typeof houseRules.tuscany === 'boolean') return houseRules.tuscany;
    if (opts && /tuscany/i.test(String(opts.version || ''))) return true;
    return false;
  }
  function targetOf(tuscany) { return tuscany ? TARGET_TUSCANY : TARGET_ESSENTIAL; }

  function playerIndexOf(state, playerIndex) {
    const idx = Number(playerIndex);
    if (!state || !Number.isInteger(idx) || idx < 0 || idx >= state.players.length) return -1;
    return idx;
  }

  function topScore(state) {
    if (!state || !state.players || !state.players.length) return 0;
    return state.players.reduce((m, p) => Math.max(m, clampVp(p.score)), 0);
  }

  function tiedLeaders(state) {
    const best = topScore(state);
    if (best <= 0) return [];
    return (state.players || []).map((p, i) => ({ p: p, i: i })).filter((row) => clampVp(row.p.score) === best);
  }

  function tiebreakComplete(state) {
    const leaders = tiedLeaders(state);
    if (leaders.length < 2) return true;
    return leaders.every((row) => {
      const p = row.p;
      return p.lira != null && p.cellar != null && p.grapes != null;
    });
  }

  function comparePlayers(a, b, useTie) {
    if (b.score !== a.score) return b.score - a.score;
    if (useTie) {
      if ((b.lira || 0) !== (a.lira || 0)) return (b.lira || 0) - (a.lira || 0);
      if ((b.cellar || 0) !== (a.cellar || 0)) return (b.cellar || 0) - (a.cellar || 0);
      if ((b.grapes || 0) !== (a.grapes || 0)) return (b.grapes || 0) - (a.grapes || 0);
    }
    return a.index - b.index;
  }

  function standings(state) {
    if (!state || !Array.isArray(state.players)) return [];
    const useTie = tiedLeaders(state).length > 1 && tiebreakComplete(state);
    const rows = state.players.map((p, i) => ({
      index: i,
      name: p.name,
      score: clampVp(p.score),
      lira: p.lira == null ? null : clampTie(p.lira),
      cellar: p.cellar == null ? null : clampTie(p.cellar),
      grapes: p.grapes == null ? null : clampTie(p.grapes),
      userId: p.userId || null
    }));
    rows.sort((a, b) => comparePlayers(a, b, useTie));
    let place = 1;
    rows.forEach((r, k) => {
      if (k > 0) {
        const prev = rows[k - 1];
        const sameVp = r.score === prev.score;
        const sameTie = !useTie || (r.lira === prev.lira && r.cellar === prev.cellar && r.grapes === prev.grapes);
        if (!(sameVp && sameTie)) place = k + 1;
      }
      r.place = place;
      r.isWinner = r.place === 1;
    });
    return rows;
  }

  function finalYear(state) {
    if (!state) return false;
    const target = state.target || TARGET_ESSENTIAL;
    return (state.players || []).some((p) => clampVp(p.score) >= target);
  }

  function refreshScores(state) {
    state.players.forEach((p) => { p.score = clampVp(p.score); });
    state.finalYear = finalYear(state);
    const ranked = standings(state);
    const names = ranked.filter((r) => r.isWinner).map((r) => r.name);
    state.winner = names.join(', ');
    state.winnerNames = names;
    return state;
  }

  function createGame(players, opts) {
    opts = opts || {};
    const src = Array.isArray(players) ? players : [];
    if (src.length < MIN_PLAYERS || src.length > MAX_PLAYERS) {
      return fail(null, 'Viticulture needs 1 to 6 players');
    }
    const names = src.map((p, i) => String(nameOf(p) || '').trim() || ('Player ' + (i + 1)));
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return fail(null, 'Duplicate player name');
    const tuscany = tuscanyOf(opts, opts.houseRules);
    const target = targetOf(tuscany);
    const builtPlayers = src.map((p, i) => {
      const row = { name: names[i], score: 0, lira: null, cellar: null, grapes: null };
      if (p && typeof p === 'object') {
        if (p.userId) row.userId = p.userId;
        if (p.isSelf) row.isSelf = true;
      }
      return row;
    });
    const state = {
      id: opts.id || null,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: opts.version || (tuscany ? 'Tuscany' : 'Essential Edition'),
      startTime: opts.startTime || new Date().toISOString(),
      endTime: null,
      tuscany: tuscany,
      target: target,
      lowWins: false,
      winner: null,
      winnerNames: [],
      houseRules: { tuscany: tuscany },
      selectedPlayer: 0,
      finalYear: false,
      players: builtPlayers,
      rounds: [],
      undoStack: []
    };
    return ok(refreshScores(state));
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return createGame(['Player 1', 'Player 2', 'Player 3', 'Player 4']);
    const names = Array.isArray(raw.players) ? raw.players : [];
    const started = createGame(names.length >= 1 ? names : ['Player 1', 'Player 2'], {
      id: raw.id,
      startTime: raw.startTime,
      version: raw.version,
      tuscany: tuscanyOf(raw, raw.houseRules),
      houseRules: raw.houseRules
    });
    if (!started.ok) return started;
    const state = started.state;
    (raw.players || []).forEach((p, i) => {
      if (!state.players[i] || !p || typeof p !== 'object') return;
      state.players[i].score = clampVp(p.score);
      state.players[i].lira = clampTie(p.lira);
      state.players[i].cellar = clampTie(p.cellar);
      state.players[i].grapes = clampTie(p.grapes);
    });
    if (Number.isInteger(raw.selectedPlayer) && raw.selectedPlayer >= 0 && raw.selectedPlayer < state.players.length) {
      state.selectedPlayer = raw.selectedPlayer;
    }
    return ok(refreshScores(state));
  }

  function logAction(state, playerIndex, mode, detail) {
    state.rounds = (state.rounds || []).concat([{
      ts: new Date().toISOString(),
      playerIndex: playerIndex,
      mode: mode,
      detail: detail
    }]);
  }

  function setScore(state, playerIndex, value) {
    if (!state) return fail(state, 'No Viticulture game');
    const idx = playerIndexOf(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const n = int(value);
    if (!Number.isFinite(n) || n < 0 || n > MAX_VP) return fail(state, 'VP must be 0 to ' + MAX_VP);
    const next = pushUndo(state);
    next.players[idx].score = n;
    next.selectedPlayer = idx;
    logAction(next, idx, 'vp', { value: n, name: next.players[idx].name });
    refreshScores(next);
    return ok(next);
  }

  function bumpScore(state, playerIndex, delta) {
    if (!state) return fail(state, 'No Viticulture game');
    const idx = playerIndexOf(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const step = int(delta);
    if (VP_STEPS.indexOf(step) < 0) return fail(state, 'VP step must be -1, +1, +2, +3, or +5');
    const cur = clampVp(state.players[idx].score);
    const nextVal = Math.max(0, Math.min(MAX_VP, cur + step));
    if (nextVal === cur) return fail(state, nextVal === 0 ? 'VP is already 0' : 'VP is already ' + MAX_VP);
    return setScore(state, idx, nextVal);
  }

  function selectPlayer(state, playerIndex) {
    if (!state) return fail(state, 'No Viticulture game');
    const idx = playerIndexOf(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const next = clone(state);
    next.selectedPlayer = idx;
    return ok(next);
  }

  function setTiebreak(state, playerIndex, field, value) {
    if (!state) return fail(state, 'No Viticulture game');
    const idx = playerIndexOf(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    if (field !== 'lira' && field !== 'cellar' && field !== 'grapes') return fail(state, 'Unknown tiebreaker');
    if (tiedLeaders(state).length < 2) return fail(state, 'Tiebreaker entry is only used when players share the top VP');
    const leaders = tiedLeaders(state).map((row) => row.i);
    if (leaders.indexOf(idx) < 0) return fail(state, 'Tiebreaker is only entered for players tied at the top');
    const next = pushUndo(state);
    next.players[idx][field] = clampTie(value);
    next.selectedPlayer = idx;
    logAction(next, idx, 'tiebreak', { field: field, value: next.players[idx][field], name: next.players[idx].name });
    refreshScores(next);
    return ok(next);
  }

  function canUndo(state) { return !!(state && Array.isArray(state.undoStack) && state.undoStack.length); }

  function undo(state) {
    if (!canUndo(state)) return fail(state, 'Nothing to undo');
    const stack = state.undoStack.slice();
    const prev = stack.pop();
    const next = clone(prev);
    next.undoStack = stack;
    return ok(refreshScores(next));
  }

  function finish(state) {
    if (!state) return { ok: false, record: null, error: 'No Viticulture game' };
    const ranked = standings(state);
    const winners = ranked.filter((r) => r.isWinner).map((r) => r.name);
    const tied = tiedLeaders(state).length > 1;
    const record = {
      id: state.id,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: state.version || (state.tuscany ? 'Tuscany' : 'Essential Edition'),
      startTime: state.startTime,
      endTime: new Date().toISOString(),
      target: state.target,
      tuscany: !!state.tuscany,
      finalYear: !!state.finalYear,
      lowWins: false,
      winner: winners.join(', '),
      winnerNames: winners,
      players: state.players.map((p, i) => {
        const row = ranked.find((r) => r.index === i);
        const out = {
          name: p.name,
          score: clampVp(p.score),
          lira: p.lira == null ? null : clampTie(p.lira),
          cellar: p.cellar == null ? null : clampTie(p.cellar),
          grapes: p.grapes == null ? null : clampTie(p.grapes),
          place: row ? row.place : i + 1,
          isWinner: !!(row && row.isWinner)
        };
        if (p.userId) out.userId = p.userId;
        if (p.isSelf) out.isSelf = true;
        return out;
      }),
      rounds: clone(state.rounds || []),
      houseRules: { tuscany: !!state.tuscany },
      meta: {
        game_key: GAME_KEY,
        viticulture: {
          tuscany: !!state.tuscany,
          target: state.target,
          finalYear: !!state.finalYear,
          tiebreakUsed: tied && tiebreakComplete(state),
          tiebreakOrder: ['lira', 'cellar', 'grapes']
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
      version: rec && rec.version,
      tuscany: tuscanyOf(rec, rec && rec.houseRules),
      houseRules: rec && rec.houseRules
    });
    if (!started.ok) return started;
    return normalize({
      id: rec && rec.id,
      startTime: rec && rec.startTime,
      version: rec && rec.version,
      players: names,
      tuscany: rec && rec.tuscany,
      houseRules: rec && rec.houseRules
    });
  }

  const api = {
    GAME_KEY, MIN_PLAYERS, MAX_PLAYERS, DEFAULT_PLAYERS,
    TARGET_ESSENTIAL, TARGET_TUSCANY, MAX_VP, VP_STEPS,
    createGame, init: createGame, normalize,
    setScore, bumpScore, selectPlayer, setTiebreak,
    canUndo, undo, standings, finish, recordToState,
    finalYear, tiedLeaders, tiebreakComplete, topScore, targetOf
  };
  global.ViticultureLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

/* ==========================================================================
   TallyIt — Libertalia: Winds of Galecrest
   (window.LibertaliaLogic + module.exports)
   Pure functions: every mutator returns { ok, state, error } and leaves the
   input untouched. Three voyage doubloon totals; highest total wins.
   Tied totals break on highest Reputation.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'libertalia';
  const MIN_PLAYERS = 1;
  const MAX_PLAYERS = 6;
  const DEFAULT_PLAYERS = 4;
  const VOYAGE_COUNT = 3;
  const MAX_SCORE = 99;
  const MAX_REPUTATION = 99;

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
  function clampRep(v) {
    if (v == null || v === '') return null;
    const n = int(v);
    if (!Number.isFinite(n)) return null;
    return Math.max(0, Math.min(MAX_REPUTATION, n));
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

  function emptyVoyages() { return [0, 0, 0]; }

  function playerTotal(player) {
    const v = player && Array.isArray(player.voyages) ? player.voyages : emptyVoyages();
    return clampScore(v[0]) + clampScore(v[1]) + clampScore(v[2]);
  }

  function bestTotal(state) {
    if (!state || !Array.isArray(state.players) || !state.players.length) return 0;
    return state.players.reduce((m, p) => Math.max(m, playerTotal(p)), 0);
  }

  function tiedLeaders(state) {
    const best = bestTotal(state);
    return (state.players || []).map((p, i) => ({ p: p, i: i, total: playerTotal(p) }))
      .filter((r) => r.total === best);
  }

  function isTied(state) {
    return bestTotal(state) > 0 && tiedLeaders(state).length > 1;
  }

  function reputationValue(player) {
    const n = clampRep(player && player.reputation);
    return n == null ? null : n;
  }

  function comparePlayers(a, b) {
    if (b.score !== a.score) return b.score - a.score;
    const ar = a.reputation;
    const br = b.reputation;
    if (ar != null || br != null) {
      const av = ar == null ? -1 : ar;
      const bv = br == null ? -1 : br;
      if (bv !== av) return bv - av;
    }
    return a.index - b.index;
  }

  function standings(state) {
    if (!state || !Array.isArray(state.players)) return [];
    const rows = state.players.map((p, i) => ({
      index: i,
      name: p.name,
      voyages: (p.voyages || emptyVoyages()).map(clampScore),
      score: playerTotal(p),
      reputation: reputationValue(p),
      userId: p.userId || null
    }));
    rows.sort(comparePlayers);
    let place = 1;
    rows.forEach((r, k) => {
      if (k > 0) {
        const prev = rows[k - 1];
        const sameScore = r.score === prev.score;
        const prevRep = prev.reputation == null ? -1 : prev.reputation;
        const curRep = r.reputation == null ? -1 : r.reputation;
        const usedRep = prev.reputation != null || r.reputation != null;
        if (!sameScore || (sameScore && usedRep && prevRep !== curRep)) place = k + 1;
      }
      r.place = place;
      r.isWinner = r.place === 1;
    });
    return rows;
  }

  function refreshScores(state) {
    state.players.forEach((p) => {
      p.voyages = (p.voyages || emptyVoyages()).map(clampScore);
      p.score = playerTotal(p);
      p.reputation = reputationValue(p);
    });
    const ranked = standings(state);
    const names = ranked.filter((r) => r.isWinner).map((r) => r.name);
    state.winner = names.join(', ');
    state.winnerNames = names;
    state.tied = isTied(state);
    state.tiebreaker = state.tied ? 'Reputation' : null;
    return state;
  }

  function createGame(players, opts) {
    opts = opts || {};
    const src = Array.isArray(players) ? players : [];
    if (src.length < MIN_PLAYERS || src.length > MAX_PLAYERS) {
      return fail(null, 'Libertalia needs 1 to 6 players');
    }
    const names = src.map((p, i) => String(nameOf(p) || '').trim() || ('Player ' + (i + 1)));
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return fail(null, 'Duplicate player name');
    const builtPlayers = src.map((p, i) => {
      const row = { name: names[i], voyages: emptyVoyages(), score: 0, reputation: null };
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
      version: opts.version || 'Winds of Galecrest',
      startTime: opts.startTime || new Date().toISOString(),
      endTime: null,
      target: null,
      lowWins: false,
      winner: null,
      winnerNames: [],
      tied: false,
      tiebreaker: null,
      selectedPlayer: 0,
      selectedVoyage: 0,
      players: builtPlayers,
      rounds: [],
      undoStack: []
    };
    return ok(refreshScores(state));
  }

  function normalizeVoyages(src) {
    const raw = Array.isArray(src) ? src : emptyVoyages();
    return [clampScore(raw[0]), clampScore(raw[1]), clampScore(raw[2])];
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return createGame(['Player 1', 'Player 2', 'Player 3', 'Player 4']);
    const names = Array.isArray(raw.players) ? raw.players : [];
    const started = createGame(names.length >= 1 ? names : ['Player 1', 'Player 2', 'Player 3', 'Player 4'], {
      id: raw.id,
      startTime: raw.startTime,
      version: raw.version
    });
    if (!started.ok) return started;
    const state = started.state;
    state.players.forEach((p, i) => {
      const src = names[i] && typeof names[i] === 'object' ? names[i] : {};
      p.voyages = normalizeVoyages(src.voyages);
      p.reputation = clampRep(src.reputation);
    });
    if (Number.isInteger(raw.selectedPlayer) && raw.selectedPlayer >= 0 && raw.selectedPlayer < state.players.length) {
      state.selectedPlayer = raw.selectedPlayer;
    }
    if (Number.isInteger(raw.selectedVoyage) && raw.selectedVoyage >= 0 && raw.selectedVoyage < VOYAGE_COUNT) {
      state.selectedVoyage = raw.selectedVoyage;
    }
    return ok(refreshScores(state));
  }

  function logAction(state, playerIndex, voyageIndex, mode, detail) {
    state.rounds = (state.rounds || []).concat([{
      ts: new Date().toISOString(),
      playerIndex: playerIndex,
      voyageIndex: voyageIndex,
      mode: mode,
      detail: detail
    }]);
  }

  function playerIndexOf(state, playerIndex) {
    const idx = Number(playerIndex);
    if (!state || !Number.isInteger(idx) || idx < 0 || idx >= state.players.length) return -1;
    return idx;
  }
  function voyageIndexOf(voyageIndex) {
    const idx = Number(voyageIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= VOYAGE_COUNT) return -1;
    return idx;
  }

  function setScore(state, playerIndex, voyageIndex, value) {
    if (!state) return fail(state, 'No Libertalia game');
    const pi = playerIndexOf(state, playerIndex);
    if (pi < 0) return fail(state, 'Unknown player');
    const vi = voyageIndexOf(voyageIndex);
    if (vi < 0) return fail(state, 'Unknown voyage');
    const n = int(value);
    if (!Number.isFinite(n) || n < 0 || n > MAX_SCORE) return fail(state, 'Voyage doubloons must be 0 to ' + MAX_SCORE);
    const next = pushUndo(state);
    next.players[pi].voyages[vi] = n;
    next.selectedPlayer = pi;
    next.selectedVoyage = vi;
    logAction(next, pi, vi, 'score', { value: n, voyage: vi + 1 });
    refreshScores(next);
    return ok(next);
  }

  function bumpScore(state, playerIndex, voyageIndex, delta) {
    if (!state) return fail(state, 'No Libertalia game');
    const pi = playerIndexOf(state, playerIndex);
    if (pi < 0) return fail(state, 'Unknown player');
    const vi = voyageIndexOf(voyageIndex);
    if (vi < 0) return fail(state, 'Unknown voyage');
    const cur = clampScore(state.players[pi].voyages[vi]);
    const nextVal = Math.max(0, Math.min(MAX_SCORE, cur + int(delta)));
    if (nextVal === cur) return fail(state, nextVal === 0 ? 'Voyage total is already 0' : 'Voyage total is already ' + MAX_SCORE);
    return setScore(state, pi, vi, nextVal);
  }

  function selectCell(state, playerIndex, voyageIndex) {
    if (!state) return fail(state, 'No Libertalia game');
    const pi = playerIndexOf(state, playerIndex);
    if (pi < 0) return fail(state, 'Unknown player');
    const vi = voyageIndexOf(voyageIndex);
    if (vi < 0) return fail(state, 'Unknown voyage');
    const next = clone(state);
    next.selectedPlayer = pi;
    next.selectedVoyage = vi;
    return ok(next);
  }

  function selectPlayer(state, playerIndex) {
    if (!state) return fail(state, 'No Libertalia game');
    const pi = playerIndexOf(state, playerIndex);
    if (pi < 0) return fail(state, 'Unknown player');
    const next = clone(state);
    next.selectedPlayer = pi;
    return ok(next);
  }

  function selectVoyage(state, voyageIndex) {
    if (!state) return fail(state, 'No Libertalia game');
    const vi = voyageIndexOf(voyageIndex);
    if (vi < 0) return fail(state, 'Unknown voyage');
    const next = clone(state);
    next.selectedVoyage = vi;
    return ok(next);
  }

  function setReputation(state, playerIndex, value) {
    if (!state) return fail(state, 'No Libertalia game');
    if (!isTied(state)) return fail(state, 'Reputation is only used when doubloon totals are tied');
    const pi = playerIndexOf(state, playerIndex);
    if (pi < 0) return fail(state, 'Unknown player');
    const n = int(value);
    if (!Number.isFinite(n) || n < 0 || n > MAX_REPUTATION) return fail(state, 'Reputation must be 0 to ' + MAX_REPUTATION);
    const next = pushUndo(state);
    next.players[pi].reputation = n;
    logAction(next, pi, next.selectedVoyage, 'reputation', { value: n });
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
    if (!state) return { ok: false, record: null, error: 'No Libertalia game' };
    const ranked = standings(state);
    const winners = ranked.filter((r) => r.isWinner).map((r) => r.name);
    const record = {
      id: state.id,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: state.version || 'Winds of Galecrest',
      startTime: state.startTime,
      endTime: new Date().toISOString(),
      target: null,
      lowWins: false,
      winner: winners.join(', '),
      winnerNames: winners,
      tied: isTied(state),
      tiebreaker: isTied(state) ? 'Reputation' : null,
      players: state.players.map((p, i) => {
        const row = ranked.find((r) => r.index === i);
        const out = {
          name: p.name,
          voyages: (p.voyages || emptyVoyages()).map(clampScore),
          score: playerTotal(p),
          reputation: reputationValue(p),
          place: row ? row.place : i + 1,
          isWinner: !!(row && row.isWinner)
        };
        if (p.userId) out.userId = p.userId;
        if (p.isSelf) out.isSelf = true;
        return out;
      }),
      rounds: clone(state.rounds || []),
      meta: {
        game_key: GAME_KEY,
        libertalia: {
          voyages: VOYAGE_COUNT,
          tiebreaker: isTied(state) ? 'Reputation' : null
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  function recordToState(rec) {
    const names = (rec && rec.players) || [];
    const started = createGame(names.length >= 1 ? names : ['Player 1'], {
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
    GAME_KEY, MIN_PLAYERS, MAX_PLAYERS, DEFAULT_PLAYERS, VOYAGE_COUNT, MAX_SCORE, MAX_REPUTATION,
    createGame, init: createGame, normalize, playerTotal, isTied, tiedLeaders,
    setScore, bumpScore, selectCell, selectPlayer, selectVoyage, setReputation,
    canUndo, undo, standings, finish, recordToState
  };
  global.LibertaliaLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

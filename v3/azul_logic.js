/* ==========================================================================
   TallyIt — Azul scoring (window.AzulLogic + module.exports)
   Pure functions: every mutator returns { ok, state, error } and leaves the
   input untouched. Highest total wins. Official 0-point floor clamp after
   every round. Ties break on most completed horizontal rows; a remaining
   tie is shared.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'azul';
  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 4;
  const MAX_TILE_POINTS = 99;
  const MAX_ROUNDS = 20;
  const FLOOR_PENALTIES = [0, -1, -2, -4, -6, -8, -11, -14];
  const BONUS_KEYS = {
    completedRows: { label: 'Rows', points: 2 },
    completedColumns: { label: 'Columns', points: 7 },
    completedColors: { label: 'Colors', points: 10 }
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nameOf(p) { return typeof p === 'string' ? p : (p && (p.name || p.display_name)) || ''; }
  function fail(state, error) { return { ok: false, state: state, error: error }; }
  function ok(state) { return { ok: true, state: state, error: null }; }
  function int(v) { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? n : NaN; }
  function clampInt(v, lo, hi) {
    const n = int(v);
    if (!Number.isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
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

  function emptyRound() { return { tilePoints: 0, floorCount: 0 }; }
  function floorPenalty(count) {
    const n = clampInt(count, 0, 7);
    return FLOOR_PENALTIES[n];
  }

  function bonusTotal(player) {
    if (!player) return 0;
    return clampInt(player.completedRows, 0, 5) * 2
      + clampInt(player.completedColumns, 0, 5) * 7
      + clampInt(player.completedColors, 0, 5) * 10;
  }

  function roundsOf(player) {
    return Array.isArray(player && player.rounds) ? player.rounds : [];
  }

  function roundBreakdown(state, playerIndex, roundIndex) {
    const p = state && state.players && state.players[playerIndex];
    const r = p && roundsOf(p)[roundIndex];
    const tilePoints = r ? Math.max(0, int(r.tilePoints) || 0) : 0;
    const floorCount = r ? clampInt(r.floorCount, 0, 7) : 0;
    const penalty = floorPenalty(floorCount);
    const net = tilePoints + penalty;
    let running = 0;
    const upto = Math.max(0, roundIndex);
    for (let i = 0; i <= upto; i++) {
      const rr = p && roundsOf(p)[i];
      const tp = rr ? Math.max(0, int(rr.tilePoints) || 0) : 0;
      const fp = rr ? floorPenalty(rr.floorCount) : 0;
      const next = running + tp + fp;
      running = Math.max(0, next);
    }
    return {
      tilePoints: tilePoints,
      floorCount: floorCount,
      floorPenalty: penalty,
      net: net,
      running: running,
      clamped: running === 0 && (roundIndex === 0 ? net < 0 : true) && net < 0 ? true : (function () {
        let prev = 0;
        for (let i = 0; i < roundIndex; i++) {
          const rr = p && roundsOf(p)[i];
          const tp = rr ? Math.max(0, int(rr.tilePoints) || 0) : 0;
          const fp = rr ? floorPenalty(rr.floorCount) : 0;
          prev = Math.max(0, prev + tp + fp);
        }
        return prev + net < 0;
      })()
    };
  }

  function playerRunning(state, playerIndex) {
    const p = state && state.players && state.players[playerIndex];
    if (!p) return 0;
    let running = 0;
    roundsOf(p).forEach((r) => {
      const tp = Math.max(0, int(r.tilePoints) || 0);
      running = Math.max(0, running + tp + floorPenalty(r.floorCount));
    });
    return running;
  }

  function playerTotal(state, playerIndex) {
    const p = state && state.players && state.players[playerIndex];
    if (!p) return 0;
    return playerRunning(state, playerIndex) + bonusTotal(p);
  }

  function playerSummary(state, playerIndex) {
    const p = state && state.players && state.players[playerIndex];
    const rounds = roundsOf(p).map((r, i) => roundBreakdown(state, playerIndex, i));
    const tilePoints = rounds.reduce((s, r) => s + r.tilePoints, 0);
    const floorPenaltySum = rounds.reduce((s, r) => s + r.floorPenalty, 0);
    return {
      tilePoints: tilePoints,
      floorPenalty: floorPenaltySum,
      roundTotal: playerRunning(state, playerIndex),
      completedRows: clampInt(p && p.completedRows, 0, 5),
      completedColumns: clampInt(p && p.completedColumns, 0, 5),
      completedColors: clampInt(p && p.completedColors, 0, 5),
      rowBonus: clampInt(p && p.completedRows, 0, 5) * 2,
      columnBonus: clampInt(p && p.completedColumns, 0, 5) * 7,
      colorBonus: clampInt(p && p.completedColors, 0, 5) * 10,
      bonusTotal: bonusTotal(p),
      total: playerTotal(state, playerIndex),
      rounds: rounds
    };
  }

  function refreshScores(state) {
    state.players.forEach((p, i) => { p.score = playerTotal(state, i); });
    const ranked = standings(state);
    const names = ranked.filter((r) => r.isWinner).map((r) => r.name);
    state.winner = names.join(', ');
    return state;
  }

  function seatIndex(state, playerIndex) {
    const idx = Number(playerIndex);
    if (!state || !Number.isInteger(idx) || idx < 0 || idx >= state.players.length) return -1;
    return idx;
  }
  function roundIndexOf(state, roundIndex) {
    const idx = Number(roundIndex);
    if (!state || !Number.isInteger(idx) || idx < 0 || idx >= state.roundCount) return -1;
    return idx;
  }

  function createGame(players, opts) {
    opts = opts || {};
    const src = Array.isArray(players) ? players : [];
    if (src.length < MIN_PLAYERS || src.length > MAX_PLAYERS) {
      return fail(null, 'Azul needs 2 to 4 players');
    }
    const names = src.map((p, i) => String(nameOf(p) || '').trim() || ('Player ' + (i + 1)));
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return fail(null, 'Duplicate player name');
    const state = {
      id: opts.id || null,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: opts.version || 'Standard',
      startTime: opts.startTime || new Date().toISOString(),
      endTime: null,
      target: null,
      lowWins: false,
      winner: null,
      houseRules: {},
      selected: 0,
      currentRound: 0,
      roundCount: 1,
      players: src.map((p, i) => {
        const row = {
          name: names[i],
          score: 0,
          rounds: [emptyRound()],
          completedRows: 0,
          completedColumns: 0,
          completedColors: 0
        };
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

  function ensureRounds(player, count) {
    player.rounds = Array.isArray(player.rounds) ? player.rounds.slice() : [];
    while (player.rounds.length < count) player.rounds.push(emptyRound());
    player.rounds = player.rounds.slice(0, count).map((r) => ({
      tilePoints: Math.max(0, int(r && r.tilePoints) || 0),
      floorCount: clampInt(r && r.floorCount, 0, 7)
    }));
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return createGame(['Player 1', 'Player 2']);
    const names = Array.isArray(raw.players) ? raw.players : [];
    const started = createGame(names.length >= 2 ? names : ['Player 1', 'Player 2'], {
      id: raw.id, startTime: raw.startTime, version: raw.version
    });
    if (!started.ok) return started;
    const state = started.state;
    let roundCount = int(raw.roundCount);
    if (!Number.isFinite(roundCount) || roundCount < 1) {
      roundCount = names.reduce((m, p) => Math.max(m, Array.isArray(p && p.rounds) ? p.rounds.length : 1), 1);
    }
    roundCount = Math.max(1, Math.min(MAX_ROUNDS, roundCount));
    state.roundCount = roundCount;
    state.players.forEach((p, i) => {
      const src = names[i] && typeof names[i] === 'object' ? names[i] : {};
      ensureRounds(p, roundCount);
      if (Array.isArray(src.rounds)) {
        src.rounds.forEach((r, ri) => {
          if (ri >= roundCount) return;
          p.rounds[ri] = {
            tilePoints: Math.max(0, Math.min(MAX_TILE_POINTS, int(r && r.tilePoints) || 0)),
            floorCount: clampInt(r && r.floorCount, 0, 7)
          };
        });
      }
      p.completedRows = clampInt(src.completedRows, 0, 5);
      p.completedColumns = clampInt(src.completedColumns, 0, 5);
      p.completedColors = clampInt(src.completedColors, 0, 5);
    });
    if (Number.isInteger(raw.selected) && raw.selected >= 0 && raw.selected < state.players.length) {
      state.selected = raw.selected;
    }
    if (Number.isInteger(raw.currentRound) && raw.currentRound >= 0 && raw.currentRound < roundCount) {
      state.currentRound = raw.currentRound;
    }
    return ok(refreshScores(state));
  }

  function logAction(state, by, mode, detail) {
    state.rounds = (state.rounds || []).concat([{
      ts: new Date().toISOString(),
      by: by,
      mode: mode,
      detail: detail
    }]);
  }

  function setTilePoints(state, playerIndex, roundIndex, value) {
    if (!state) return fail(state, 'No Azul game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const ri = roundIndexOf(state, roundIndex);
    if (ri < 0) return fail(state, 'Unknown round');
    const n = int(value);
    if (!Number.isFinite(n) || n < 0) return fail(state, 'Tile points must be a whole number 0 or higher');
    if (n > MAX_TILE_POINTS) return fail(state, 'Tile points are too high');
    const next = pushUndo(state);
    next.players[idx].rounds[ri].tilePoints = n;
    logAction(next, idx, 'tiles', { round: ri, value: n, who: next.players[idx].name });
    refreshScores(next);
    return ok(next);
  }

  function adjustTilePoints(state, playerIndex, roundIndex, delta) {
    if (!state) return fail(state, 'No Azul game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const ri = roundIndexOf(state, roundIndex);
    if (ri < 0) return fail(state, 'Unknown round');
    const cur = Math.max(0, int(state.players[idx].rounds[ri].tilePoints) || 0);
    const d = int(delta);
    if (!Number.isFinite(d)) return fail(state, 'Score change must be a number');
    return setTilePoints(state, idx, ri, Math.max(0, cur + d));
  }

  function setFloorCount(state, playerIndex, roundIndex, value) {
    if (!state) return fail(state, 'No Azul game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const ri = roundIndexOf(state, roundIndex);
    if (ri < 0) return fail(state, 'Unknown round');
    const n = int(value);
    if (!Number.isFinite(n) || n < 0 || n > 7) return fail(state, 'Floor line is 0 to 7 broken tiles');
    const next = pushUndo(state);
    next.players[idx].rounds[ri].floorCount = n;
    logAction(next, idx, 'floor', { round: ri, value: n, who: next.players[idx].name });
    refreshScores(next);
    return ok(next);
  }

  function toggleFloorCount(state, playerIndex, roundIndex, value) {
    if (!state) return fail(state, 'No Azul game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const ri = roundIndexOf(state, roundIndex);
    if (ri < 0) return fail(state, 'Unknown round');
    const cur = clampInt(state.players[idx].rounds[ri].floorCount, 0, 7);
    const n = int(value);
    if (!Number.isFinite(n) || n < 1 || n > 7) return fail(state, 'Floor line is 1 to 7 broken tiles');
    return setFloorCount(state, idx, ri, cur === n ? 0 : n);
  }

  function addRound(state) {
    if (!state) return fail(state, 'No Azul game');
    if (state.roundCount >= MAX_ROUNDS) return fail(state, 'Too many rounds');
    const next = pushUndo(state);
    next.players.forEach((p) => { p.rounds.push(emptyRound()); });
    next.roundCount += 1;
    next.currentRound = next.roundCount - 1;
    logAction(next, next.selected, 'round', { round: next.currentRound });
    refreshScores(next);
    return ok(next);
  }

  function setCurrentRound(state, roundIndex) {
    if (!state) return fail(state, 'No Azul game');
    const ri = roundIndexOf(state, roundIndex);
    if (ri < 0) return fail(state, 'Unknown round');
    const next = clone(state);
    next.currentRound = ri;
    return ok(next);
  }

  function setBonus(state, playerIndex, key, value) {
    if (!state) return fail(state, 'No Azul game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    if (!BONUS_KEYS[key]) return fail(state, 'Unknown Azul bonus');
    const n = int(value);
    if (!Number.isFinite(n) || n < 0 || n > 5) return fail(state, 'Bonus counts are 0 to 5');
    const next = pushUndo(state);
    next.players[idx][key] = n;
    logAction(next, idx, 'bonus', { key: key, value: n, who: next.players[idx].name });
    refreshScores(next);
    return ok(next);
  }

  function adjustBonus(state, playerIndex, key, delta) {
    if (!state) return fail(state, 'No Azul game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    if (!BONUS_KEYS[key]) return fail(state, 'Unknown Azul bonus');
    const cur = clampInt(state.players[idx][key], 0, 5);
    const d = int(delta);
    if (!Number.isFinite(d)) return fail(state, 'Bonus change must be a number');
    const nextVal = Math.max(0, Math.min(5, cur + d));
    if (nextVal === cur) {
      const next = clone(state);
      return ok(next);
    }
    return setBonus(state, idx, key, nextVal);
  }

  function selectPlayer(state, playerIndex) {
    if (!state) return fail(state, 'No Azul game');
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

  function standings(state) {
    if (!state || !Array.isArray(state.players)) return [];
    const rows = state.players.map((p, i) => {
      const summary = playerSummary(state, i);
      return {
        index: i,
        name: p.name,
        score: summary.total,
        completedRows: summary.completedRows,
        completedColumns: summary.completedColumns,
        completedColors: summary.completedColors,
        roundTotal: summary.roundTotal,
        bonusTotal: summary.bonusTotal,
        userId: p.userId || null
      };
    });
    const best = rows.reduce((m, r) => Math.max(m, r.score), 0);
    const top = rows.filter((r) => r.score === best);
    rows.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.score === best && top.length > 1) return b.completedRows - a.completedRows || a.index - b.index;
      return a.index - b.index;
    });
    let place = 1;
    rows.forEach((r, k) => {
      if (k > 0) {
        const prev = rows[k - 1];
        const sameScore = r.score === prev.score;
        const sameRows = r.score !== best || top.length < 2 || r.completedRows === prev.completedRows;
        if (!(sameScore && sameRows)) place = k + 1;
      }
      r.place = place;
      r.isWinner = r.place === 1;
    });
    return rows;
  }

  function finish(state) {
    if (!state) return { ok: false, record: null, error: 'No Azul game' };
    const ranked = standings(state);
    const winners = ranked.filter((r) => r.isWinner).map((r) => r.name);
    const record = {
      id: state.id,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: state.version || 'Standard',
      startTime: state.startTime,
      endTime: new Date().toISOString(),
      target: null,
      lowWins: false,
      winner: winners.join(', '),
      winnerNames: winners,
      players: state.players.map((p, i) => {
        const row = ranked.find((r) => r.index === i);
        const summary = playerSummary(state, i);
        const out = {
          name: p.name,
          score: summary.total,
          place: row ? row.place : i + 1,
          isWinner: !!(row && row.isWinner),
          rounds: clone(p.rounds || []),
          tilePoints: summary.tilePoints,
          floorPenalty: summary.floorPenalty,
          roundTotal: summary.roundTotal,
          completedRows: summary.completedRows,
          completedColumns: summary.completedColumns,
          completedColors: summary.completedColors,
          rowBonus: summary.rowBonus,
          columnBonus: summary.columnBonus,
          colorBonus: summary.colorBonus,
          bonusTotal: summary.bonusTotal
        };
        if (p.userId) out.userId = p.userId;
        if (p.isSelf) out.isSelf = true;
        return out;
      }),
      rounds: clone(state.rounds || []),
      houseRules: {},
      meta: {
        game_key: GAME_KEY,
        azul: {
          roundCount: state.roundCount,
          floorPenalties: FLOOR_PENALTIES.slice()
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  function recordToState(rec) {
    const names = (rec && rec.players) || [];
    const started = createGame(names.length >= 2 ? names : ['Player 1', 'Player 2'], {
      id: rec && rec.id, startTime: rec && rec.startTime, version: rec && rec.version
    });
    if (!started.ok) return started;
    return normalize({
      id: rec && rec.id,
      startTime: rec && rec.startTime,
      version: rec && rec.version,
      roundCount: rec && rec.meta && rec.meta.azul && rec.meta.azul.roundCount,
      players: names
    });
  }

  const api = {
    GAME_KEY, MIN_PLAYERS, MAX_PLAYERS, MAX_TILE_POINTS, MAX_ROUNDS, FLOOR_PENALTIES, BONUS_KEYS,
    createGame, init: createGame, normalize, floorPenalty, bonusTotal, roundBreakdown,
    playerRunning, playerTotal, playerSummary, setTilePoints, adjustTilePoints,
    setFloorCount, toggleFloorCount, addRound, setCurrentRound, setBonus, adjustBonus,
    selectPlayer, canUndo, undo, standings, finish, recordToState
  };
  global.AzulLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

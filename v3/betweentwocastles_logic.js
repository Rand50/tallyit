/* ==========================================================================
   TallyIt — Between Two Castles: Essential Edition
   (window.BetweenTwoCastlesLogic + module.exports)
   Pure functions: every mutator returns { ok, state, error } and leaves the
   input untouched. Each player scores the LOWER of their two castles.
   Highest lower-castle wins; ties break on the higher castle, then share.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'betweentwocastles';
  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 8;
  const DEFAULT_PLAYERS = 4;
  const MAX_ROW = 99;

  const ROWS = [
    { key: 'food', label: 'Food', secrets: false },
    { key: 'living', label: 'Living', secrets: false },
    { key: 'utility', label: 'Utility', secrets: false },
    { key: 'outdoor', label: 'Outdoor', secrets: false },
    { key: 'activity', label: 'Activity', secrets: true },
    { key: 'corridor', label: 'Corridor', secrets: false },
    { key: 'downstairs', label: 'Downstairs', secrets: false },
    { key: 'sleeping', label: 'Sleeping', secrets: false },
    { key: 'ballrooms', label: 'Ballrooms', secrets: true },
    { key: 'towers', label: 'Towers', secrets: false },
    { key: 'fountains', label: 'Fountains', secrets: false },
    { key: 'grandFoyers', label: 'Grand Foyers', secrets: true },
    { key: 'bonusCards', label: 'Bonus Cards', secrets: false },
    { key: 'royalAttendants', label: 'Royal Attendants', secrets: false },
    { key: 'throneRoom', label: 'Throne Room', secrets: false }
  ];
  const ALL_KEYS = ROWS.map((r) => r.key);
  const SECRET_KEYS = ROWS.filter((r) => r.secrets).map((r) => r.key);
  const ROW_BY_KEY = {};
  ROWS.forEach((r) => { ROW_BY_KEY[r.key] = r; });

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nameOf(p) { return typeof p === 'string' ? p : (p && (p.name || p.display_name)) || ''; }
  function fail(state, error) { return { ok: false, state: state, error: error }; }
  function ok(state) { return { ok: true, state: state, error: null }; }
  function int(v) { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? n : NaN; }
  function clampScore(v) {
    const n = int(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(MAX_ROW, n));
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

  function includeSecretsOf(opts, houseRules) {
    if (opts && typeof opts.includeSecrets === 'boolean') return opts.includeSecrets;
    if (houseRules && typeof houseRules.includeSecrets === 'boolean') return houseRules.includeSecrets;
    return true;
  }

  function activeRows(state) {
    const secrets = !state || state.includeSecrets !== false;
    return ROWS.filter((r) => secrets || !r.secrets);
  }
  function activeKeys(state) {
    return activeRows(state).map((r) => r.key);
  }

  function emptyScores() {
    const scores = {};
    ALL_KEYS.forEach((k) => { scores[k] = 0; });
    return scores;
  }

  function castleTotal(state, castle) {
    if (!castle) return 0;
    const keys = activeKeys(state);
    return keys.reduce((s, k) => s + clampScore(castle.scores && castle.scores[k]), 0);
  }

  function playerCastles(state, playerIndex) {
    const n = state && state.players ? state.players.length : 0;
    if (!n || playerIndex < 0 || playerIndex >= n) return { left: -1, right: -1 };
    if (state.twoPlayer) {
      return { left: playerIndex * 2, right: playerIndex * 2 + 1 };
    }
    return { left: (playerIndex - 1 + n) % n, right: playerIndex };
  }

  function playerSummary(state, playerIndex) {
    const pair = playerCastles(state, playerIndex);
    const leftTotal = castleTotal(state, state.castles[pair.left]);
    const rightTotal = castleTotal(state, state.castles[pair.right]);
    const lowerCastle = Math.min(leftTotal, rightTotal);
    const higherCastle = Math.max(leftTotal, rightTotal);
    return {
      leftIndex: pair.left,
      rightIndex: pair.right,
      leftCastleTotal: leftTotal,
      rightCastleTotal: rightTotal,
      lowerCastle: lowerCastle,
      higherCastle: higherCastle,
      score: lowerCastle
    };
  }

  function comparePlayers(a, b) {
    if (b.lowerCastle !== a.lowerCastle) return b.lowerCastle - a.lowerCastle;
    if (b.higherCastle !== a.higherCastle) return b.higherCastle - a.higherCastle;
    return a.index - b.index;
  }

  function standings(state) {
    if (!state || !Array.isArray(state.players)) return [];
    const rows = state.players.map((p, i) => {
      const summary = playerSummary(state, i);
      return {
        index: i,
        name: p.name,
        score: summary.score,
        lowerCastle: summary.lowerCastle,
        higherCastle: summary.higherCastle,
        leftCastleTotal: summary.leftCastleTotal,
        rightCastleTotal: summary.rightCastleTotal,
        leftIndex: summary.leftIndex,
        rightIndex: summary.rightIndex,
        userId: p.userId || null
      };
    });
    rows.sort(comparePlayers);
    let place = 1;
    rows.forEach((r, k) => {
      if (k > 0) {
        const prev = rows[k - 1];
        if (r.lowerCastle !== prev.lowerCastle || r.higherCastle !== prev.higherCastle) place = k + 1;
      }
      r.place = place;
      r.isWinner = r.place === 1;
    });
    return rows;
  }

  function refreshScores(state) {
    state.castles.forEach((c) => { c.total = castleTotal(state, c); });
    state.players.forEach((p, i) => {
      const summary = playerSummary(state, i);
      p.score = summary.score;
      p.lowerCastle = summary.lowerCastle;
      p.higherCastle = summary.higherCastle;
      p.leftCastleTotal = summary.leftCastleTotal;
      p.rightCastleTotal = summary.rightCastleTotal;
    });
    const ranked = standings(state);
    const names = ranked.filter((r) => r.isWinner).map((r) => r.name);
    state.winner = names.join(', ');
    state.winnerNames = names;
    return state;
  }

  function castleLabel(state, index) {
    const c = state && state.castles && state.castles[index];
    if (!c) return 'Castle';
    if (state.twoPlayer) return c.label;
    return 'Castle ' + (index + 1);
  }

  function castleBuilders(state, index) {
    const c = state && state.castles && state.castles[index];
    if (!c || !state.players) return '';
    const names = (c.playerIndexes || []).map((i) => state.players[i] && state.players[i].name).filter(Boolean);
    return names.join(' & ');
  }

  function makeCastles(players, twoPlayer) {
    if (twoPlayer) {
      return [
        { id: 'p1a', label: players[0].name + ' Castle A', playerIndexes: [0], scores: emptyScores(), total: 0 },
        { id: 'p1b', label: players[0].name + ' Castle B', playerIndexes: [0], scores: emptyScores(), total: 0 },
        { id: 'p2a', label: players[1].name + ' Castle A', playerIndexes: [1], scores: emptyScores(), total: 0 },
        { id: 'p2b', label: players[1].name + ' Castle B', playerIndexes: [1], scores: emptyScores(), total: 0 }
      ];
    }
    const n = players.length;
    const castles = [];
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      castles.push({
        id: 'c' + (i + 1),
        label: 'Castle ' + (i + 1),
        playerIndexes: [i, next],
        scores: emptyScores(),
        total: 0
      });
    }
    return castles;
  }

  function createGame(players, opts) {
    opts = opts || {};
    const src = Array.isArray(players) ? players : [];
    if (src.length < MIN_PLAYERS || src.length > MAX_PLAYERS) {
      return fail(null, 'Between Two Castles needs 2 to 8 players');
    }
    const names = src.map((p, i) => String(nameOf(p) || '').trim() || ('Player ' + (i + 1)));
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return fail(null, 'Duplicate player name');
    const twoPlayer = src.length === 2;
    const includeSecrets = includeSecretsOf(opts, opts.houseRules);
    const builtPlayers = src.map((p, i) => {
      const row = { name: names[i], score: 0, lowerCastle: 0, higherCastle: 0 };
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
      version: opts.version || (twoPlayer ? '2-Player Castles' : 'Essential Edition'),
      startTime: opts.startTime || new Date().toISOString(),
      endTime: null,
      target: null,
      lowWins: false,
      winner: null,
      winnerNames: [],
      houseRules: { includeSecrets: includeSecrets },
      includeSecrets: includeSecrets,
      twoPlayer: twoPlayer,
      selectedCastle: 0,
      selectedRow: 'food',
      view: 'castles',
      players: builtPlayers,
      castles: makeCastles(builtPlayers, twoPlayer),
      rounds: [],
      undoStack: []
    };
    return ok(refreshScores(state));
  }

  function normalizeScores(src) {
    const scores = emptyScores();
    const raw = src && typeof src === 'object' ? src : {};
    ALL_KEYS.forEach((k) => { scores[k] = clampScore(raw[k]); });
    return scores;
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return createGame(['Player 1', 'Player 2', 'Player 3', 'Player 4']);
    const names = Array.isArray(raw.players) ? raw.players : [];
    const started = createGame(names.length >= 2 ? names : ['Player 1', 'Player 2', 'Player 3', 'Player 4'], {
      id: raw.id,
      startTime: raw.startTime,
      version: raw.version,
      includeSecrets: includeSecretsOf(raw, raw.houseRules),
      houseRules: raw.houseRules
    });
    if (!started.ok) return started;
    const state = started.state;
    const srcCastles = Array.isArray(raw.castles) ? raw.castles : [];
    state.castles.forEach((c, i) => {
      const src = srcCastles[i] || {};
      c.scores = normalizeScores(src.scores || src);
    });
    if (Number.isInteger(raw.selectedCastle) && raw.selectedCastle >= 0 && raw.selectedCastle < state.castles.length) {
      state.selectedCastle = raw.selectedCastle;
    }
    if (raw.selectedRow && ROW_BY_KEY[raw.selectedRow]) state.selectedRow = raw.selectedRow;
    if (raw.view === 'players' || raw.view === 'castles') state.view = raw.view;
    return ok(refreshScores(state));
  }

  function logAction(state, castleIndex, mode, detail) {
    state.rounds = (state.rounds || []).concat([{
      ts: new Date().toISOString(),
      castleIndex: castleIndex,
      mode: mode,
      detail: detail
    }]);
  }

  function castleIndexOf(state, castleIndex) {
    const idx = Number(castleIndex);
    if (!state || !Number.isInteger(idx) || idx < 0 || idx >= state.castles.length) return -1;
    return idx;
  }

  function rowKeyOf(state, key) {
    if (!ROW_BY_KEY[key]) return null;
    if (state.includeSecrets === false && ROW_BY_KEY[key].secrets) return null;
    return key;
  }

  function setScore(state, castleIndex, key, value) {
    if (!state) return fail(state, 'No Between Two Castles game');
    const idx = castleIndexOf(state, castleIndex);
    if (idx < 0) return fail(state, 'Unknown castle');
    const row = rowKeyOf(state, key);
    if (!row) return fail(state, 'Unknown score row');
    const n = int(value);
    if (!Number.isFinite(n) || n < 0 || n > MAX_ROW) return fail(state, 'Score must be 0 to ' + MAX_ROW);
    const next = pushUndo(state);
    next.castles[idx].scores[row] = n;
    next.selectedCastle = idx;
    next.selectedRow = row;
    logAction(next, idx, 'score', { key: row, value: n, castle: next.castles[idx].label });
    refreshScores(next);
    return ok(next);
  }

  function bumpScore(state, castleIndex, key, delta) {
    if (!state) return fail(state, 'No Between Two Castles game');
    const idx = castleIndexOf(state, castleIndex);
    if (idx < 0) return fail(state, 'Unknown castle');
    const row = rowKeyOf(state, key);
    if (!row) return fail(state, 'Unknown score row');
    const cur = clampScore(state.castles[idx].scores[row]);
    const nextVal = Math.max(0, Math.min(MAX_ROW, cur + int(delta)));
    if (nextVal === cur) return fail(state, nextVal === 0 ? 'Score is already 0' : 'Score is already ' + MAX_ROW);
    return setScore(state, idx, row, nextVal);
  }

  function selectCastle(state, castleIndex) {
    if (!state) return fail(state, 'No Between Two Castles game');
    const idx = castleIndexOf(state, castleIndex);
    if (idx < 0) return fail(state, 'Unknown castle');
    const next = clone(state);
    next.selectedCastle = idx;
    return ok(next);
  }

  function selectRow(state, key) {
    if (!state) return fail(state, 'No Between Two Castles game');
    const row = rowKeyOf(state, key);
    if (!row) return fail(state, 'Unknown score row');
    const next = clone(state);
    next.selectedRow = row;
    return ok(next);
  }

  function setView(state, view) {
    if (!state) return fail(state, 'No Between Two Castles game');
    if (view !== 'castles' && view !== 'players') return fail(state, 'Unknown view');
    const next = clone(state);
    next.view = view;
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
    if (!state) return { ok: false, record: null, error: 'No Between Two Castles game' };
    const ranked = standings(state);
    const winners = ranked.filter((r) => r.isWinner).map((r) => r.name);
    const keys = activeKeys(state);
    const record = {
      id: state.id,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: state.version || (state.twoPlayer ? '2-Player Castles' : 'Essential Edition'),
      startTime: state.startTime,
      endTime: new Date().toISOString(),
      target: null,
      lowWins: false,
      winner: winners.join(', '),
      winnerNames: winners,
      twoPlayer: !!state.twoPlayer,
      includeSecrets: state.includeSecrets !== false,
      players: state.players.map((p, i) => {
        const row = ranked.find((r) => r.index === i);
        const summary = playerSummary(state, i);
        const out = {
          name: p.name,
          score: summary.score,
          lowerCastle: summary.lowerCastle,
          higherCastle: summary.higherCastle,
          leftCastleTotal: summary.leftCastleTotal,
          rightCastleTotal: summary.rightCastleTotal,
          leftIndex: summary.leftIndex,
          rightIndex: summary.rightIndex,
          place: row ? row.place : i + 1,
          isWinner: !!(row && row.isWinner)
        };
        if (p.userId) out.userId = p.userId;
        if (p.isSelf) out.isSelf = true;
        return out;
      }),
      castles: state.castles.map((c, i) => ({
        id: c.id,
        label: castleLabel(state, i),
        builders: castleBuilders(state, i),
        playerIndexes: (c.playerIndexes || []).slice(),
        scores: clone(c.scores || emptyScores()),
        total: castleTotal(state, c)
      })),
      rounds: clone(state.rounds || []),
      houseRules: { includeSecrets: state.includeSecrets !== false },
      meta: {
        game_key: GAME_KEY,
        betweentwocastles: {
          twoPlayer: !!state.twoPlayer,
          includeSecrets: state.includeSecrets !== false,
          rows: keys,
          castleCount: state.castles.length
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  function scanInt(v) {
    const n = Math.trunc(Number(v));
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(MAX_ROW, n));
  }

  function scorer() {
    if (global.BetweenTwoCastlesScorer) return global.BetweenTwoCastlesScorer;
    try { return require('./betweentwocastles_scorer.js'); } catch (_) { return null; }
  }

  function sanitizeScan(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const conf = String(src.confidence || '').toLowerCase();
    const confidence = conf === 'high' || conf === 'medium' || conf === 'low' ? conf : 'low';
    const warnings = [];
    (Array.isArray(src.warnings) ? src.warnings : []).forEach((w) => {
      if (typeof w !== 'string') return;
      const text = w.trim();
      if (text) warnings.push(text);
    });
    const S = scorer();
    const hasGrid = Array.isArray(src.tiles) || (src.grid && (Array.isArray(src.grid) || Array.isArray(src.grid.tiles)));
    if (S && hasGrid) {
      const scored = S.scoreCastle({
        tiles: Array.isArray(src.tiles) ? src.tiles : ((src.grid && src.grid.tiles) || src.grid),
        attendants: src.attendants || (src.grid && src.grid.attendants),
        bonusCard: src.bonusCard || (src.grid && src.grid.bonusCard),
        adjacentCastles: src.adjacentCastles || (src.grid && src.grid.adjacentCastles),
        includeSecrets: src.includeSecrets,
        confidence: confidence
      });
      (scored.warnings || []).forEach((w) => { if (warnings.indexOf(w) < 0) warnings.push(w); });
      return {
        confidence: scored.confidence || confidence,
        categories: scored.categories,
        rooms: scored.rooms,
        warnings: warnings,
        total: scored.total,
        counts: scored.counts,
        grid: scored.grid
      };
    }
    const catsIn = src.categories && typeof src.categories === 'object' ? src.categories : {};
    const categories = emptyScores();
    ALL_KEYS.forEach((k) => { categories[k] = scanInt(catsIn[k]); });
    const rooms = [];
    (Array.isArray(src.rooms) ? src.rooms : []).forEach((room) => {
      if (!room || typeof room !== 'object') return;
      const category = ROW_BY_KEY[room.category] ? room.category : null;
      if (!category) return;
      rooms.push({
        name: String(room.name || '').trim() || (ROW_BY_KEY[category].label + ' room'),
        category: category,
        points: scanInt(room.points),
        note: String(room.note == null ? '' : room.note).trim()
      });
    });
    const total = ALL_KEYS.reduce((s, k) => s + categories[k], 0);
    return { confidence: confidence, categories: categories, rooms: rooms, warnings: warnings, total: total, counts: null, grid: src.grid || null };
  }

  function rescoreGrid(grid) {
    const S = scorer();
    if (!S || !grid) return sanitizeScan(grid);
    return sanitizeScan(grid);
  }

  function applyScan(state, castleIndex, categories) {
    if (!state) return fail(state, 'No Between Two Castles game');
    const idx = castleIndexOf(state, castleIndex);
    if (idx < 0) return fail(state, 'Unknown castle');
    const next = pushUndo(state);
    const keys = activeKeys(next);
    const src = categories && typeof categories === 'object' ? categories : {};
    keys.forEach((k) => { next.castles[idx].scores[k] = clampScore(src[k]); });
    next.selectedCastle = idx;
    logAction(next, idx, 'scan', { castle: next.castles[idx].label, scores: clone(next.castles[idx].scores) });
    refreshScores(next);
    return ok(next);
  }

  function recordToState(rec) {
    const names = (rec && rec.players) || [];
    const started = createGame(names.length >= 2 ? names : ['Player 1', 'Player 2'], {
      id: rec && rec.id,
      startTime: rec && rec.startTime,
      version: rec && rec.version,
      includeSecrets: rec && rec.includeSecrets !== false && !(rec && rec.houseRules && rec.houseRules.includeSecrets === false),
      houseRules: rec && rec.houseRules
    });
    if (!started.ok) return started;
    return normalize({
      id: rec && rec.id,
      startTime: rec && rec.startTime,
      version: rec && rec.version,
      players: names,
      castles: rec && rec.castles,
      includeSecrets: rec && rec.includeSecrets,
      houseRules: rec && rec.houseRules
    });
  }

  const api = {
    GAME_KEY, MIN_PLAYERS, MAX_PLAYERS, DEFAULT_PLAYERS, MAX_ROW,
    ROWS, ALL_KEYS, SECRET_KEYS,
    createGame, init: createGame, normalize, activeRows, activeKeys,
    castleTotal, playerCastles, playerSummary, castleLabel, castleBuilders,
    setScore, bumpScore, selectCastle, selectRow, setView,
    canUndo, undo, standings, finish, recordToState,
    sanitizeScan, rescoreGrid, applyScan
  };
  global.BetweenTwoCastlesLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

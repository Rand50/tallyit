/* ==========================================================================
   TallyIt — Wingspan end-of-game scoring (window.WingspanLogic + module.exports)
   Pure functions: every mutator returns { ok, state, error } and leaves the
   input untouched. Highest total wins. Optional Oceania Nectar row.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'wingspan';
  const MIN_PLAYERS = 1;
  const MAX_PLAYERS = 7;
  const MAX_SCORE = 999;
  const BASE_CATS = [
    { key: 'birds', label: 'Birds', habitat: 'forest' },
    { key: 'foodOnCards', label: 'Food on Cards', habitat: 'forest' },
    { key: 'eggs', label: 'Eggs', habitat: 'grassland' },
    { key: 'roundGoals', label: 'Round Goals', habitat: 'grassland' },
    { key: 'tuckedCards', label: 'Tucked Cards', habitat: 'wetland' },
    { key: 'bonusCards', label: 'Bonus Cards', habitat: 'wetland' }
  ];
  const NECTAR_CAT = { key: 'nectar', label: 'Nectar', habitat: 'nectar' };
  const HABITATS = [
    { key: 'forest', label: 'Forest', cats: ['birds', 'foodOnCards'] },
    { key: 'grassland', label: 'Grassland', cats: ['eggs', 'roundGoals'] },
    { key: 'wetland', label: 'Wetland', cats: ['tuckedCards', 'bonusCards'] }
  ];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nameOf(p) { return typeof p === 'string' ? p : (p && (p.name || p.display_name)) || ''; }
  function fail(state, error) { return { ok: false, state: state, error: error }; }
  function ok(state) { return { ok: true, state: state, error: null }; }
  function int(v) { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? n : NaN; }
  function truthy(v, fallback) {
    if (v === undefined || v === null || v === '') return fallback;
    return !(v === false || v === 0 || v === '0' || v === 'false');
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

  function catsOf(state) {
    return state && state.oceaniaNectar ? BASE_CATS.concat([NECTAR_CAT]) : BASE_CATS.slice();
  }
  function catKeys(state) { return catsOf(state).map((c) => c.key); }

  function emptyScores(nectar) {
    const o = { birds: 0, foodOnCards: 0, eggs: 0, roundGoals: 0, tuckedCards: 0, bonusCards: 0, nectar: 0 };
    if (!nectar) o.nectar = 0;
    return o;
  }

  function playerTotal(state, playerIndex) {
    const p = state && state.players && state.players[playerIndex];
    if (!p) return 0;
    let t = 0;
    BASE_CATS.forEach((c) => { t += Math.max(0, int(p[c.key]) || 0); });
    if (state.oceaniaNectar) t += Math.max(0, int(p.nectar) || 0);
    return t;
  }

  function refreshScores(state) {
    state.players.forEach((p, i) => { p.score = playerTotal(state, i); });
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
      return fail(null, 'Wingspan needs 1 to 7 players');
    }
    const names = src.map((p, i) => String(nameOf(p) || '').trim() || ('Player ' + (i + 1)));
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return fail(null, 'Duplicate player name');
    const hr = opts.houseRules && typeof opts.houseRules === 'object' ? opts.houseRules : {};
    const oceaniaNectar = truthy(opts.oceaniaNectar != null ? opts.oceaniaNectar : hr.oceaniaNectar, false);
    const state = {
      id: opts.id || null,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: opts.version || (oceaniaNectar ? 'Oceania Nectar' : 'Base Game'),
      startTime: opts.startTime || new Date().toISOString(),
      endTime: null,
      target: null,
      lowWins: false,
      winner: null,
      oceaniaNectar: oceaniaNectar,
      houseRules: { oceaniaNectar: oceaniaNectar },
      selected: 0,
      players: src.map((p, i) => {
        const row = Object.assign({ name: names[i], score: 0 }, emptyScores(oceaniaNectar));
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

  function setScore(state, playerIndex, key, value) {
    if (!state) return fail(state, 'No Wingspan game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const keys = catKeys(state);
    if (keys.indexOf(key) < 0 && !(key === 'nectar' && state.oceaniaNectar)) {
      if (key === 'nectar' && !state.oceaniaNectar) return fail(state, 'Nectar scoring is off');
      return fail(state, 'Unknown Wingspan category');
    }
    const n = int(value);
    if (!Number.isFinite(n) || n < 0) return fail(state, 'Score must be a whole number 0 or higher');
    if (n > MAX_SCORE) return fail(state, 'Score is too high');
    const next = pushUndo(state);
    next.players[idx][key] = n;
    next.rounds = (next.rounds || []).concat([{
      ts: new Date().toISOString(),
      by: idx,
      mode: 'category',
      detail: { key: key, value: n, who: next.players[idx].name }
    }]);
    refreshScores(next);
    return ok(next);
  }

  function adjustScore(state, playerIndex, key, delta) {
    if (!state) return fail(state, 'No Wingspan game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const cur = Math.max(0, int(state.players[idx][key]) || 0);
    const d = int(delta);
    if (!Number.isFinite(d)) return fail(state, 'Score change must be a number');
    return setScore(state, idx, key, Math.max(0, cur + d));
  }

  function setOceaniaNectar(state, on) {
    if (!state) return fail(state, 'No Wingspan game');
    const nextOn = !!on;
    if (!!state.oceaniaNectar === nextOn) return ok(clone(state));
    const next = pushUndo(state);
    next.oceaniaNectar = nextOn;
    next.houseRules = Object.assign({}, next.houseRules || {}, { oceaniaNectar: nextOn });
    next.version = nextOn ? 'Oceania Nectar' : 'Base Game';
    refreshScores(next);
    return ok(next);
  }

  function selectPlayer(state, playerIndex) {
    if (!state) return fail(state, 'No Wingspan game');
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
    const rows = state.players.map((p, i) => ({
      index: i, name: p.name, score: playerTotal(state, i), userId: p.userId || null
    }));
    rows.sort((a, b) => b.score - a.score || a.index - b.index);
    let place = 1;
    rows.forEach((r, k) => {
      if (k > 0 && r.score !== rows[k - 1].score) place = k + 1;
      r.place = place;
      r.isWinner = r.place === 1;
    });
    return rows;
  }

  function finish(state) {
    if (!state) return { ok: false, record: null, error: 'No Wingspan game' };
    const ranked = standings(state);
    const winners = ranked.filter((r) => r.isWinner).map((r) => r.name);
    const cats = catsOf(state);
    const record = {
      id: state.id,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: state.version || (state.oceaniaNectar ? 'Oceania Nectar' : 'Base Game'),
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
          birds: Math.max(0, int(p.birds) || 0),
          foodOnCards: Math.max(0, int(p.foodOnCards) || 0),
          eggs: Math.max(0, int(p.eggs) || 0),
          roundGoals: Math.max(0, int(p.roundGoals) || 0),
          tuckedCards: Math.max(0, int(p.tuckedCards) || 0),
          bonusCards: Math.max(0, int(p.bonusCards) || 0)
        };
        if (state.oceaniaNectar) out.nectar = Math.max(0, int(p.nectar) || 0);
        if (p.userId) out.userId = p.userId;
        if (p.isSelf) out.isSelf = true;
        return out;
      }),
      rounds: clone(state.rounds || []),
      houseRules: { oceaniaNectar: !!state.oceaniaNectar },
      meta: {
        game_key: GAME_KEY,
        wingspan: {
          oceaniaNectar: !!state.oceaniaNectar,
          categories: cats.map((c) => c.key)
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  const api = {
    GAME_KEY, MIN_PLAYERS, MAX_PLAYERS, MAX_SCORE, BASE_CATS, NECTAR_CAT, HABITATS,
    createGame, catsOf, catKeys, playerTotal, setScore, adjustScore, setOceaniaNectar,
    selectPlayer, canUndo, undo, standings, finish
  };
  global.WingspanLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

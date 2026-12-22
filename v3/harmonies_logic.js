/* ==========================================================================
   TallyIt — Harmonies end-of-game scoring (window.HarmoniesLogic + module.exports)
   Pure functions: every mutator returns { ok, state, error } and leaves the
   input untouched. Highest total wins. A score tie breaks on Animal cubes
   when any tied player has entered cubes; otherwise the win is shared.
   Nature's Spirit is an optional row. Board side only changes the Water label.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'harmonies';
  const MIN_PLAYERS = 1;
  const MAX_PLAYERS = 4;
  const MAX_SCORE = 999;
  const BASE_CATS = [
    { key: 'trees', label: 'Trees', band: 'forest' },
    { key: 'mountains', label: 'Mountains', band: 'forest' },
    { key: 'fields', label: 'Fields', band: 'fields' },
    { key: 'buildings', label: 'Buildings', band: 'fields' },
    { key: 'water', label: 'Water', band: 'river' },
    { key: 'animals', label: 'Animals', band: 'river' }
  ];
  const SPIRIT_CAT = { key: 'naturesSpirit', label: "Nature's Spirit", band: 'river' };
  const BANDS = [
    { key: 'forest', label: 'Forest & Peaks', cats: ['trees', 'mountains'] },
    { key: 'fields', label: 'Fields & Village', cats: ['fields', 'buildings'] },
    { key: 'river', label: 'River & Wildlife', cats: ['water', 'animals'] }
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
  function sideOf(v) {
    const s = String(v || '').toLowerCase();
    if (s === 'islands' || s === 'b' || s === 'side b' || /island/.test(s)) return 'islands';
    return 'river';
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

  function spiritOn(state) { return !!(state && state.naturesSpirit); }
  function catsOf(state) {
    return spiritOn(state) ? BASE_CATS.concat([SPIRIT_CAT]) : BASE_CATS.slice();
  }
  function catKeys(state) { return catsOf(state).map((c) => c.key); }
  function waterSubtitle(state) { return state && state.boardSide === 'islands' ? 'Islands' : 'River'; }
  function versionLabel(state) {
    const side = state && state.boardSide === 'islands' ? 'Side B (Islands)' : 'Side A (River)';
    return spiritOn(state) ? side + " · Nature's Spirit" : side;
  }

  function emptyScores() {
    return { trees: 0, mountains: 0, fields: 0, buildings: 0, water: 0, animals: 0, naturesSpirit: 0, animalCubes: 0 };
  }

  function playerTotal(state, playerIndex) {
    const p = state && state.players && state.players[playerIndex];
    if (!p) return 0;
    let t = 0;
    BASE_CATS.forEach((c) => { t += Math.max(0, int(p[c.key]) || 0); });
    if (spiritOn(state)) t += Math.max(0, int(p.naturesSpirit) || 0);
    return t;
  }
  function cubesOf(state, playerIndex) {
    const p = state && state.players && state.players[playerIndex];
    return p ? Math.max(0, int(p.animalCubes) || 0) : 0;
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

  function createGame(players, opts) {
    opts = opts || {};
    const src = Array.isArray(players) ? players : [];
    if (src.length < MIN_PLAYERS || src.length > MAX_PLAYERS) {
      return fail(null, 'Harmonies needs 1 to 4 players');
    }
    const names = src.map((p, i) => String(nameOf(p) || '').trim() || ('Player ' + (i + 1)));
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return fail(null, 'Duplicate player name');
    const hr = opts.houseRules && typeof opts.houseRules === 'object' ? opts.houseRules : {};
    const naturesSpirit = truthy(opts.naturesSpirit != null ? opts.naturesSpirit : hr.naturesSpirit, false);
    const boardSide = sideOf(opts.boardSide != null ? opts.boardSide : hr.boardSide);
    const state = {
      id: opts.id || null,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: opts.version || null,
      startTime: opts.startTime || new Date().toISOString(),
      endTime: null,
      target: null,
      lowWins: false,
      winner: null,
      boardSide: boardSide,
      naturesSpirit: naturesSpirit,
      houseRules: { boardSide: boardSide, naturesSpirit: naturesSpirit },
      selected: 0,
      players: src.map((p, i) => {
        const row = Object.assign({ name: names[i], score: 0 }, emptyScores());
        if (p && typeof p === 'object') {
          if (p.userId) row.userId = p.userId;
          if (p.isSelf) row.isSelf = true;
        }
        return row;
      }),
      rounds: [],
      undoStack: []
    };
    state.version = versionLabel(state);
    return ok(refreshScores(state));
  }

  function setScore(state, playerIndex, key, value) {
    if (!state) return fail(state, 'No Harmonies game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    if (key === 'naturesSpirit' && !state.naturesSpirit) return fail(state, "Nature's Spirit scoring is off");
    if (catKeys(state).indexOf(key) < 0) return fail(state, 'Unknown Harmonies category');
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
    if (!state) return fail(state, 'No Harmonies game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const cur = Math.max(0, int(state.players[idx][key]) || 0);
    const d = int(delta);
    if (!Number.isFinite(d)) return fail(state, 'Score change must be a number');
    return setScore(state, idx, key, Math.max(0, cur + d));
  }

  function setAnimalCubes(state, playerIndex, value) {
    if (!state) return fail(state, 'No Harmonies game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const n = int(value);
    if (!Number.isFinite(n) || n < 0) return fail(state, 'Animal cubes must be a whole number 0 or higher');
    if (n > MAX_SCORE) return fail(state, 'Animal cubes are too high');
    const next = pushUndo(state);
    next.players[idx].animalCubes = n;
    next.rounds = (next.rounds || []).concat([{
      ts: new Date().toISOString(),
      by: idx,
      mode: 'tiebreak',
      detail: { key: 'animalCubes', value: n, who: next.players[idx].name }
    }]);
    refreshScores(next);
    return ok(next);
  }

  function adjustAnimalCubes(state, playerIndex, delta) {
    if (!state) return fail(state, 'No Harmonies game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const cur = cubesOf(state, idx);
    const d = int(delta);
    if (!Number.isFinite(d)) return fail(state, 'Animal cube change must be a number');
    return setAnimalCubes(state, idx, Math.max(0, cur + d));
  }

  function setNaturesSpirit(state, on) {
    if (!state) return fail(state, 'No Harmonies game');
    const nextOn = !!on;
    if (!!state.naturesSpirit === nextOn) return ok(clone(state));
    const next = pushUndo(state);
    next.naturesSpirit = nextOn;
    next.houseRules = Object.assign({}, next.houseRules || {}, { naturesSpirit: nextOn });
    next.version = versionLabel(next);
    refreshScores(next);
    return ok(next);
  }

  function setBoardSide(state, side) {
    if (!state) return fail(state, 'No Harmonies game');
    const nextSide = sideOf(side);
    if (state.boardSide === nextSide) return ok(clone(state));
    const next = pushUndo(state);
    next.boardSide = nextSide;
    next.houseRules = Object.assign({}, next.houseRules || {}, { boardSide: nextSide });
    next.version = versionLabel(next);
    return ok(next);
  }

  function selectPlayer(state, playerIndex) {
    if (!state) return fail(state, 'No Harmonies game');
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
      index: i,
      name: p.name,
      score: playerTotal(state, i),
      animalCubes: cubesOf(state, i),
      userId: p.userId || null
    }));
    const best = rows.reduce((m, r) => Math.max(m, r.score), 0);
    const top = rows.filter((r) => r.score === best);
    const maxCubes = top.reduce((m, r) => Math.max(m, r.animalCubes), 0);
    const cubesMatter = top.length > 1 && maxCubes > 0;
    rows.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (cubesMatter && a.score === best) return b.animalCubes - a.animalCubes || a.index - b.index;
      return a.index - b.index;
    });
    let place = 1;
    rows.forEach((r, k) => {
      if (k > 0) {
        const prev = rows[k - 1];
        const sameScore = r.score === prev.score;
        const sameCubes = !cubesMatter || r.score !== best || r.animalCubes === prev.animalCubes;
        if (!(sameScore && sameCubes)) place = k + 1;
      }
      r.place = place;
      r.isWinner = r.place === 1;
    });
    return rows;
  }

  function finish(state) {
    if (!state) return { ok: false, record: null, error: 'No Harmonies game' };
    const ranked = standings(state);
    const winners = ranked.filter((r) => r.isWinner).map((r) => r.name);
    const cats = catsOf(state);
    const record = {
      id: state.id,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: state.version || versionLabel(state),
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
          trees: Math.max(0, int(p.trees) || 0),
          mountains: Math.max(0, int(p.mountains) || 0),
          fields: Math.max(0, int(p.fields) || 0),
          buildings: Math.max(0, int(p.buildings) || 0),
          water: Math.max(0, int(p.water) || 0),
          animals: Math.max(0, int(p.animals) || 0),
          animalCubes: cubesOf(state, i)
        };
        if (spiritOn(state)) out.naturesSpirit = Math.max(0, int(p.naturesSpirit) || 0);
        if (p.userId) out.userId = p.userId;
        if (p.isSelf) out.isSelf = true;
        return out;
      }),
      rounds: clone(state.rounds || []),
      houseRules: { boardSide: state.boardSide === 'islands' ? 'islands' : 'river', naturesSpirit: !!state.naturesSpirit },
      meta: {
        game_key: GAME_KEY,
        harmonies: {
          boardSide: state.boardSide === 'islands' ? 'islands' : 'river',
          naturesSpirit: !!state.naturesSpirit,
          waterSubtitle: waterSubtitle(state),
          categories: cats.map((c) => c.key)
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  const api = {
    GAME_KEY, MIN_PLAYERS, MAX_PLAYERS, MAX_SCORE, BASE_CATS, SPIRIT_CAT, BANDS,
    createGame, catsOf, catKeys, waterSubtitle, versionLabel, playerTotal, cubesOf,
    setScore, adjustScore, setAnimalCubes, adjustAnimalCubes, setNaturesSpirit, setBoardSide,
    selectPlayer, canUndo, undo, standings, finish
  };
  global.HarmoniesLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

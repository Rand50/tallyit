/* ==========================================================================
   TallyIt — Backgammon match scoring (window.TallyItBackgammon + module.exports)
   Two players. Highest match score wins. Doubling cube 1–64, Crawford, undo.
   Pure functions: every mutator returns { ok, state, error } and leaves the
   input untouched.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'backgammon';
  const WIN_MULT = { single: 1, gammon: 2, backgammon: 3, drop: 1 };
  const MATCH_LENGTHS = [1, 3, 5, 7, 11, 0];
  const MAX_CUBE = 64;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nameOf(p) { return typeof p === 'string' ? p : (p && (p.name || p.display_name)) || ''; }
  function fail(state, error) { return { ok: false, state: state, error: error }; }
  function ok(state) { return { ok: true, state: state, error: null }; }

  function normalizeRules(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    let matchLength = src.matchLength;
    if (matchLength === 'unlimited' || matchLength === 'Unlimited') matchLength = 0;
    matchLength = Number(matchLength);
    if (!MATCH_LENGTHS.includes(matchLength)) matchLength = 5;
    const doublingCube = src.doublingCube !== false && src.doublingCube !== 0 && src.doublingCube !== '0';
    const crawford = src.crawford !== false && src.crawford !== 0 && src.crawford !== '0';
    const diceRoller = src.diceRoller !== false && src.diceRoller !== 0 && src.diceRoller !== '0';
    return {
      matchLength: matchLength,
      target: matchLength > 0 ? matchLength : null,
      doublingCube: doublingCube,
      crawford: crawford,
      diceRoller: diceRoller
    };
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

  function resetCube(state) {
    state.cube = { value: 1, owner: null, offered: null, offeredBy: null };
  }

  function crawfordApplies(state) {
    return !!(state.rules.crawford && state.rules.doublingCube && state.rules.target && state.rules.target > 1);
  }

  function maybeCrawford(state) {
    state.crawford.active = false;
    if (!crawfordApplies(state) || state.crawford.used || state.over) return;
    const t = state.rules.target - 1;
    if (state.players.some((p) => p.score === t) && state.players.every((p) => p.score < state.rules.target)) {
      state.crawford.active = true;
      state.crawford.used = true;
    }
  }

  function checkMatchOver(state) {
    if (!state.rules.target) { state.over = false; state.winner = null; return; }
    const hi = Math.max(state.players[0].score, state.players[1].score);
    if (hi >= state.rules.target) {
      state.over = true;
      const winners = state.players.filter((p) => p.score === hi);
      state.winner = winners.map((p) => p.name).join(', ');
    } else {
      state.over = false;
      state.winner = null;
    }
  }

  function applyPoints(state, winnerIdx, winType, cubeValue) {
    const mult = WIN_MULT[winType];
    const points = mult * cubeValue;
    const prev = state.players.map((p) => p.score);
    state.players[winnerIdx].score += points;
    const running = state.players.map((p) => p.score);
    const deltas = running.map((v, i) => v - prev[i]);
    const round = {
      ts: new Date().toISOString(),
      by: winnerIdx,
      mode: 'backgammon',
      prev: prev,
      deltas: deltas,
      detail: {
        winner: state.players[winnerIdx].name,
        winnerIndex: winnerIdx,
        winType: winType,
        cube: cubeValue,
        points: points,
        crawford: !!state.crawford.active,
        running: running.slice()
      }
    };
    state.rounds.push(round);
    resetCube(state);
    checkMatchOver(state);
    maybeCrawford(state);
    return state;
  }

  function memberOf(m) {
    const name = String(nameOf(m) || '').trim();
    if (!name) return null;
    const o = { name: name };
    if (m && m.userId != null) o.userId = m.userId;
    if (m && m.user_id != null && o.userId == null) o.userId = m.user_id;
    if (m && m.isSelf) o.isSelf = true;
    return o;
  }

  function createGame(players, opts) {
    opts = opts || {};
    const src = Array.isArray(players) ? players : [];
    if (src.length !== 2) return fail(null, 'Backgammon needs exactly 2 sides');
    const teams = opts.mode === 'teams' || src.some((p) => p && Array.isArray(p.members) && p.members.length);
    const seated = src.map((p, i) => {
      const o = typeof p === 'string' ? { name: p } : { ...(p || {}) };
      o.name = String(nameOf(p) || '').trim() || (teams ? (i === 0 ? 'Ivory' : 'Obsidian') : ('Player ' + (i + 1)));
      o.score = 0;
      if (p && p.userId != null) o.userId = p.userId;
      if (p && p.user_id != null && o.userId == null) o.userId = p.user_id;
      if (teams) {
        o.members = (Array.isArray(p && p.members) ? p.members : []).map(memberOf).filter(Boolean);
        o.userId = null;
        delete o.isSelf;
      } else {
        delete o.members;
      }
      return o;
    });
    if (teams) {
      if (seated.some((p) => !p.members.length)) return fail(null, 'Each side needs at least one player');
      const names = seated.flatMap((p) => p.members.map((m) => m.name.toLowerCase()));
      if (new Set(names).size !== names.length) return fail(null, 'Duplicate player name');
      if (names.length < 3) return fail(null, 'Team play needs a teammate on at least one side');
    } else if (seated[0].name.toLowerCase() === seated[1].name.toLowerCase()) return fail(null, 'Duplicate player name');
    const rules = normalizeRules(opts.houseRules || opts.rules || {});
    const state = {
      type: GAME_KEY,
      gameKey: GAME_KEY,
      id: opts.id || null,
      startTime: opts.startTime || new Date().toISOString(),
      players: seated,
      mode: teams ? 'teams' : 'solo',
      rules: rules,
      target: rules.target,
      cube: { value: 1, owner: null, offered: null, offeredBy: null },
      crawford: { active: false, used: false },
      rounds: [],
      undoStack: [],
      over: false,
      winner: null,
      lowWins: false
    };
    return ok(state);
  }

  function canOfferDouble(state, playerIndex) {
    if (!state || state.over) return false;
    if (!state.rules.doublingCube) return false;
    if (state.crawford.active) return false;
    if (state.cube.offered != null) return false;
    if (state.cube.value >= MAX_CUBE) return false;
    if (state.cube.owner == null) return playerIndex === 0 || playerIndex === 1;
    return state.cube.owner === playerIndex;
  }

  function offerDouble(state, playerIndex) {
    if (!state) return fail(state, 'No Backgammon game');
    if (!canOfferDouble(state, playerIndex)) {
      if (state.over) return fail(state, 'Match is over');
      if (!state.rules.doublingCube) return fail(state, 'Doubling cube is off');
      if (state.crawford.active) return fail(state, 'Crawford game: the cube is out of play');
      if (state.cube.offered != null) return fail(state, 'A double is already offered');
      if (state.cube.value >= MAX_CUBE) return fail(state, 'The cube is already at 64');
      return fail(state, 'Only the cube owner may double');
    }
    const next = pushUndo(state);
    next.cube.offered = next.cube.value * 2;
    next.cube.offeredBy = playerIndex;
    return ok(next);
  }

  function takeDouble(state) {
    if (!state) return fail(state, 'No Backgammon game');
    if (state.cube.offered == null) return fail(state, 'No double to take');
    const next = pushUndo(state);
    next.cube.value = next.cube.offered;
    next.cube.owner = next.cube.offeredBy === 0 ? 1 : 0;
    next.cube.offered = null;
    next.cube.offeredBy = null;
    return ok(next);
  }

  function dropDouble(state) {
    if (!state) return fail(state, 'No Backgammon game');
    if (state.over) return fail(state, 'Match is over');
    if (state.cube.offered == null || state.cube.offeredBy == null) return fail(state, 'No double to drop');
    const next = pushUndo(state);
    const doubler = next.cube.offeredBy;
    const cubeNow = next.cube.value;
    next.cube.offered = null;
    next.cube.offeredBy = null;
    applyPoints(next, doubler, 'drop', cubeNow);
    return ok(next);
  }

  function recordWin(state, winnerIndex, winType) {
    if (!state) return fail(state, 'No Backgammon game');
    if (state.over) return fail(state, 'Match is over');
    if (state.cube.offered != null) return fail(state, 'Resolve the double first');
    const idx = Number(winnerIndex);
    if (idx !== 0 && idx !== 1) return fail(state, 'Pick the winner');
    const kind = String(winType || '').toLowerCase();
    if (kind !== 'single' && kind !== 'gammon' && kind !== 'backgammon') return fail(state, 'Pick Single, Gammon, or Backgammon');
    const next = pushUndo(state);
    applyPoints(next, idx, kind, next.cube.value);
    return ok(next);
  }

  function editRound(state, index, patch) {
    if (!state || !Array.isArray(state.rounds)) return fail(state, 'No games recorded');
    const i = Number(index);
    if (i < 0 || i >= state.rounds.length) return fail(state, 'No such game');
    const snap = clone(state);
    const rounds = state.rounds.map((r, k) => {
      if (k !== i) return r;
      const d = { ...(r.detail || {}), ...(patch || {}) };
      if (patch && patch.winnerIndex != null) d.winnerIndex = Number(patch.winnerIndex);
      if (patch && patch.winType) d.winType = String(patch.winType).toLowerCase();
      return { ...r, detail: d, by: d.winnerIndex };
    });
    const next = clone(state);
    next.players.forEach((p) => { p.score = 0; });
    next.rounds = [];
    next.cube = { value: 1, owner: null, offered: null, offeredBy: null };
    next.crawford = { active: false, used: false };
    next.over = false;
    next.winner = null;
    next.undoStack = state.undoStack || [];
    for (let k = 0; k < rounds.length; k++) {
      const d = rounds[k].detail || {};
      const idx = d.winnerIndex != null ? d.winnerIndex : rounds[k].by;
      const kind = d.winType || 'single';
      const cube = d.cube != null ? d.cube : next.cube.value;
      applyPoints(next, idx, kind, cube);
    }
    next.cube = clone(snap.cube);
    next._v121EditUndo = snap;
    return ok(next);
  }

  function undoRoundEdit(state) {
    if (!state || !state._v121EditUndo) return fail(state, 'Nothing to undo');
    return ok(clone(state._v121EditUndo));
  }

  function canUndo(state) { return !!(state && Array.isArray(state.undoStack) && state.undoStack.length); }

  function undo(state) {
    if (!canUndo(state)) return fail(state, 'Nothing to undo');
    const prev = clone(state.undoStack[state.undoStack.length - 1]);
    prev.undoStack = state.undoStack.slice(0, -1);
    return ok(prev);
  }

  function standings(state) {
    if (!state) return [];
    const rows = state.players.map((p, i) => ({ index: i, name: p.name, score: p.score, userId: p.userId || null }));
    rows.sort((a, b) => b.score - a.score || a.index - b.index);
    let place = 1;
    rows.forEach((r, k) => {
      if (k > 0 && r.score !== rows[k - 1].score) place = k + 1;
      r.place = place;
      r.isWinner = !!(state.over && r.score === rows[0].score && rows[0].score > 0) || (!state.rules.target && r.place === 1 && rows[0].score !== rows[1].score);
    });
    return rows;
  }

  function finish(state, opts) {
    opts = opts || {};
    if (!state) return { ok: false, record: null, error: 'No Backgammon game' };
    if (!state.over && !opts.force && state.rules.target) return { ok: false, record: null, error: 'Match is still in progress' };
    const ranked = standings(state);
    const hi = Math.max(state.players[0].score, state.players[1].score);
    const teamLabel = (p) => (state.mode === 'teams' && Array.isArray(p.members) && p.members.length)
      ? (p.name + ' (' + p.members.map((m) => m.name).join(' & ') + ')')
      : p.name;
    const winnerNames = hi > 0 ? state.players.filter((p) => p.score === hi).map(teamLabel) : [];
    const record = {
      id: state.id,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: state.rules.target ? (state.rules.target + ' point match') : 'Unlimited',
      startTime: state.startTime,
      endTime: new Date().toISOString(),
      target: state.rules.target,
      lowWins: false,
      winner: winnerNames.join(', '),
      winnerNames: winnerNames,
      players: state.players.map((p, i) => {
        const row = ranked.find((r) => r.index === i);
        const out = { name: p.name, score: p.score, place: row ? row.place : i + 1, isWinner: winnerNames.indexOf(p.name) >= 0 };
        if (state.mode === 'teams' && Array.isArray(p.members) && p.members.length) {
          out.members = p.members.map((m) => ({ name: m.name, userId: m.userId || null, isSelf: !!m.isSelf }));
          out.isTeam = true;
        } else {
          if (p.userId) out.userId = p.userId;
          if (p.isSelf) out.isSelf = true;
        }
        return out;
      }),
      rounds: clone(state.rounds),
      houseRules: {
        matchLength: state.rules.matchLength,
        doublingCube: state.rules.doublingCube,
        crawford: state.rules.crawford,
        diceRoller: state.rules.diceRoller
      },
      meta: {
        game_key: GAME_KEY,
        mode: state.mode === 'teams' ? 'teams' : 'solo',
        backgammon: {
          target: state.rules.target,
          rules: clone(state.rules),
          crawfordUsed: !!state.crawford.used,
          rounds: state.rounds.map((r) => clone(r.detail))
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  const api = {
    GAME_KEY, WIN_MULT, MATCH_LENGTHS, MAX_CUBE,
    createGame, offerDouble, takeDouble, dropDouble, recordWin,
    canOfferDouble, canUndo, undo, standings, finish, normalizeRules,
    editRound, undoRoundEdit
  };
  global.TallyItBackgammon = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

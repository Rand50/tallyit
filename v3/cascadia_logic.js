/* ==========================================================================
   TallyIt — Cascadia end-of-game scoring (window.CascadiaLogic + module.exports)
   Pure functions: every mutator returns { ok, state, error } and leaves the
   input untouched. Highest total wins. Ties break on most Nature Tokens;
   a remaining tie is shared. Majority bonuses are computed live per habitat.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'cascadia';
  const MIN_PLAYERS = 1;
  const MAX_PLAYERS = 6;
  const MAX_SCORE = 99;
  const WILDLIFE = [
    { key: 'bear', label: 'Bear' },
    { key: 'elk', label: 'Elk' },
    { key: 'salmon', label: 'Salmon' },
    { key: 'hawk', label: 'Hawk' },
    { key: 'fox', label: 'Fox' }
  ];
  const HABITATS = [
    { key: 'mountains', label: 'Mountains' },
    { key: 'forests', label: 'Forests' },
    { key: 'prairies', label: 'Prairies' },
    { key: 'wetlands', label: 'Wetlands' },
    { key: 'rivers', label: 'Rivers' }
  ];
  const TOKEN = { key: 'natureTokens', label: 'Nature Tokens' };
  const CATS = WILDLIFE.concat(HABITATS).concat([TOKEN]);

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nameOf(p) { return typeof p === 'string' ? p : (p && (p.name || p.display_name)) || ''; }
  function fail(state, error) { return { ok: false, state: state, error: error }; }
  function ok(state) { return { ok: true, state: state, error: null }; }
  function int(v) { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? n : NaN; }
  function catKeys() { return CATS.map((c) => c.key); }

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

  function emptyScores() {
    const row = { natureTokens: 0 };
    WILDLIFE.forEach((c) => { row[c.key] = 0; });
    HABITATS.forEach((c) => { row[c.key] = 0; });
    return row;
  }

  function wildlifeTotal(player) {
    return WILDLIFE.reduce((s, c) => s + Math.max(0, int(player && player[c.key]) || 0), 0);
  }
  function habitatSize(player, key) {
    return Math.max(0, int(player && player[key]) || 0);
  }
  function habitatTotal(player) {
    return HABITATS.reduce((s, c) => s + habitatSize(player, c.key), 0);
  }
  function tokensOf(player) {
    return Math.max(0, int(player && player.natureTokens) || 0);
  }

  function majorityForHabitat(sizes) {
    const n = sizes.length;
    const bonuses = sizes.map(() => 0);
    const largest = sizes.reduce((m, v) => Math.max(m, v), 0);
    if (largest <= 0) return bonuses;
    if (n === 1) {
      if (sizes[0] >= 7) bonuses[0] = 2;
      return bonuses;
    }
    const firstIdx = [];
    sizes.forEach((v, i) => { if (v === largest && v > 0) firstIdx.push(i); });
    if (n === 2) {
      if (firstIdx.length === 1) bonuses[firstIdx[0]] = 2;
      else firstIdx.forEach((i) => { bonuses[i] = 1; });
      return bonuses;
    }
    if (firstIdx.length === 1) {
      bonuses[firstIdx[0]] = 3;
      const rest = sizes.map((v, i) => (i === firstIdx[0] ? 0 : v));
      const second = rest.reduce((m, v) => Math.max(m, v), 0);
      if (second > 0) {
        const secondIdx = [];
        rest.forEach((v, i) => { if (v === second) secondIdx.push(i); });
        if (secondIdx.length === 1) bonuses[secondIdx[0]] = 1;
      }
      return bonuses;
    }
    if (firstIdx.length === 2) {
      firstIdx.forEach((i) => { bonuses[i] = 2; });
      return bonuses;
    }
    firstIdx.forEach((i) => { bonuses[i] = 1; });
    return bonuses;
  }

  function habitatBonuses(state) {
    const out = {};
    if (!state || !Array.isArray(state.players)) return out;
    HABITATS.forEach((h) => {
      out[h.key] = majorityForHabitat(state.players.map((p) => habitatSize(p, h.key)));
    });
    return out;
  }

  function bonusTotal(state, playerIndex) {
    const table = habitatBonuses(state);
    return HABITATS.reduce((s, h) => s + ((table[h.key] && table[h.key][playerIndex]) || 0), 0);
  }

  function playerBreakdown(state, playerIndex) {
    const p = state && state.players && state.players[playerIndex];
    if (!p) return { wildlife: 0, habitats: 0, majority: 0, natureTokens: 0, total: 0, bonuses: {} };
    const table = habitatBonuses(state);
    const bonuses = {};
    HABITATS.forEach((h) => { bonuses[h.key] = (table[h.key] && table[h.key][playerIndex]) || 0; });
    const wildlife = wildlifeTotal(p);
    const habitats = habitatTotal(p);
    const majority = HABITATS.reduce((s, h) => s + bonuses[h.key], 0);
    const natureTokens = tokensOf(p);
    return {
      wildlife: wildlife,
      habitats: habitats,
      majority: majority,
      natureTokens: natureTokens,
      total: wildlife + habitats + majority + natureTokens,
      bonuses: bonuses
    };
  }

  function playerTotal(state, playerIndex) {
    return playerBreakdown(state, playerIndex).total;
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
      return fail(null, 'Cascadia needs 1 to 6 players');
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
    return ok(refreshScores(state));
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return createGame(['Player 1']);
    const names = Array.isArray(raw.players) ? raw.players : [];
    const started = createGame(names.length ? names : ['Player 1'], {
      id: raw.id, startTime: raw.startTime, version: raw.version
    });
    if (!started.ok) return started;
    const state = started.state;
    state.players.forEach((p, i) => {
      const src = names[i] && typeof names[i] === 'object' ? names[i] : {};
      catKeys().forEach((k) => {
        const n = int(src[k]);
        p[k] = Number.isFinite(n) && n > 0 ? Math.min(MAX_SCORE, n) : 0;
      });
    });
    if (Number.isInteger(raw.selected) && raw.selected >= 0 && raw.selected < state.players.length) {
      state.selected = raw.selected;
    }
    return ok(refreshScores(state));
  }

  function setScore(state, playerIndex, key, value) {
    if (!state) return fail(state, 'No Cascadia game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    if (catKeys().indexOf(key) < 0) return fail(state, 'Unknown Cascadia category');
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
    if (!state) return fail(state, 'No Cascadia game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const cur = Math.max(0, int(state.players[idx][key]) || 0);
    const d = int(delta);
    if (!Number.isFinite(d)) return fail(state, 'Score change must be a number');
    return setScore(state, idx, key, Math.max(0, cur + d));
  }

  function selectPlayer(state, playerIndex) {
    if (!state) return fail(state, 'No Cascadia game');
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
    const table = habitatBonuses(state);
    const rows = state.players.map((p, i) => {
      const breakdown = playerBreakdown(state, i);
      return {
        index: i,
        name: p.name,
        score: breakdown.total,
        wildlife: breakdown.wildlife,
        habitats: breakdown.habitats,
        majority: breakdown.majority,
        natureTokens: breakdown.natureTokens,
        bonuses: breakdown.bonuses,
        habitatBonuses: HABITATS.reduce((o, h) => {
          o[h.key] = (table[h.key] && table[h.key][i]) || 0;
          return o;
        }, {}),
        userId: p.userId || null
      };
    });
    const best = rows.reduce((m, r) => Math.max(m, r.score), 0);
    const top = rows.filter((r) => r.score === best);
    const maxTokens = top.reduce((m, r) => Math.max(m, r.natureTokens), 0);
    rows.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.score === best && top.length > 1) return b.natureTokens - a.natureTokens || a.index - b.index;
      return a.index - b.index;
    });
    let place = 1;
    rows.forEach((r, k) => {
      if (k > 0) {
        const prev = rows[k - 1];
        const sameScore = r.score === prev.score;
        const sameTokens = r.score !== best || top.length < 2 || r.natureTokens === prev.natureTokens;
        if (!(sameScore && sameTokens)) place = k + 1;
      }
      r.place = place;
      r.isWinner = r.place === 1;
    });
    return rows;
  }

  function finish(state) {
    if (!state) return { ok: false, record: null, error: 'No Cascadia game' };
    const ranked = standings(state);
    const winners = ranked.filter((r) => r.isWinner).map((r) => r.name);
    const table = habitatBonuses(state);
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
        const breakdown = playerBreakdown(state, i);
        const out = {
          name: p.name,
          score: breakdown.total,
          place: row ? row.place : i + 1,
          isWinner: !!(row && row.isWinner),
          bear: Math.max(0, int(p.bear) || 0),
          elk: Math.max(0, int(p.elk) || 0),
          salmon: Math.max(0, int(p.salmon) || 0),
          hawk: Math.max(0, int(p.hawk) || 0),
          fox: Math.max(0, int(p.fox) || 0),
          mountains: Math.max(0, int(p.mountains) || 0),
          forests: Math.max(0, int(p.forests) || 0),
          prairies: Math.max(0, int(p.prairies) || 0),
          wetlands: Math.max(0, int(p.wetlands) || 0),
          rivers: Math.max(0, int(p.rivers) || 0),
          natureTokens: tokensOf(p),
          majorityBonus: breakdown.majority,
          habitatBonuses: breakdown.bonuses
        };
        if (p.userId) out.userId = p.userId;
        if (p.isSelf) out.isSelf = true;
        return out;
      }),
      rounds: clone(state.rounds || []),
      houseRules: {},
      meta: {
        game_key: GAME_KEY,
        cascadia: {
          wildlife: WILDLIFE.map((c) => c.key),
          habitats: HABITATS.map((c) => c.key),
          majority: table
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  const api = {
    GAME_KEY, MIN_PLAYERS, MAX_PLAYERS, MAX_SCORE, WILDLIFE, HABITATS, TOKEN, CATS,
    createGame, init: createGame, normalize, catKeys, wildlifeTotal, habitatTotal, tokensOf,
    habitatBonuses, bonusTotal, playerBreakdown, playerTotal, majorityForHabitat,
    setScore, adjustScore, selectPlayer, canUndo, undo, standings, finish
  };
  global.CascadiaLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

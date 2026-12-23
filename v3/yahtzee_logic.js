/* ==========================================================================
   TallyIt — Yahtzee scoring (window.YahtzeeLogic + module.exports)
   Pure functions: every mutator returns { ok, state, error } and leaves the
   input untouched. Highest Grand Total wins. Ties are shared.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'yahtzee';
  const MIN_PLAYERS = 1;
  const MAX_PLAYERS = 8;
  const UPPER_BONUS_LINE = 63;
  const UPPER_BONUS = 35;
  const YAHTZEE_BONUS = 100;
  const MAX_YAHTZEE_BONUS = 12;

  const CATEGORIES = [
    { key: 'aces', label: 'Aces', short: '1s', section: 'upper', kind: 'upper', face: 1 },
    { key: 'twos', label: 'Twos', short: '2s', section: 'upper', kind: 'upper', face: 2 },
    { key: 'threes', label: 'Threes', short: '3s', section: 'upper', kind: 'upper', face: 3 },
    { key: 'fours', label: 'Fours', short: '4s', section: 'upper', kind: 'upper', face: 4 },
    { key: 'fives', label: 'Fives', short: '5s', section: 'upper', kind: 'upper', face: 5 },
    { key: 'sixes', label: 'Sixes', short: '6s', section: 'upper', kind: 'upper', face: 6 },
    { key: 'threeKind', label: '3 of a Kind', short: '3 of a Kind', section: 'lower', kind: 'sum' },
    { key: 'fourKind', label: '4 of a Kind', short: '4 of a Kind', section: 'lower', kind: 'sum' },
    { key: 'fullHouse', label: 'Full House', short: 'Full House', section: 'lower', kind: 'fixed', value: 25 },
    { key: 'smallStraight', label: 'Small Straight', short: 'Sm. Straight', section: 'lower', kind: 'fixed', value: 30 },
    { key: 'largeStraight', label: 'Large Straight', short: 'Lg. Straight', section: 'lower', kind: 'fixed', value: 40 },
    { key: 'yahtzee', label: 'YAHTZEE', short: 'YAHTZEE', section: 'lower', kind: 'fixed', value: 50 },
    { key: 'chance', label: 'Chance', short: 'Chance', section: 'lower', kind: 'sum' }
  ];
  const CAT_BY_KEY = {};
  CATEGORIES.forEach((c) => { CAT_BY_KEY[c.key] = c; });
  const UPPER_KEYS = CATEGORIES.filter((c) => c.section === 'upper').map((c) => c.key);
  const LOWER_KEYS = CATEGORIES.filter((c) => c.section === 'lower').map((c) => c.key);
  const ALL_KEYS = CATEGORIES.map((c) => c.key);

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

  function emptyScores() {
    const scores = {};
    ALL_KEYS.forEach((k) => { scores[k] = null; });
    return scores;
  }

  function catOf(key) { return CAT_BY_KEY[key] || null; }

  function upperChoices(key) {
    const cat = catOf(key);
    if (!cat || cat.kind !== 'upper') return [];
    const out = [0];
    for (let n = 1; n <= 5; n++) out.push(cat.face * n);
    return out;
  }

  function isLegalScore(key, value) {
    const cat = catOf(key);
    if (!cat) return false;
    const n = int(value);
    if (!Number.isFinite(n)) return false;
    if (cat.kind === 'upper') return upperChoices(key).indexOf(n) >= 0;
    if (cat.kind === 'fixed') return n === 0 || n === cat.value;
    if (cat.kind === 'sum') return n === 0 || (n >= 5 && n <= 30);
    return false;
  }

  function filled(v) { return v !== null && v !== undefined && v !== ''; }

  function scoreOf(player, key) {
    const v = player && player.scores ? player.scores[key] : null;
    return filled(v) ? int(v) : 0;
  }

  function upperSubtotal(player) {
    return UPPER_KEYS.reduce((s, k) => s + (filled(player && player.scores && player.scores[k]) ? scoreOf(player, k) : 0), 0);
  }

  function playerSummary(state, playerIndex) {
    const p = state && state.players && state.players[playerIndex];
    const upper = p ? upperSubtotal(p) : 0;
    const bonus = upper >= UPPER_BONUS_LINE ? UPPER_BONUS : 0;
    const lowerCats = p ? LOWER_KEYS.reduce((s, k) => s + (filled(p.scores && p.scores[k]) ? scoreOf(p, k) : 0), 0) : 0;
    const yb = p ? clampInt(p.yahtzeeBonus, 0, MAX_YAHTZEE_BONUS) : 0;
    const ybPoints = yb * YAHTZEE_BONUS;
    const lowerTotal = lowerCats + ybPoints;
    const grandTotal = upper + bonus + lowerTotal;
    const filledCount = p ? ALL_KEYS.filter((k) => filled(p.scores && p.scores[k])).length : 0;
    return {
      upperSubtotal: upper,
      upperBonus: bonus,
      upperTotal: upper + bonus,
      lowerCats: lowerCats,
      yahtzeeBonus: yb,
      yahtzeeBonusPoints: ybPoints,
      lowerTotal: lowerTotal,
      grandTotal: grandTotal,
      filledCount: filledCount,
      complete: filledCount === ALL_KEYS.length
    };
  }

  function playerTotal(state, playerIndex) {
    return playerSummary(state, playerIndex).grandTotal;
  }

  function isComplete(state, playerIndex) {
    return playerSummary(state, playerIndex).complete;
  }

  function isGameComplete(state) {
    if (!state || !Array.isArray(state.players) || !state.players.length) return false;
    return state.players.every((_, i) => isComplete(state, i));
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

  function normalizeRules(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const diceRoller = src.diceRoller !== false && src.diceRoller !== 0 && src.diceRoller !== '0';
    return { diceRoller: diceRoller };
  }

  function createGame(players, opts) {
    opts = opts || {};
    const src = Array.isArray(players) ? players : [];
    if (src.length < MIN_PLAYERS || src.length > MAX_PLAYERS) {
      return fail(null, 'Yahtzee needs 1 to 8 players');
    }
    const names = src.map((p, i) => String(nameOf(p) || '').trim() || ('Player ' + (i + 1)));
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return fail(null, 'Duplicate player name');
    const rules = normalizeRules(opts.houseRules || opts.rules);
    const state = {
      id: opts.id || null,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: opts.version || 'Classic Yahtzee',
      startTime: opts.startTime || new Date().toISOString(),
      endTime: null,
      target: null,
      lowWins: false,
      winner: null,
      houseRules: { diceRoller: rules.diceRoller },
      rules: rules,
      selected: 0,
      players: src.map((p, i) => {
        const row = {
          name: names[i],
          score: 0,
          scores: emptyScores(),
          yahtzeeBonus: 0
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

  function normalizeScores(src) {
    const scores = emptyScores();
    const raw = src && typeof src === 'object' ? src : {};
    ALL_KEYS.forEach((k) => {
      if (!filled(raw[k])) { scores[k] = null; return; }
      const n = int(raw[k]);
      scores[k] = isLegalScore(k, n) ? n : null;
    });
    return scores;
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return createGame(['Player 1', 'Player 2']);
    const names = Array.isArray(raw.players) ? raw.players : [];
    const started = createGame(names.length >= 1 ? names : ['Player 1', 'Player 2'], {
      id: raw.id, startTime: raw.startTime, version: raw.version,
      houseRules: raw.houseRules || raw.rules
    });
    if (!started.ok) return started;
    const state = started.state;
    state.players.forEach((p, i) => {
      const src = names[i] && typeof names[i] === 'object' ? names[i] : {};
      p.scores = normalizeScores(src.scores || src);
      const scoredYahtzee = p.scores.yahtzee === 50;
      p.yahtzeeBonus = scoredYahtzee ? clampInt(src.yahtzeeBonus, 0, MAX_YAHTZEE_BONUS) : 0;
    });
    if (Number.isInteger(raw.selected) && raw.selected >= 0 && raw.selected < state.players.length) {
      state.selected = raw.selected;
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

  function setScore(state, playerIndex, key, value) {
    if (!state) return fail(state, 'No Yahtzee game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    if (!catOf(key)) return fail(state, 'Unknown Yahtzee category');
    const n = int(value);
    if (!isLegalScore(key, n)) return fail(state, 'That score is not legal for ' + catOf(key).label);
    const next = pushUndo(state);
    next.players[idx].scores[key] = n;
    if (key === 'yahtzee' && n !== 50) next.players[idx].yahtzeeBonus = 0;
    logAction(next, idx, 'score', { key: key, value: n, who: next.players[idx].name });
    refreshScores(next);
    return ok(next);
  }

  function clearScore(state, playerIndex, key) {
    if (!state) return fail(state, 'No Yahtzee game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    if (!catOf(key)) return fail(state, 'Unknown Yahtzee category');
    const next = pushUndo(state);
    next.players[idx].scores[key] = null;
    if (key === 'yahtzee') next.players[idx].yahtzeeBonus = 0;
    logAction(next, idx, 'clear', { key: key, who: next.players[idx].name });
    refreshScores(next);
    return ok(next);
  }

  function addYahtzeeBonus(state, playerIndex) {
    if (!state) return fail(state, 'No Yahtzee game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    if (state.players[idx].scores.yahtzee !== 50) return fail(state, 'Yahtzee Bonus needs a scored 50 in YAHTZEE');
    const cur = clampInt(state.players[idx].yahtzeeBonus, 0, MAX_YAHTZEE_BONUS);
    if (cur >= MAX_YAHTZEE_BONUS) return fail(state, 'Yahtzee Bonus is already at the table limit');
    const next = pushUndo(state);
    next.players[idx].yahtzeeBonus = cur + 1;
    logAction(next, idx, 'yahtzeeBonus', { value: next.players[idx].yahtzeeBonus, who: next.players[idx].name });
    refreshScores(next);
    return ok(next);
  }

  function removeYahtzeeBonus(state, playerIndex) {
    if (!state) return fail(state, 'No Yahtzee game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const cur = clampInt(state.players[idx].yahtzeeBonus, 0, MAX_YAHTZEE_BONUS);
    if (cur <= 0) return fail(state, 'No Yahtzee Bonus to undo');
    const next = pushUndo(state);
    next.players[idx].yahtzeeBonus = cur - 1;
    logAction(next, idx, 'yahtzeeBonus', { value: next.players[idx].yahtzeeBonus, who: next.players[idx].name });
    refreshScores(next);
    return ok(next);
  }

  function selectPlayer(state, playerIndex) {
    if (!state) return fail(state, 'No Yahtzee game');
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
        score: summary.grandTotal,
        upperSubtotal: summary.upperSubtotal,
        upperBonus: summary.upperBonus,
        lowerTotal: summary.lowerTotal,
        yahtzeeBonus: summary.yahtzeeBonus,
        userId: p.userId || null
      };
    });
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
    if (!state) return { ok: false, record: null, error: 'No Yahtzee game' };
    const ranked = standings(state);
    const winners = ranked.filter((r) => r.isWinner).map((r) => r.name);
    const record = {
      id: state.id,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: state.version || 'Classic Yahtzee',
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
          score: summary.grandTotal,
          place: row ? row.place : i + 1,
          isWinner: !!(row && row.isWinner),
          scores: clone(p.scores || emptyScores()),
          yahtzeeBonus: summary.yahtzeeBonus,
          upperSubtotal: summary.upperSubtotal,
          upperBonus: summary.upperBonus,
          upperTotal: summary.upperTotal,
          lowerTotal: summary.lowerTotal,
          yahtzeeBonusPoints: summary.yahtzeeBonusPoints
        };
        ALL_KEYS.forEach((k) => { out[k] = filled(p.scores && p.scores[k]) ? p.scores[k] : null; });
        if (p.userId) out.userId = p.userId;
        if (p.isSelf) out.isSelf = true;
        return out;
      }),
      rounds: clone(state.rounds || []),
      houseRules: {
        diceRoller: !(state.rules && state.rules.diceRoller === false)
      },
      meta: {
        game_key: GAME_KEY,
        yahtzee: {
          upperBonusLine: UPPER_BONUS_LINE,
          upperBonus: UPPER_BONUS,
          yahtzeeBonus: YAHTZEE_BONUS
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  function recordToState(rec) {
    const names = (rec && rec.players) || [];
    const started = createGame(names.length >= 1 ? names : ['Player 1', 'Player 2'], {
      id: rec && rec.id, startTime: rec && rec.startTime, version: rec && rec.version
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
    GAME_KEY, MIN_PLAYERS, MAX_PLAYERS, UPPER_BONUS_LINE, UPPER_BONUS, YAHTZEE_BONUS, MAX_YAHTZEE_BONUS,
    CATEGORIES, UPPER_KEYS, LOWER_KEYS, ALL_KEYS,
    createGame, init: createGame, normalize, normalizeRules, upperChoices, isLegalScore,
    playerSummary, playerTotal, isComplete, isGameComplete,
    setScore, clearScore, addYahtzeeBonus, removeYahtzeeBonus,
    selectPlayer, canUndo, undo, standings, finish, recordToState
  };
  global.YahtzeeLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

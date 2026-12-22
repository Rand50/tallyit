/* ==========================================================================
   TallyIt — Liar's Dice table tracker (window.LiarsDiceLogic + module.exports)
   Pure functions: every mutator returns { ok, state, error } and leaves the
   input untouched. Players keep real dice at the table. Highest remaining
   dice wins; last player standing is the automatic winner.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'liarsdice';
  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 8;
  const MIN_DICE = 3;
  const MAX_DICE = 6;
  const DEFAULT_DICE = 5;
  const DICE_CHOICES = [3, 4, 5, 6];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nameOf(p) { return typeof p === 'string' ? p : (p && (p.name || p.display_name)) || ''; }
  function fail(state, error) { return { ok: false, state: state, error: error }; }
  function ok(state) { return { ok: true, state: state, error: null }; }
  function int(v) { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? n : NaN; }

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

  function parseStartingDice(opts) {
    opts = opts || {};
    if (opts.startingDice != null && opts.startingDice !== '') {
      const n = int(opts.startingDice);
      return DICE_CHOICES.indexOf(n) >= 0 ? n : NaN;
    }
    const m = /(\d+)/.exec(String(opts.version || ''));
    if (m) {
      const n = int(m[1]);
      if (DICE_CHOICES.indexOf(n) >= 0) return n;
    }
    return DEFAULT_DICE;
  }

  function diceOf(player) {
    return Math.max(0, int(player && player.dice) || 0);
  }
  function totalDice(state) {
    return ((state && state.players) || []).reduce((s, p) => s + diceOf(p), 0);
  }
  function standingCount(state) {
    return ((state && state.players) || []).filter((p) => diceOf(p) >= 1).length;
  }
  function lastStanding(state) {
    const live = [];
    ((state && state.players) || []).forEach((p, i) => { if (diceOf(p) >= 1) live.push(i); });
    return live.length === 1 ? live[0] : null;
  }
  function refresh(state) {
    const start = state.startingDice;
    state.players.forEach((p) => {
      p.dice = Math.max(0, Math.min(start, diceOf(p)));
      p.out = p.dice <= 0;
      p.score = p.dice;
    });
    const last = lastStanding(state);
    if (last != null) {
      state.winner = state.players[last].name;
      state.winnerNames = [state.players[last].name];
    } else {
      state.winner = null;
      state.winnerNames = [];
    }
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
      return fail(null, "Liar's Dice needs 2 to 8 players");
    }
    const start = parseStartingDice(opts);
    if (!Number.isFinite(start)) return fail(null, 'Starting dice must be 3, 4, 5, or 6');
    const names = src.map((p, i) => String(nameOf(p) || '').trim() || ('Player ' + (i + 1)));
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return fail(null, 'Duplicate player name');
    const version = opts.version || (start + ' Dice');
    const state = {
      id: opts.id || null,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: version,
      startTime: opts.startTime || new Date().toISOString(),
      endTime: null,
      target: null,
      lowWins: false,
      winner: null,
      winnerNames: [],
      houseRules: {},
      startingDice: start,
      round: 1,
      players: src.map((p, i) => {
        const row = { name: names[i], dice: start, score: start, out: false };
        if (p && typeof p === 'object') {
          if (p.userId) row.userId = p.userId;
          if (p.isSelf) row.isSelf = true;
        }
        return row;
      }),
      rounds: [],
      undoStack: []
    };
    return ok(refresh(state));
  }

  function loseDie(state, playerIndex) {
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    if (diceOf(state.players[idx]) <= 0) return fail(state, state.players[idx].name + ' is already out');
    const next = pushUndo(state);
    next.players[idx].dice = diceOf(next.players[idx]) - 1;
    next.round = Math.max(1, int(next.round) || 1) + 1;
    next.rounds = (next.rounds || []).concat([{
      round: next.round - 1,
      playerIndex: idx,
      name: next.players[idx].name,
      dice: next.players[idx].dice
    }]);
    return ok(refresh(next));
  }

  function restoreDie(state, playerIndex) {
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Unknown player');
    const start = state.startingDice;
    if (diceOf(state.players[idx]) >= start) return fail(state, state.players[idx].name + ' already has ' + start + ' dice');
    const next = pushUndo(state);
    next.players[idx].dice = diceOf(next.players[idx]) + 1;
    return ok(refresh(next));
  }

  function canUndo(state) {
    return !!(state && Array.isArray(state.undoStack) && state.undoStack.length);
  }
  function undo(state) {
    if (!canUndo(state)) return fail(state, 'Nothing to undo');
    const stack = state.undoStack.slice();
    const prev = stack.pop();
    const next = clone(prev);
    next.undoStack = stack;
    return ok(refresh(next));
  }

  function standings(state) {
    const rows = ((state && state.players) || []).map((p, i) => ({
      index: i,
      name: p.name,
      score: diceOf(p),
      dice: diceOf(p),
      out: diceOf(p) <= 0
    }));
    rows.sort((a, b) => b.score - a.score || a.index - b.index);
    let place = 1;
    rows.forEach((r, k) => {
      if (k > 0 && r.score !== rows[k - 1].score) place = k + 1;
      r.place = place;
      r.isWinner = r.place === 1 && r.score > 0;
    });
    return rows;
  }

  function finish(state) {
    if (!state) return { ok: false, record: null, error: "No Liar's Dice game" };
    const ranked = standings(state);
    const last = lastStanding(state);
    const winners = last != null
      ? [state.players[last].name]
      : ranked.filter((r) => r.isWinner).map((r) => r.name);
    const record = {
      id: state.id,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: state.version || (state.startingDice + ' Dice'),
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
          score: diceOf(p),
          dice: diceOf(p),
          remainingDice: diceOf(p),
          out: diceOf(p) <= 0,
          place: row ? row.place : i + 1,
          isWinner: winners.indexOf(p.name) >= 0
        };
        if (p.userId) out.userId = p.userId;
        if (p.isSelf) out.isSelf = true;
        return out;
      }),
      rounds: clone(state.rounds || []),
      houseRules: {},
      meta: {
        game_key: GAME_KEY,
        liarsdice: {
          startingDice: state.startingDice,
          roundsPlayed: state.round,
          totalDice: totalDice(state),
          standing: standingCount(state),
          lastStanding: last != null
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  function recordToState(rec) {
    const names = (rec && rec.players) || [];
    const start = (rec && rec.meta && rec.meta.liarsdice && rec.meta.liarsdice.startingDice)
      || parseStartingDice({ version: rec && rec.version });
    const started = createGame(names.length >= 2 ? names : ['Player 1', 'Player 2'], {
      id: rec && rec.id,
      startTime: rec && rec.startTime,
      version: rec && rec.version,
      startingDice: start
    });
    if (!started.ok) return started;
    const state = started.state;
    names.forEach((p, i) => {
      if (!state.players[i]) return;
      const dice = p && (p.dice != null ? p.dice : p.remainingDice != null ? p.remainingDice : p.score);
      state.players[i].dice = Math.max(0, Math.min(state.startingDice, int(dice) || 0));
    });
    if (rec && rec.meta && rec.meta.liarsdice && rec.meta.liarsdice.roundsPlayed) {
      state.round = Math.max(1, int(rec.meta.liarsdice.roundsPlayed) || 1);
    }
    return ok(refresh(state));
  }

  const api = {
    GAME_KEY, MIN_PLAYERS, MAX_PLAYERS, MIN_DICE, MAX_DICE, DEFAULT_DICE, DICE_CHOICES,
    createGame, init: createGame, parseStartingDice, totalDice, standingCount, lastStanding,
    loseDie, restoreDie, canUndo, undo, standings, finish, recordToState
  };
  global.LiarsDiceLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

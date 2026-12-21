/* ==========================================================================
   TallyIt — Euchre partnership scoring
   window.EuchreLogic + module.exports
   Pure functions: every mutator returns { ok, state, error } and leaves the
   input untouched. 2v2 race to 10 / 11 / 15.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'euchre';
  const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
  const TARGETS = [10, 11, 15];
  const OUTCOMES = {
    made: { points: 1, toMaker: true, alone: false },
    march: { points: 2, toMaker: true, alone: false },
    euchred: { points: 2, toMaker: false, alone: false },
    lone: { points: 4, toMaker: true, alone: true }
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nameOf(p) { return typeof p === 'string' ? p : (p && (p.name || p.display_name)) || ''; }
  function fail(state, error) { return { ok: false, state: state, error: error }; }
  function ok(state) { return { ok: true, state: state, error: null }; }
  function int(v) { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? n : NaN; }

  function teamLabel(state, team) {
    const t = team === 1 ? 1 : 0;
    const a = state.players[t * 2] && state.players[t * 2].name;
    const b = state.players[t * 2 + 1] && state.players[t * 2 + 1].name;
    return [a, b].filter(Boolean).join(' & ');
  }
  function dealerName(state) {
    const p = state.players[state.dealerIndex];
    return (p && p.name) || '';
  }
  function snapshot(state) {
    return {
      scores: state.scores.slice(),
      hand: state.hand,
      dealerIndex: state.dealerIndex,
      trump: state.trump,
      makerTeam: state.makerTeam,
      alone: !!state.alone,
      winnerTeam: state.winnerTeam,
      historyLen: state.history.length
    };
  }
  function applyScores(state) {
    state.players.forEach((p, i) => { p.score = state.scores[i < 2 ? 0 : 1]; });
  }
  function detectWinner(state) {
    if (state.scores[0] >= state.targetScore) state.winnerTeam = 0;
    else if (state.scores[1] >= state.targetScore) state.winnerTeam = 1;
    else state.winnerTeam = null;
    state.over = state.winnerTeam != null;
  }

  function createGame(players, opts) {
    const o = opts || {};
    const list = Array.isArray(players) ? players : [];
    if (list.length !== 4) return { ok: false, state: null, error: 'Euchre needs exactly 4 players in two partnerships.' };
    const names = list.map(nameOf);
    if (names.some((n) => !n)) return { ok: false, state: null, error: 'Every Euchre seat needs a player name.' };
    let targetScore = int(o.targetScore);
    if (!TARGETS.includes(targetScore)) targetScore = 10;
    const stickTheDealer = o.stickTheDealer !== false;
    const dealerRaw = int(o.dealerIndex);
    const dealerIndex = Number.isFinite(dealerRaw) ? ((dealerRaw % 4) + 4) % 4 : 0;
    const trump = SUITS.includes(o.trump) ? o.trump : 'spades';
    const makerTeam = o.makerTeam === 1 ? 1 : 0;
    const state = {
      id: o.id || null,
      type: GAME_KEY,
      startTime: o.startTime || new Date().toISOString(),
      targetScore: targetScore,
      stickTheDealer: stickTheDealer,
      hand: 1,
      dealerIndex: dealerIndex,
      trump: trump,
      makerTeam: makerTeam,
      alone: false,
      scores: [0, 0],
      history: [],
      undoStack: [],
      winnerTeam: null,
      over: false,
      players: list.map((p, i) => {
        const row = { name: names[i], score: 0, team: i < 2 ? 0 : 1 };
        if (p && typeof p === 'object') {
          if (p.userId) row.userId = p.userId;
          if (p.isSelf) row.isSelf = true;
        }
        return row;
      })
    };
    return ok(state);
  }

  function guardLive(state) {
    if (!state || state.type !== GAME_KEY) return 'No Euchre game is open.';
    if (state.winnerTeam != null) return 'This Euchre game is already over.';
    return null;
  }

  function setTrump(state, suit) {
    const err = guardLive(state); if (err) return fail(state, err);
    if (!SUITS.includes(suit)) return fail(state, 'Pick spades, hearts, diamonds, or clubs.');
    const next = clone(state);
    next.trump = suit;
    return ok(next);
  }
  function setMaker(state, team) {
    const err = guardLive(state); if (err) return fail(state, err);
    const t = team === 1 || team === '1' ? 1 : team === 0 || team === '0' ? 0 : NaN;
    if (t !== 0 && t !== 1) return fail(state, 'Pick which team made trump.');
    const next = clone(state);
    next.makerTeam = t;
    return ok(next);
  }
  function setAlone(state, alone) {
    const err = guardLive(state); if (err) return fail(state, err);
    const next = clone(state);
    next.alone = !!alone;
    return ok(next);
  }

  function scoreHand(state, outcome) {
    const err = guardLive(state); if (err) return fail(state, err);
    const spec = OUTCOMES[outcome];
    if (!spec) return fail(state, 'Pick Made It, March, Euchred, or Lone March.');
    const next = clone(state);
    next.undoStack = next.undoStack || [];
    next.undoStack.push(snapshot(next));
    const maker = next.makerTeam === 1 ? 1 : 0;
    const scoringTeam = spec.toMaker ? maker : (1 - maker);
    next.scores[scoringTeam] += spec.points;
    const entry = {
      hand: next.hand,
      dealerIndex: next.dealerIndex,
      dealer: dealerName(next),
      trump: next.trump,
      makerTeam: maker,
      alone: spec.alone || !!next.alone,
      outcome: outcome,
      points: spec.points,
      scoringTeam: scoringTeam,
      scores: next.scores.slice()
    };
    next.history.push(entry);
    next.hand += 1;
    next.dealerIndex = (next.dealerIndex + 1) % 4;
    next.alone = false;
    applyScores(next);
    detectWinner(next);
    return ok(next);
  }

  function canUndo(state) {
    return !!(state && Array.isArray(state.undoStack) && state.undoStack.length);
  }
  function undo(state) {
    if (!canUndo(state)) return fail(state, 'Nothing to undo.');
    const next = clone(state);
    const prev = next.undoStack.pop();
    next.scores = prev.scores.slice();
    next.hand = prev.hand;
    next.dealerIndex = prev.dealerIndex;
    next.trump = prev.trump;
    next.makerTeam = prev.makerTeam;
    next.alone = !!prev.alone;
    next.winnerTeam = prev.winnerTeam;
    next.history = next.history.slice(0, prev.historyLen);
    next.over = next.winnerTeam != null;
    applyScores(next);
    return ok(next);
  }

  function finish(state) {
    if (!state || state.type !== GAME_KEY) return { ok: false, record: null, error: 'No Euchre game is open.' };
    const winnerTeam = state.winnerTeam;
    const winners = winnerTeam == null
      ? []
      : state.players.filter((p) => p.team === winnerTeam).map((p) => p.name);
    const record = {
      id: state.id,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: 'Race to ' + state.targetScore,
      startTime: state.startTime,
      endTime: new Date().toISOString(),
      target: state.targetScore,
      lowWins: false,
      winner: winners.join(', '),
      winnerNames: winners,
      players: state.players.map((p, i) => {
        const team = i < 2 ? 0 : 1;
        const row = {
          name: p.name,
          score: state.scores[team],
          team: team,
          place: winnerTeam == null ? 1 : (team === winnerTeam ? 1 : 2),
          isWinner: winnerTeam != null && team === winnerTeam
        };
        if (p.userId) row.userId = p.userId;
        if (p.isSelf) row.isSelf = true;
        return row;
      }),
      rounds: (state.history || []).map((h, i) => ({
        ts: null,
        by: h.scoringTeam,
        mode: 'hand',
        deltas: [0, 1, 2, 3].map((seat) => ((seat < 2 ? 0 : 1) === h.scoringTeam ? h.points : 0)),
        detail: h,
        hand: h.hand || (i + 1)
      })),
      houseRules: { targetScore: state.targetScore, stickTheDealer: !!state.stickTheDealer },
      meta: {
        game_key: GAME_KEY,
        euchre: {
          targetScore: state.targetScore,
          stickTheDealer: !!state.stickTheDealer,
          scores: state.scores.slice(),
          winnerTeam: winnerTeam,
          hands: clone(state.history || [])
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  const api = {
    GAME_KEY, SUITS, TARGETS, OUTCOMES,
    createGame, teamLabel, dealerName,
    setTrump, setMaker, setAlone, scoreHand,
    canUndo, undo, finish
  };
  global.EuchreLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

/* ==========================================================================
   TallyIt — Euchre partnership scoring
   window.EuchreLogic + module.exports
   Fast 2v2 score tracking: tap +1 / +2 / +4 on a team. Race to 10 / 11 / 15.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'euchre';
  const TARGETS = [10, 11, 15];
  const POINTS = [1, 2, 4];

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
  function snapshot(state) {
    return {
      scores: state.scores.slice(),
      hand: state.hand,
      winnerTeam: state.winnerTeam,
      historyLen: state.history.length,
      players: clone(state.players)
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
    const state = {
      id: o.id || null,
      type: GAME_KEY,
      startTime: o.startTime || new Date().toISOString(),
      targetScore: targetScore,
      hand: 1,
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

  function scoreHand(state, team, points) {
    const err = guardLive(state); if (err) return fail(state, err);
    const t = team === 1 || team === '1' ? 1 : team === 0 || team === '0' ? 0 : NaN;
    const pts = int(points);
    if (t !== 0 && t !== 1) return fail(state, 'Pick which team scored.');
    if (!POINTS.includes(pts)) return fail(state, 'Score +1, +2, or +4.');
    const next = clone(state);
    next.undoStack = next.undoStack || [];
    next.undoStack.push(snapshot(next));
    next.scores[t] += pts;
    next.history.push({
      hand: next.hand,
      points: pts,
      scoringTeam: t,
      scores: next.scores.slice()
    });
    next.hand += 1;
    applyScores(next);
    detectWinner(next);
    return ok(next);
  }

  function editRound(state, index, patch) {
    if (!state || !Array.isArray(state.history)) return fail(state, 'No hands recorded.');
    const i = Math.trunc(Number(index));
    if (!Number.isFinite(i) || i < 0 || i >= state.history.length) return fail(state, 'No such hand.');
    const snap = clone(state);
    const hands = state.history.map((h, k) => {
      if (k !== i) return h;
      const team = patch && patch.scoringTeam != null ? (patch.scoringTeam === 1 ? 1 : 0) : h.scoringTeam;
      const pts = patch && patch.points != null ? int(patch.points) : h.points;
      return { ...h, scoringTeam: team, points: POINTS.includes(pts) ? pts : h.points };
    });
    const next = clone(state);
    next.scores = [0, 0];
    next.history = [];
    next.hand = 1;
    next.winnerTeam = null;
    next.over = false;
    next.undoStack = state.undoStack || [];
    hands.forEach((h) => {
      next.scores[h.scoringTeam] += h.points;
      next.history.push({ hand: next.hand, points: h.points, scoringTeam: h.scoringTeam, scores: next.scores.slice() });
      next.hand += 1;
    });
    applyScores(next);
    detectWinner(next);
    next._v121EditUndo = snap;
    return ok(next);
  }

  function undoRoundEdit(state) {
    if (!state || !state._v121EditUndo) return fail(state, 'Nothing to undo.');
    return ok(clone(state._v121EditUndo));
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
    next.winnerTeam = prev.winnerTeam;
    next.history = next.history.slice(0, prev.historyLen);
    next.over = next.winnerTeam != null;
    if (Array.isArray(prev.players) && prev.players.length) next.players = clone(prev.players);
    applyScores(next);
    return ok(next);
  }

  function finish(state) {
    if (!state || state.type !== GAME_KEY) return { ok: false, record: null, error: 'No Euchre game is open.' };
    const s0 = Number(state.scores[0]) || 0;
    const s1 = Number(state.scores[1]) || 0;
    const winnerTeam = state.winnerTeam != null
      ? state.winnerTeam
      : (s0 === s1 ? null : (s0 > s1 ? 0 : 1));
    const winners = winnerTeam == null
      ? (s0 === s1 && s0 > 0 ? state.players.map((p) => p.name) : [])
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
        const team = (p.team === 0 || p.team === 1) ? p.team : (i < 2 ? 0 : 1);
        const row = {
          name: p.name,
          score: state.scores[team],
          team: team,
          place: winnerTeam == null ? 1 : (team === winnerTeam ? 1 : 2),
          isWinner: winnerTeam == null ? (s0 === s1 && s0 > 0) : team === winnerTeam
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
      houseRules: { targetScore: state.targetScore },
      meta: {
        game_key: GAME_KEY,
        euchre: {
          targetScore: state.targetScore,
          scores: state.scores.slice(),
          winnerTeam: winnerTeam,
          hands: clone(state.history || [])
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  function newGameSameCrew(state) {
    if (!state || !Array.isArray(state.players) || state.players.length !== 4) {
      return { ok: false, state: state, error: 'Euchre needs the same four players.' };
    }
    return createGame(state.players, {
      id: null,
      startTime: new Date().toISOString(),
      targetScore: state.targetScore
    });
  }

  const api = {
    GAME_KEY, TARGETS, POINTS,
    createGame, teamLabel, scoreHand,
    canUndo, undo, finish, newGameSameCrew,
    editRound, undoRoundEdit
  };
  global.EuchreLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

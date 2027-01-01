/* TallyIt — Skyjo scoring (window.SkyjoLogic + module.exports).
   Pure functions: every mutator returns { ok, state, error } and leaves the input untouched.
   2-8 players. Each round is a card total per player; negatives are allowed.
   The player who went out doubles when their total is positive and not strictly the lowest.
   Lowest cumulative score wins. The game ends when anyone reaches the end score. */
(function (global) {
  'use strict';

  const GAME_KEY = 'skyjo';
  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 8;
  const DEFAULT_END = 100;
  const MIN_TOTAL = -48;
  const MAX_TOTAL = 180;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function fail(state, error) { return { ok: false, state: state, error: error }; }
  function ok(state) { return { ok: true, state: state, error: null }; }
  function nameOf(p) { return typeof p === 'string' ? String(p).trim() : String((p && (p.name || p.display_name)) || '').trim(); }
  function int(v) {
    if (v == null || v === '') return null;
    const n = Math.trunc(Number(v));
    return Number.isFinite(n) ? n : null;
  }
  function clampTotal(v) {
    const n = int(v);
    if (n == null) return null;
    return Math.max(MIN_TOTAL, Math.min(MAX_TOTAL, n));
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

  function emptyDraft(n) {
    return { totals: Array(n).fill(null), wentOut: null };
  }

  function createGame(players, opts) {
    const list = (players || []).map((p, i) => {
      const name = nameOf(p) || ('Player ' + (i + 1));
      const row = { name: name, score: 0 };
      if (p && typeof p === 'object') {
        if (p.userId || p.user_id) row.userId = p.userId || p.user_id;
        if (p.isSelf) row.isSelf = true;
      }
      return row;
    });
    if (list.length < MIN_PLAYERS || list.length > MAX_PLAYERS) {
      return { ok: false, state: null, error: 'Skyjo needs 2 to 8 players.' };
    }
    const o = opts || {};
    const endScore = Math.max(10, Math.min(300, int(o.endScore) || DEFAULT_END));
    const doubling = o.doubling !== false;
    const state = {
      type: GAME_KEY,
      id: o.id || null,
      startTime: o.startTime || null,
      version: o.version || 'Standard (to 100)',
      lowWins: true,
      endScore: endScore,
      doubling: doubling,
      players: list,
      rounds: [],
      draft: emptyDraft(list.length),
      undoStack: [],
      editUndo: null,
      winner: null,
      houseRules: { endScore: endScore, doubling: doubling }
    };
    return ok(state);
  }

  function setDraftTotal(state, idx, value) {
    if (!state || !state.players || idx < 0 || idx >= state.players.length) return fail(state, 'Pick a player.');
    const n = clampTotal(value);
    if (n == null) return fail(state, 'Enter a card total.');
    const next = clone(state);
    next.draft = next.draft || emptyDraft(next.players.length);
    next.draft.totals[idx] = n;
    return ok(next);
  }

  function setWentOut(state, idx) {
    if (!state || !state.players || idx < 0 || idx >= state.players.length) return fail(state, 'Mark who went out first.');
    const next = clone(state);
    next.draft = next.draft || emptyDraft(next.players.length);
    next.draft.wentOut = idx;
    return ok(next);
  }

  function scoreRound(totals, wentOut, doubling) {
    const raw = totals.map((n) => Number(n) || 0);
    const applied = raw.slice();
    let doubled = false;
    if (doubling !== false && wentOut != null && wentOut >= 0 && wentOut < raw.length) {
      const mine = raw[wentOut];
      const lowest = Math.min.apply(null, raw);
      const strictlyLowest = raw.every((n, i) => i === wentOut || n > mine);
      if (mine > 0 && !strictlyLowest) {
        applied[wentOut] = mine * 2;
        doubled = true;
      }
      void lowest;
    }
    return { raw: raw, applied: applied, doubled: doubled, wentOut: wentOut };
  }

  function previewRound(state) {
    const draft = (state && state.draft) || emptyDraft((state && state.players && state.players.length) || 0);
    const totals = (draft.totals || []).map((n) => (n == null ? 0 : n));
    const ready = (draft.totals || []).every((n) => n != null) && draft.wentOut != null;
    const scored = scoreRound(totals, draft.wentOut, state && state.doubling);
    return {
      ready: ready,
      raw: scored.raw,
      applied: scored.applied,
      doubled: scored.doubled,
      wentOut: draft.wentOut
    };
  }

  function applyScores(state) {
    const next = clone(state);
    next.players.forEach((p) => { p.score = 0; });
    (next.rounds || []).forEach((r) => {
      (r.deltas || []).forEach((d, i) => {
        if (next.players[i]) next.players[i].score += Number(d) || 0;
      });
    });
    return next;
  }

  function commitRound(state) {
    const preview = previewRound(state);
    if (!preview.ready) return fail(state, 'Enter every card total and mark who went out first.');
    let next = pushUndo(state);
    const prev = next.players.map((p) => Number(p.score) || 0);
    next.rounds = (next.rounds || []).concat([{
      ts: new Date().toISOString(),
      by: preview.wentOut,
      mode: 'skyjo',
      prev: prev,
      deltas: preview.applied.slice(),
      detail: {
        totals: preview.raw.slice(),
        wentOut: preview.wentOut,
        doubled: preview.doubled,
        applied: preview.applied.slice()
      }
    }]);
    next.draft = emptyDraft(next.players.length);
    next = applyScores(next);
    next.winner = isGameOver(next) ? winnerNames(next).join(', ') : null;
    return ok(next);
  }

  function canUndo(state) {
    return !!(state && ((state.undoStack && state.undoStack.length) || state.editUndo));
  }

  function undo(state) {
    if (!canUndo(state)) return fail(state, 'Nothing to undo.');
    if (state.editUndo) {
      const restored = clone(state.editUndo);
      restored.undoStack = state.undoStack || [];
      restored.editUndo = null;
      return ok(restored);
    }
    const stack = state.undoStack.slice();
    const prev = stack.pop();
    prev.undoStack = stack;
    prev.editUndo = null;
    return ok(prev);
  }

  function editRound(state, index, patch) {
    if (!state || !state.rounds || index < 0 || index >= state.rounds.length) return fail(state, 'That round is not in this game.');
    const totals = (patch && patch.totals) || [];
    if (totals.length !== state.players.length || totals.some((n) => clampTotal(n) == null)) {
      return fail(state, 'Enter every card total.');
    }
    const wentOut = int(patch && patch.wentOut);
    if (wentOut == null || wentOut < 0 || wentOut >= state.players.length) return fail(state, 'Mark who went out first.');
    const next = clone(state);
    next.editUndo = snapshot(state);
    const scored = scoreRound(totals.map(clampTotal), wentOut, next.doubling);
    next.rounds[index] = {
      ...next.rounds[index],
      by: wentOut,
      deltas: scored.applied.slice(),
      detail: {
        totals: scored.raw.slice(),
        wentOut: wentOut,
        doubled: scored.doubled,
        applied: scored.applied.slice()
      }
    };
    for (let i = 0; i < next.rounds.length; i++) {
      const prev = i === 0 ? next.players.map(() => 0) : next.rounds[i - 1].running;
      next.rounds[i].prev = prev.slice();
      next.rounds[i].running = prev.map((s, pi) => s + (Number(next.rounds[i].deltas[pi]) || 0));
    }
    const rebuilt = applyScores(next);
    rebuilt.draft = emptyDraft(rebuilt.players.length);
    rebuilt.winner = isGameOver(rebuilt) ? winnerNames(rebuilt).join(', ') : null;
    return ok(rebuilt);
  }

  function isGameOver(state) {
    if (!state || !state.players) return false;
    const end = Number(state.endScore) || DEFAULT_END;
    return state.players.some((p) => (Number(p.score) || 0) >= end);
  }

  function standings(state) {
    const rows = ((state && state.players) || []).map((p, i) => ({
      index: i,
      name: p.name,
      score: Number(p.score) || 0,
      userId: p.userId || null
    }));
    rows.sort((a, b) => a.score - b.score || a.index - b.index);
    let place = 1;
    rows.forEach((r, k) => {
      if (k > 0 && r.score !== rows[k - 1].score) place = k + 1;
      r.place = place;
      r.isWinner = false;
    });
    if (rows.length) {
      const best = rows[0].score;
      rows.forEach((r) => { r.isWinner = r.score === best; });
    }
    return rows;
  }

  function winnerNames(state) {
    return standings(state).filter((r) => r.isWinner).map((r) => r.name);
  }

  function toHistoryRecord(state) {
    const rows = standings(state);
    const byIndex = {};
    rows.forEach((r) => { byIndex[r.index] = r; });
    return {
      type: GAME_KEY,
      id: state.id || null,
      startTime: state.startTime || null,
      version: state.version || 'Standard (to 100)',
      lowWins: true,
      endScore: state.endScore,
      doubling: state.doubling,
      houseRules: { endScore: state.endScore, doubling: state.doubling },
      players: state.players.map((p, i) => ({
        name: p.name,
        score: Number(p.score) || 0,
        userId: p.userId || null,
        isWinner: !!(byIndex[i] && byIndex[i].isWinner),
        place: byIndex[i] ? byIndex[i].place : null
      })),
      rounds: clone(state.rounds || []),
      winner: winnerNames(state).join(', '),
      winnerNames: winnerNames(state)
    };
  }

  function finish(state) {
    if (!state || !state.players) return { ok: false, record: null, error: 'No Skyjo game to finish.' };
    const rec = toHistoryRecord(state);
    rec.endTime = new Date().toISOString();
    return { ok: true, record: rec, error: null };
  }

  const api = {
    GAME_KEY, MIN_PLAYERS, MAX_PLAYERS, DEFAULT_END,
    createGame, setDraftTotal, setWentOut, previewRound, commitRound,
    canUndo, undo, editRound, isGameOver, standings, finish, toHistoryRecord, scoreRound
  };

  global.SkyjoLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

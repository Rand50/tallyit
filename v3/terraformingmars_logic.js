/* ==========================================================================
   TallyIt — Terraforming Mars end-of-game VP calculator
   window.TerraformingMarsLogic + module.exports
   Pure functions: every mutator returns { ok, state, error } and leaves the
   input untouched. Official FryxGames final scoring only (no live board).
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'terraformingmars';
  const COLORS = ['red', 'blue', 'green', 'yellow', 'black'];
  const MAP_KEYS = ['tharsis', 'hellas', 'elysium'];
  const MAPS = {
    tharsis: {
      key: 'tharsis',
      name: 'Tharsis',
      milestones: [
        { id: 'terraformer', name: 'Terraformer' },
        { id: 'mayor', name: 'Mayor' },
        { id: 'gardener', name: 'Gardener' },
        { id: 'builder', name: 'Builder' },
        { id: 'planner', name: 'Planner' }
      ],
      awards: [
        { id: 'landlord', name: 'Landlord' },
        { id: 'banker', name: 'Banker' },
        { id: 'scientist', name: 'Scientist' },
        { id: 'thermalist', name: 'Thermalist' },
        { id: 'miner', name: 'Miner' }
      ]
    },
    hellas: {
      key: 'hellas',
      name: 'Hellas',
      milestones: [
        { id: 'diversifier', name: 'Diversifier' },
        { id: 'tactician', name: 'Tactician' },
        { id: 'polar-explorer', name: 'Polar Explorer' },
        { id: 'energizer', name: 'Energizer' },
        { id: 'rim-settler', name: 'Rim Settler' }
      ],
      awards: [
        { id: 'cultivator', name: 'Cultivator' },
        { id: 'magnate', name: 'Magnate' },
        { id: 'space-baron', name: 'Space Baron' },
        { id: 'excentric', name: 'Excentric' },
        { id: 'contractor', name: 'Contractor' }
      ]
    },
    elysium: {
      key: 'elysium',
      name: 'Elysium',
      milestones: [
        { id: 'generalist', name: 'Generalist' },
        { id: 'specialist', name: 'Specialist' },
        { id: 'ecologist', name: 'Ecologist' },
        { id: 'tycoon', name: 'Tycoon' },
        { id: 'legend', name: 'Legend' }
      ],
      awards: [
        { id: 'celebrity', name: 'Celebrity' },
        { id: 'industrialist', name: 'Industrialist' },
        { id: 'desert-settler', name: 'Desert Settler' },
        { id: 'estate-dealer', name: 'Estate Dealer' },
        { id: 'benefactor', name: 'Benefactor' }
      ]
    }
  };
  const MILESTONE_VP = 5;
  const AWARD_FIRST = 5;
  const AWARD_SECOND = 2;
  const MAX_CLAIMED = 3;
  const MAX_FUNDED = 3;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nameOf(p) { return typeof p === 'string' ? p : (p && (p.name || p.display_name)) || ''; }
  function fail(state, error) { return { ok: false, state: state, error: error }; }
  function ok(state) { return { ok: true, state: state, error: null }; }
  function int(v) { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? n : NaN; }

  function normalizeMap(raw) {
    const k = String(raw || 'tharsis').trim().toLowerCase();
    return MAP_KEYS.includes(k) ? k : 'tharsis';
  }
  function mapOf(state) { return MAPS[normalizeMap(state && state.map)]; }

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

  function blankMilestones(map) {
    const out = {};
    map.milestones.forEach((m) => { out[m.id] = null; });
    return out;
  }
  function blankAwards(map) {
    const out = {};
    map.awards.forEach((a) => { out[a.id] = { funded: false, first: [], second: [] }; });
    return out;
  }

  function seatIndex(state, playerIndex) {
    const idx = Number(playerIndex);
    if (!state || !Number.isInteger(idx) || idx < 0 || idx >= state.players.length) return -1;
    return idx;
  }

  function claimedCount(state) {
    if (!state || !state.milestones) return 0;
    return Object.keys(state.milestones).filter((k) => state.milestones[k] != null).length;
  }
  function fundedCount(state) {
    if (!state || !state.awards) return 0;
    return Object.keys(state.awards).filter((k) => state.awards[k] && state.awards[k].funded).length;
  }
  function milestonesEnabled(state) { return !!(state && !state.solo && state.players && state.players.length >= 2); }
  function awardsEnabled(state) { return milestonesEnabled(state); }

  function uniqueSeats(list, n) {
    const out = [];
    (Array.isArray(list) ? list : []).forEach((v) => {
      const i = int(v);
      if (Number.isInteger(i) && i >= 0 && i < n && !out.includes(i)) out.push(i);
    });
    return out;
  }

  function awardVPFor(state, playerIndex) {
    if (!awardsEnabled(state)) return 0;
    let vp = 0;
    const twoP = state.players.length === 2;
    Object.keys(state.awards || {}).forEach((id) => {
      const a = state.awards[id];
      if (!a || !a.funded) return;
      const first = uniqueSeats(a.first, state.players.length);
      const second = uniqueSeats(a.second, state.players.length).filter((i) => !first.includes(i));
      if (first.includes(playerIndex)) vp += AWARD_FIRST;
      if (!twoP && first.length === 1 && second.includes(playerIndex)) vp += AWARD_SECOND;
    });
    return vp;
  }

  function milestoneVPFor(state, playerIndex) {
    if (!milestonesEnabled(state)) return 0;
    let vp = 0;
    Object.keys(state.milestones || {}).forEach((id) => {
      if (state.milestones[id] === playerIndex) vp += MILESTONE_VP;
    });
    return vp;
  }

  function playerVP(state, playerIndex) {
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return null;
    const p = state.players[idx];
    const tr = int(p.tr) || 0;
    const greeneries = Math.max(0, int(p.greeneries) || 0);
    const cityAdjVP = Math.max(0, int(p.cityAdjVP) || 0);
    const cardVP = int(p.cardVP) || 0;
    const mc = Math.max(0, int(p.mc) || 0);
    const milestoneVP = milestoneVPFor(state, idx);
    const awardVP = awardVPFor(state, idx);
    const totalVP = tr + milestoneVP + awardVP + greeneries + cityAdjVP + cardVP;
    return { tr, greeneries, cityAdjVP, cardVP, mc, milestoneVP, awardVP, totalVP };
  }

  function refreshScores(state) {
    state.players.forEach((p, i) => {
      const vp = playerVP(state, i);
      p.score = vp.totalVP;
      p.milestoneVP = vp.milestoneVP;
      p.awardVP = vp.awardVP;
    });
    return state;
  }

  function awardPayoutNote(state) {
    if (!state) return '';
    if (state.players.length === 2) return '2P: 1st = 5 VP, 2nd = 0 VP';
    return '1st = 5 VP, 2nd = 2 VP. Tied 1st: no 2nd place.';
  }

  function createGame(players, opts) {
    opts = opts || {};
    const src = Array.isArray(players) ? players : [];
    if (src.length < 1 || src.length > 5) return fail(null, 'Terraforming Mars needs 1 to 5 players');
    const names = src.map((p, i) => String(nameOf(p) || '').trim() || ('Player ' + (i + 1)));
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return fail(null, 'Duplicate player name');
    const mapKey = normalizeMap(opts.map || (opts.houseRules && opts.houseRules.map) || opts.version);
    const map = MAPS[mapKey];
    const solo = src.length === 1;
    const startTR = solo ? 14 : 20;
    const used = [];
    const seated = src.map((p, i) => {
      let color = String((p && p.color) || '').toLowerCase();
      if (!COLORS.includes(color) || used.includes(color)) color = COLORS.find((c) => !used.includes(c));
      used.push(color);
      const o = {
        name: names[i],
        color: color,
        tr: startTR,
        greeneries: 0,
        cityAdjVP: 0,
        cardVP: 0,
        mc: 0,
        score: startTR,
        milestoneVP: 0,
        awardVP: 0
      };
      if (p && p.userId != null) o.userId = p.userId;
      if (p && p.user_id != null && o.userId == null) o.userId = p.user_id;
      if (p && p.isSelf) o.isSelf = true;
      return o;
    });
    const state = {
      type: GAME_KEY,
      gameKey: GAME_KEY,
      id: opts.id || null,
      startTime: opts.startTime || new Date().toISOString(),
      players: seated,
      map: mapKey,
      solo: solo,
      milestones: blankMilestones(map),
      awards: blankAwards(map),
      rounds: [],
      undoStack: [],
      over: false,
      winner: null,
      lowWins: false
    };
    refreshScores(state);
    return ok(state);
  }

  function mutate(state, fn) {
    if (!state) return fail(state, 'No Terraforming Mars game');
    const next = pushUndo(state);
    const err = fn(next);
    if (err) return fail(state, err);
    refreshScores(next);
    return ok(next);
  }

  function setTR(state, playerIndex, value) {
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Pick a player');
    const n = int(value);
    if (!Number.isInteger(n) || n < 0) return fail(state, 'TR must be 0 or higher');
    if (state.players[idx].tr === n) return ok(clone(state));
    return mutate(state, (next) => { next.players[idx].tr = n; });
  }
  function adjustTR(state, playerIndex, delta) {
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Pick a player');
    const d = int(delta);
    if (!Number.isInteger(d) || d === 0) return fail(state, 'Pick a TR change');
    return setTR(state, idx, Math.max(0, (int(state.players[idx].tr) || 0) + d));
  }
  function setNonNeg(field, label) {
    return function (state, playerIndex, value) {
      const idx = seatIndex(state, playerIndex);
      if (idx < 0) return fail(state, 'Pick a player');
      const n = int(value);
      if (!Number.isInteger(n) || n < 0) return fail(state, label + ' must be 0 or higher');
      if (state.players[idx][field] === n) return ok(clone(state));
      return mutate(state, (next) => { next.players[idx][field] = n; });
    };
  }
  const setGreeneries = setNonNeg('greeneries', 'Greeneries');
  const setCityAdj = setNonNeg('cityAdjVP', 'City Adj. VP');
  const setMC = setNonNeg('mc', 'M€');
  function setCardVP(state, playerIndex, value) {
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Pick a player');
    const n = int(value);
    if (!Number.isInteger(n)) return fail(state, 'Card VP must be a whole number');
    if (state.players[idx].cardVP === n) return ok(clone(state));
    return mutate(state, (next) => { next.players[idx].cardVP = n; });
  }
  function adjustField(setter, getter) {
    return function (state, playerIndex, delta) {
      const idx = seatIndex(state, playerIndex);
      if (idx < 0) return fail(state, 'Pick a player');
      const d = int(delta);
      if (!Number.isInteger(d) || d === 0) return fail(state, 'Pick a change');
      return setter(state, idx, getter(state.players[idx]) + d);
    };
  }

  function claimMilestone(state, playerIndex, milestoneId) {
    if (!state) return fail(state, 'No Terraforming Mars game');
    if (!milestonesEnabled(state)) return fail(state, 'Solo games have no Milestones');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Pick a player');
    const id = String(milestoneId || '');
    if (!Object.prototype.hasOwnProperty.call(state.milestones, id)) return fail(state, 'Unknown Milestone');
    const owner = state.milestones[id];
    if (owner === idx) {
      return mutate(state, (next) => { next.milestones[id] = null; });
    }
    if (owner == null && claimedCount(state) >= MAX_CLAIMED) {
      return fail(state, 'Only 3 Milestones can be claimed');
    }
    return mutate(state, (next) => { next.milestones[id] = idx; });
  }

  function fundAward(state, awardId) {
    if (!state) return fail(state, 'No Terraforming Mars game');
    if (!awardsEnabled(state)) return fail(state, 'Solo games have no Awards');
    const id = String(awardId || '');
    if (!state.awards[id]) return fail(state, 'Unknown Award');
    const funded = !!state.awards[id].funded;
    if (!funded && fundedCount(state) >= MAX_FUNDED) return fail(state, 'Only 3 Awards can be funded');
    return mutate(state, (next) => {
      if (funded) next.awards[id] = { funded: false, first: [], second: [] };
      else next.awards[id] = { funded: true, first: [], second: [] };
    });
  }

  function setAwardPlace(state, awardId, place, seats) {
    if (!state) return fail(state, 'No Terraforming Mars game');
    if (!awardsEnabled(state)) return fail(state, 'Solo games have no Awards');
    const id = String(awardId || '');
    if (!state.awards[id] || !state.awards[id].funded) return fail(state, 'Fund the Award first');
    const slot = String(place || '').toLowerCase();
    if (slot !== 'first' && slot !== 'second') return fail(state, 'Pick 1st or 2nd place');
    const list = uniqueSeats(seats, state.players.length);
    return mutate(state, (next) => {
      next.awards[id][slot] = list;
      if (slot === 'first') {
        next.awards[id].second = uniqueSeats(next.awards[id].second, next.players.length)
          .filter((i) => !list.includes(i));
      } else {
        next.awards[id].first = uniqueSeats(next.awards[id].first, next.players.length)
          .filter((i) => !list.includes(i));
      }
    });
  }

  function toggleAwardSeat(state, awardId, place, playerIndex) {
    if (!state) return fail(state, 'No Terraforming Mars game');
    const id = String(awardId || '');
    if (!state.awards[id] || !state.awards[id].funded) return fail(state, 'Fund the Award first');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Pick a player');
    const slot = String(place || '').toLowerCase();
    const cur = uniqueSeats(state.awards[id][slot], state.players.length);
    const next = cur.includes(idx) ? cur.filter((i) => i !== idx) : cur.concat([idx]);
    return setAwardPlace(state, id, slot, next);
  }

  function setColor(state, playerIndex, color) {
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Pick a player');
    const c = String(color || '').toLowerCase();
    if (!COLORS.includes(c)) return fail(state, 'Pick a player cube color');
    if (state.players.some((p, i) => i !== idx && p.color === c)) return fail(state, 'That cube color is already taken');
    if (state.players[idx].color === c) return ok(clone(state));
    return mutate(state, (next) => { next.players[idx].color = c; });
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
    const rows = state.players.map((p, i) => {
      const vp = playerVP(state, i);
      return { index: i, name: p.name, score: vp.totalVP, mc: vp.mc, userId: p.userId || null, color: p.color };
    });
    rows.sort((a, b) => b.score - a.score || b.mc - a.mc || a.index - b.index);
    let place = 1;
    rows.forEach((r, k) => {
      if (k > 0 && (r.score !== rows[k - 1].score || r.mc !== rows[k - 1].mc)) place = k + 1;
      r.place = place;
      r.isWinner = r.place === 1;
    });
    return rows;
  }

  function finish(state) {
    if (!state) return { ok: false, record: null, error: 'No Terraforming Mars game' };
    const ranked = standings(state);
    const winners = ranked.filter((r) => r.isWinner).map((r) => r.name);
    const map = mapOf(state);
    const record = {
      id: state.id,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: map.name,
      startTime: state.startTime,
      endTime: new Date().toISOString(),
      target: null,
      lowWins: false,
      winner: winners.join(', '),
      winnerNames: winners,
      players: state.players.map((p, i) => {
        const vp = playerVP(state, i);
        const row = ranked.find((r) => r.index === i);
        const out = {
          name: p.name,
          score: vp.totalVP,
          place: row ? row.place : i + 1,
          isWinner: !!(row && row.isWinner),
          color: p.color,
          tr: vp.tr,
          greeneries: vp.greeneries,
          cityAdjVP: vp.cityAdjVP,
          cardVP: vp.cardVP,
          mc: vp.mc,
          milestoneVP: vp.milestoneVP,
          awardVP: vp.awardVP
        };
        if (p.userId) out.userId = p.userId;
        if (p.isSelf) out.isSelf = true;
        return out;
      }),
      rounds: clone(state.rounds || []),
      houseRules: { map: state.map },
      meta: {
        game_key: GAME_KEY,
        terraformingmars: {
          map: state.map,
          solo: !!state.solo,
          milestones: map.milestones.map((m) => ({ id: m.id, name: m.name, owner: state.milestones[m.id] })),
          awards: map.awards.map((a) => ({
            id: a.id,
            name: a.name,
            funded: !!(state.awards[a.id] && state.awards[a.id].funded),
            first: (state.awards[a.id] && state.awards[a.id].first) || [],
            second: (state.awards[a.id] && state.awards[a.id].second) || []
          }))
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  const api = {
    GAME_KEY, COLORS, MAPS, MAP_KEYS, MILESTONE_VP, AWARD_FIRST, AWARD_SECOND, MAX_CLAIMED, MAX_FUNDED,
    createGame, mapOf, normalizeMap, playerVP, claimedCount, fundedCount,
    milestonesEnabled, awardsEnabled, awardPayoutNote,
    setTR, adjustTR, setGreeneries, setCityAdj, setCardVP, setMC,
    adjustGreeneries: adjustField(setGreeneries, (p) => p.greeneries),
    adjustCityAdj: adjustField(setCityAdj, (p) => p.cityAdjVP),
    adjustCardVP: adjustField(setCardVP, (p) => p.cardVP),
    adjustMC: adjustField(setMC, (p) => p.mc),
    claimMilestone, fundAward, setAwardPlace, toggleAwardSeat, setColor,
    canUndo, undo, standings, finish
  };
  global.TerraformingMarsLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

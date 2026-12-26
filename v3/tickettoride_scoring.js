/* ==========================================================================
   TallyIt — Ticket to Ride scoring (window.TallyItTicketToRide + module.exports)
   USA Classic / Europe / custom trains, stations, bonuses. Solo and Teams.
   Pure functions: every mutator returns { ok, state, error } and leaves the
   input untouched.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'tickettoride';
  const COLORS = ['red', 'blue', 'green', 'yellow', 'black'];
  const ROUTE_POINTS = { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15, 8: 21 };
  const STARTING_TRAINS = [45, 40, 35];
  const BONUS_CARDS = ['longest', 'globetrotter', 'both', 'none'];
  const TICKET_CHIPS_USA = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 16, 17, 20, 21, 22];
  const TICKET_CHIPS_EUROPE = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 20, 21];
  const TICKET_CHIPS = TICKET_CHIPS_USA;
  function ticketChipsFor(edition) {
    const ed = String(edition || 'usa').toLowerCase();
    if (ed === 'europe') return TICKET_CHIPS_EUROPE.slice();
    return TICKET_CHIPS_USA.slice();
  }
  const STATION_POINTS = 4;
  const LONGEST_POINTS = 10;
  const GLOBETROTTER_POINTS = 15;
  const TEAM_NAMES = ['Red Line', 'Blue Line', 'Green Line'];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nameOf(p) { return typeof p === 'string' ? p : (p && (p.name || p.display_name)) || ''; }
  function fail(state, error) { return { ok: false, state: state, error: error }; }
  function ok(state) { return { ok: true, state: state, error: null }; }
  function truthy(v, fallback) {
    if (v === undefined || v === null || v === '') return fallback;
    return !(v === false || v === 0 || v === '0' || v === 'false');
  }

  function normalizeRules(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    let edition = String(src.edition || '').toLowerCase();
    if (edition !== 'europe' && edition !== 'usa' && edition !== 'custom') edition = 'usa';
    let startingTrains = Number(src.startingTrains);
    if (!STARTING_TRAINS.includes(startingTrains)) startingTrains = 45;
    let route8 = src.route8;
    let trainStations = src.trainStations;
    let bonus = String(src.bonus || src.bonusCard || '').toLowerCase();
    if (edition === 'europe') {
      if (route8 === undefined) route8 = true;
      if (trainStations === undefined) trainStations = true;
      if (!bonus) bonus = 'longest';
    } else if (edition === 'usa') {
      if (route8 === undefined) route8 = false;
      if (trainStations === undefined) trainStations = false;
      if (!bonus) bonus = 'longest';
    }
    if (!BONUS_CARDS.includes(bonus)) bonus = 'longest';
    return {
      edition: edition,
      startingTrains: startingTrains,
      route8: truthy(route8, false),
      trainStations: truthy(trainStations, false),
      bonus: bonus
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

  function liveScore(player, rules) {
    const stations = rules.trainStations ? (Number(player.unusedStations) || 0) * STATION_POINTS : 0;
    const longest = (rules.bonus === 'longest' || rules.bonus === 'both') && player.longestRoute ? LONGEST_POINTS : 0;
    const globe = (rules.bonus === 'globetrotter' || rules.bonus === 'both') && player.globetrotter ? GLOBETROTTER_POINTS : 0;
    return (Number(player.routePoints) || 0)
      + (Number(player.ticketsCompleted) || 0)
      - (Number(player.ticketsFailed) || 0)
      + stations + longest + globe;
  }

  function refreshScores(state) {
    state.players.forEach((p) => { p.score = liveScore(p, state.rules); });
    state.finalRound = state.players.some((p) => p.trains <= 2);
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

  function blankSeat(name, color, rules, extra) {
    const o = {
      name: name,
      color: color,
      score: 0,
      trains: rules.startingTrains,
      routePoints: 0,
      ticketsCompleted: 0,
      ticketsFailed: 0,
      unusedStations: rules.trainStations ? 3 : 0,
      longestRoute: false,
      globetrotter: false
    };
    if (extra) Object.assign(o, extra);
    o.score = liveScore(o, rules);
    return o;
  }

  function createGame(players, opts) {
    opts = opts || {};
    const src = Array.isArray(players) ? players : [];
    const teams = opts.mode === 'teams' || src.some((p) => p && Array.isArray(p.members) && p.members.length);
    const rules = normalizeRules(opts.houseRules || opts.rules || {});
    if (teams) {
      if (src.length < 2 || src.length > 3) return fail(null, 'Ticket to Ride teams need 2 or 3 teams');
    } else if (src.length < 2 || src.length > 5) {
      return fail(null, 'Ticket to Ride needs 2 to 5 players');
    }
    const seated = src.map((p, i) => {
      const rawName = String(nameOf(p) || '').trim();
      const name = rawName || (teams ? TEAM_NAMES[i] : ('Player ' + (i + 1)));
      const extra = {};
      if (p && p.userId != null) extra.userId = p.userId;
      if (p && p.user_id != null && extra.userId == null) extra.userId = p.user_id;
      if (p && p.isSelf) extra.isSelf = true;
      if (teams) {
        extra.members = (Array.isArray(p && p.members) ? p.members : []).map(memberOf).filter(Boolean);
        extra.userId = null;
        delete extra.isSelf;
      }
      return blankSeat(name, COLORS[i], rules, extra);
    });
    if (teams) {
      if (seated.some((p) => !p.members.length)) return fail(null, 'Each team needs at least one player');
      const names = seated.flatMap((p) => p.members.map((m) => m.name.toLowerCase()));
      if (new Set(names).size !== names.length) return fail(null, 'Duplicate player name');
    } else {
      const names = seated.map((p) => p.name.toLowerCase());
      if (new Set(names).size !== names.length) return fail(null, 'Duplicate player name');
    }
    const state = {
      type: GAME_KEY,
      gameKey: GAME_KEY,
      id: opts.id || null,
      startTime: opts.startTime || new Date().toISOString(),
      players: seated,
      mode: teams ? 'teams' : 'solo',
      rules: rules,
      rounds: [],
      undoStack: [],
      finalRound: false,
      over: false,
      winner: null,
      lowWins: false
    };
    refreshScores(state);
    return ok(state);
  }

  function seatIndex(state, playerIndex) {
    const idx = Number(playerIndex);
    if (!state || !Number.isInteger(idx) || idx < 0 || idx >= state.players.length) return -1;
    return idx;
  }

  function logRound(state, idx, prevScores, detail) {
    const running = state.players.map((p) => p.score);
    state.rounds.push({
      ts: new Date().toISOString(),
      by: idx,
      mode: 'tickettoride',
      prev: prevScores,
      deltas: running.map((v, i) => v - prevScores[i]),
      detail: Object.assign({ running: running.slice() }, detail)
    });
  }

  function claimRoute(state, playerIndex, length) {
    if (!state) return fail(state, 'No Ticket to Ride game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Pick a player');
    const len = Number(length);
    if (!ROUTE_POINTS[len]) return fail(state, 'Pick a route length');
    if (len === 8 && !state.rules.route8) return fail(state, 'The 8-car route is off');
    if (state.players[idx].trains < len) return fail(state, 'Not enough train cars');
    const next = pushUndo(state);
    const prev = next.players.map((p) => p.score);
    next.players[idx].trains -= len;
    next.players[idx].routePoints += ROUTE_POINTS[len];
    refreshScores(next);
    logRound(next, idx, prev, {
      kind: 'route',
      who: next.players[idx].name,
      length: len,
      points: ROUTE_POINTS[len],
      trains: next.players[idx].trains
    });
    return ok(next);
  }

  function recordTicket(state, playerIndex, ticket) {
    if (!state) return fail(state, 'No Ticket to Ride game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Pick a player');
    const src = ticket && typeof ticket === 'object' ? ticket : {};
    const value = Math.trunc(Number(src.value));
    if (!Number.isFinite(value) || value < 1 || value > 99) return fail(state, 'Enter a ticket value from 1 to 99');
    const completed = src.completed !== false && src.failed !== true;
    const next = pushUndo(state);
    const prev = next.players.map((p) => p.score);
    if (completed) next.players[idx].ticketsCompleted += value;
    else next.players[idx].ticketsFailed += value;
    refreshScores(next);
    logRound(next, idx, prev, {
      kind: 'ticket',
      who: next.players[idx].name,
      completed: completed,
      value: value,
      points: completed ? value : -value
    });
    return ok(next);
  }

  function setStations(state, playerIndex, unused) {
    if (!state) return fail(state, 'No Ticket to Ride game');
    if (!state.rules.trainStations) return fail(state, 'Train stations are off');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Pick a player');
    const n = Math.trunc(Number(unused));
    if (!Number.isInteger(n) || n < 0 || n > 3) return fail(state, 'Unused stations must be 0 to 3');
    if (state.players[idx].unusedStations === n) return ok(clone(state));
    const next = pushUndo(state);
    const prev = next.players.map((p) => p.score);
    next.players[idx].unusedStations = n;
    refreshScores(next);
    logRound(next, idx, prev, {
      kind: 'stations',
      who: next.players[idx].name,
      unused: n,
      points: n * STATION_POINTS
    });
    return ok(next);
  }

  function toggleBonus(state, playerIndex, kind) {
    if (!state) return fail(state, 'No Ticket to Ride game');
    const idx = seatIndex(state, playerIndex);
    if (idx < 0) return fail(state, 'Pick a player');
    const key = String(kind || '').toLowerCase();
    if (key !== 'longest' && key !== 'globetrotter') return fail(state, 'Pick Longest Route or Globetrotter');
    if (key === 'longest' && state.rules.bonus !== 'longest' && state.rules.bonus !== 'both') {
      return fail(state, 'Longest Route is off');
    }
    if (key === 'globetrotter' && state.rules.bonus !== 'globetrotter' && state.rules.bonus !== 'both') {
      return fail(state, 'Globetrotter is off');
    }
    const next = pushUndo(state);
    const prev = next.players.map((p) => p.score);
    if (key === 'longest') next.players[idx].longestRoute = !next.players[idx].longestRoute;
    else next.players[idx].globetrotter = !next.players[idx].globetrotter;
    refreshScores(next);
    logRound(next, idx, prev, {
      kind: 'bonus',
      who: next.players[idx].name,
      bonus: key,
      on: key === 'longest' ? next.players[idx].longestRoute : next.players[idx].globetrotter,
      points: key === 'longest' ? LONGEST_POINTS : GLOBETROTTER_POINTS
    });
    return ok(next);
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
      r.isWinner = r.place === 1;
    });
    return rows;
  }

  function finish(state, opts) {
    opts = opts || {};
    if (!state) return { ok: false, record: null, error: 'No Ticket to Ride game' };
    const ranked = standings(state);
    const hi = Math.max.apply(null, state.players.map((p) => p.score));
    const teamLabel = (p) => (state.mode === 'teams' && Array.isArray(p.members) && p.members.length)
      ? (p.name + ' (' + p.members.map((m) => m.name).join(' & ') + ')')
      : p.name;
    const winnerNames = state.players.filter((p) => p.score === hi).map(teamLabel);
    const editionLabel = state.rules.edition === 'europe' ? 'Europe' : (state.rules.edition === 'custom' ? 'Custom House Rules' : 'USA Classic');
    const record = {
      id: state.id,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: editionLabel,
      startTime: state.startTime,
      endTime: new Date().toISOString(),
      target: null,
      lowWins: false,
      winner: winnerNames.join(', '),
      winnerNames: winnerNames,
      players: state.players.map((p, i) => {
        const row = ranked.find((r) => r.index === i);
        const out = {
          name: p.name,
          score: p.score,
          place: row ? row.place : i + 1,
          isWinner: p.score === hi,
          color: p.color,
          trains: p.trains,
          routePoints: p.routePoints,
          ticketsCompleted: p.ticketsCompleted,
          ticketsFailed: p.ticketsFailed,
          unusedStations: p.unusedStations,
          longestRoute: !!p.longestRoute,
          globetrotter: !!p.globetrotter
        };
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
      houseRules: clone(state.rules),
      meta: {
        game_key: GAME_KEY,
        mode: state.mode === 'teams' ? 'teams' : 'solo',
        tickettoride: {
          rules: clone(state.rules),
          finalRound: !!state.finalRound,
          rounds: state.rounds.map((r) => clone(r.detail))
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  const api = {
    GAME_KEY, COLORS, ROUTE_POINTS, STARTING_TRAINS, BONUS_CARDS, TICKET_CHIPS, TICKET_CHIPS_USA, TICKET_CHIPS_EUROPE, ticketChipsFor,
    STATION_POINTS, LONGEST_POINTS, GLOBETROTTER_POINTS, TEAM_NAMES,
    createGame, claimRoute, recordTicket, setStations, toggleBonus,
    canUndo, undo, standings, finish, normalizeRules, liveScore
  };
  global.TallyItTicketToRide = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

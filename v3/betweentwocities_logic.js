/* ==========================================================================
   TallyIt — Between Two Cities: Essential Edition
   (window.BetweenTwoCitiesLogic + module.exports)
   Pure functions: every mutator returns { ok, state, error } and leaves the
   input untouched. Highest lower-city score wins. Ties break on higher city.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'betweentwocities';
  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 7;
  const SCORE_MIN = 0;
  const SCORE_MAX = 99;

  const CATEGORIES = [
    { key: 'shops', label: 'Shops' },
    { key: 'factories', label: 'Factories' },
    { key: 'taverns', label: 'Taverns' },
    { key: 'offices', label: 'Offices' },
    { key: 'parks', label: 'Parks' },
    { key: 'houses', label: 'Houses' },
    { key: 'civic', label: 'Civic', rule: 'includeCapitals' },
    { key: 'districts', label: 'Districts', rule: 'includeDistricts' }
  ];
  const CAT_BY_KEY = {};
  CATEGORIES.forEach((c) => { CAT_BY_KEY[c.key] = c; });
  const ALL_KEYS = CATEGORIES.map((c) => c.key);

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function nameOf(p) { return typeof p === 'string' ? p : (p && (p.name || p.display_name)) || ''; }
  function fail(state, error) { return { ok: false, state: state, error: error }; }
  function ok(state) { return { ok: true, state: state, error: null }; }
  function int(v) { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? n : NaN; }
  function clampScore(v) {
    const n = int(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(SCORE_MIN, Math.min(SCORE_MAX, n));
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

  function rulesOf(src) {
    const raw = src && typeof src === 'object' ? src : {};
    return {
      includeCapitals: raw.includeCapitals !== false,
      includeDistricts: raw.includeDistricts === true
    };
  }

  function activeKeys(state) {
    const rules = rulesOf(state && state.houseRules);
    return CATEGORIES.filter((c) => {
      if (c.rule === 'includeCapitals') return rules.includeCapitals;
      if (c.rule === 'includeDistricts') return rules.includeDistricts;
      return true;
    }).map((c) => c.key);
  }

  function emptyScores() {
    const scores = {};
    ALL_KEYS.forEach((k) => { scores[k] = 0; });
    return scores;
  }

  function catOf(key) { return CAT_BY_KEY[key] || null; }

  function isLegalScore(value) {
    const n = int(value);
    return Number.isFinite(n) && n >= SCORE_MIN && n <= SCORE_MAX;
  }

  function cityTotal(state, cityIndex) {
    const city = state && state.cities && state.cities[cityIndex];
    if (!city) return 0;
    return activeKeys(state).reduce((s, k) => s + clampScore(city.scores && city.scores[k]), 0);
  }

  function playerCityIndexes(state, playerIndex) {
    const n = state && state.players ? state.players.length : 0;
    const idx = Number(playerIndex);
    if (!n || !Number.isInteger(idx) || idx < 0 || idx >= n) return [];
    if (n === 2) return idx === 0 ? [0, 1] : [2, 3];
    return [(idx - 1 + n) % n, idx];
  }

  function playerCities(state, playerIndex) {
    return playerCityIndexes(state, playerIndex).map((index) => {
      const city = state.cities[index];
      return {
        index: index,
        id: city.id,
        label: city.label,
        owners: city.owners.slice(),
        scores: clone(city.scores),
        total: cityTotal(state, index)
      };
    });
  }

  function playerSummary(state, playerIndex) {
    const cities = playerCities(state, playerIndex);
    const left = cities[0] ? cities[0].total : 0;
    const right = cities[1] ? cities[1].total : 0;
    return {
      leftCity: left,
      rightCity: right,
      lowerCity: Math.min(left, right),
      higherCity: Math.max(left, right),
      cities: cities
    };
  }

  function playerTotal(state, playerIndex) {
    return playerSummary(state, playerIndex).lowerCity;
  }

  function refreshScores(state) {
    state.cities.forEach((c, i) => { c.total = cityTotal(state, i); });
    state.players.forEach((p, i) => {
      const sum = playerSummary(state, i);
      p.score = sum.lowerCity;
      p.lowerCity = sum.lowerCity;
      p.higherCity = sum.higherCity;
      p.leftCity = sum.leftCity;
      p.rightCity = sum.rightCity;
    });
    const ranked = standings(state);
    state.winner = ranked.filter((r) => r.isWinner).map((r) => r.name).join(', ');
    return state;
  }

  function seatIndex(state, playerIndex) {
    const idx = Number(playerIndex);
    if (!state || !Number.isInteger(idx) || idx < 0 || idx >= state.players.length) return -1;
    return idx;
  }

  function cityIndexOf(state, cityIndex) {
    const idx = Number(cityIndex);
    if (!state || !Number.isInteger(idx) || idx < 0 || idx >= state.cities.length) return -1;
    return idx;
  }

  function buildCities(names) {
    const n = names.length;
    if (n === 2) {
      return [
        { id: 'p1a', label: names[0] + ' City A', owners: [0], scores: emptyScores(), total: 0 },
        { id: 'p1b', label: names[0] + ' City B', owners: [0], scores: emptyScores(), total: 0 },
        { id: 'p2a', label: names[1] + ' City A', owners: [1], scores: emptyScores(), total: 0 },
        { id: 'p2b', label: names[1] + ' City B', owners: [1], scores: emptyScores(), total: 0 }
      ];
    }
    const cities = [];
    for (let i = 0; i < n; i++) {
      const a = names[i];
      const b = names[(i + 1) % n];
      cities.push({
        id: 'city-' + (i + 1),
        label: 'City ' + (i + 1) + ' · ' + a + ' & ' + b,
        owners: [i, (i + 1) % n],
        scores: emptyScores(),
        total: 0
      });
    }
    return cities;
  }

  function createGame(players, opts) {
    opts = opts || {};
    const src = Array.isArray(players) ? players : [];
    if (src.length < MIN_PLAYERS || src.length > MAX_PLAYERS) {
      return fail(null, 'Between Two Cities needs 2 to 7 players');
    }
    const names = src.map((p, i) => String(nameOf(p) || '').trim() || ('Player ' + (i + 1)));
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return fail(null, 'Duplicate player name');
    const houseRules = rulesOf(opts.houseRules);
    const state = {
      id: opts.id || null,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: opts.version || 'Essential Edition',
      startTime: opts.startTime || new Date().toISOString(),
      endTime: null,
      target: null,
      lowWins: false,
      winner: null,
      houseRules: houseRules,
      selectedCity: 0,
      players: src.map((p, i) => {
        const row = {
          name: names[i],
          score: 0,
          lowerCity: 0,
          higherCity: 0,
          leftCity: 0,
          rightCity: 0
        };
        if (p && typeof p === 'object') {
          if (p.userId) row.userId = p.userId;
          if (p.isSelf) row.isSelf = true;
        }
        return row;
      }),
      cities: buildCities(names),
      rounds: [],
      undoStack: []
    };
    return ok(refreshScores(state));
  }

  function normalizeScores(src, keys) {
    const scores = emptyScores();
    const raw = src && typeof src === 'object' ? src : {};
    ALL_KEYS.forEach((k) => {
      scores[k] = isLegalScore(raw[k]) ? int(raw[k]) : 0;
    });
    (keys || ALL_KEYS).forEach((k) => {
      if (!isLegalScore(raw[k]) && raw[k] != null && raw[k] !== '') scores[k] = 0;
    });
    return scores;
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return createGame(['Player 1', 'Player 2', 'Player 3', 'Player 4']);
    const names = Array.isArray(raw.players) ? raw.players : [];
    const started = createGame(names.length >= 2 ? names : ['Player 1', 'Player 2', 'Player 3', 'Player 4'], {
      id: raw.id, startTime: raw.startTime, version: raw.version, houseRules: raw.houseRules
    });
    if (!started.ok) return started;
    const state = started.state;
    const srcCities = Array.isArray(raw.cities) ? raw.cities : [];
    state.cities.forEach((c, i) => {
      const src = srcCities[i] && typeof srcCities[i] === 'object' ? srcCities[i] : {};
      c.scores = normalizeScores(src.scores || src);
    });
    if (Number.isInteger(raw.selectedCity) && raw.selectedCity >= 0 && raw.selectedCity < state.cities.length) {
      state.selectedCity = raw.selectedCity;
    }
    return ok(refreshScores(state));
  }

  function logAction(state, cityIndex, mode, detail) {
    state.rounds = (state.rounds || []).concat([{
      ts: new Date().toISOString(),
      by: cityIndex,
      mode: mode,
      detail: detail
    }]);
  }

  function activeKey(state, key) {
    return activeKeys(state).indexOf(key) >= 0;
  }

  function setScore(state, cityIndex, key, value) {
    if (!state) return fail(state, 'No Between Two Cities game');
    const idx = cityIndexOf(state, cityIndex);
    if (idx < 0) return fail(state, 'Unknown city');
    if (!catOf(key) || !activeKey(state, key)) return fail(state, 'Unknown Between Two Cities category');
    if (!isLegalScore(value)) return fail(state, 'Scores must be whole numbers from 0 to 99');
    const next = pushUndo(state);
    next.cities[idx].scores[key] = int(value);
    logAction(next, idx, 'score', { key: key, value: int(value), city: next.cities[idx].label });
    refreshScores(next);
    return ok(next);
  }

  function adjustScore(state, cityIndex, key, delta) {
    if (!state) return fail(state, 'No Between Two Cities game');
    const idx = cityIndexOf(state, cityIndex);
    if (idx < 0) return fail(state, 'Unknown city');
    if (!catOf(key) || !activeKey(state, key)) return fail(state, 'Unknown Between Two Cities category');
    const step = int(delta);
    if (!Number.isFinite(step) || step === 0) return fail(state, 'Score step must be a non-zero whole number');
    const cur = clampScore(state.cities[idx].scores[key]);
    const nextVal = cur + step;
    if (nextVal < SCORE_MIN || nextVal > SCORE_MAX) return fail(state, 'That score is outside 0 to 99');
    return setScore(state, idx, key, nextVal);
  }

  function selectCity(state, cityIndex) {
    if (!state) return fail(state, 'No Between Two Cities game');
    const idx = cityIndexOf(state, cityIndex);
    if (idx < 0) return fail(state, 'Unknown city');
    const next = clone(state);
    next.selectedCity = idx;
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

  function compareRows(a, b) {
    if (b.lowerCity !== a.lowerCity) return b.lowerCity - a.lowerCity;
    if (b.higherCity !== a.higherCity) return b.higherCity - a.higherCity;
    return a.index - b.index;
  }

  function standings(state) {
    if (!state || !Array.isArray(state.players)) return [];
    const rows = state.players.map((p, i) => {
      const summary = playerSummary(state, i);
      return {
        index: i,
        name: p.name,
        score: summary.lowerCity,
        lowerCity: summary.lowerCity,
        higherCity: summary.higherCity,
        leftCity: summary.leftCity,
        rightCity: summary.rightCity,
        userId: p.userId || null
      };
    });
    rows.sort(compareRows);
    rows.forEach((r, k) => {
      if (k === 0) {
        r.place = 1;
      } else {
        const prev = rows[k - 1];
        r.place = (r.lowerCity === prev.lowerCity && r.higherCity === prev.higherCity) ? prev.place : k + 1;
      }
    });
    const top = rows[0];
    rows.forEach((r) => {
      r.isWinner = !!(top && r.lowerCity === top.lowerCity && r.higherCity === top.higherCity);
    });
    return rows;
  }

  function finish(state) {
    if (!state) return { ok: false, record: null, error: 'No Between Two Cities game' };
    const ranked = standings(state);
    const winners = ranked.filter((r) => r.isWinner).map((r) => r.name);
    const record = {
      id: state.id,
      type: GAME_KEY,
      game_key: GAME_KEY,
      version: state.version || 'Essential Edition',
      startTime: state.startTime,
      endTime: new Date().toISOString(),
      target: null,
      lowWins: false,
      winner: winners.join(', '),
      winnerNames: winners,
      houseRules: rulesOf(state.houseRules),
      cities: state.cities.map((c, i) => ({
        id: c.id,
        label: c.label,
        owners: c.owners.slice(),
        ownerNames: c.owners.map((oi) => state.players[oi] && state.players[oi].name).filter(Boolean),
        scores: clone(c.scores),
        total: cityTotal(state, i)
      })),
      players: state.players.map((p, i) => {
        const row = ranked.find((r) => r.index === i);
        const summary = playerSummary(state, i);
        const out = {
          name: p.name,
          score: summary.lowerCity,
          place: row ? row.place : i + 1,
          isWinner: !!(row && row.isWinner),
          lowerCity: summary.lowerCity,
          higherCity: summary.higherCity,
          leftCity: summary.leftCity,
          rightCity: summary.rightCity,
          cities: summary.cities
        };
        if (p.userId) out.userId = p.userId;
        if (p.isSelf) out.isSelf = true;
        return out;
      }),
      rounds: clone(state.rounds || []),
      meta: {
        game_key: GAME_KEY,
        betweentwocities: {
          includeCapitals: rulesOf(state.houseRules).includeCapitals,
          includeDistricts: rulesOf(state.houseRules).includeDistricts,
          cityCount: state.cities.length,
          twoPlayer: state.players.length === 2
        }
      }
    };
    return { ok: true, record: record, error: null };
  }

  function recordToState(rec) {
    const names = (rec && rec.players) || [];
    const started = createGame(names.length >= 2 ? names : ['Player 1', 'Player 2', 'Player 3', 'Player 4'], {
      id: rec && rec.id,
      startTime: rec && rec.startTime,
      version: rec && rec.version,
      houseRules: rec && rec.houseRules
    });
    if (!started.ok) return started;
    return normalize({
      id: rec && rec.id,
      startTime: rec && rec.startTime,
      version: rec && rec.version,
      houseRules: rec && rec.houseRules,
      players: names,
      cities: rec && rec.cities
    });
  }

  const api = {
    GAME_KEY, MIN_PLAYERS, MAX_PLAYERS, SCORE_MIN, SCORE_MAX,
    CATEGORIES, ALL_KEYS,
    createGame, init: createGame, normalize, activeKeys, isLegalScore,
    cityTotal, playerCities, playerSummary, playerTotal,
    setScore, adjustScore, selectCity, canUndo, undo, standings, finish, recordToState
  };
  global.BetweenTwoCitiesLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

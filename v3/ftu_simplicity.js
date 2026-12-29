/* First-time user simplicity helpers (window.TallyItFtu).
   Pure functions for paused-game resume, Log sheet scores, and Scan Castle labels. */
(function (global) {
  'use strict';

  const ZERO_SCORE_WARN = 'No scores entered yet — are you sure you want to save this game?';
  const SIGNIN_HELPER = "We'll email you a link — no password needed.";
  const EMPTY_NAME_HINT = 'Type a name first';
  const ADD_PLAYER_LABEL = 'Add a player';
  const ADD_PLAYER_HINT = "Type each player's name and tap +";

  const ROOM_LABELS = {
    food: 'Food',
    living: 'Living',
    utility: 'Utility',
    outdoor: 'Outdoor',
    activity: 'Activity',
    corridor: 'Corridor',
    downstairs: 'Downstairs',
    sleeping: 'Sleeping',
    ballrooms: 'Ballrooms',
    towers: 'Towers',
    fountains: 'Fountains',
    grandFoyers: 'Grand Foyers',
    bonusCards: 'Bonus Cards',
    royalAttendants: 'Royal Attendants',
    throneRoom: 'Throne Room',
    secret: 'Secret'
  };

  const NESTED_KEYS = ['btc', 'b2c', 'yz', 'ws', 'hm', 'ca', 'az', 'wy', 'vt', 'lb', 'tm', 'ttr', 'bg', 'eu'];

  function cleanStr(v) { return String(v == null ? '' : v).trim(); }

  function sessionGameKey(session) {
    if (!session || typeof session !== 'object') return '';
    const snap = session.snapshot && typeof session.snapshot === 'object' ? session.snapshot : null;
    return cleanStr(session.gameKey || session.type || (snap && (snap.type || snap.gameKey || snap.game_type)));
  }

  function sessionStamp(session) {
    const raw = session && (session.updatedAt || session.startedAt || (session.snapshot && session.snapshot.startTime));
    const n = Date.parse(raw || 0);
    return Number.isFinite(n) ? n : 0;
  }

  function findOpenSessionForGame(sessions, gameType) {
    const want = cleanStr(gameType);
    if (!want || !Array.isArray(sessions) || !sessions.length) return null;
    let best = null;
    sessions.forEach((session) => {
      if (sessionGameKey(session) !== want) return;
      if (!best || sessionStamp(session) >= sessionStamp(best)) best = session;
    });
    return best;
  }

  function pausedGamePromptCopy(gameName) {
    const name = cleanStr(gameName) || 'game';
    return {
      title: 'You already have a ' + name + ' game in progress',
      resume: 'Resume game',
      startNew: 'Start new game',
      cancel: 'Cancel'
    };
  }

  function nameOf(p) {
    if (typeof p === 'string') return p;
    return cleanStr(p && (p.name || p.display_name)) || 'Player';
  }

  function scoreOf(p) {
    if (!p || typeof p !== 'object') return 0;
    const n = Number(p.score);
    return Number.isFinite(n) ? n : 0;
  }

  function nestedPlayers(game) {
    if (!game || typeof game !== 'object') return null;
    for (let i = 0; i < NESTED_KEYS.length; i++) {
      const nest = game[NESTED_KEYS[i]];
      if (nest && Array.isArray(nest.players) && nest.players.length) return nest.players;
    }
    return null;
  }

  function playerScoreRows(game) {
    if (!game || typeof game !== 'object') return [];
    const nested = nestedPlayers(game);
    const top = Array.isArray(game.players) ? game.players : [];
    const source = nested && nested.length ? nested : top;
    return source.map((p, i) => {
      const fallback = top[i];
      const nestedScore = scoreOf(p);
      const topScore = scoreOf(fallback);
      const score = nested && nestedScore === 0 && topScore !== 0 ? topScore : nestedScore;
      return { name: nameOf(p) || nameOf(fallback), score: nested ? score : topScore };
    });
  }

  function allPlayerScoresZero(rows) {
    if (!Array.isArray(rows) || !rows.length) return false;
    return rows.every((r) => Number(r && r.score) === 0);
  }

  function roomDisplayLabel(category, name) {
    const key = cleanStr(category);
    const given = cleanStr(name);
    if (given && given !== key && ROOM_LABELS[given] == null) return given;
    return ROOM_LABELS[key] || given || key;
  }

  function scanTileChipText(tile) {
    const t = tile || {};
    return roomDisplayLabel(t.category, t.name);
  }

  const api = {
    ZERO_SCORE_WARN, SIGNIN_HELPER, EMPTY_NAME_HINT, ADD_PLAYER_LABEL, ADD_PLAYER_HINT, ROOM_LABELS,
    sessionGameKey, findOpenSessionForGame, pausedGamePromptCopy,
    playerScoreRows, allPlayerScoresZero, roomDisplayLabel, scanTileChipText
  };

  global.TallyItFtu = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

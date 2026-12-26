/* ==========================================================================
   Score Tracker — Reusable 3D Dice Roller & Roll Tracker Logic
   ==========================================================================
   Drop-in logic module for v3/engine.js. Exposes `window.DiceLogic` in
   browsers and `module.exports` in Node.

   Supports:
   - Per-game NdS dice configuration (`getDiceConfig` + `registerDiceConfig`,
     default 2d6 with robberSum: 7 for Catan, extensible via `GAMES[type].dice`)
   - Persisted `game.diceRolls` array (`{ sum, dice, source, ts }`)
   - Unbiased random rolls via `crypto.getRandomValues` (with `Math.random` fallback)
   - Manual roll logging (sum keypad OR explicit dice array), Undo, Clear
   - Exact combinatorial probability distribution for any NdS + live analytics
   - Compact `buildDiceSummary(game)` for `finished.meta.diceStats`
   - Catan Cities & Knights Event Die: 6 faces (3 barbarian, 1 trade, 1 politics,
     1 science), White/Red production dice, toggle persistence, event stats
   ========================================================================== */

(function (global) {
  'use strict';

  const DEFAULT_DICE_CONFIG = Object.freeze({
    count: 2,
    sides: 6,
    robberSum: 7
  });

  // Built-in per-game dice configs (extensible via registerDiceConfig or GAMES[type].dice)
  const DICE_GAME_IDS = Object.freeze(['catan', 'backgammon', 'yahtzee', 'liarsdice', 'other']);
  const DICE_CONFIGS = {
    catan: { count: 2, sides: 6, robberSum: 7, label: '2d6' },
    backgammon: { count: 2, sides: 6, label: '2d6' },
    yahtzee: { count: 5, sides: 6, label: '5d6' },
    liarsdice: { count: 5, sides: 6, label: '5d6' },
    other: { count: 1, sides: 6, label: 'd6' }
  };
  const CUSTOM_DICE = Object.freeze({
    d6: { count: 1, sides: 6, label: 'd6' },
    '2d6': { count: 2, sides: 6, label: '2d6' },
    d10: { count: 1, sides: 10, label: 'd10' },
    d20: { count: 1, sides: 20, label: 'd20' }
  });

  // Official C&K Event Die: 3 barbarian ships + Trade / Politics / Science gates.
  const EVENT_DIE_FACES = Object.freeze(['barbarian', 'barbarian', 'barbarian', 'trade', 'politics', 'science']);
  const EVENT_DIE_IDS = Object.freeze(['barbarian', 'trade', 'politics', 'science']);
  const EVENT_FACE_FOR_ID = Object.freeze({ barbarian: 1, trade: 4, politics: 5, science: 6 });
  const EVENT_DIE_LABELS = Object.freeze({
    barbarian: 'Barbarian',
    trade: 'Trade',
    politics: 'Politics',
    science: 'Science'
  });

  // Memoized combinatorial way-counts keyed by `${count}d${sides}`
  const WAYS_CACHE = new Map();

  // ---------------- Config Helpers ----------------
  function normalizeConfig(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const count = Math.max(1, Math.min(20, parseInt(raw.count, 10) || DEFAULT_DICE_CONFIG.count));
    const sides = Math.max(2, Math.min(100, parseInt(raw.sides, 10) || DEFAULT_DICE_CONFIG.sides));
    const minSum = count;
    const maxSum = count * sides;
    const robberRaw = raw.robberSum !== undefined ? parseInt(raw.robberSum, 10) : null;
    const robberSum = Number.isInteger(robberRaw) && robberRaw >= minSum && robberRaw <= maxSum
      ? robberRaw
      : null;
    return {
      count,
      sides,
      minSum,
      maxSum,
      robberSum,
      label: raw.label || `${count}d${sides}`
    };
  }

  function lookupInCatalog(gameType, catalog) {
    if (!gameType || !catalog) return null;
    if (Array.isArray(catalog)) {
      const hit = catalog.find((g) => g && g.id === gameType);
      return hit && hit.dice ? hit.dice : null;
    }
    if (typeof catalog === 'object') {
      const hit = catalog[gameType];
      return hit && hit.dice ? hit.dice : null;
    }
    return null;
  }

  function registerDiceConfig(gameType, config) {
    if (!gameType || typeof gameType !== 'string') return null;
    const norm = normalizeConfig(config);
    if (!norm) return null;
    DICE_CONFIGS[gameType] = { count: norm.count, sides: norm.sides, robberSum: norm.robberSum, label: norm.label };
    return norm;
  }

  /**
   * Returns normalized NdS config for a gameType string or game object,
   * or `null` if that game does not use dice.
   * Lookup order: game.diceConfig -> gamesCatalog[type].dice -> global.GAMES -> built-in DICE_CONFIGS.
   */
  function isDiceGame(gameType) {
    return DICE_GAME_IDS.indexOf(String(gameType || '')) >= 0;
  }

  function customDiceConfig(label) {
    const key = String(label || '').trim().toLowerCase();
    const raw = CUSTOM_DICE[key];
    return raw ? normalizeConfig(raw) : null;
  }

  function liarsDiceCount(game) {
    if (!game || typeof game !== 'object') return 5;
    if (game.diceConfig && Number(game.diceConfig.count) >= 3 && Number(game.diceConfig.count) <= 6) {
      return Number(game.diceConfig.count);
    }
    const start = game.ld && Number(game.ld.startingDice);
    if (start >= 3 && start <= 6) return start;
    const m = /(\d+)/.exec(String(game.version || ''));
    const n = m ? Number(m[1]) : 5;
    return n >= 3 && n <= 6 ? n : 5;
  }

  function getDiceConfig(gameTypeOrGame, gamesCatalog) {
    if (!gameTypeOrGame) return null;
    if (typeof gameTypeOrGame === 'object') {
      if (gameTypeOrGame.diceConfig) return normalizeConfig(gameTypeOrGame.diceConfig);
      if (gameTypeOrGame.type === 'liarsdice') {
        const n = liarsDiceCount(gameTypeOrGame);
        return normalizeConfig({ count: n, sides: 6, label: n + 'd6' });
      }
      return getDiceConfig(gameTypeOrGame.type, gamesCatalog);
    }
    const type = String(gameTypeOrGame);
    const fromCatalog = lookupInCatalog(type, gamesCatalog) || lookupInCatalog(type, global.GAMES);
    if (fromCatalog) return normalizeConfig(fromCatalog);
    if (DICE_CONFIGS[type]) return normalizeConfig(DICE_CONFIGS[type]);
    return null;
  }

  function resolveConfig(game, opts) {
    const options = opts || {};
    if (options.config) return normalizeConfig(options.config);
    return getDiceConfig(game, options.gamesCatalog) || normalizeConfig(DEFAULT_DICE_CONFIG);
  }

  function variationKeyOf(game) {
    if (!game || typeof game !== 'object') return '';
    const ov = game.scoringOverrides && typeof game.scoringOverrides === 'object' ? game.scoringOverrides : null;
    return String(game.v22VariationKey || game.variationKey || (ov && ov.variationKey) || '').trim().toLowerCase();
  }

  function isCitiesKnightsGame(game) {
    if (!game || game.type !== 'catan') return false;
    if (variationKeyOf(game) === 'cities_knights') return true;
    const label = String(game.version || game.v22VariationName || game.variationName || '');
    return /cities\s*&\s*knights|\bc\s*&\s*k\b/i.test(label);
  }

  function defaultEventDieEnabled(game) {
    return isCitiesKnightsGame(game);
  }

  function isEventDieEnabled(game) {
    if (!game || game.type !== 'catan') return false;
    if (typeof game.eventDieEnabled === 'boolean') return game.eventDieEnabled;
    return defaultEventDieEnabled(game);
  }

  function setEventDieEnabled(game, on) {
    if (!game || typeof game !== 'object') return false;
    game.eventDieEnabled = !!on;
    return game.eventDieEnabled;
  }

  function eventDieFromFace(face) {
    const n = parseInt(face, 10);
    if (!Number.isInteger(n) || n < 1 || n > 6) return null;
    return EVENT_DIE_FACES[n - 1];
  }

  function normalizeEventDie(raw) {
    if (raw == null || raw === '') return null;
    const id = String(raw).trim().toLowerCase();
    return EVENT_DIE_IDS.indexOf(id) >= 0 ? id : null;
  }

  function eventFaceFor(id, face) {
    const n = parseInt(face, 10);
    if (Number.isInteger(n) && n >= 1 && n <= 6 && eventDieFromFace(n) === id) return n;
    return EVENT_FACE_FOR_ID[id] || null;
  }

  function attachEventDie(entry, game, opts, rng) {
    if (!entry || !isEventDieEnabled(game)) return entry;
    const options = opts || {};
    if (Array.isArray(entry.dice) && entry.dice.length >= 2) {
      entry.whiteDie = entry.dice[0];
      entry.redDie = entry.dice[1];
    }
    const forced = normalizeEventDie(options.eventDie);
    if (forced) {
      entry.eventDie = forced;
      entry.eventFace = eventFaceFor(forced, options.eventFace);
      return entry;
    }
    if (options.eventDie === null || options.skipEventDie) return entry;
    if (entry.source === 'digital') {
      const face = rollDie(6, rng);
      entry.eventFace = face;
      entry.eventDie = eventDieFromFace(face);
    }
    return entry;
  }

  function emptyEventCounts() {
    return { barbarian: 0, trade: 0, politics: 0, science: 0 };
  }

  function summarizeEventDie(rolls) {
    const counts = emptyEventCounts();
    let total = 0;
    (rolls || []).forEach((r) => {
      const id = r && normalizeEventDie(r.eventDie);
      if (!id) return;
      counts[id]++;
      total++;
    });
    return { total, counts };
  }

  // ---------------- Fair RNG ----------------
  function getCryptoObj() {
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      return global.crypto;
    }
    return null;
  }

  /**
   * Unbiased integer in [1, sides] using rejection sampling on crypto.getRandomValues
   * when available, falling back to Math.random().
   */
  function rollDie(sides, rng) {
    if (typeof rng === 'function') {
      const v = Math.floor(rng() * sides) + 1;
      return Math.max(1, Math.min(sides, v));
    }
    const cryptoObj = getCryptoObj();
    if (cryptoObj) {
      const buf = new Uint32Array(1);
      const maxUnbiased = Math.floor(0x100000000 / sides) * sides;
      let val;
      do {
        cryptoObj.getRandomValues(buf);
        val = buf[0];
      } while (val >= maxUnbiased);
      return (val % sides) + 1;
    }
    return Math.floor(Math.random() * sides) + 1;
  }

  // ---------------- State Helpers ----------------
  function ensureDiceRolls(game) {
    if (!game || typeof game !== 'object') return [];
    if (!Array.isArray(game.diceRolls)) game.diceRolls = [];
    return game.diceRolls;
  }

  // ---------------- Actions ----------------
  /**
   * Performs a fair digital roll for `config.count` dice of `config.sides`,
   * appends `{ sum, dice, source: 'digital', ts }` to `game.diceRolls`, and returns it.
   */
  function rollDice(game, opts) {
    if (!game || typeof game !== 'object') return null;
    const cfg = resolveConfig(game, opts);
    const rng = opts && typeof opts.rng === 'function' ? opts.rng : null;
    const dice = [];
    let sum = 0;
    for (let i = 0; i < cfg.count; i++) {
      const d = rollDie(cfg.sides, rng);
      dice.push(d);
      sum += d;
    }
    const entry = {
      sum,
      dice,
      source: 'digital',
      ts: new Date().toISOString()
    };
    attachEventDie(entry, game, opts, rng);
    ensureDiceRolls(game).push(entry);
    return entry;
  }

  /**
   * Logs a physical/manual roll. Accepts either:
   * - a numeric sum in `[minSum, maxSum]` (sets `dice: null`)
   * - an array of `count` integers each in `[1, sides]`
   * Returns the appended entry, or `null` if invalid.
   */
  function logManualRoll(game, sumOrDice, opts) {
    if (!game || typeof game !== 'object') return null;
    const cfg = resolveConfig(game, opts);
    let sum = null;
    let dice = null;

    if (Array.isArray(sumOrDice)) {
      if (sumOrDice.length !== cfg.count) return null;
      const parsed = [];
      let total = 0;
      for (const raw of sumOrDice) {
        const n = typeof raw === 'number' ? raw : parseInt(String(raw).trim(), 10);
        if (!Number.isInteger(n) || n < 1 || n > cfg.sides) return null;
        parsed.push(n);
        total += n;
      }
      dice = parsed;
      sum = total;
    } else {
      const n = typeof sumOrDice === 'number' ? sumOrDice : parseInt(String(sumOrDice ?? '').trim(), 10);
      if (!Number.isInteger(n) || n < cfg.minSum || n > cfg.maxSum) return null;
      sum = n;
      dice = null;
    }

    const entry = {
      sum,
      dice,
      source: 'manual',
      ts: new Date().toISOString()
    };
    attachEventDie(entry, game, opts, null);
    ensureDiceRolls(game).push(entry);
    return entry;
  }

  /**
   * Pops and returns the most recent roll entry, or `null` if none exist.
   */
  function undoLastRoll(game) {
    if (!game || !Array.isArray(game.diceRolls) || !game.diceRolls.length) return null;
    return game.diceRolls.pop();
  }

  /**
   * Clears all tracked rolls on `game` and returns the number cleared.
   */
  function clearRolls(game) {
    if (!game || typeof game !== 'object') return 0;
    const prevCount = Array.isArray(game.diceRolls) ? game.diceRolls.length : 0;
    game.diceRolls = [];
    return prevCount;
  }

  function isDoubles(entry) {
    return !!(entry && Array.isArray(entry.dice) && entry.dice.length >= 2 && entry.dice.every((n) => n === entry.dice[0]));
  }

  /**
   * Newest-first previous rolls with chronological roll numbers, die faces, and totals.
   */
  function listPreviousRolls(game) {
    const rolls = Array.isArray(game && game.diceRolls) ? game.diceRolls : [];
    const cfg = getDiceConfig(game) || {};
    const robber = cfg.robberSum;
    return rolls.map((r, i) => ({
      n: i + 1,
      sum: r && r.sum,
      dice: r && Array.isArray(r.dice) ? r.dice.slice() : null,
      source: r && r.source,
      eventDie: r && r.eventDie ? r.eventDie : null,
      isSeven: robber != null && r && r.sum === robber,
      isDoubles: isDoubles(r)
    })).reverse();
  }

  // ---------------- Combinatorial Analytics ----------------
  /**
   * Computes exact number of ways to achieve each sum for `count` dice of `sides`
   * via DP convolution. Returns `{ minSum, maxSum, totalOutcomes, waysBySum }`.
   */
  function computeExactWays(count, sides) {
    const key = `${count}d${sides}`;
    if (WAYS_CACHE.has(key)) return WAYS_CACHE.get(key);

    let dp = [1]; // 0 dice -> sum 0 has 1 way
    for (let d = 0; d < count; d++) {
      const next = new Array(dp.length + sides).fill(0);
      for (let s = 0; s < dp.length; s++) {
        if (!dp[s]) continue;
        for (let face = 1; face <= sides; face++) {
          next[s + face] += dp[s];
        }
      }
      dp = next;
    }

    const minSum = count;
    const maxSum = count * sides;
    const totalOutcomes = Math.pow(sides, count);
    const waysBySum = {};
    for (let sum = minSum; sum <= maxSum; sum++) {
      waysBySum[sum] = dp[sum] || 0;
    }

    const result = { minSum, maxSum, totalOutcomes, waysBySum };
    WAYS_CACHE.set(key, result);
    return result;
  }

  /**
   * Computes full roll distribution & analytics for `game`.
   */
  function getDistribution(game, opts) {
    const cfg = resolveConfig(game, opts);
    const rolls = Array.isArray(game && game.diceRolls) ? game.diceRolls : [];
    const exact = computeExactWays(cfg.count, cfg.sides);

    const counts = {};
    for (let s = cfg.minSum; s <= cfg.maxSum; s++) counts[s] = 0;

    let totalRolls = 0;
    let digitalCount = 0;
    let manualCount = 0;
    const faceCounts = {};
    for (let f = 1; f <= cfg.sides; f++) faceCounts[f] = 0;
    let faceTotal = 0;

    for (const r of rolls) {
      if (!r || !Number.isInteger(r.sum)) continue;
      if (r.sum < cfg.minSum || r.sum > cfg.maxSum) continue;
      counts[r.sum] = (counts[r.sum] || 0) + 1;
      totalRolls++;
      if (r.source === 'manual') manualCount++;
      else digitalCount++;
      if (Array.isArray(r.dice) && r.dice.length === cfg.count) {
        r.dice.forEach((face) => {
          const n = Number(face);
          if (Number.isInteger(n) && n >= 1 && n <= cfg.sides) {
            faceCounts[n] = (faceCounts[n] || 0) + 1;
            faceTotal++;
          }
        });
      }
    }

    let maxCount = 0;
    for (let s = cfg.minSum; s <= cfg.maxSum; s++) {
      if (counts[s] > maxCount) maxCount = counts[s];
    }

    const hotSums = totalRolls >= 3 && maxCount > 0
      ? Object.keys(counts)
          .map(Number)
          .filter((s) => counts[s] === maxCount)
      : [];
    const hotSet = new Set(hotSums);

    const rows = [];
    for (let s = cfg.minSum; s <= cfg.maxSum; s++) {
      const ways = exact.waysBySum[s] || 0;
      const prob = ways / exact.totalOutcomes;
      const count = counts[s] || 0;
      rows.push({
        sum: s,
        ways,
        prob,
        theoreticalPct: prob * 100,
        count,
        actualPct: totalRolls > 0 ? (count / totalRolls) * 100 : 0,
        expectedCount: totalRolls * prob,
        isRobber: cfg.robberSum !== null && s === cfg.robberSum,
        isHot: hotSet.has(s)
      });
    }

    const recent = rolls.slice(-12).reverse();
    const eventDie = summarizeEventDie(rolls);

    return {
      config: cfg,
      totalRolls,
      digitalCount,
      manualCount,
      maxCount,
      hotSums,
      counts,
      rows,
      recent,
      eventDie,
      faceCounts,
      faceTotal
    };
  }

  // ---------------- History Summary ----------------
  /**
   * Builds a compact summary for `finished.meta.diceStats` when a game ends.
   * Returns `null` if no rolls were tracked.
   */
  function buildDiceSummary(game, opts) {
    const dist = getDistribution(game, opts);
    if (!dist.totalRolls) return null;
    const summary = {
      config: {
        count: dist.config.count,
        sides: dist.config.sides,
        robberSum: dist.config.robberSum,
        label: dist.config.label
      },
      totalRolls: dist.totalRolls,
      digitalCount: dist.digitalCount,
      manualCount: dist.manualCount,
      counts: dist.counts
    };
    if (dist.eventDie && dist.eventDie.total > 0) summary.eventDie = dist.eventDie;
    if (dist.faceTotal > 0) {
      summary.faceCounts = dist.faceCounts;
      summary.faceTotal = dist.faceTotal;
    }
    return summary;
  }

  const api = {
    DEFAULT_DICE_CONFIG,
    DICE_GAME_IDS,
    EVENT_DIE_FACES,
    EVENT_DIE_IDS,
    EVENT_DIE_LABELS,
    isDiceGame,
    customDiceConfig,
    liarsDiceCount,
    getDiceConfig,
    registerDiceConfig,
    listPreviousRolls,
    isDoubles,
    ensureDiceRolls,
    rollDie,
    rollDice,
    logManualRoll,
    undoLastRoll,
    clearRolls,
    computeExactWays,
    getDistribution,
    buildDiceSummary,
    isCitiesKnightsGame,
    defaultEventDieEnabled,
    isEventDieEnabled,
    setEventDieEnabled,
    eventDieFromFace,
    normalizeEventDie
  };

  global.DiceLogic = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);

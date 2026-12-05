/* ==========================================================================
   TallyIt — Aeon's End scoring (window.AeonsEndLogic + module.exports)
   Fully cooperative, 1–4 mages. Pure logic, no DOM.
   Turn order is the turn order deck (not a manual whose-turn mode).
   Undo snapshots the last action. correctTurnCard / setCurrentCard fixes a
   misdraw by swapping the revealed card; undo alone does not substitute one.
   ========================================================================== */
(function (global) {
  'use strict';

  const GAME_KEY = 'aeonsend';
  const UNDO_CAP = 60;
  const SLOTS = ['I', 'II', 'III', 'IV'];
  const CYCLE = ['R', 'D', 'L', 'U'];
  const REASONS = ['nemesis_hp_zero', 'nemesis_deck_cleared', 'nemesis_special_win', 'gravehold_zero', 'all_exhausted', 'nemesis_special_loss', 'abandoned'];
  const DIFFICULTIES = ['Normal', 'Beginner', 'Expert', 'Extinction'];

  const TURN_SETUPS = {
    solo3: ['P1', 'P1', 'P1', 'N1', 'N2'],
    solo4: ['P1', 'P1', 'P1', 'P1', 'N1', 'N2'],
    '2p': ['P1', 'P1', 'P2', 'P2', 'N1', 'N2'],
    '3p_wild': ['P1', 'P2', 'P3', 'W', 'N1', 'N2'],
    '3p_old': ['P1', 'P2', 'P3', 'W', 'N1', 'N2'],
    '4p_pairs': ['12a', '12b', '34a', '34b', 'N1', 'N2'],
    '4p_old': ['P1', 'P2', 'P3', 'P4', 'N1', 'N2']
  };

  // code: O open, R/D/L/U closed, - none, K Spirit (unverified), Y Incanted (quadrant unverified, stored as R)
  const MAGE_SRC = [
    ['Adelheim', 'Core', 'OLRD', 'Aethereal Ward', 5, '2C 2S +Amethyst Shard', '5C 0S'],
    ['Brama', 'Core', 'ODRL', 'Brink Siphon', 5, '4C 0S +Buried Light', '3C 2S'],
    ['Jian', 'Core', 'OORD', 'Black Mirror', 4, '2C 2S +Moonstone Shard', '3C 2S'],
    ['Kadir', 'Core', 'OLDL', 'Otherworldly Gate', 5, '3C 1S +Emerald Shard', '3C 2S'],
    ['Lash', 'Core', 'OLRL', 'Quicken Thought', 5, '3C 1S +Quartz Shard', '3C 2S'],
    ['Mist', 'Core', 'OLDD', 'Divine Augury', 5, '3C 1S +Garnet Shard', '3C 2S'],
    ['Phaedraxa', 'Core', '-ODL', 'Auspex Rune', 5, '3C 1S +Tourmaline Shard', '4C 1S'],
    ['Xaxos', 'Core', 'ORRD', 'Metaphysical Link', 5, '4C 0S +Flare', '4C 1S'],
    ['Reeve', 'Depths', 'OLDL', 'Quelling Blade', 4, '2C 2S +Obsidian Shard', '3C 2S'],
    ['Nym', 'Depths', 'ORDD', 'Terminus Barrier', 5, '4C 0S +Cinder', '3C 2S'],
    ["Z'hana", 'Depths', '-RDU', 'Sanctum Glyph', 5, '4C 0S +Eternal Ember', '4C 1S'],
    ['Dezmodia', 'War Eternal', 'ODRD', 'Tempest Sigil', 6, '2C 2S +Oblivion Shard', '4C 1S'],
    ['Garu', 'War Eternal', 'ORDD', 'Colossal Force', 5, '3C 1S +Torch', '3C 2S'],
    ['Gex', 'War Eternal', '-ODD', 'Vimcraft Oath', 5, '3C 1S +Shattered Geode', '4C 1S'],
    ['Mazahaedron', 'War Eternal', 'OLDD', 'Underearth Mantra', 4, '2C 2S +Worldheart Shard', '4C 1S'],
    ['Mist (War Eternal)', 'War Eternal', 'OLDD', 'Exalted Brand', 6, '3C 1S +Amethyst Paragon', '3C 2S'],
    ['Quilius', 'War Eternal', 'OORD', 'Quietus Vow', 5, '3C 1S +Extinguish', '3C 1S +Extinguish'],
    ['Ulgimor', 'War Eternal', 'ODRD', 'Eidolon Shroud', 6, '2C 2S +Coal Shard', '3C 2S'],
    ['Yan Magda', 'War Eternal', 'ORRR', 'Imperium Ritual', 5, '4C 0S +Illuminate', '4C 1S'],
    ['Claudia', 'New Age', '-RDU', 'Aeplosion', 5, '4C 0S +Aetherscope', '4C 1S'],
    ['Gygar', 'New Age', 'OODD', 'High Tide', 5, '3C 1S +Tidal Surge', '3C 1S +Tidal Surge'],
    ['Lost', 'New Age', 'OLRR', "Meek's Might", 5, '2C 2S +Heart Forge', '3C 2S'],
    ['Rhia', 'New Age', '-LDD', 'Sublimate', 4, '3C 1S +Planar Pocket', '5C 0S'],
    ['Sahala', 'New Age', 'OLRR', 'Star Bind', 4, '3C 1S +Sparkling Meteorite', '3C 2S'],
    ['Soskel', 'New Age', 'ODRR', 'Energized Sigil', 4, '3C 1S +Lucky Coin', '4C 1S'],
    ['Talix', 'New Age', 'OLDD', 'Soaring Ash', 5, '0C 4S +Furnacium', '0C 4S +Furnacium'],
    ['Taqren', 'New Age', 'ODRD', 'Breach Siphon', 4, '4C 0S +Gift of Spirit', '4C 1S'],
    ['Arachnos (Outcasts)', 'Outcasts', 'OODD', 'Expunge', 6, '3C 1S +Convergence', '4C 1S'],
    ['Dezmodia (Outcasts)', 'Outcasts', '---D', 'Void Vortex', 4, '4C 0S +Swirling Darkness', '4C 1S'],
    ['Qu (Outcasts)', 'Outcasts', 'OORR', 'Combust Aether', 4, '4C 0S +Call of the Void', '4C 1S'],
    ['Taqren (Outcasts)', 'Outcasts', 'OLDD', 'Sustain', 5, '3C 1S +Esoteric Amplifier', '3C 2S'],
    ["Z'hana (Outcasts)", 'Outcasts', '-RDU', 'Inscribe', 5, '4C 0S +Glyph Carver', '3C 1S +Glyph Carver'],
    ['Arachnos (Legacy of Gravehold)', 'Legacy of Gravehold', 'OLDD', "Weaver's Web", 5, '3C 1S +Gossamer Web', '4C 1S'],
    ['Claudia (Legacy of Gravehold)', 'Legacy of Gravehold', 'OLDR', 'Aetherial Echo', 4, '3C 1S +Jubilant Halo', '2C 2S +Mirror Shard'],
    ['Dezmodia (Legacy of Gravehold)', 'Legacy of Gravehold', '-DR-', 'Void Tear', 5, '4C 0S +Devouring Voidspark', '4C 0S +Invigorating Voidspark'],
    ['Kadir (Legacy of Gravehold)', 'Legacy of Gravehold', 'ODDD', 'Refine Prototype', 5, '3C 1S +Ancient Emerald', '4C 1S'],
    ['Xaxos (Legacy of Gravehold)', 'Legacy of Gravehold', 'OLRR', 'Expand Potential', 6, '3C 1S +Essence Leech', '4C 1S'],
    ['Yan Magda (Legacy of Gravehold)', 'Legacy of Gravehold', 'OLYY', 'Devour Magic', 5, '3C 1S +Eldritch Eye', '4C 1S'],
    ['Cairna', 'Return to Gravehold', 'OULD', 'Energize', 6, '4C 0S +Invigorate', '3C 2S'],
    ['Kain', 'Tales of Old Gravehold', 'OOKD', 'Void Waltz', 4, '3C 1S +Spilt Light', '3C 1S +Spilt Light'],
    ['Malastar', 'The Nameless', '-RUD', 'Gift of Aether', 6, '4C 0S +Immolate', '5C 0S'],
    ['Sparrow', 'The Void', '-DDR', 'Eldritch Tether', 5, '4C 0S +Smolder', '5C 0S']
  ];

  const SPECIAL = {
    'New Age|Gygar|I': { special: 'Ancient' },
    'New Age|Sahala|IV': { special: 'Celestial' },
    'New Age|Taqren|IV': { special: 'Defender' },
    'Outcasts|Dezmodia (Outcasts)|IV': { special: 'Void' },
    'Legacy of Gravehold|Yan Magda (Legacy of Gravehold)|III': { special: 'Incanted', orientUnverified: true },
    'Legacy of Gravehold|Yan Magda (Legacy of Gravehold)|IV': { special: 'Incanted', orientUnverified: true },
    'Tales of Old Gravehold|Kain|III': { special: 'Spirit', orientUnverified: true, orient: null }
  };

  const NEMESIS_SRC = [
    ['Rageborne', 'Core', 70, 2],
    ['Carapace Queen', 'Core', 60, 3],
    ['Crooked Mask', 'Core', 70, 5],
    ['Prince of Gluttons', 'Core', 70, 5],
    ['Umbra Titan', 'War Eternal', 70, 3],
    ['Gate Witch', 'War Eternal', 70, 7],
    ['Magus of Cloaks', 'War Eternal', 35, 7],
    ['Hollow Crown', 'War Eternal', 1, 5],
    ['Ageless Walker', 'New Age', 80, 5],
    ['Maggoth', 'New Age', 45, 3],
    ['Fenrix', 'New Age', 60, 7],
    ['Knight of Shackles', 'The Void', 70, 4],
    ['Bladius', 'Legacy', 40, 1]
  ];

  const BASIC_BY_PLAYERS = { 1: [1, 3, 7], 2: [3, 5, 7], 3: [5, 6, 7], 4: [8, 7, 7] };

  function slug(v) {
    return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }
  function letters(v) {
    return String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function buildMages() {
    return MAGE_SRC.map((row) => {
      const [name, set, codes, ability, charges, startingHand, startingDeck] = row;
      const breaches = SLOTS.map((slot, i) => {
        const code = codes.charAt(i);
        const b = { slot: slot, status: 'none', orient: null, special: null, focusedThisTurn: false, orientUnverified: false };
        if (code === 'O') b.status = 'open';
        else if (code === 'K') { b.status = 'closed'; b.orient = null; b.special = 'Spirit'; b.orientUnverified = true; }
        else if (code === 'Y') { b.status = 'closed'; b.orient = 'R'; b.special = 'Incanted'; b.orientUnverified = true; }
        else if (code && code !== '-') { b.status = 'closed'; b.orient = code; }
        const extra = SPECIAL[set + '|' + name + '|' + slot];
        if (extra) {
          if (extra.special) b.special = extra.special;
          if (extra.orientUnverified) b.orientUnverified = true;
          if (Object.prototype.hasOwnProperty.call(extra, 'orient')) b.orient = extra.orient;
        }
        return b;
      });
      return { id: slug(set) + '-' + slug(name), set: set, name: name, ability: ability, charges: charges, startingHand: startingHand, startingDeck: startingDeck, breaches: breaches };
    });
  }

  const MAGES = buildMages();
  const NEMESES = NEMESIS_SRC.map((r) => ({ id: slug(r[0]), name: r[0], set: r[1], hp: r[2], dl: r[3] }));
  const NEMESIS_ALIASES = {
    carapace: 'Carapace Queen', mask: 'Crooked Mask', gluttons: 'Prince of Gluttons',
    umbra: 'Umbra Titan', maggoth: 'Maggoth', rageborne: 'Rageborne', fenrix: 'Fenrix',
    'gate-witch': 'Gate Witch', 'magus-of-cloaks': 'Magus of Cloaks', 'hollow-crown': 'Hollow Crown',
    'ageless-walker': 'Ageless Walker', 'knight-of-shackles': 'Knight of Shackles', bladius: 'Bladius',
    'prince-of-gluttons': 'Prince of Gluttons', 'crooked-mask': 'Crooked Mask', 'umbra-titan': 'Umbra Titan'
  };

  const listeners = new Set();
  const rngs = new Map();
  let rngSeq = 1;
  let attached = null;

  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function fail(state, error) { return { ok: false, state: state, error: error }; }
  function emit(state, type, detail) {
    const ev = { type: type, detail: detail || null };
    if (state && state.aeonsend && Array.isArray(state.aeonsend.log)) state.aeonsend.log.push(ev);
    listeners.forEach((fn) => { try { fn(ev, state); } catch (_) {} });
  }
  function on(fn) { if (typeof fn === 'function') listeners.add(fn); return fn; }
  function off(fn) { listeners.delete(fn); }

  function snapshot(state) {
    const stack = state.undoStack;
    state.undoStack = undefined;
    const copy = clone(state);
    state.undoStack = stack;
    delete copy.undoStack;
    return copy;
  }
  function cloneData(state) {
    const copy = snapshot(state);
    copy.undoStack = [];
    return copy;
  }
  function pushUndo(next, prev) {
    const stack = Array.isArray(prev.undoStack) ? prev.undoStack.slice() : [];
    stack.push(snapshot(prev));
    if (stack.length > UNDO_CAP) stack.shift();
    next.undoStack = stack;
  }
  function rngOf(state, opts) {
    if (opts && typeof opts.rng === 'function') return opts.rng;
    const id = state && state.aeonsend && state.aeonsend.rngId;
    return (id && rngs.get(id)) || Math.random;
  }
  function shuffle(list, rng) {
    const a = list.slice();
    const rand = typeof rng === 'function' ? rng : Math.random;
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function multiset(list) {
    const m = {};
    (list || []).forEach((c) => { m[c] = (m[c] || 0) + 1; });
    return m;
  }
  function sameMulti(a, b) {
    const A = multiset(a), B = multiset(b);
    const keys = new Set(Object.keys(A).concat(Object.keys(B)));
    let ok = true;
    keys.forEach((k) => { if (A[k] !== B[k]) ok = false; });
    return ok;
  }
  function mageCountFor(setup) {
    if (setup === 'solo3' || setup === 'solo4') return 1;
    if (setup === '2p') return 2;
    if (setup === '3p_wild' || setup === '3p_old') return 3;
    if (setup === '4p_pairs' || setup === '4p_old') return 4;
    return 0;
  }
  function defaultSetup(n) {
    if (n === 1) return 'solo4';
    if (n === 2) return '2p';
    if (n === 3) return '3p_wild';
    return '4p_pairs';
  }
  function turnOrderCards(playerCount, opts) {
    const options = opts || {};
    const n = Number(playerCount);
    const key = options.turnOrder || defaultSetup(n);
    const cards = TURN_SETUPS[key];
    if (!cards) return [];
    if (!options.turnOrder && mageCountFor(key) !== n) return [];
    return cards.slice();
  }
  function findMage(ref) {
    if (!ref) return null;
    if (typeof ref === 'string') {
      const key = ref.trim();
      const byId = MAGES.find((m) => m.id === key || m.id === slug(key));
      if (byId) return byId;
      const named = MAGES.filter((m) => m.name.toLowerCase() === key.toLowerCase());
      if (named.length === 1) return named[0];
      const art = letters(key);
      const byArt = MAGES.filter((m) => letters(m.name) === art || m.id.replace(/-/g, '') === art);
      return byArt.length === 1 ? byArt[0] : null;
    }
    if (ref.id) {
      const byId = MAGES.find((m) => m.id === ref.id);
      if (byId) return byId;
    }
    const set = ref.set ? String(ref.set) : '';
    const name = ref.name ? String(ref.name) : '';
    return MAGES.find((m) => m.name === name && (!set || m.set === set)) || null;
  }
  function findNemesis(ref) {
    if (!ref) return null;
    if (typeof ref === 'string') {
      const key = ref.trim();
      const alias = NEMESIS_ALIASES[slug(key)] || NEMESIS_ALIASES[key.toLowerCase()];
      if (alias) return NEMESES.find((n) => n.name === alias) || null;
      const byId = NEMESES.find((n) => n.id === slug(key) || n.name.toLowerCase() === key.toLowerCase());
      return byId || null;
    }
    if (ref.id) {
      const byId = findNemesis(ref.id);
      if (byId) return byId;
    }
    const name = ref.name ? String(ref.name) : '';
    const set = ref.set ? String(ref.set) : '';
    return NEMESES.find((n) => n.name === name && (!set || n.set === set)) || null;
  }
  function playerObj(input, i) {
    if (typeof input === 'string') {
      const name = input.trim();
      return name ? { name: name, score: 0, seat: i + 1 } : null;
    }
    if (input && typeof input === 'object') {
      const name = String(input.name || '').trim();
      if (!name) return null;
      const p = { name: name, score: 0, seat: i + 1 };
      if (input.userId || input.user_id) p.userId = input.userId || input.user_id;
      if (input.isSelf) p.isSelf = true;
      return p;
    }
    return null;
  }
  function difficultyProfile(version) {
    if (version === 'Beginner') return { mage: 12, gravehold: 35, hpDelta: -10, expert: false };
    if (version === 'Expert') return { mage: 10, gravehold: 30, hpDelta: 0, expert: true };
    if (version === 'Extinction') return { mage: 8, gravehold: 25, hpDelta: 10, expert: true };
    return { mage: 10, gravehold: 30, hpDelta: 0, expert: false };
  }
  function clampInt(v, min, max, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.trunc(n)));
  }
  function lifeTotals(version, houseRules) {
    const d = difficultyProfile(version);
    const hr = houseRules || {};
    let mage = d.mage;
    let gh = d.gravehold;
    if (hr.forceLife) {
      if (hr.startMageLife != null) mage = clampInt(hr.startMageLife, 1, 99, mage);
      if (hr.startGravehold != null) gh = clampInt(hr.startGravehold, 1, 99, gh);
    } else {
      if (hr.startMageLife != null && Number(hr.startMageLife) !== 10) mage = clampInt(hr.startMageLife, 1, 99, mage);
      if (hr.startGravehold != null && Number(hr.startGravehold) !== 30) gh = clampInt(hr.startGravehold, 1, 99, gh);
    }
    return { mage: mage, gravehold: gh, hpDelta: d.hpDelta, expert: d.expert };
  }
  function nemesisHp(base, version, name) {
    if (name === 'Hollow Crown') return 1;
    let hp = base;
    if ((version === 'Expert' || version === 'Extinction') && name === 'Bladius') hp = 90;
    const d = difficultyProfile(version);
    hp += d.hpDelta;
    return Math.max(1, hp);
  }
  function deckSize(playerCount) {
    const basic = BASIC_BY_PLAYERS[playerCount] || BASIC_BY_PLAYERS[1];
    return 9 + basic[0] + basic[1] + basic[2];
  }
  function freshBreach(b) {
    return {
      slot: b.slot, status: b.status, orient: b.orient, special: b.special || null,
      focusedThisTurn: false, orientUnverified: !!b.orientUnverified
    };
  }
  function makeMage(seat, playerName, src, life) {
    return {
      seat: seat, player: playerName, id: src.id, set: src.set, name: src.name, ability: src.ability,
      charges: 0, chargesMax: src.charges, abilityUses: 0,
      life: life, lifeStart: life, lifeMax: life, exhausted: false,
      startingHand: src.startingHand, startingDeck: src.startingDeck,
      breaches: src.breaches.map(freshBreach)
    };
  }
  function initialCounters(name, playerCount, expert) {
    const c = {};
    if (name === 'Rageborne') c.fury = 1;
    if (name === 'Carapace Queen') c.husks = 2;
    if (name === 'Crooked Mask') { c.corruptionDeck = 11; c.corruptionsOut = 0; }
    if (name === 'Prince of Gluttons') { c.devoured = 3 + (expert ? 9 : 0); c.supplyPiles = 9; }
    if (name === 'Umbra Titan') c.tokens = expert ? 5 : 8;
    if (name === 'Gate Witch') c.tokens = 1;
    if (name === 'Magus of Cloaks') { c.tokens = 4; c.tokenMin = expert ? 3 : 2; c.tokenMax = expert ? 9 : 8; }
    if (name === 'Hollow Crown') c.acolytes = 1;
    if (name === 'Ageless Walker') c.exiled = 0;
    if (name === 'Fenrix') {
      c.tokens = playerCount >= 4 ? 0 : playerCount === 3 ? 1 : 2;
      c.clawsInPlay = expert ? 1 : 0;
      c.clawDeck = null;
    }
    return c;
  }
  function initialNest() {
    return [
      { row: 1, spaces: 5, flies: 1, gh: 2, minions: [{ type: 'maggot', life: 1 }, { type: 'maggot', life: 1 }] },
      { row: 2, spaces: 4, flies: 2, gh: 2, minions: [] },
      { row: 3, spaces: 4, flies: 3, gh: 2, minions: [] },
      { row: 4, spaces: 4, flies: 0, gh: 5, minions: [] },
      { row: 5, spaces: 2, flies: 0, gh: 0, minions: [] }
    ];
  }
  function initialNemesisBreaches(expert) {
    return SLOTS.map((slot, i) => ({
      slot: slot, status: 'closed', orient: 'R', focusCost: (i + 3) + (expert ? 1 : 0)
    }));
  }
  function bindRng(state, rng) {
    const id = rngSeq++;
    state.aeonsend.rngId = id;
    if (typeof rng === 'function') rngs.set(id, rng);
  }

  function isSetupCall(arg) {
    if (!arg || typeof arg !== 'object' || Array.isArray(arg)) return false;
    if (Array.isArray(arg.players) && arg.playerCount == null && !Array.isArray(arg.mages)) return false;
    return arg.playerCount != null || (Array.isArray(arg.mages) && (arg.nemesis != null || arg.difficulty != null));
  }
  function setupError(message) {
    const err = new Error(message);
    err.code = 'aeonsend';
    throw err;
  }
  function createFromPicks(opts) {
    const n = opts.playerCount != null ? Number(opts.playerCount) : (Array.isArray(opts.mages) ? opts.mages.length : NaN);
    if (!Number.isInteger(n) || n < 1 || n > 4) setupError('playerCount must be 1, 2, 3, or 4');
    if (!Array.isArray(opts.mages) || opts.mages.length !== n) {
      setupError('Aeon\'s End needs ' + n + ' mage' + (n === 1 ? '' : 's') + ' for ' + n + ' player' + (n === 1 ? '' : 's') + ', got ' + (Array.isArray(opts.mages) ? opts.mages.length : 0));
    }
    const srcs = opts.mages.map((id) => {
      const mage = findMage(id);
      if (!mage) setupError('Unknown mage: ' + id);
      return mage;
    });
    if (opts.nemesis == null || opts.nemesis === '') setupError('Pick a nemesis');
    const nem = findNemesis(opts.nemesis);
    if (!nem) setupError('Unknown nemesis: ' + opts.nemesis);
    const difficulty = opts.difficulty != null ? opts.difficulty : (opts.version || 'Normal');
    if (DIFFICULTIES.indexOf(difficulty) < 0) setupError('Unknown difficulty: ' + difficulty);
    const names = Array.isArray(opts.names) ? opts.names : (Array.isArray(opts.players) ? opts.players : []);
    const players = srcs.map((src, i) => {
      const raw = names[i];
      if (raw && typeof raw === 'object') return Object.assign({}, raw, { mage: { set: src.set, name: src.name } });
      return { name: raw ? String(raw) : ('Player ' + (i + 1)), mage: { set: src.set, name: src.name } };
    });
    const made = createGamePlayers(players, {
      version: difficulty,
      difficulty: difficulty,
      nemesis: { set: nem.set, name: nem.name },
      mages: srcs.map((src) => ({ set: src.set, name: src.name })),
      turnOrder: opts.turnOrder,
      houseRules: opts.houseRules,
      supplyLabel: opts.supplyLabel,
      order: opts.order,
      rng: opts.rng,
      id: opts.id,
      startTime: opts.startTime
    });
    if (!made.ok) setupError(made.error || 'Could not start Aeon\'s End');
    return made.state;
  }
  function createGame(players, opts) {
    if (isSetupCall(players)) return createFromPicks(players);
    return createGamePlayers(players, opts);
  }
  function createGamePlayers(players, opts) {
    const options = opts || {};
    const list = Array.isArray(players) ? players : [];
    if (list.length < 1 || list.length > 4) return fail(null, 'Aeon\'s End needs 1 to 4 mages');
    const seats = [];
    for (let i = 0; i < list.length; i++) {
      const p = playerObj(list[i], i);
      if (!p) return fail(null, 'Every mage needs a name');
      if (seats.some((s) => s.name.toLowerCase() === p.name.toLowerCase())) return fail(null, 'Duplicate player name');
      seats.push(p);
    }
    const version = DIFFICULTIES.indexOf(options.version) >= 0 ? options.version : (DIFFICULTIES.indexOf(options.difficulty) >= 0 ? options.difficulty : 'Normal');
    const hr = Object.assign({ startMageLife: 10, startGravehold: 30, trackNemesisCounters: true, soloMages: 1 }, options.houseRules || {});
    hr.trackNemesisCounters = hr.trackNemesisCounters !== false;
    hr.soloMages = hr.soloMages === 2 ? 2 : 1;
    if (hr.soloMages === 2 && seats.length === 1) return fail(null, 'soloMages 2 needs two mage seats');
    const totals = lifeTotals(version, options.houseRules || {});
    const setup = options.turnOrder || defaultSetup(seats.length);
    if (!TURN_SETUPS[setup]) return fail(null, 'Unknown turn order');
    if (mageCountFor(setup) !== seats.length) return fail(null, 'Turn order ' + setup + ' does not match ' + seats.length + ' mages');
    const nem = findNemesis(options.nemesis || 'Rageborne');
    if (!nem) return fail(null, 'Unknown nemesis');
    const mageRefs = options.mages || seats.map((s, i) => (list[i] && list[i].mage) || null);
    const mages = [];
    for (let i = 0; i < seats.length; i++) {
      const ref = mageRefs[i];
      if (!ref) return fail(null, 'Pick a mage for seat ' + (i + 1));
      const src = findMage(ref);
      if (!src) return fail(null, 'Unknown mage for seat ' + (i + 1));
      mages.push(makeMage(i + 1, seats[i].name, src, totals.mage));
      seats[i].score = totals.mage;
    }
    const hp = nemesisHp(nem.hp, version, nem.name);
    const expert = totals.expert;
    const composition = TURN_SETUPS[setup].slice();
    let deck;
    if (Array.isArray(options.order)) {
      if (!sameMulti(options.order, composition)) return fail(null, 'Deck order does not match the turn order composition');
      deck = options.order.slice();
    } else deck = shuffle(composition, options.rng);
    const ae = {
      v: 1, over: false, result: null, reason: null, detail: null,
      difficulty: version, supplyLabel: options.supplyLabel ? String(options.supplyLabel) : '',
      trueSolo: seats.length === 1 && hr.soloMages !== 2,
      turnMode: 'deck', turnOrder: setup, turnRound: 1,
      deck: deck, discard: [], current: null, pending: null, lastDraw: null,
      wildHolder: setup === '3p_wild' ? 1 : null,
      pairs: { '12': { firstWent: null }, '34': { firstWent: null } },
      turns: { total: 0, nemesis: 0, perSeat: seats.map(() => 0) },
      gravehold: { life: totals.gravehold, start: totals.gravehold, max: totals.gravehold },
      nemesis: { set: nem.set, name: nem.name, hp: hp, hpStart: hp, hpMax: hp, dl: nem.dl },
      counters: initialCounters(nem.name, seats.length, expert),
      inPlay: { minions: 0, powers: 0 },
      nemesisDeck: { remaining: deckSize(seats.length), start: deckSize(seats.length) },
      nemesisBreaches: nem.name === 'Knight of Shackles' ? initialNemesisBreaches(expert) : [],
      nest: nem.name === 'Maggoth' ? initialNest() : [],
      trackCounters: hr.trackNemesisCounters,
      expert: expert,
      houseRules: {
        startMageLife: totals.mage, startGravehold: totals.gravehold,
        trackNemesisCounters: hr.trackNemesisCounters, soloMages: hr.soloMages
      },
      expedition: null,
      mages: mages,
      log: []
    };
    const state = {
      id: options.id || ('aeonsend_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6)),
      type: GAME_KEY, gameName: "Aeon's End", version: version, target: null, low: false, phase: 'turn',
      startTime: options.startTime || new Date().toISOString(), endTime: null, winner: null,
      players: seats, rounds: [], undoStack: [], aeonsend: ae, meta: { mode: 'coop' }
    };
    bindRng(state, options.rng);
    syncPublic(state);
    emit(state, 'start', { turnOrder: setup, nemesis: nem.name });
    return { ok: true, state: state };
  }

  function mageBySeat(state, seat) {
    const n = Number(seat);
    return state.aeonsend.mages.find((m) => m.seat === n) || null;
  }
  function syncScores(state) {
    state.players.forEach((p, i) => {
      const m = state.aeonsend.mages[i];
      if (m) { p.score = m.life; p.seat = m.seat; }
    });
  }
  function publicBreaches(list) {
    return (list || []).map((b) => {
      const o = { slot: b.slot, status: b.status };
      if (b.status === 'closed') o.orient = b.orient || null;
      if (b.special) o.special = b.special;
      o.focused = !!b.focusedThisTurn;
      return o;
    });
  }
  function publicCounters(ae) {
    const out = {};
    Object.keys(ae.counters || {}).forEach((k) => {
      const v = ae.counters[k];
      if (v == null) return;
      if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') out[k] = v;
    });
    if (ae.nemesis.name === 'Maggoth' && ae.nest) {
      out.nest = ae.nest.map((r) => ({ row: r.row, spaces: r.spaces, filled: r.minions.length >= r.spaces, minions: r.minions.length }));
    }
    if (ae.nemesis.name === 'Knight of Shackles') {
      out.nemesisBreaches = ae.nemesisBreaches.map((b) => ({ slot: b.slot, status: b.status, orient: b.status === 'closed' ? b.orient : null }));
    }
    return out;
  }
  function publicAe(state) {
    const ae = state.aeonsend;
    return {
      v: 1,
      nemesis: { set: ae.nemesis.set, name: ae.nemesis.name, hpStart: ae.nemesis.hpStart, hpEnd: ae.nemesis.hp },
      gravehold: { start: ae.gravehold.start, end: ae.gravehold.life },
      counters: publicCounters(ae),
      turnMode: 'deck',
      turnOrder: ae.turnOrder,
      turns: { total: ae.turns.total, nemesis: ae.turns.nemesis, perSeat: ae.turns.perSeat.slice() },
      houseRules: clone(ae.houseRules),
      expedition: ae.expedition,
      outcomeReason: ae.outcomeReason || ae.reason || null,
      mages: ae.mages.map((m) => ({
        seat: m.seat, player: m.player, set: m.set, name: m.name,
        lifeStart: m.lifeStart, lifeEnd: m.life, exhausted: !!m.exhausted,
        charges: m.charges, chargesMax: m.chargesMax, abilityUses: m.abilityUses,
        breaches: publicBreaches(m.breaches).map((b) => {
          const o = { slot: b.slot, status: b.status };
          if (b.status === 'closed') o.orient = b.orient;
          if (b.special) o.special = b.special;
          o.focused = !!b.focused;
          return o;
        })
      }))
    };
  }
  function syncPublic(state) {
    const ae = state.aeonsend;
    syncScores(state);
    state.meta = state.meta || {};
    state.meta.mode = 'coop';
    if (ae.result) state.meta.result = ae.result;
    else delete state.meta.result;
    if (ae.reason) state.meta.reason = ae.reason;
    state.meta.aeonsend = publicAe(state);
    const win = ae.result === 'players';
    state.players.forEach((p) => { p.isWinner = win; });
    if (ae.result === 'players') state.winner = state.players.map((p) => p.name).join(', ');
    else if (ae.result === 'nemesis') state.winner = '';
    else state.winner = null;
  }
  function endGame(state, result, reason, detail) {
    const ae = state.aeonsend;
    if (ae.over) return;
    ae.over = true;
    ae.result = result;
    ae.reason = reason;
    ae.detail = detail || null;
    ae.outcomeReason = detail || reason;
    state.endTime = state.endTime || new Date().toISOString();
    syncPublic(state);
    emit(state, 'game-over', { result: result, reason: reason, detail: detail || null });
  }
  function checkEnd(state) {
    const ae = state.aeonsend;
    if (ae.over) return;
    if (ae.gravehold.life <= 0) return endGame(state, 'nemesis', 'gravehold_zero');
    if (!ae.trueSolo && ae.mages.length && ae.mages.every((m) => m.exhausted)) return endGame(state, 'nemesis', 'all_exhausted');
    if (ae.nemesis.name !== 'Hollow Crown' && ae.nemesis.hp <= 0) return endGame(state, 'players', 'nemesis_hp_zero');
    if (ae.trackCounters && ae.nemesis.name === 'Umbra Titan' && ae.counters.tokens <= 0) return endGame(state, 'nemesis', 'nemesis_special_loss', 'umbra_tokens');
    if (ae.nemesis.name === 'Fenrix' && ae.counters.clawDeck === 0) return endGame(state, 'nemesis', 'fenrix_claw_deck', 'fenrix_claw_deck');
    if (ae.nemesis.name === 'Prince of Gluttons' && ae.counters.supplyPiles === 0) return endGame(state, 'nemesis', 'nemesis_special_loss', 'prince_supply');
    const iv = (ae.nemesisBreaches || []).find((b) => b.slot === 'IV');
    if (iv && iv.status === 'open') return endGame(state, 'nemesis', 'nemesis_special_loss', 'knight_breach_iv');
    const top = ae.nest && ae.nest[4];
    if (top && top.minions.length >= top.spaces) return endGame(state, 'nemesis', 'nemesis_special_loss', 'maggoth_top_row');
    if (ae.nemesis.name === 'Hollow Crown' && ae.counters.acolytes === 0 && ae._endCheck) return endGame(state, 'players', 'nemesis_special_win', 'hollow_crown');
    if (ae._deckCleared) return endGame(state, 'players', 'nemesis_deck_cleared');
  }
  function act(state, fn) {
    if (!state || !state.aeonsend || state.type !== GAME_KEY) return fail(state, 'Not an Aeon\'s End game');
    if (state.aeonsend.over) return fail(state, 'Game is over');
    const next = cloneData(state);
    pushUndo(next, state);
    next.phase = 'turn';
    const extra = {};
    const error = fn(next, extra);
    if (error) return fail(state, error);
    checkEnd(next);
    syncPublic(next);
    return Object.assign({ ok: true, state: next }, extra);
  }
  function hurtGravehold(state, amount) {
    const n = Math.max(0, Math.trunc(Number(amount) || 0));
    if (!n || state.aeonsend.over) return;
    state.aeonsend.gravehold.life = Math.max(0, state.aeonsend.gravehold.life - n);
    emit(state, 'gravehold-damage', { amount: n, life: state.aeonsend.gravehold.life });
  }
  function lowestSeat(state) {
    let best = state.aeonsend.mages[0];
    state.aeonsend.mages.forEach((m) => { if (m.life < best.life) best = m; });
    return best.seat;
  }
  function destroyOne(state, mage, slot) {
    const live = mage.breaches.filter((b) => b.status === 'closed' || b.status === 'open');
    if (!live.length) return;
    let target = slot ? mage.breaches.find((b) => b.slot === slot && (b.status === 'closed' || b.status === 'open')) : null;
    if (!target) target = live[live.length - 1];
    target.status = 'destroyed';
    target.orient = null;
    target.focusedThisTurn = false;
    emit(state, 'breach-destroy', { seat: mage.seat, slot: target.slot });
  }
  function doUnleash(state, opts) {
    const ae = state.aeonsend;
    if (ae.over || !ae.trackCounters) return;
    const name = ae.nemesis.name;
    const expert = ae.expert;
    const choice = opts && opts.choice;
    if (name === 'Rageborne') ae.counters.fury += 1;
    else if (name === 'Carapace Queen') addHusks(state, expert ? 3 : 2);
    else if (name === 'Crooked Mask') {
      if (ae.counters.corruptionDeck <= 0) hurtGravehold(state, 2);
      else { ae.counters.corruptionDeck -= 1; ae.counters.corruptionsOut += 1; }
    } else if (name === 'Prince of Gluttons') {
      ae.counters.devoured += ae.mages.length <= 2 ? 3 : 2;
    } else if (name === 'Umbra Titan') {
      const nem = nemesisInDiscard(ae);
      if (choice === 'token') ae.counters.tokens -= 1;
      else if (choice === 'player') hurtMage(state, (opts && opts.seat) || lowestSeat(state), 2, {}, true);
      else if (choice === 'gravehold') hurtGravehold(state, 2);
      else if (nem >= 2) hurtGravehold(state, 2);
      else if (nem === 1) hurtMage(state, (opts && opts.seat) || lowestSeat(state), 2, {}, true);
      else ae.counters.tokens -= 1;
    } else if (name === 'Gate Witch') ae.counters.tokens += 1;
    else if (name === 'Magus of Cloaks') {
      if (choice === 'gravehold') hurtGravehold(state, 2);
      else ae.counters.tokens = Math.min(ae.counters.tokenMax, ae.counters.tokens + 2);
    } else if (name === 'Maggoth') {
      if (expert) { placeOne(state, 'fly'); placeOne(state, 'maggot'); }
      else { placeOne(state, 'maggot'); placeOne(state, 'maggot'); }
    } else if (name === 'Knight of Shackles') focusCheapestNemesisBreach(state);
    else if (name === 'Bladius') {
      let fewest = null, nOpen = Infinity;
      ae.mages.forEach((m) => {
        const open = m.breaches.filter((b) => b.status === 'open').length;
        if (open < nOpen) { nOpen = open; fewest = m; }
      });
      if (fewest) hurtMage(state, fewest.seat, 2, {}, true);
    }
    emit(state, 'unleash', { nemesis: name });
  }
  function hurtMage(state, seat, amount, opts, fromUnleash) {
    if (state.aeonsend.over) return null;
    const m = mageBySeat(state, seat);
    if (!m) return 'Unknown mage';
    const n = Math.max(0, Math.trunc(Number(amount) || 0));
    if (m.exhausted) {
      hurtGravehold(state, n * 2);
      emit(state, 'mage-damage', { seat: m.seat, amount: n, exhausted: true, gravehold: n * 2 });
      return null;
    }
    m.life = Math.max(0, m.life - n);
    emit(state, 'mage-damage', { seat: m.seat, amount: n, life: m.life });
    if (m.life === 0) exhaustMage(state, m, opts || {}, fromUnleash);
    return null;
  }
  function exhaustMage(state, mage, opts, fromUnleash) {
    const ae = state.aeonsend;
    mage.exhausted = true;
    mage.life = 0;
    mage.charges = 0;
    emit(state, 'exhaust', { seat: mage.seat });
    if (!ae.trueSolo && ae.mages.every((m) => m.exhausted)) {
      endGame(state, 'nemesis', 'all_exhausted');
      return;
    }
    if (fromUnleash) {
      destroyOne(state, mage, opts.destroySlot);
      return;
    }
    if (ae.nemesis.name === 'Hollow Crown') hurtGravehold(state, 4);
    else {
      ae._depth = (ae._depth || 0) + 1;
      if (ae._depth <= 6) { doUnleash(state, opts); if (!ae.over) doUnleash(state, opts); }
      ae._depth -= 1;
    }
    if (!ae.over) destroyOne(state, mage, opts.destroySlot);
  }
  function addHusks(state, n) {
    const c = state.aeonsend.counters;
    for (let i = 0; i < n; i++) {
      if (state.aeonsend.over) return;
      if (c.husks >= 15) hurtGravehold(state, 1);
      c.husks += 1;
    }
  }
  function placeOne(state, kind) {
    const ae = state.aeonsend;
    if (ae.over || !ae.nest) return;
    const row = ae.nest.find((r) => r.minions.length < r.spaces);
    if (!row) { endGame(state, 'nemesis', 'nemesis_special_loss', 'maggoth_top_row'); return; }
    row.minions.push({ type: kind, life: kind === 'fly' ? 2 : 1 });
    emit(state, 'nest', { row: row.row, kind: kind });
    if (row.minions.length >= row.spaces) {
      if (row.row === 5) { endGame(state, 'nemesis', 'nemesis_special_loss', 'maggoth_top_row'); return; }
      if (row.gh) hurtGravehold(state, row.gh);
      for (let i = 0; i < row.flies; i++) { if (!ae.over) placeOne(state, 'fly'); }
    }
  }
  function focusCheapestNemesisBreach(state) {
    const list = state.aeonsend.nemesisBreaches.filter((b) => b.status === 'closed');
    if (!list.length) return;
    list.sort((a, b) => a.focusCost - b.focusCost || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
    rotateNemesisBreach(state, list[0], true);
  }
  function rotateNemesisBreach(state, breach, openPastU) {
    if (breach.status !== 'closed') return;
    const i = CYCLE.indexOf(breach.orient);
    if (i < 0 || i === CYCLE.length - 1) {
      if (openPastU) openNemesisBreachInner(state, breach);
      return;
    }
    breach.orient = CYCLE[i + 1];
  }
  function openNemesisBreachInner(state, breach) {
    breach.status = 'open';
    breach.orient = null;
    const ae = state.aeonsend;
    if (breach.slot === 'IV') { endGame(state, 'nemesis', 'nemesis_special_loss', 'knight_breach_iv'); return; }
    if (breach.slot === 'I') {
      const seats = ae.mages.slice(0, 2);
      if (seats.length === 1) hurtMage(state, seats[0].seat, 2, {}, true);
      else seats.forEach((m) => hurtMage(state, m.seat, 2, {}, true));
    } else if (breach.slot === 'III') hurtGravehold(state, 7);
  }
  function nemesisInDiscard(ae) {
    return ae.discard.filter((c) => c === 'N1' || c === 'N2' || (typeof c === 'string' && c.charAt(0) === 'N')).length;
  }
  function clearFocus(ae) {
    ae.mages.forEach((m) => m.breaches.forEach((b) => { b.focusedThisTurn = false; }));
  }
  function nextSeat(seat, n) { return seat >= n ? 1 : seat + 1; }

  function applyDrawnCard(state, card, opts) {
    const ae = state.aeonsend;
    const before = {
      card: card,
      turnsBefore: clone(ae.turns),
      wildHolderBefore: ae.wildHolder,
      pairsBefore: clone(ae.pairs),
      currentBefore: ae.current ? clone(ae.current) : null
    };
    clearFocus(ae);
    ae.turns.total += 1;
    ae.pending = null;
    const extra = { card: card, needsChoice: false, options: null };
    if (card === 'N1' || card === 'N2') {
      ae.turns.nemesis += 1;
      ae.current = { kind: 'nemesis', card: card };
    } else if (card === 'W') {
      if (ae.turnOrder === '3p_old') {
        const options = ae.mages.map((m) => m.seat);
        ae.pending = { type: 'wild', card: card, options: options };
        ae.current = { kind: 'pending', card: card, options: options };
        extra.needsChoice = true;
        extra.options = options;
      } else {
        const seat = ae.wildHolder || 1;
        ae.turns.perSeat[seat - 1] += 1;
        ae.current = { kind: 'mage', seat: seat, card: card };
        ae.wildHolder = nextSeat(seat, ae.mages.length);
      }
    } else if (card === '12a' || card === '12b' || card === '34a' || card === '34b') {
      const pair = card.indexOf('12') === 0 ? '12' : '34';
      const a = pair === '12' ? 1 : 3;
      const b = a + 1;
      const slot = ae.pairs[pair];
      if (slot.firstWent == null) {
        const chosen = Number(opts && opts.seat);
        if (chosen === a || chosen === b) commitPair(ae, card, pair, chosen);
        else {
          ae.pending = { type: 'pair', pair: pair, card: card, options: [a, b] };
          ae.current = { kind: 'pending', card: card, options: [a, b] };
          extra.needsChoice = true;
          extra.options = [a, b];
        }
      } else {
        const seat = slot.firstWent === a ? b : a;
        slot.firstWent = null;
        ae.turns.perSeat[seat - 1] += 1;
        ae.current = { kind: 'mage', seat: seat, card: card };
      }
    } else if (/^P[1-4]$/.test(card)) {
      const seat = Number(card.slice(1));
      ae.turns.perSeat[seat - 1] += 1;
      ae.current = { kind: 'mage', seat: seat, card: card };
    } else return 'Unknown turn card ' + card;
    ae.lastDraw = before;
    extra.current = ae.current;
    if (ae.mages.some((m) => m.name === 'Phaedraxa')) extra.reminder = 'Phaedraxa: Auspex Rune';
    return extra;
  }
  function commitPair(ae, card, pair, seat) {
    ae.pairs[pair].firstWent = seat;
    ae.pending = null;
    ae.turns.perSeat[seat - 1] += 1;
    ae.current = { kind: 'mage', seat: seat, card: card };
  }

  function drawTurnCard(state, opts) {
    const options = opts || {};
    return act(state, (s, extra) => {
      const ae = s.aeonsend;
      if (ae.pending) return 'Resolve the current turn card first';
      let reshuffled = false;
      if (!ae.deck.length) {
        if (!ae.discard.length) return 'Turn order deck is empty';
        ae.deck = shuffle(ae.discard, rngOf(s, options));
        ae.discard = [];
        ae.turnRound += 1;
        reshuffled = true;
        emit(s, 'reshuffle', { round: ae.turnRound });
      }
      const card = ae.deck.shift();
      ae.discard.push(card);
      const applied = applyDrawnCard(s, card, options);
      if (typeof applied === 'string') return applied;
      emit(s, 'draw', { card: card, reshuffled: reshuffled });
      extra.card = card;
      extra.current = applied.current;
      extra.reshuffled = reshuffled;
      extra.needsChoice = !!applied.needsChoice;
      extra.options = applied.options || null;
      if (applied.reminder) extra.reminder = applied.reminder;
      return null;
    });
  }
  function correctTurnCard(state, cardId, opts) {
    const options = opts || {};
    const id = String(cardId || '');
    return act(state, (s, extra) => {
      const ae = s.aeonsend;
      if (!ae.discard.length || !ae.lastDraw) return 'No turn card to correct';
      if (!TURN_SETUPS[ae.turnOrder] || TURN_SETUPS[ae.turnOrder].indexOf(id) < 0) return 'Card is not in this turn order deck';
      const top = ae.discard[ae.discard.length - 1];
      ae.turns = clone(ae.lastDraw.turnsBefore);
      ae.wildHolder = ae.lastDraw.wildHolderBefore;
      ae.pairs = clone(ae.lastDraw.pairsBefore);
      ae.current = ae.lastDraw.currentBefore ? clone(ae.lastDraw.currentBefore) : null;
      ae.pending = null;
      if (top !== id) {
        const di = ae.deck.indexOf(id);
        if (di >= 0) { ae.deck[di] = top; ae.discard[ae.discard.length - 1] = id; }
        else {
          let found = -1;
          for (let i = 0; i < ae.discard.length - 1; i++) if (ae.discard[i] === id) found = i;
          if (found < 0) return 'That card is not still in the deck or discard';
          ae.discard[found] = top;
          ae.discard[ae.discard.length - 1] = id;
        }
      }
      const card = ae.discard[ae.discard.length - 1];
      const applied = applyDrawnCard(s, card, options);
      if (typeof applied === 'string') return applied;
      emit(s, 'correct-turn', { from: top, card: card });
      extra.card = card;
      extra.current = applied.current;
      extra.needsChoice = !!applied.needsChoice;
      extra.options = applied.options || null;
      return null;
    });
  }
  function chooseTurnPlayer(state, seat) {
    const n = Number(seat);
    return act(state, (s, extra) => {
      const ae = s.aeonsend;
      if (!ae.pending) return 'No turn-card choice is waiting';
      if (ae.pending.options.indexOf(n) < 0) return 'That player cannot take this card';
      const card = ae.pending.card;
      if (ae.pending.type === 'pair') commitPair(ae, card, ae.pending.pair, n);
      else {
        ae.pending = null;
        ae.turns.perSeat[n - 1] += 1;
        ae.current = { kind: 'mage', seat: n, card: card };
      }
      emit(s, 'choose-turn', { seat: n, card: card });
      extra.current = ae.current;
      return null;
    });
  }

  function selectMage(state, seat, mage) {
    return act(state, (s) => {
      const m = mageBySeat(s, seat);
      if (!m) return 'Unknown mage';
      const src = findMage(mage);
      if (!src) return 'Unknown mage';
      const life = m.lifeMax;
      const next = makeMage(m.seat, m.player, src, life);
      next.life = Math.min(life, m.life);
      next.exhausted = m.exhausted;
      if (next.exhausted) next.life = 0;
      const i = s.aeonsend.mages.indexOf(m);
      s.aeonsend.mages[i] = next;
      return null;
    });
  }
  function selectNemesis(state, ref) {
    return act(state, (s) => {
      const nem = findNemesis(ref);
      if (!nem) return 'Unknown nemesis';
      const ae = s.aeonsend;
      const hp = nemesisHp(nem.hp, ae.difficulty, nem.name);
      ae.nemesis = { set: nem.set, name: nem.name, hp: hp, hpStart: hp, hpMax: hp, dl: nem.dl };
      ae.counters = initialCounters(nem.name, ae.mages.length, ae.expert);
      ae.nemesisBreaches = nem.name === 'Knight of Shackles' ? initialNemesisBreaches(ae.expert) : [];
      ae.nest = nem.name === 'Maggoth' ? initialNest() : [];
      ae.inPlay = { minions: 0, powers: 0 };
      return null;
    });
  }

  function damageMage(state, seat, amount, opts) {
    return act(state, (s) => hurtMage(s, seat, amount, opts || {}, false));
  }
  function healMage(state, seat, amount) {
    return act(state, (s) => {
      const m = mageBySeat(s, seat);
      if (!m) return 'Unknown mage';
      if (m.exhausted) return 'An exhausted mage cannot gain life';
      const n = Math.max(0, Math.trunc(Number(amount) || 0));
      m.life = Math.min(m.lifeMax, m.life + n);
      emit(s, 'mage-heal', { seat: m.seat, amount: n, life: m.life });
      return null;
    });
  }
  function damageGravehold(state, amount) {
    return act(state, (s) => { hurtGravehold(s, amount); return null; });
  }
  function healGravehold(state, amount) {
    return act(state, (s) => {
      const n = Math.max(0, Math.trunc(Number(amount) || 0));
      const g = s.aeonsend.gravehold;
      g.life = Math.min(g.max, g.life + n);
      emit(s, 'gravehold-heal', { amount: n, life: g.life });
      return null;
    });
  }
  function damageNemesis(state, amount, opts) {
    return act(state, (s) => {
      const ae = s.aeonsend;
      if (ae.nemesis.name === 'Hollow Crown') {
        emit(s, 'nemesis-damage', { amount: 0, ignored: true });
        return null;
      }
      let n = Math.max(0, Math.trunc(Number(amount) || 0));
      if (ae.nemesis.name === 'Magus of Cloaks' && ae.trackCounters) {
        const tokens = ae.counters.tokens;
        n = Math.max(0, n - tokens);
        ae.counters.tokens = Math.max(ae.counters.tokenMin, tokens - 1);
      }
      ae.nemesis.hp = Math.max(0, ae.nemesis.hp - n);
      emit(s, 'nemesis-damage', { amount: n, hp: ae.nemesis.hp });
      return null;
    });
  }
  function healNemesis(state, amount) {
    return act(state, (s) => {
      const n = Math.max(0, Math.trunc(Number(amount) || 0));
      const nem = s.aeonsend.nemesis;
      if (nem.name === 'Hollow Crown') return null;
      nem.hp = Math.min(nem.hpMax, nem.hp + n);
      emit(s, 'nemesis-heal', { amount: n, hp: nem.hp });
      return null;
    });
  }
  function gainCharge(state, seat, n) {
    return act(state, (s) => {
      const m = mageBySeat(s, seat);
      if (!m) return 'Unknown mage';
      if (m.exhausted) return 'An exhausted mage cannot gain a charge';
      const add = n == null ? 1 : Math.trunc(Number(n));
      if (!Number.isFinite(add) || add < 1) return 'Charge amount must be at least 1';
      m.charges = Math.min(m.chargesMax, m.charges + add);
      emit(s, 'charge', { seat: m.seat, charges: m.charges });
      return null;
    });
  }
  function activateAbility(state, seat) {
    return act(state, (s) => {
      const m = mageBySeat(s, seat);
      if (!m) return 'Unknown mage';
      if (m.exhausted) return 'An exhausted mage cannot use an ability';
      if (m.charges < m.chargesMax) return 'The ability needs every charge';
      m.charges = 0;
      m.abilityUses += 1;
      emit(s, 'ability', { seat: m.seat, ability: m.ability, uses: m.abilityUses });
      return null;
    });
  }
  function breachOf(mage, slot) { return mage.breaches.find((b) => b.slot === slot) || null; }
  function focusBreach(state, seat, slot) {
    return act(state, (s) => {
      const m = mageBySeat(s, seat);
      if (!m) return 'Unknown mage';
      const b = breachOf(m, slot);
      if (!b || b.status === 'none') return 'That breach is not on this mage';
      if (b.status === 'destroyed') return 'That breach is destroyed';
      if (b.status === 'open') return 'That breach is already open';
      const i = CYCLE.indexOf(b.orient);
      if (b.orient == null || i < 0) {
        b.orient = 'D';
        b.focusedThisTurn = true;
        emit(s, 'breach-focus', { seat: m.seat, slot: slot, orient: b.orient });
      } else if (i === CYCLE.length - 1) {
        b.status = 'open';
        b.orient = null;
        b.focusedThisTurn = false;
        emit(s, 'breach-open', { seat: m.seat, slot: slot });
      } else {
        b.orient = CYCLE[i + 1];
        b.focusedThisTurn = true;
        emit(s, 'breach-focus', { seat: m.seat, slot: slot, orient: b.orient });
      }
      return null;
    });
  }
  function openBreach(state, seat, slot) {
    return act(state, (s) => {
      const m = mageBySeat(s, seat);
      if (!m) return 'Unknown mage';
      const b = breachOf(m, slot);
      if (!b || b.status === 'none') return 'That breach is not on this mage';
      if (b.status === 'destroyed') return 'That breach is destroyed';
      b.status = 'open';
      b.orient = null;
      b.focusedThisTurn = false;
      emit(s, 'breach-open', { seat: m.seat, slot: slot });
      return null;
    });
  }
  function destroyBreach(state, seat, slot) {
    return act(state, (s) => {
      const m = mageBySeat(s, seat);
      if (!m) return 'Unknown mage';
      const b = breachOf(m, slot);
      if (!b || b.status === 'none') return 'That breach is not on this mage';
      if (b.status === 'destroyed') return 'That breach is already destroyed';
      b.status = 'destroyed';
      b.orient = null;
      b.focusedThisTurn = false;
      emit(s, 'breach-destroy', { seat: m.seat, slot: slot });
      return null;
    });
  }
  function unleash(state, times, opts) {
    const n = times == null ? 1 : Math.trunc(Number(times));
    return act(state, (s) => {
      if (!Number.isFinite(n) || n < 1) return 'Unleash needs a positive count';
      for (let i = 0; i < n && !s.aeonsend.over; i++) doUnleash(s, opts || {});
      return null;
    });
  }
  function endTurn(state) {
    return act(state, (s) => {
      const ae = s.aeonsend;
      ae._endCheck = true;
      const nemesisTurn = !!(ae.current && ae.current.kind === 'nemesis');
      if (nemesisTurn) {
        if (ae.nemesis.name === 'Rageborne' && ae.trackCounters && ae.counters.fury >= 4) {
          ae.counters.fury = Math.max(0, ae.counters.fury - (ae.expert ? 1 : 3));
        }
        if (ae.nemesis.name === 'Gate Witch' && ae.trackCounters && ae.counters.tokens >= 5 && nemesisInDiscard(ae) === 1) {
          ae.deck.push('N1');
          ae.deck = shuffle(ae.deck, rngOf(s, {}));
          ae.counters.tokens -= ae.expert ? 3 : 4;
        }
        if (ae.nemesis.name === 'Fenrix' && ae.trackCounters && ae.counters.tokens >= 4) {
          ae.counters.tokens -= 2;
          ae.counters.clawsInPlay += 1;
          if (typeof ae.counters.clawDeck === 'number') ae.counters.clawDeck -= 1;
        }
      }
      let reshuffled = false;
      if (!ae.deck.length && ae.discard.length) {
        ae.deck = shuffle(ae.discard, rngOf(s, {}));
        ae.discard = [];
        ae.turnRound += 1;
        reshuffled = true;
        emit(s, 'reshuffle', { round: ae.turnRound });
      }
      if (ae.nemesisDeck.remaining === 0 && ae.inPlay.minions === 0 && ae.inPlay.powers === 0 && ae.nemesis.name !== 'Hollow Crown') {
        ae._deckCleared = true;
      }
      s.phase = 'ended';
      emit(s, 'end-turn', { current: ae.current, reshuffled: reshuffled, round: ae.turnRound });
      return null;
    });
  }
  function declareOutcome(state, result, reason) {
    if (result !== 'players' && result !== 'nemesis') {
      throw new Error('declareOutcome result must be "players" or "nemesis"');
    }
    const why = reason == null || String(reason).trim() === '' ? 'manual' : String(reason);
    return act(state, (s) => {
      s.aeonsend.outcomeReason = why;
      endGame(s, result, why, null);
      s.aeonsend.outcomeReason = why;
      return null;
    });
  }
  function drawNemesisCard(state, opts) {
    const options = opts || {};
    return act(state, (s) => {
      const ae = s.aeonsend;
      if (ae.nemesisDeck.remaining <= 0) {
        if (ae.nemesis.name === 'Bladius') {
          endGame(s, 'nemesis', 'bladius_cannot_draw', 'bladius_cannot_draw');
          return null;
        }
        for (let i = 0; i < 3 && !ae.over; i++) doUnleash(s, options);
        if (!ae.over && ae.inPlay.minions === 0 && ae.inPlay.powers === 0 && ae.nemesis.name !== 'Hollow Crown') ae._deckCleared = true;
        emit(s, 'nemesis-draw', { empty: true });
        return null;
      }
      ae.nemesisDeck.remaining -= 1;
      const kind = options.kind || 'attack';
      if (kind === 'minion') ae.inPlay.minions += 1;
      else if (kind === 'power') ae.inPlay.powers += 1;
      if (ae.nemesisDeck.remaining === 0 && ae.inPlay.minions === 0 && ae.inPlay.powers === 0 && ae.nemesis.name !== 'Hollow Crown') {
        ae._deckCleared = true;
      }
      emit(s, 'nemesis-draw', { kind: kind, remaining: ae.nemesisDeck.remaining });
      return null;
    });
  }
  function setInPlay(state, counts) {
    return act(state, (s) => {
      const c = counts || {};
      if (c.minions != null) s.aeonsend.inPlay.minions = Math.max(0, Math.trunc(Number(c.minions) || 0));
      if (c.powers != null) s.aeonsend.inPlay.powers = Math.max(0, Math.trunc(Number(c.powers) || 0));
      const ae = s.aeonsend;
      if (ae.nemesisDeck.remaining === 0 && ae.inPlay.minions === 0 && ae.inPlay.powers === 0 && ae.nemesis.name !== 'Hollow Crown') {
        ae._deckCleared = true;
      }
      return null;
    });
  }
  function swarm(state) {
    return act(state, (s) => {
      if (s.aeonsend.nemesis.name !== 'Carapace Queen') return 'Swarm is the Carapace Queen\'s husk track';
      const h = s.aeonsend.counters.husks;
      if (h >= 13) { endGame(s, 'nemesis', 'nemesis_special_loss', 'carapace_swarm'); emit(s, 'swarm', { husks: h }); return null; }
      if (h <= 3) addHusks(s, 4);
      else if (h <= 6) addHusks(s, 2);
      else if (h <= 10) hurtGravehold(s, 5);
      else {
        hurtMage(s, lowestSeat(s), 3, {}, true);
        s.aeonsend.counters.husks = Math.max(0, s.aeonsend.counters.husks - 1);
      }
      emit(s, 'swarm', { husks: s.aeonsend.counters.husks });
      return null;
    });
  }
  function placeNest(state, kind) {
    const k = kind === 'fly' ? 'fly' : 'maggot';
    return act(state, (s) => {
      if (s.aeonsend.nemesis.name !== 'Maggoth') return 'The nest mat is Maggoth\'s';
      placeOne(s, k);
      return null;
    });
  }
  function damageNest(state, amount) {
    return act(state, (s) => {
      if (s.aeonsend.nemesis.name !== 'Maggoth') return 'The nest mat is Maggoth\'s';
      let left = Math.max(0, Math.trunc(Number(amount) || 0));
      while (left > 0 && !s.aeonsend.over) {
        let row = null;
        for (let i = s.aeonsend.nest.length - 1; i >= 0; i--) {
          if (s.aeonsend.nest[i].minions.length) { row = s.aeonsend.nest[i]; break; }
        }
        if (!row) return 'No minion on the nest';
        const minion = row.minions[row.minions.length - 1];
        const hit = Math.min(left, minion.life);
        minion.life -= hit;
        left -= hit;
        if (minion.life <= 0) row.minions.pop();
      }
      emit(s, 'nest', { damage: amount });
      return null;
    });
  }
  function focusNemesisBreach(state, slot) {
    return act(state, (s) => {
      const b = s.aeonsend.nemesisBreaches.find((x) => x.slot === slot);
      if (!b) return 'That nemesis breach is not in play';
      if (b.status !== 'closed') return 'That nemesis breach is not closed';
      rotateNemesisBreach(s, b, true);
      return null;
    });
  }
  function openNemesisBreach(state, slot) {
    return act(state, (s) => {
      const b = s.aeonsend.nemesisBreaches.find((x) => x.slot === slot);
      if (!b) return 'That nemesis breach is not in play';
      if (b.status === 'open') return 'That nemesis breach is already open';
      openNemesisBreachInner(s, b);
      return null;
    });
  }
  function rewindNemesisBreach(state, slot) {
    return act(state, (s) => {
      const b = s.aeonsend.nemesisBreaches.find((x) => x.slot === slot);
      if (!b) return 'That nemesis breach is not in play';
      if (b.status === 'open') { b.status = 'closed'; b.orient = 'U'; return null; }
      const i = CYCLE.indexOf(b.orient);
      if (i > 0) b.orient = CYCLE[i - 1];
      return null;
    });
  }
  function setCounter(state, key, value) {
    return act(state, (s) => {
      const k = String(key || '');
      if (!k) return 'Counter name required';
      if (k === 'clawDeck' && value == null) s.aeonsend.counters.clawDeck = null;
      else {
        const n = Math.trunc(Number(value));
        s.aeonsend.counters[k] = Number.isFinite(n) ? n : 0;
      }
      emit(s, 'counter', { key: k, value: s.aeonsend.counters[k] });
      return null;
    });
  }
  function setSupplyEmpty(state) {
    return act(state, (s) => {
      if (s.aeonsend.nemesis.name !== 'Prince of Gluttons') return 'Supply exhaustion is the Prince of Gluttons\' loss';
      s.aeonsend.counters.supplyPiles = 0;
      emit(s, 'counter', { key: 'supplyPiles', value: 0 });
      return null;
    });
  }
  function emptyClawDeck(state) {
    return act(state, (s) => {
      if (s.aeonsend.nemesis.name !== 'Fenrix') return 'The claw deck is Fenrix\'s';
      s.aeonsend.counters.clawDeck = 0;
      emit(s, 'counter', { key: 'clawDeck', value: 0 });
      return null;
    });
  }

  function canUndo(state) { return !!(state && Array.isArray(state.undoStack) && state.undoStack.length); }
  function undo(state) {
    if (!canUndo(state)) return fail(state, 'Nothing to undo');
    const stack = state.undoStack.slice(0, -1);
    const restored = clone(state.undoStack[state.undoStack.length - 1]);
    restored.undoStack = stack;
    emit(restored, 'undo', {});
    syncPublic(restored);
    return { ok: true, state: restored };
  }
  function outcome(state) {
    const ae = state && state.aeonsend;
    if (!ae) return { over: false, result: null, reason: null, detail: null };
    return { over: !!ae.over, result: ae.result || null, reason: ae.reason || null, detail: ae.detail || null };
  }
  function toRecord(state) {
    const ae = state.aeonsend;
    const rec = {
      id: state.id, type: GAME_KEY, gameName: "Aeon's End", version: state.version, target: null,
      startTime: state.startTime, endTime: state.endTime || new Date().toISOString(),
      winner: ae.result === 'players' ? state.players.map((p) => p.name).join(', ') : '',
      players: state.players.map((p) => {
        const o = { name: p.name, score: p.score, isWinner: ae.result === 'players' };
        if (p.userId) o.userId = p.userId;
        if (p.isSelf) o.isSelf = true;
        return o;
      }),
      rounds: [],
      meta: {
        mode: 'coop',
        aeonsend: publicAe(state)
      }
    };
    if (ae.result) rec.meta.result = ae.result;
    if (ae.reason) rec.meta.reason = ae.reason;
    ['groupId', 'groupName', 'v22VariationKey', 'v22VariationName', 'v22VariationSource'].forEach((k) => {
      if (state[k] != null) rec[k] = state[k];
    });
    return rec;
  }
  function finish(state, opts) {
    if (!state || !state.aeonsend) return { ok: false, record: null, error: 'Not an Aeon\'s End game' };
    const s = cloneData(state);
    if (!s.aeonsend.over) {
      s.aeonsend.over = true;
      s.aeonsend.result = null;
      s.aeonsend.reason = 'abandoned';
      s.endTime = new Date().toISOString();
      syncPublic(s);
      delete s.meta.result;
      s.meta.reason = 'abandoned';
      s.winner = '';
      s.players.forEach((p) => { p.isWinner = false; });
    }
    emit(s, 'finish', { result: s.aeonsend.result, reason: s.aeonsend.reason });
    return { ok: true, record: toRecord(s) };
  }
  function abandon(state) {
    if (!state || !state.aeonsend) return { ok: false, record: null, error: 'Not an Aeon\'s End game' };
    if (state.aeonsend.over && state.aeonsend.result) return finish(state);
    const s = cloneData(state);
    s.aeonsend.over = false;
    s.aeonsend.result = null;
    return finish(s);
  }
  function winnersFromRecord(record) {
    const result = record && record.meta && record.meta.result;
    const names = ((record && record.players) || []).map((p) => p && p.name).filter(Boolean);
    if (result === 'players') return { result: 'players', winner: names.join(', '), names: names };
    if (result === 'nemesis') return { result: 'nemesis', winner: '', names: [] };
    return { result: result || null, winner: '', names: [] };
  }
  function notifyDock() {
    const D = global.TallyDockUndo;
    if (D && typeof D.notify === 'function') D.notify(GAME_KEY);
  }
  function attach(state) { attached = state; notifyDock(); return state; }
  function installDockUndo() {
    const D = global.TallyDockUndo;
    if (!D || typeof D.register !== 'function') return false;
    return D.register(GAME_KEY, {
      canUndo: function () { return canUndo(attached) === true; },
      undo: function () {
        const r = undo(attached);
        if (!r.ok) return false;
        attached = r.state;
        return true;
      }
    }) === true;
  }
  if (global.TallyDockUndo) installDockUndo();

  const api = {
    GAME_KEY: GAME_KEY, MAGES: MAGES, NEMESES: NEMESES, TURN_SETUPS: TURN_SETUPS,
    REASONS: REASONS, DIFFICULTIES: DIFFICULTIES,
    createGame: createGame, selectMage: selectMage, selectNemesis: selectNemesis,
    turnOrderCards: turnOrderCards, drawTurnCard: drawTurnCard,
    correctTurnCard: correctTurnCard, setCurrentCard: correctTurnCard, chooseTurnPlayer: chooseTurnPlayer,
    canUndo: canUndo, undo: undo,
    damageMage: damageMage, healMage: healMage, damageGravehold: damageGravehold, healGravehold: healGravehold,
    damageNemesis: damageNemesis, healNemesis: healNemesis, gainCharge: gainCharge, activateAbility: activateAbility,
    focusBreach: focusBreach, openBreach: openBreach, destroyBreach: destroyBreach,
    unleash: unleash, endTurn: endTurn, drawNemesisCard: drawNemesisCard, setInPlay: setInPlay,
    swarm: swarm, placeNest: placeNest, damageNest: damageNest,
    focusNemesisBreach: focusNemesisBreach, openNemesisBreach: openNemesisBreach, rewindNemesisBreach: rewindNemesisBreach,
    setCounter: setCounter, setSupplyEmpty: setSupplyEmpty, emptyClawDeck: emptyClawDeck,
    outcome: outcome, declareOutcome: declareOutcome, finish: finish, abandon: abandon, winnersFromRecord: winnersFromRecord,
    installDockUndo: installDockUndo, attach: attach, on: on, off: off,
    publicRecord: publicAe
  };
  global.AeonsEndLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

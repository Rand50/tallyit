/* TallyIt v116 Setup & Navigation helpers (#18–#24).
   Pure functions export for Node tests; the browser engine reads window.TallyItV116. */
(function (global) {
  'use strict';

  const NUMBER_WORDS = {
    zero: '0', one: '1', two: '2', three: '3', four: '4',
    five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10'
  };
  const DIGIT_WORDS = {
    0: 'zero', 1: 'one', 2: 'two', 3: 'three', 4: 'four',
    5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten'
  };

  // True table limits used by Setup "Ready to play" / Start Scoring.
  const PLAYER_LIMITS = {
    flip7: { min: 2 },
    '7wonders': { min: 3, max: 7 },
    carcassonne: { min: 2 },
    catan: { min: 2 },
    ohhell: { min: 2 },
    hearts: { min: 2 },
    nertz: { min: 2 },
    rummikub: { min: 2, max: 6 },
    qwirkle: { min: 2, max: 6 },
    spoons: { min: 2, max: 12 },
    aeonsend: { min: 1, max: 4 },
    backgammon: { min: 2, max: 12 },
    tickettoride: { min: 2, max: 5 },
    terraformingmars: { min: 1, max: 5 },
    euchre: { min: 4, max: 4, exact: 4 },
    wingspan: { min: 1, max: 7 },
    harmonies: { min: 1, max: 4 },
    cascadia: { min: 1, max: 6 },
    azul: { min: 2, max: 4 },
    yahtzee: { min: 1, max: 8 },
    liarsdice: { min: 2, max: 8 },
    betweentwocastles: { min: 2, max: 8 },
    betweentwocities: { min: 2, max: 7 },
    wyrmspan: { min: 1, max: 5 },
    viticulture: { min: 1, max: 6 },
    libertalia: { min: 1, max: 6 },
    skyjo: { min: 2, max: 8 },
    other: { min: 1 }
  };

  const GAME_ALIASES = {
    flip7: ['f7', 'flip seven', 'flip 7'],
    '7wonders': ['7w', 'seven wonders', '7 wonders'],
    tickettoride: ['ttr', 'ticket', 'ticket to ride'],
    liarsdice: ['liars dice', "liar's dice", 'liar dice'],
    aeonsend: ['aeons end', "aeon's end"],
    betweentwocities: ['btc', 'between 2', 'between two', 'between two cities'],
    betweentwocastles: ['btc', 'between 2', 'between two', 'between two castles'],
    catan: ['catan', 'settlers', 'settlers of catan'],
    yahtzee: ['yahtzee', 'yatzy', 'yachtzee'],
    rummikub: ['rummikub', 'rummy', 'rummykub', 'rummikub'],
    carcassonne: ['carc', 'carcassonne'],
    terraformingmars: ['tm', 'terraforming mars'],
    backgammon: ['bg', 'backgammon'],
    nertz: ['nertz', 'racing demon', 'pounce'],
    wingspan: ['wingspan'],
    wyrmspan: ['wyrmspan'],
    harmonies: ['harmonies'],
    cascadia: ['cascadia'],
    azul: ['azul'],
    euchre: ['euchre'],
    hearts: ['hearts'],
    ohhell: ['oh hell', 'ohhell'],
    qwirkle: ['qwirkle'],
    spoons: ['spoons'],
    viticulture: ['viticulture'],
    libertalia: ['libertalia'],
    skyjo: ['skyjo'],
    other: ['custom']
  };

  function clean(v) { return String(v == null ? '' : v).trim(); }
  function lc(v) { return clean(v).toLowerCase(); }

  function playerLimits(game) {
    const id = game && (game.id || game.gameKey || game.type) || '';
    const row = PLAYER_LIMITS[id] || {};
    const min = Number(row.min != null ? row.min : (game && game.minPlayers) || 1) || 1;
    const max = Number(row.max != null ? row.max : (game && game.maxPlayers) || 0) || 0;
    const exact = row.exact || (min && max && min === max ? min : 0);
    return { id: id, min: min, max: max, exact: exact || 0 };
  }

  function setupReadiness(game, count, extra) {
    extra = extra || {};
    const n = Math.max(0, Number(count) || 0);
    const lim = playerLimits(game);
    let min = lim.min, max = lim.max, exact = lim.exact;
    if (lim.id === 'backgammon' && extra.backgammonMode === 'teams') {
      min = 3; max = 12; exact = 0;
    } else if (lim.id === 'backgammon') {
      min = 2; max = 2; exact = 2;
    }
    const name = (game && game.name) || 'This game';
    if (exact && n !== exact) {
      if (n < exact) {
        const need = exact - n;
        return {
          ready: false, startEnabled: false, min: min, max: max, exact: exact,
          label: 'Add ' + need + ' more player' + (need === 1 ? '' : 's') + ' (needs ' + exact + ')',
          meta: n ? (n + (n === 1 ? ' player' : ' players')) : 'Add players'
        };
      }
      const extraN = n - exact;
      return {
        ready: false, startEnabled: false, min: min, max: max, exact: exact,
        label: name + ' needs exactly ' + exact + ' players — remove ' + extraN,
        meta: n + ' players'
      };
    }
    if (n < min) {
      const need = min - n;
      return {
        ready: false, startEnabled: false, min: min, max: max, exact: exact,
        label: 'Add ' + need + ' more player' + (need === 1 ? '' : 's') + ' (needs ' + min + ')',
        meta: n ? (n + (n === 1 ? ' player' : ' players')) : 'Add players'
      };
    }
    if (max && n > max) {
      const extraN = n - max;
      return {
        ready: false, startEnabled: false, min: min, max: max, exact: exact,
        label: name + ' supports up to ' + max + ' players — remove ' + extraN,
        meta: n + ' players'
      };
    }
    return {
      ready: true, startEnabled: true, min: min, max: max, exact: exact,
      label: 'Ready to play',
      meta: n + (n === 1 ? ' player' : ' players')
    };
  }

  function namesMatch(a, b) { return lc(a) === lc(b) && !!lc(a); }

  function findDuplicateName(roster, typed) {
    const want = lc(typed);
    if (!want) return '';
    const list = Array.isArray(roster) ? roster : [];
    for (let i = 0; i < list.length; i++) {
      const n = typeof list[i] === 'string' ? list[i] : (list[i] && list[i].name);
      if (lc(n) === want) return clean(n);
    }
    return '';
  }

  function foldSearchText(value) {
    let t = lc(value);
    t = t.replace(/[''`´’]/g, '');
    t = t.replace(/[^a-z0-9]+/g, ' ').trim();
    t = t.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten)\b/g, (m) => NUMBER_WORDS[m] || m);
    return t;
  }

  function expandSearchTokens(value) {
    const folded = foldSearchText(value);
    const out = new Set();
    if (folded) out.add(folded);
    const raw = lc(value).replace(/[''`´’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    if (raw) out.add(raw);
    folded.split(/\s+/).filter(Boolean).forEach((tok) => {
      out.add(tok);
      if (DIGIT_WORDS[tok]) out.add(DIGIT_WORDS[tok]);
    });
    return [...out];
  }

  function gameSearchParts(game) {
    const parts = [];
    if (!game) return parts;
    if (typeof game === 'string') { parts.push(game); return parts; }
    if (game.name) parts.push(game.name);
    if (game.id) parts.push(game.id);
    if (game.gameKey) parts.push(game.gameKey);
    if (game.category) parts.push(game.category);
    if (Array.isArray(game.tags)) parts.push.apply(parts, game.tags);
    if (Array.isArray(game.versions)) parts.push.apply(parts, game.versions);
    if (Array.isArray(game.aliases)) parts.push.apply(parts, game.aliases);
    const id = game.id || game.gameKey || '';
    (GAME_ALIASES[id] || []).forEach((a) => parts.push(a));
    return parts;
  }

  function gameMatchesQuery(game, query) {
    const tokens = foldSearchText(query).split(/\s+/).filter(Boolean);
    if (!tokens.length) return true;
    const hay = foldSearchText(gameSearchParts(game).join(' '));
    const hayRaw = lc(gameSearchParts(game).join(' ')).replace(/[''`´’]/g, '');
    return tokens.every((t) => hay.indexOf(t) !== -1 || hayRaw.indexOf(t) !== -1);
  }

  function progressScoreLine(session) {
    const snap = session && session.snapshot && typeof session.snapshot === 'object' ? session.snapshot : (session || {});
    const players = snap.players || (session && session.players) || [];
    const teams = !!(snap.type === 'nertz' && snap.nertzMode === 'teams') || !!(session && session.gameKey === 'nertz' && snap.nertzMode === 'teams');
    return scoreLine(players, { teams: teams });
  }

  function scoreLine(players, opts) {
    opts = opts || {};
    const list = Array.isArray(players) ? players : [];
    if (!list.length) return '';
    const teams = list.filter((p) => p && Array.isArray(p.members) && p.members.length);
    if (opts.teams || teams.length) {
      return list.map((p) => {
        const members = (p && p.members && p.members.length)
          ? p.members.map((m) => clean(m && m.name) || 'Player').join(', ')
          : (clean(p && p.name) || 'Player');
        const score = Number(p && p.score) || 0;
        return members + ' ' + score;
      }).join(' vs ');
    }
    return list.map((p) => {
      const name = clean(typeof p === 'string' ? p : (p && p.name)) || 'Player';
      const score = Number(p && p.score) || 0;
      return name + ' ' + score;
    }).join(' · ');
  }

  function detectInstallEnv(opts) {
    opts = opts || {};
    const ua = String(opts.ua || '');
    const nav = opts.nav || {};
    if (opts.standalone === true || nav.standalone === true) return 'standalone';
    const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && Number(nav.maxTouchPoints) > 1);
    const crios = /CriOS/i.test(ua);
    const fxios = /FxiOS/i.test(ua);
    const edgios = /EdgiOS/i.test(ua);
    const android = /Android/i.test(ua);
    const firefox = /Firefox|FxiOS/i.test(ua);
    const edge = /Edg\//i.test(ua) || edgios;
    const chrome = (/Chrome|CriOS|Chromium/i.test(ua) && !/Edg\//i.test(ua)) || crios;
    const safari = /Safari/i.test(ua) && !chrome && !firefox && !edge && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
    if (ios && (crios || fxios || edgios || /OPiOS/i.test(ua))) return 'ios-other';
    if (ios && safari) return 'ios-safari';
    if (ios) return 'ios-other';
    if (android && edge) return 'android-edge';
    if (android && chrome) return 'android-chrome';
    if (android && firefox) return 'android-firefox';
    if (android) return 'android-other';
    if (firefox) return 'firefox';
    if (safari) return 'desktop-safari';
    if ((chrome || edge) && opts.canPrompt) return 'desktop-chromium-prompt';
    if (edge) return 'desktop-edge';
    if (chrome) return 'desktop-chrome';
    return 'desktop-other';
  }

  function installTipCopy(opts) {
    opts = opts || {};
    const env = opts.env || detectInstallEnv(opts);
    const title = 'Keep TallyIt on your Home Screen';
    const dismissLabel = 'Not now';
    if (env === 'standalone') {
      return {
        env: env, title: title,
        subtitle: 'TallyIt is already installed on this device.',
        steps: [],
        installedNote: 'You are running the Home Screen app. Open TallyIt from your Home Screen for full-screen play.',
        installLabel: '', dismissLabel: 'Done', footnote: ''
      };
    }
    const table = {
      'ios-safari': {
        subtitle: 'Opens full screen, like an app. Takes a few seconds.',
        steps: ['Tap Share at the bottom of Safari', 'Choose Add to Home Screen', 'Tap Add'],
        footnote: ''
      },
      'ios-other': {
        subtitle: 'On iPhone and iPad, Home Screen apps are added from the browser menu.',
        steps: ['Tap the Share or menu button in this browser', 'Choose Add to Home Screen', 'Tap Add'],
        footnote: 'If you do not see Add to Home Screen, open tallyit.fun in Safari and add it from Share.'
      },
      'android-chrome': {
        subtitle: 'Install TallyIt from the Chrome menu.',
        steps: ['Tap the Chrome menu (three dots)', 'Tap Add to Home screen or Install app', 'Confirm Install'],
        footnote: ''
      },
      'android-edge': {
        subtitle: 'Install TallyIt from the Edge menu.',
        steps: ['Tap the Edge menu', 'Tap Add to phone or Install app', 'Confirm'],
        footnote: ''
      },
      'android-firefox': {
        subtitle: 'Install TallyIt from the Firefox menu.',
        steps: ['Tap the Firefox menu', 'Tap Install or Add to Home screen', 'Confirm'],
        footnote: ''
      },
      'android-other': {
        subtitle: 'Use your browser menu to add TallyIt to the Home Screen.',
        steps: ['Open the browser menu', 'Choose Add to Home screen or Install', 'Confirm'],
        footnote: ''
      },
      firefox: {
        subtitle: 'Firefox can pin TallyIt from the menu on some devices.',
        steps: ['Open the Firefox menu', 'Look for Install or Add to Home screen', 'Confirm if prompted'],
        footnote: 'If Install is missing, bookmark TallyIt or open it in Chrome or Edge to install.'
      },
      'desktop-safari': {
        subtitle: 'Add TallyIt from the Safari Share menu.',
        steps: ['Click Share in the Safari toolbar', 'Choose Add to Dock or Add to Home Screen', 'Confirm Add'],
        footnote: ''
      },
      'desktop-chromium-prompt': {
        subtitle: 'Install TallyIt as an app on this computer.',
        steps: ['Click Install TallyIt below', 'Confirm the browser install prompt'],
        footnote: 'You can also use the browser menu and choose Install TallyIt or Cast, save, and share.'
      },
      'desktop-chrome': {
        subtitle: 'Install TallyIt from the Chrome menu.',
        steps: ['Click the Chrome menu (three dots)', 'Choose Cast, save, and share, then Install TallyIt', 'Confirm Install'],
        footnote: ''
      },
      'desktop-edge': {
        subtitle: 'Install TallyIt from the Edge menu.',
        steps: ['Click the Edge menu', 'Choose Apps, then Install TallyIt', 'Confirm Install'],
        footnote: ''
      },
      'desktop-other': {
        subtitle: 'Use your browser menu to install or bookmark TallyIt.',
        steps: ['Open the browser menu', 'Look for Install, Add to Dock, or Bookmark', 'Confirm if prompted'],
        footnote: ''
      }
    };
    const row = table[env] || table['desktop-other'];
    const canPrompt = !!opts.canPrompt && (env === 'desktop-chromium-prompt' || env === 'android-chrome' || env === 'desktop-chrome' || env === 'desktop-edge' || env === 'android-edge');
    return {
      env: env,
      title: title,
      subtitle: row.subtitle,
      steps: row.steps.slice(),
      installedNote: '',
      installLabel: canPrompt ? 'Install TallyIt' : '',
      dismissLabel: dismissLabel,
      footnote: row.footnote || ''
    };
  }

  function closeOpenMenus(doc) {
    if (!doc) return;
    try { if (typeof global.closeHeaderMenu === 'function') global.closeHeaderMenu(); } catch (_) {}
    const menu = doc.getElementById && doc.getElementById('v20-header-menu');
    if (menu) { menu.hidden = true; if (menu.classList) menu.classList.add('hidden'); }
    const btn = doc.getElementById && doc.getElementById('btn-header-menu');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    ['tt-extras-menu', 'v20-ios-fs-popover', 'v27-hl-filter'].forEach((id) => {
      const el = doc.getElementById && doc.getElementById(id);
      if (el) { el.hidden = true; if (el.classList) el.classList.add('hidden'); }
    });
  }

  function fingerprint(value) {
    try { return JSON.stringify(value); } catch (_) { return String(value); }
  }

  function navStateFor(view, step, gameId) {
    if (view === 'active') return { ttNav: 'game', id: gameId || '' };
    if (view === 'new' && step === 'setup') return { ttNav: 'setup' };
    if (view === 'history') return { ttNav: 'history' };
    if (view === 'social') return { ttNav: 'social' };
    return { ttNav: 'play' };
  }

  function navReplaceOnEnter(cur, next) {
    return !!(cur && next && cur.ttNav === 'setup' && next.ttNav === 'game');
  }

  function applyNavTransition(stack, next, replace) {
    const hist = Array.isArray(stack) ? stack.slice() : [];
    if (!hist.length) return [next];
    if (replace) hist[hist.length - 1] = next;
    else hist.push(next);
    return hist;
  }

  const api = {
    NUMBER_WORDS, PLAYER_LIMITS, GAME_ALIASES,
    playerLimits, setupReadiness, namesMatch, findDuplicateName,
    foldSearchText, expandSearchTokens, gameSearchParts, gameMatchesQuery,
    scoreLine, progressScoreLine, detectInstallEnv, installTipCopy, closeOpenMenus,
    fingerprint, navStateFor, navReplaceOnEnter, applyNavTransition
  };
  global.TallyItV116 = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

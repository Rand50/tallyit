/* TallyIt Option A Extras menu (window.TallyItExtras).
   Shared Timer / Dice Roller / Counter live in a header dropdown on active scoring screens.
   Per-game tools come from getGameExtras(gameId). Node tests: v3/tests/extras_menu_tests.js */
(function (global) {
  'use strict';

  const STORE_KEY = 'tallyit_extras_counter_v1';
  const GAME_NAMES = {
    catan: 'Catan', flip7: 'Flip 7', carcassonne: 'Carcassonne', nertz: 'Nertz', rummikub: 'Rummikub',
    '7wonders': '7 Wonders', hearts: 'Hearts', ohhell: 'Oh Hell', qwirkle: 'Qwirkle', spoons: 'Spoons',
    aeonsend: "Aeon's End", backgammon: 'Backgammon', tickettoride: 'Ticket to Ride',
    terraformingmars: 'Terraforming Mars', euchre: 'Euchre', wingspan: 'Wingspan', harmonies: 'Harmonies',
    cascadia: 'Cascadia', azul: 'Azul', yahtzee: 'Yahtzee', liarsdice: "Liar's Dice",
    betweentwocities: 'Between Two Cities', betweentwocastles: 'Between Two Castles',
    wyrmspan: 'Wyrmspan', viticulture: 'Viticulture', libertalia: 'Libertalia', other: 'Custom', custom: 'Custom'
  };

  const GAME_IDS = [
    'flip7', '7wonders', 'carcassonne', 'catan', 'ohhell', 'hearts', 'nertz', 'rummikub', 'qwirkle', 'spoons',
    'aeonsend', 'backgammon', 'tickettoride', 'terraformingmars', 'euchre', 'wingspan', 'harmonies', 'cascadia',
    'azul', 'yahtzee', 'liarsdice', 'betweentwocities', 'betweentwocastles', 'wyrmspan', 'viticulture', 'libertalia', 'other'
  ];

  const GAME_EXTRAS = {
    betweentwocastles: [
      { id: 'scan-castle', label: 'Scan Castle', hint: 'Photo → scores' }
    ],
    catan: [
      { id: 'catan-board', label: 'Board', hint: 'Generate the island' }
    ]
  };

  const DICE_BY_GAME = {
    catan: { defaultLabel: '2d6', options: [{ label: 'd6', count: 1, sides: 6 }, { label: '2d6', count: 2, sides: 6 }] },
    backgammon: { defaultLabel: '2d6', options: [{ label: 'd6', count: 1, sides: 6 }, { label: '2d6', count: 2, sides: 6 }] },
    yahtzee: { defaultLabel: '5d6', options: [{ label: 'd6', count: 1, sides: 6 }, { label: '5d6', count: 5, sides: 6 }] },
    liarsdice: { defaultLabel: '5d6', options: [{ label: 'd6', count: 1, sides: 6 }, { label: '5d6', count: 5, sides: 6 }] },
    other: { defaultLabel: 'd6', options: [
      { label: 'd6', count: 1, sides: 6 },
      { label: 'd10', count: 1, sides: 10 },
      { label: 'd20', count: 1, sides: 20 },
      { label: '2d6', count: 2, sides: 6 }
    ] }
  };

  const COUNTER_GAMES = { catan: true, backgammon: true, yahtzee: true, liarsdice: true, other: true };

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function formatBadge(ms) {
    const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const sec = total % 60;
    if (h > 0) return h + ':' + pad2(m) + ':' + pad2(sec);
    return pad2(m) + ':' + pad2(sec);
  }

  function badgeVisible(state) {
    if (!state || !state.running) return false;
    return Math.max(0, Number(state.elapsedMs) || 0) > 0;
  }

  function clampSides(sides) {
    const n = Math.floor(Number(sides) || 0);
    if (n < 2) return 2;
    if (n > 100) return 100;
    return n;
  }

  function defaultRng() {
    try {
      if (global.crypto && global.crypto.getRandomValues) {
        const buf = new Uint32Array(1);
        global.crypto.getRandomValues(buf);
        return buf[0] / 4294967296;
      }
    } catch (_) {}
    return Math.random();
  }

  function rollDie(sides, rng) {
    const s = clampSides(sides);
    const r = typeof rng === 'function' ? rng() : defaultRng();
    const u = Math.min(0.999999999, Math.max(0, Number(r) || 0));
    return 1 + Math.floor(u * s);
  }

  function rollDice(count, sides, rng) {
    const n = Math.max(1, Math.min(12, Math.floor(Number(count) || 1)));
    const dice = [];
    for (let i = 0; i < n; i++) dice.push(rollDie(sides, rng));
    return { dice: dice, sum: dice.reduce((a, b) => a + b, 0), count: n, sides: clampSides(sides) };
  }

  function emptyCounter() { return { value: 0 }; }

  function cloneCounter(c) {
    const v = Math.max(0, Math.floor(Number(c && c.value) || 0));
    return { value: v };
  }

  function bumpCounter(c, delta) {
    const next = cloneCounter(c);
    next.value = Math.max(0, next.value + Math.floor(Number(delta) || 0));
    return next;
  }

  function resetCounter() { return emptyCounter(); }

  function memoryStorage() {
    const map = new Map();
    return {
      getItem(k) { return map.has(k) ? map.get(k) : null; },
      setItem(k, v) { map.set(k, String(v)); },
      removeItem(k) { map.delete(k); }
    };
  }

  let customStorage = null;
  const fallbackMem = memoryStorage();

  function storage() {
    if (customStorage) return customStorage;
    try {
      if (global.localStorage) {
        const probe = '__tt_ex_probe__';
        global.localStorage.setItem(probe, '1');
        global.localStorage.removeItem(probe);
        return global.localStorage;
      }
    } catch (_) {}
    return fallbackMem;
  }

  function readAll() {
    try {
      const raw = storage().getItem(STORE_KEY);
      const o = raw ? JSON.parse(raw) : {};
      return o && typeof o === 'object' ? o : {};
    } catch (_) { return {}; }
  }

  function writeAll(all) {
    try { storage().setItem(STORE_KEY, JSON.stringify(all || {})); } catch (_) {}
  }

  function getCounter(sessionId) {
    if (!sessionId) return emptyCounter();
    return cloneCounter(readAll()[String(sessionId)]);
  }

  function putCounter(sessionId, counter) {
    if (!sessionId) return emptyCounter();
    const all = readAll();
    const c = cloneCounter(counter);
    if (c.value <= 0) delete all[String(sessionId)];
    else all[String(sessionId)] = c;
    writeAll(all);
    return c;
  }

  function clearCounter(sessionId) {
    if (!sessionId) return;
    const all = readAll();
    delete all[String(sessionId)];
    writeAll(all);
  }

  function getGameExtras(gameId) {
    const list = GAME_EXTRAS[String(gameId || '')];
    return Array.isArray(list) ? list.map((t) => Object.assign({}, t)) : [];
  }

  function gameDisplayName(gameId) {
    return GAME_NAMES[String(gameId || '')] || 'Game';
  }

  function listGameIds() { return GAME_IDS.slice(); }

  function getExtrasConfig(gameId) {
    const id = String(gameId || '');
    const dice = DICE_BY_GAME[id] ? {
      defaultLabel: DICE_BY_GAME[id].defaultLabel,
      options: DICE_BY_GAME[id].options.map((o) => Object.assign({}, o))
    } : null;
    const counter = !!COUNTER_GAMES[id] && !!dice;
    return {
      timer: true,
      dice: dice,
      counter: counter,
      counterLabel: counter ? 'Roll Counter' : null,
      tools: getGameExtras(id)
    };
  }

  const PURE = {
    STORE_KEY, formatBadge, badgeVisible, rollDie, rollDice, emptyCounter, cloneCounter,
    bumpCounter, resetCounter, getCounter, putCounter, clearCounter, getGameExtras, gameDisplayName,
    listGameIds, getExtrasConfig,
    setStorage(s) { customStorage = s || null; },
    memoryStorage
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PURE;

  const doc = global.document;
  if (!doc || !doc.createElement) return;

  function byId(id) { return doc.getElementById(id); }
  function st() { try { return global.ScoreTracker && ScoreTracker.getState ? ScoreTracker.getState() : null; } catch (_) { return null; } }
  function current() { const s = st(); return s && s.currentGame ? s.currentGame : null; }
  function sessionIdOf(g) { return g ? String(g.sessionId || g.id || '') : ''; }
  function activeView() { const v = doc.querySelector('#app-shell .view.active'); return v ? v.id : ''; }
  function sheetOpen() { return doc.documentElement.classList.contains('tt-sheet-open'); }
  function scoringOn() {
    const g = current();
    return activeView() === 'view-active' && !!g && !sheetOpen();
  }

  let wrap = null, btn = null, menu = null, badge = null, open = false, tick = 0, lastSid = '';
  let dieSides = 6, dieCount = 1, lastRoll = null, lastDiceGame = '';

  function svg(inner) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  }

  function timerApi() { return global.TallyItGameTimer || null; }

  function timerSnap() {
    const T = timerApi();
    const g = current();
    const sid = sessionIdOf(g);
    if (!T || !sid) return { elapsedMs: 0, running: false, used: false, label: '00:00' };
    const s = T.getState(sid);
    const ms = T.elapsedMs(s);
    return { elapsedMs: ms, running: !!s.running, used: !!s.used, frozen: !!s.frozen, label: formatBadge(ms), live: T.formatLive(ms) };
  }

  function ensureHeaderButton() {
    const actions = doc.querySelector('.app-header-actions');
    if (!actions) return null;
    wrap = byId('tt-extras-wrap');
    if (wrap) {
      btn = byId('btn-extras');
      menu = byId('tt-extras-menu');
      badge = wrap.querySelector('.tt-extras-badge');
      return wrap;
    }
    wrap = doc.createElement('div');
    wrap.id = 'tt-extras-wrap';
    wrap.className = 'tt-extras-wrap';
    wrap.hidden = true;
    wrap.innerHTML =
      '<button type="button" id="btn-extras" class="tt-extras-btn" aria-label="Extras" aria-haspopup="dialog" aria-expanded="false" aria-controls="tt-extras-menu">' +
        '<span class="tt-extras-lbl">Extras</span>' +
        '<span class="tt-extras-badge" hidden></span>' +
      '</button>' +
      '<div id="tt-extras-menu" class="tt-extras-menu" hidden role="dialog" aria-label="Extras"></div>';
    const activity = byId('btn-activity');
    const menuWrap = actions.querySelector('.v20-hmenu-wrap');
    if (activity) actions.insertBefore(wrap, activity);
    else if (menuWrap) actions.insertBefore(wrap, menuWrap);
    else actions.appendChild(wrap);
    btn = byId('btn-extras');
    menu = byId('tt-extras-menu');
    badge = wrap.querySelector('.tt-extras-badge');
    btn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); toggle(); });
    menu.addEventListener('click', (e) => { e.stopPropagation(); onMenuClick(e); });
    return wrap;
  }

  function headerIsHidden() {
    const header = doc.querySelector('.app-header');
    if (!header) return true;
    const cs = global.getComputedStyle(header);
    return cs.display === 'none' || cs.visibility === 'hidden';
  }

  function syncOverlayClass() {
    const body = doc.body;
    if (!body) return;
    const on = scoringOn();
    body.classList.toggle('tt-extras-scoring', on);
    body.classList.remove('tt-extras-header-overlay');
    if (!on) return;
    body.classList.toggle('tt-extras-header-overlay', headerIsHidden());
  }

  function skinButton() {
    if (!btn || open) return;
    const sample = byId('btn-activity') || doc.querySelector('.app-header .v20-hmenu-btn');
    if (!sample) return;
    const cs = global.getComputedStyle(sample);
    const face = (cs.getPropertyValue('--tt-hdr-face') || '').trim();
    const line = (cs.getPropertyValue('--tt-hdr-line') || '').trim();
    btn.style.background = 'transparent';
    btn.style.borderColor = 'transparent';
    btn.style.color = cs.color;
    if (face) btn.style.setProperty('--tt-hdr-face', face);
    if (line) btn.style.setProperty('--tt-hdr-line', line);
  }

  function placeMenu() {
    if (!btn || !menu || menu.hidden) return;
    const r = btn.getBoundingClientRect();
    const top = Math.round(r.bottom + 8);
    menu.style.top = top + 'px';
    menu.style.right = '12px';
    menu.style.left = 'auto';
    const mr = menu.getBoundingClientRect();
    if (mr.left < 12) {
      menu.style.left = '12px';
      menu.style.right = 'auto';
    }
    if (mr.bottom > global.innerHeight - 12) {
      const up = Math.max(12, Math.round(r.top - 8 - mr.height));
      menu.style.top = up + 'px';
    }
  }

  function setOpen(next) {
    open = !!next;
    if (!btn || !menu) return;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.classList.toggle('is-open', open);
    menu.hidden = !open;
    wrap.classList.toggle('is-open', open);
    if (open) {
      btn.style.background = '';
      btn.style.borderColor = '';
      btn.style.color = '';
      lastDiceGame = '';
      renderMenu();
      placeMenu();
    } else {
      skinButton();
    }
    paintBadge();
  }

  function toggle() { setOpen(!open); }
  function close() { if (open) setOpen(false); }

  function paintBadge() {
    if (!badge || !btn) return;
    const snap = timerSnap();
    const show = scoringOn() && !open && badgeVisible(snap);
    if (badge.hidden !== !show) badge.hidden = !show;
    if (show && badge.textContent !== snap.label) badge.textContent = snap.label;
    btn.classList.toggle('has-badge', show);
  }

  function startTick() {
    if (tick) return;
    tick = global.setInterval(() => { paintBadge(); if (open) paintTimer(); }, 250);
  }
  function stopTick() {
    if (tick) { global.clearInterval(tick); tick = 0; }
  }

  function paintTimer() {
    if (!menu || menu.hidden) return;
    const snap = timerSnap();
    const live = menu.querySelector('[data-ex="timer-live"]');
    const startBtn = menu.querySelector('[data-ex="timer-toggle"]');
    if (live) live.textContent = snap.live || '0:00';
    if (startBtn) startBtn.textContent = snap.running ? 'Pause' : (snap.used && snap.elapsedMs > 0 ? 'Resume' : 'Start');
  }

  function paintCounter() {
    if (!menu || menu.hidden) return;
    const el = menu.querySelector('[data-ex="counter-val"]');
    const g = current();
    if (el) el.textContent = String(getCounter(sessionIdOf(g)).value);
  }

  function paintDice() {
    if (!menu || menu.hidden) return;
    const out = menu.querySelector('[data-ex="dice-result"]');
    if (!out) return;
    if (!lastRoll) { out.textContent = 'Tap a die'; return; }
    if (lastRoll.dice.length === 1) out.textContent = String(lastRoll.dice[0]);
    else out.textContent = lastRoll.dice.join(' + ') + ' = ' + lastRoll.sum;
  }

  function renderMenu() {
    if (!menu) return;
    const g = current();
    const type = g ? String(g.type || '') : '';
    const cfg = getExtrasConfig(type);
    const tools = cfg.tools;
    const snap = timerSnap();
    const count = getCounter(sessionIdOf(g)).value;
    const toggleLbl = snap.running ? 'Pause' : (snap.used && snap.elapsedMs > 0 ? 'Resume' : 'Start');
    if (cfg.dice) {
      const def = cfg.dice.options.find((o) => o.label === cfg.dice.defaultLabel) || cfg.dice.options[0];
      const allowed = cfg.dice.options.some((o) => o.count === dieCount && o.sides === dieSides);
      if (lastDiceGame !== type || !allowed) {
        dieCount = def.count;
        dieSides = def.sides;
        lastRoll = null;
        lastDiceGame = type;
      }
    } else {
      lastDiceGame = '';
    }
    let html =
      '<div class="tt-ex-sec">' +
        '<div class="tt-ex-kicker">Live Table</div>' +
        '<button type="button" class="tt-ex-tool" data-ex="live-table">' +
          '<span class="tt-ex-tool-lbl">Live Table</span>' +
          '<span class="tt-ex-tool-hint">Share a live scoreboard</span>' +
        '</button>' +
      '</div>' +
      '<div class="tt-ex-sec">' +
        '<div class="tt-ex-kicker">Timer</div>' +
        '<div class="tt-ex-timer">' +
          '<span class="tt-ex-live" data-ex="timer-live">' + (snap.live || '0:00') + '</span>' +
          '<button type="button" class="tt-ex-btn" data-ex="timer-toggle">' + toggleLbl + '</button>' +
          '<button type="button" class="tt-ex-btn tt-ex-btn-quiet" data-ex="timer-reset">Reset</button>' +
        '</div>' +
      '</div>';
    if (cfg.dice) {
      html += '<div class="tt-ex-sec">' +
        '<div class="tt-ex-kicker">Dice Roller</div>' +
        '<div class="tt-ex-dice">';
      cfg.dice.options.forEach((opt) => {
        const on = dieCount === opt.count && dieSides === opt.sides;
        html += '<button type="button" class="tt-ex-die' + (on ? ' is-on' : '') + '" data-ex="die" data-n="' + opt.count + '" data-s="' + opt.sides + '">' + opt.label + '</button>';
      });
      html += '</div><div class="tt-ex-roll" data-ex="dice-result">Tap a die</div></div>';
    }
    if (cfg.counter) {
      html += '<div class="tt-ex-sec">' +
        '<div class="tt-ex-kicker">' + (cfg.counterLabel || 'Roll Counter') + '</div>' +
        '<div class="tt-ex-counter">' +
          '<button type="button" class="tt-ex-step" data-ex="count-dec" aria-label="Decrease counter">−</button>' +
          '<span class="tt-ex-count" data-ex="counter-val">' + count + '</span>' +
          '<button type="button" class="tt-ex-step" data-ex="count-inc" aria-label="Increase counter">+</button>' +
          '<button type="button" class="tt-ex-btn tt-ex-btn-quiet" data-ex="count-reset">Reset</button>' +
        '</div>' +
      '</div>';
    }
    if (tools.length) {
      html += '<div class="tt-ex-sec tt-ex-tools">' +
        '<div class="tt-ex-kicker">Game Tools · ' + gameDisplayName(type) + '</div>';
      tools.forEach((tool) => {
        html += '<button type="button" class="tt-ex-tool" data-ex="tool" data-tool="' + tool.id + '">' +
          '<span class="tt-ex-tool-lbl">' + tool.label + '</span>' +
          (tool.hint ? '<span class="tt-ex-tool-hint">' + tool.hint + '</span>' : '') +
          '</button>';
      });
      html += '</div>';
    }
    menu.innerHTML = html;
    paintDice();
  }

  function onMenuClick(e) {
    const t = e.target.closest && e.target.closest('[data-ex]');
    if (!t) return;
    const k = t.getAttribute('data-ex');
    const T = timerApi();
    const g = current();
    const sid = sessionIdOf(g);
    if (k === 'timer-toggle' && T && sid) {
      let s = T.getState(sid);
      if (s.running) s = T.pause(s);
      else s = T.start(s);
      T.putState(sid, s);
      paintTimer();
      paintBadge();
      if (s.running) startTick();
      return;
    }
    if (k === 'timer-reset' && T && sid) {
      T.putState(sid, T.reset());
      paintTimer();
      paintBadge();
      return;
    }
    if (k === 'die') {
      dieCount = Number(t.getAttribute('data-n')) || 1;
      dieSides = Number(t.getAttribute('data-s')) || 6;
      lastRoll = rollDice(dieCount, dieSides);
      menu.querySelectorAll('.tt-ex-die').forEach((b) => {
        const on = Number(b.getAttribute('data-n')) === dieCount && Number(b.getAttribute('data-s')) === dieSides;
        b.classList.toggle('is-on', on);
      });
      paintDice();
      if (sid && getExtrasConfig(g && g.type).counter) {
        putCounter(sid, bumpCounter(getCounter(sid), 1));
        paintCounter();
      }
      return;
    }
    if (k === 'count-inc' && sid) { putCounter(sid, bumpCounter(getCounter(sid), 1)); paintCounter(); return; }
    if (k === 'count-dec' && sid) { putCounter(sid, bumpCounter(getCounter(sid), -1)); paintCounter(); return; }
    if (k === 'count-reset' && sid) { putCounter(sid, resetCounter()); paintCounter(); return; }
    if (k === 'live-table') {
      close();
      if (global.TallyItLiveTable && typeof TallyItLiveTable.openHost === 'function') TallyItLiveTable.openHost();
      return;
    }
    if (k === 'tool') {
      const id = t.getAttribute('data-tool');
      if (id === 'scan-castle') {
        close();
        if (global.BetweenTwoCastlesUI && typeof BetweenTwoCastlesUI.startScan === 'function') BetweenTwoCastlesUI.startScan();
        else {
          const scan = byId('btc-scan-btn');
          if (scan) scan.click();
        }
      }
      if (id === 'catan-board') {
        close();
        if (global.TallyItV27CatanBoard && typeof TallyItV27CatanBoard.open === 'function') TallyItV27CatanBoard.open('tracker');
      }
    }
  }

  let syncing = false;
  function sync() {
    if (syncing) return;
    syncing = true;
    try {
      ensureHeaderButton();
      const on = scoringOn();
      const g = current();
      const sid = sessionIdOf(g);
      if (sid && sid !== lastSid) lastSid = sid;
      if (!on) {
        close();
        if (wrap && wrap.hidden !== true) wrap.hidden = true;
        doc.body.classList.remove('tt-extras-scoring', 'tt-extras-header-overlay');
        stopTick();
        paintBadge();
        return;
      }
      if (wrap && wrap.hidden !== false) wrap.hidden = false;
      syncOverlayClass();
      skinButton();
      const snap = timerSnap();
      if (snap.running) startTick();
      else stopTick();
      paintBadge();
      if (open) { paintTimer(); paintCounter(); }
    } finally {
      syncing = false;
    }
  }

  function onDocClick(e) {
    if (!open) return;
    if (wrap && wrap.contains(e.target)) return;
    close();
  }

  function onKey(e) {
    if (e.key === 'Escape' && open) { e.preventDefault(); close(); }
  }

  function init() {
    ensureHeaderButton();
    const shell = byId('app-shell');
    if (shell) new MutationObserver(() => { if (!syncing) sync(); }).observe(shell, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    doc.addEventListener('click', onDocClick, true);
    doc.addEventListener('keydown', onKey);
    global.addEventListener('resize', sync);
    global.addEventListener('pageshow', sync);
    global.setInterval(sync, 1000);
    sync();
  }

  const api = Object.assign({}, PURE, { sync, open: () => setOpen(true), close, toggle, render: sync });
  global.TallyItExtras = api;
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);

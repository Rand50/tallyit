/* TallyIt optional game timer (window.TallyItGameTimer).
   One compact Timer pill on every active game, sitting in the shared chrome above the dock
   (left edge of the dock tray). Idle is a quiet "Timer" control. Start / pause / resume / reset.
   Wall-clock elapsed from { elapsedMs, running, startedAtMs } so reloads and backgrounding never drift.
   Leave / park pauses. Delete clears. Opening Log freezes a running timer; Keep playing leaves it paused.
   Logged duration_seconds rides on the history record and games.payload / payload.meta (no schema change).
   Node tests: v3/tests/game_timer_tests.js */
(function (global) {
  'use strict';

  const STORE_KEY = 'tallyit_game_timer_v1';

  function emptyState() {
    return { elapsedMs: 0, running: false, startedAtMs: null, used: false, cleared: false, frozen: false };
  }

  function cloneState(s) {
    const o = emptyState();
    if (!s || typeof s !== 'object') return o;
    o.elapsedMs = Math.max(0, Math.round(Number(s.elapsedMs) || 0));
    o.running = !!s.running;
    o.startedAtMs = s.startedAtMs == null ? null : Number(s.startedAtMs);
    if (!Number.isFinite(o.startedAtMs)) o.startedAtMs = null;
    o.used = !!s.used || o.elapsedMs > 0 || o.running;
    o.cleared = !!s.cleared;
    o.frozen = !!s.frozen;
    return o;
  }

  function elapsedMs(state, now) {
    const s = cloneState(state);
    let ms = s.elapsedMs;
    if (s.running && s.startedAtMs != null) ms += Math.max(0, (now == null ? Date.now() : now) - s.startedAtMs);
    return Math.max(0, Math.round(ms));
  }

  function elapsedSeconds(state, now) {
    return Math.floor(elapsedMs(state, now) / 1000);
  }

  function start(state, now) {
    const s = cloneState(state);
    const t = now == null ? Date.now() : now;
    if (s.running) return s;
    s.elapsedMs = elapsedMs(s, t);
    s.running = true;
    s.startedAtMs = t;
    s.used = true;
    s.cleared = false;
    s.frozen = false;
    return s;
  }

  function pause(state, now) {
    const s = cloneState(state);
    const t = now == null ? Date.now() : now;
    if (!s.running) {
      s.elapsedMs = elapsedMs(s, t);
      s.startedAtMs = null;
      return s;
    }
    s.elapsedMs = elapsedMs(s, t);
    s.running = false;
    s.startedAtMs = null;
    s.frozen = false;
    return s;
  }

  function reset() {
    return emptyState();
  }

  function freezeForLog(state, now) {
    const s = pause(state, now);
    if (s.used && elapsedMs(s, now) > 0) s.frozen = true;
    return s;
  }

  function formatLive(ms) {
    const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const sec = total % 60;
    const pad = (n) => (n < 10 ? '0' + n : String(n));
    if (h > 0) return h + ':' + pad(m) + ':' + pad(sec);
    return m + ':' + pad(sec);
  }

  function formatDuration(seconds) {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    if (s <= 0) return '';
    if (s < 60) return '< 1m';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return m ? h + 'h ' + m + 'm' : h + 'h';
    return m + 'm';
  }

  function readDuration(rec) {
    if (!rec || typeof rec !== 'object') return 0;
    const cands = [
      rec.duration_seconds,
      rec.durationSeconds,
      rec.meta && rec.meta.duration_seconds,
      rec.payload && rec.payload.duration_seconds,
      rec.payload && rec.payload.meta && rec.payload.meta.duration_seconds
    ];
    for (let i = 0; i < cands.length; i++) {
      const n = Math.floor(Number(cands[i]) || 0);
      if (n > 0) return n;
    }
    return 0;
  }

  function attachDuration(rec, seconds) {
    if (!rec || typeof rec !== 'object') return rec;
    const n = Math.max(0, Math.floor(Number(seconds) || 0));
    if (n <= 0) {
      delete rec.duration_seconds;
      if (rec.meta && typeof rec.meta === 'object') delete rec.meta.duration_seconds;
      return rec;
    }
    rec.duration_seconds = n;
    rec.meta = Object.assign({}, rec.meta && typeof rec.meta === 'object' ? rec.meta : {}, { duration_seconds: n });
    return rec;
  }

  function serializePayload(game) {
    const n = readDuration(game);
    const meta = Object.assign({}, game && game.meta && typeof game.meta === 'object' ? game.meta : {});
    if (n > 0) meta.duration_seconds = n;
    else delete meta.duration_seconds;
    return {
      duration_seconds: n > 0 ? n : undefined,
      meta: Object.keys(meta).length ? meta : (game && game.meta) || null
    };
  }

  function memoryStorage() {
    const map = new Map();
    return {
      getItem(k) { return map.has(k) ? map.get(k) : null; },
      setItem(k, v) { map.set(k, String(v)); },
      removeItem(k) { map.delete(k); }
    };
  }

  let customStorage = null;
  let customNow = null;
  const fallbackMem = memoryStorage();

  function storage() {
    if (customStorage) return customStorage;
    try {
      if (global.localStorage) {
        const probe = '__tt_gt_probe__';
        global.localStorage.setItem(probe, '1');
        global.localStorage.removeItem(probe);
        return global.localStorage;
      }
    } catch (_) {}
    return fallbackMem;
  }

  function now() { return customNow ? customNow() : Date.now(); }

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

  function getState(sessionId) {
    if (!sessionId) return emptyState();
    return cloneState(readAll()[String(sessionId)]);
  }

  function putState(sessionId, state) {
    if (!sessionId) return emptyState();
    const all = readAll();
    const s = cloneState(state);
    if (!s.used && !s.running && s.elapsedMs <= 0) delete all[String(sessionId)];
    else all[String(sessionId)] = s;
    writeAll(all);
    return s;
  }

  function clearSession(sessionId) {
    if (!sessionId) return;
    const all = readAll();
    delete all[String(sessionId)];
    writeAll(all);
  }

  const PURE = {
    STORE_KEY, emptyState, cloneState, elapsedMs, elapsedSeconds, start, pause, reset, freezeForLog,
    formatLive, formatDuration, readDuration, attachDuration, serializePayload, getState, putState, clearSession,
    setStorage(s) { customStorage = s || null; },
    setNow(fn) { customNow = typeof fn === 'function' ? fn : null; },
    memoryStorage
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PURE;

  const doc = global.document;
  if (!doc || !doc.createElement) return;

  const STOPWATCH = '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/><path d="M9 3h6"/><path d="M12 3v2"/>';
  const PAUSE_ICO = '<rect x="7" y="6" width="3.5" height="12" rx="1"/><rect x="13.5" y="6" width="3.5" height="12" rx="1"/>';
  const PLAY_ICO = '<polygon points="8 6 18 12 8 18 8 6"/>';
  const RESET_ICO = '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>';

  function svg(inner, cls) {
    return '<svg class="' + (cls || 'tt-gt-ic') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  }

  function byId(id) { return doc.getElementById(id); }
  function st() { try { return global.ScoreTracker && ScoreTracker.getState ? ScoreTracker.getState() : null; } catch (_) { return null; } }
  function current() { const s = st(); return s && s.currentGame ? s.currentGame : null; }
  function sessionIdOf(g) { return g ? String(g.sessionId || g.id || '') : ''; }
  function activeView() { const v = doc.querySelector('#app-shell .view.active'); return v ? v.id : ''; }
  function sheetOpen() { return doc.documentElement.classList.contains('tt-sheet-open'); }

  let wrap = null, pill = null, resetBtn = null, tick = 0, lastSid = '', logCleared = false, watching = false;

  function ensureUi() {
    if (wrap) return wrap;
    wrap = doc.createElement('div');
    wrap.id = 'tt-gt';
    wrap.className = 'tt-gt';
    wrap.hidden = true;
    wrap.innerHTML =
      '<button type="button" id="tt-gt-reset" class="tt-gt-reset" hidden aria-label="Reset game timer">' + svg(RESET_ICO) + '</button>' +
      '<button type="button" id="tt-gt-pill" class="tt-gt-pill" aria-label="Start game timer">' +
        svg(STOPWATCH, 'tt-gt-ic tt-gt-watch') +
        '<span class="tt-gt-dot" hidden></span>' +
        '<span class="tt-gt-lbl">Timer</span>' +
      '</button>';
    doc.body.appendChild(wrap);
    pill = byId('tt-gt-pill');
    resetBtn = byId('tt-gt-reset');
    pill.addEventListener('click', onPill);
    resetBtn.addEventListener('click', onReset);
    return wrap;
  }

  function typingNow() {
    const a = doc.activeElement;
    if (!a) return false;
    const tag = a.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || a.isContentEditable;
  }
  function setHidden(el, hide) { if (el && el.hidden !== !!hide) el.hidden = !!hide; }
  function setText(el, text) { if (el && el.textContent !== text) el.textContent = text; }
  function setAttr(el, key, value) { if (el && el.getAttribute(key) !== value) el.setAttribute(key, value); }
  function setStyle(el, prop, value) { if (el && el.style[prop] !== value) el.style[prop] = value; }
  function setVar(el, name, value) {
    if (!el) return;
    if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
  }

  function applyDockTheme() {
    const dock = byId('v262-ctl');
    if (!dock || !wrap) return;
    const cs = global.getComputedStyle(dock);
    ['--v262-surf', '--v262-fg', '--v262-frame', '--v262-acc', '--v262-acc-ink'].forEach((k) => {
      const v = cs.getPropertyValue(k);
      if (v) setVar(wrap, k, v.trim());
    });
  }

  function clearReserve() {
    const root = doc.documentElement;
    if (root.classList.contains('tt-gt-on')) root.classList.remove('tt-gt-on');
    if (root.style.getPropertyValue('--tt-gt-pad')) root.style.removeProperty('--tt-gt-pad');
    if (root.style.getPropertyValue('--tt-gt-view-max')) root.style.removeProperty('--tt-gt-view-max');
    const view = byId('view-active');
    if (view) {
      setStyle(view, 'maxHeight', '');
      setStyle(view, 'overflowY', '');
      setStyle(view, 'overflowX', '');
    }
  }

  function trayReady(tray) {
    if (!tray) return false;
    const dock = byId('v262-ctl');
    if (dock && (dock.hidden || global.getComputedStyle(dock).display === 'none')) return false;
    const r = tray.getBoundingClientRect();
    return r.height > 1 && r.top > 1;
  }

  function reserveBand() {
    const root = doc.documentElement;
    const view = byId('view-active');
    const tray = doc.querySelector('#v262-ctl .v262-ctl-in');
    if (!view || !tray) return;
    if (!root.classList.contains('tt-gt-on')) root.classList.add('tt-gt-on');
    setVar(root, '--tt-gt-pad', '60px');
    // Keyboard / focused score fields: keep the last measured band so iOS visualViewport
    // resizes cannot rewrite the scoring shell height on every keystroke.
    if (typingNow() && root.style.getPropertyValue('--tt-gt-view-max')) {
      setStyle(view, 'overflowX', 'hidden');
      setStyle(view, 'overflowY', 'auto');
      return;
    }
    // Hidden dock (tt-kb-open) reports tray top 0; keep the last good band.
    if (!trayReady(tray) && root.style.getPropertyValue('--tt-gt-view-max')) return;
    const top = Math.max(0, view.getBoundingClientRect().top);
    const trayTop = tray.getBoundingClientRect().top;
    const maxH = Math.max(160, Math.floor(trayTop - 8 - 44 - 20 - top));
    setVar(root, '--tt-gt-view-max', maxH + 'px');
    setStyle(view, 'maxHeight', maxH + 'px');
    setStyle(view, 'overflowX', 'hidden');
    setStyle(view, 'overflowY', 'auto');
  }

  function place() {
    if (!wrap || wrap.hidden) return;
    if (typingNow()) return;
    const tray = doc.querySelector('#v262-ctl .v262-ctl-in');
    if (!tray || !trayReady(tray)) return;
    const r = tray.getBoundingClientRect();
    setStyle(wrap, 'left', Math.round(r.left) + 'px');
    setStyle(wrap, 'right', 'auto');
    setStyle(wrap, 'bottom', Math.round(global.innerHeight - r.top + 8) + 'px');
  }

  function renderPill() {
    ensureUi();
    const g = current();
    const on = activeView() === 'view-active' && !!g && !sheetOpen();
    setHidden(wrap, !on);
    if (!on) { stopTick(); clearReserve(); return; }
    reserveBand();
    applyDockTheme();
    const sid = sessionIdOf(g);
    const s = getState(sid);
    const ms = elapsedMs(s, now());
    const idle = !s.used && ms <= 0 && !s.running;
    const paused = s.used && !s.running;
    wrap.classList.toggle('is-idle', idle);
    wrap.classList.toggle('is-running', !!s.running);
    wrap.classList.toggle('is-paused', paused);
    const lbl = wrap.querySelector('.tt-gt-lbl');
    const dot = wrap.querySelector('.tt-gt-dot');
    const watch = wrap.querySelector('.tt-gt-watch');
    function setWatch(kind, markup) {
      if (!watch) return;
      if (watch.getAttribute('data-ico') === kind) return;
      watch.setAttribute('data-ico', kind);
      watch.innerHTML = markup;
    }
    if (idle) {
      setText(lbl, 'Timer');
      setHidden(dot, true);
      setWatch('stopwatch', STOPWATCH);
      setAttr(pill, 'aria-label', 'Start game timer');
      setHidden(resetBtn, true);
    } else if (s.running) {
      setText(lbl, formatLive(ms));
      setHidden(dot, false);
      setWatch('pause', PAUSE_ICO);
      setAttr(pill, 'aria-label', 'Pause game timer, ' + formatLive(ms));
      setHidden(resetBtn, true);
      startTick();
    } else {
      setText(lbl, formatLive(ms));
      setHidden(dot, true);
      setWatch('play', PLAY_ICO);
      setAttr(pill, 'aria-label', 'Resume game timer, ' + formatLive(ms));
      setHidden(resetBtn, false);
      stopTick();
    }
    place();
  }

  function startTick() {
    if (tick) return;
    tick = global.setInterval(renderPill, 250);
  }
  function stopTick() {
    if (tick) { global.clearInterval(tick); tick = 0; }
  }

  function onPill() {
    const g = current(); if (!g) return;
    const sid = sessionIdOf(g);
    let s = getState(sid);
    if (!s.running && (!s.used || elapsedMs(s, now()) <= 0) && !s.frozen) s = start(s, now());
    else if (s.running) s = pause(s, now());
    else s = start(s, now());
    putState(sid, s);
    renderPill();
  }

  function onReset() {
    const g = current(); if (!g) return;
    putState(sessionIdOf(g), reset());
    renderPill();
  }

  function pauseSession(sid) {
    if (!sid) return;
    const s = getState(sid);
    if (s.running) putState(sid, pause(s, now()));
  }

  function pauseCurrent() {
    const g = current();
    if (g) pauseSession(sessionIdOf(g));
    else if (lastSid) pauseSession(lastSid);
  }

  function freezeCurrent() {
    const g = current(); if (!g) return getState('');
    const sid = sessionIdOf(g);
    const s = freezeForLog(getState(sid), now());
    putState(sid, s);
    logCleared = false;
    renderLogRow();
    renderPill();
    return s;
  }

  function durationForLog() {
    if (logCleared) return 0;
    const g = current();
    const sid = g ? sessionIdOf(g) : lastSid;
    const s = getState(sid);
    if (!s.used) return 0;
    return elapsedSeconds(s, now());
  }

  function attachToRecord(rec) {
    const n = durationForLog();
    attachDuration(rec, n);
    const g = current();
    const sid = lastSid || (g ? sessionIdOf(g) : '') || (rec && (rec.sessionId || rec.id) ? String(rec.sessionId || rec.id) : '');
    if (sid) clearSession(sid);
    logCleared = false;
    return rec;
  }

  function ensureLogRow() {
    const m = byId('v21-end-game-modal'); if (!m) return null;
    let row = byId('tt-gt-log');
    if (row) return row;
    const head = m.querySelector('.v21-modal-head');
    if (!head) return null;
    row = doc.createElement('div');
    row.id = 'tt-gt-log';
    row.className = 'tt-gt-log';
    row.hidden = true;
    row.innerHTML = '<span class="tt-gt-log-txt"></span><button type="button" class="tt-gt-log-clear" id="tt-gt-log-clear">Clear</button>';
    head.insertAdjacentElement('afterend', row);
    byId('tt-gt-log-clear').addEventListener('click', () => {
      logCleared = true;
      const g = current();
      if (g) {
        const s = pause(getState(sessionIdOf(g)), now());
        s.cleared = true;
        putState(sessionIdOf(g), s);
      }
      renderLogRow();
    });
    return row;
  }

  function renderLogRow() {
    const row = ensureLogRow(); if (!row) return;
    const n = durationForLog();
    const show = n > 0;
    row.hidden = !show;
    if (!show) return;
    const txt = row.querySelector('.tt-gt-log-txt');
    if (txt) txt.innerHTML = svg(STOPWATCH, 'tt-gt-ic') + '<span>Game duration: ' + formatDuration(n) + '</span>';
  }

  function chipHtml(rec) {
    const n = readDuration(rec);
    if (n <= 0) return '';
    const label = formatDuration(n);
    return '<span class="tt-gt-chip" title="Game duration ' + label + '">' + svg(STOPWATCH, 'tt-gt-ic tt-gt-chip-ic') + '<span>' + label + '</span></span>';
  }

  function lookupDuration(rec) {
    let n = readDuration(rec);
    if (n > 0) return n;
    try {
      const s = st();
      const hist = (s && s.history) || [];
      const ids = [rec && rec.id, rec && rec.sharedGameId, rec && rec.client_game_id].filter(Boolean).map(String);
      for (let i = 0; i < hist.length; i++) {
        const h = hist[i]; if (!h) continue;
        const hid = [h.id, h.sharedGameId, h.client_game_id].filter(Boolean).map(String);
        if (ids.some((id) => hid.indexOf(id) >= 0)) {
          n = readDuration(h);
          if (n > 0) return n;
        }
      }
    } catch (_) {}
    return 0;
  }

  function decorateHistory() {
    doc.querySelectorAll('.v27-hl-card').forEach((card) => {
      if (card.querySelector('.tt-gt-chip')) return;
      const id = card.getAttribute('data-game-id') || '';
      const shared = card.getAttribute('data-shared-id') || '';
      const n = lookupDuration({ id: id, sharedGameId: shared });
      if (n <= 0) return;
      const dt = card.querySelector('.v27-hl-dt');
      if (dt) dt.insertAdjacentHTML('beforeend', chipHtml({ duration_seconds: n }));
    });
  }

  function decorateDetailFromRecord(root, rec) {
    const host = root || byId('v26-hist-sheet');
    if (!host) return;
    const head = host.querySelector('.v26-hist-head-txt') || host.querySelector('.v26-hist-head');
    if (!head) return;
    const old = head.querySelector('.tt-gt-chip');
    if (old) old.remove();
    const n = lookupDuration(rec);
    if (n <= 0) return;
    const sub = head.querySelector('.v26-hist-sub') || head;
    sub.insertAdjacentHTML('beforeend', ' ' + chipHtml({ duration_seconds: n }));
  }

  function onLogOpen() {
    freezeCurrent();
    renderLogRow();
  }

  function sync() {
    const g = current();
    const sid = sessionIdOf(g);
    const onActive = activeView() === 'view-active' && !!g;
    if (lastSid && (!onActive || (sid && sid !== lastSid))) pauseSession(lastSid);
    if (onActive) lastSid = sid;
    renderPill();
    decorateHistory();
    const sheet = byId('v26-hist-sheet');
    if (sheet && !sheet.hidden) {
      try {
        const E = global.TallyItV26HistoryEngine;
        const id = sheet.getAttribute('data-game-id') || '';
        let rec = null;
        if (id && E && E.local) rec = E.local(id);
        if (!rec && E && E.entries) rec = (E.entries() || []).find((x) => String(x.id) === String(id) || String(x.sharedGameId || '') === String(id));
        if (rec) decorateDetailFromRecord(sheet, rec);
      } catch (_) {}
    }
  }

  function watchLog() {
    const m = byId('v21-end-game-modal');
    if (!m || watching) return;
    watching = true;
    let was = !m.hidden;
    new MutationObserver(() => {
      const open = !m.hidden;
      if (open && !was) onLogOpen();
      was = open;
      sync();
    }).observe(m, { attributes: true, attributeFilter: ['hidden', 'class'] });
  }

  function patchHistoryDetail() {
    const H = global.TallyItV26History;
    if (!H || H.__ttGt) return;
    H.__ttGt = true;
    const open = H.open;
    if (typeof open === 'function') {
      H.open = function () {
        const r = open.apply(this, arguments);
        const finish = () => {
          try {
            const E = global.TallyItV26HistoryEngine;
            const id = arguments[0];
            let rec = null;
            if (E && E.local) rec = E.local(id);
            if (!rec && E && E.entries) rec = (E.entries() || []).find((x) => String(x.id) === String(id) || String(x.sharedGameId) === String(id));
            decorateDetailFromRecord(byId('v26-hist-sheet'), rec || { id: id });
          } catch (_) {}
        };
        if (r && typeof r.then === 'function') return r.then((v) => { finish(); return v; });
        finish();
        return r;
      };
    }
  }

  function init() {
    ensureUi();
    watchLog();
    patchHistoryDetail();
    const shell = byId('app-shell');
    if (shell) new MutationObserver(sync).observe(shell, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    let sheetWas = sheetOpen();
    new MutationObserver(() => {
      const open = sheetOpen();
      if (open === sheetWas) return;
      sheetWas = open;
      sync();
    }).observe(doc.documentElement, { attributes: true, attributeFilter: ['class'] });
    doc.addEventListener('click', () => { global.setTimeout(sync, 0); }, true);
    global.addEventListener('resize', sync);
    global.addEventListener('pageshow', sync);
    doc.addEventListener('visibilitychange', () => { renderPill(); });
    const hist = byId('history-list');
    if (hist) new MutationObserver(decorateHistory).observe(hist, { childList: true, subtree: true });
    const feed = byId('soc-panel-feed');
    if (feed) new MutationObserver(decorateHistory).observe(feed, { childList: true, subtree: true });
    global.setInterval(sync, 1000);
    sync();
  }

  const api = Object.assign({}, PURE, {
    render: renderPill, pauseCurrent, freezeCurrent, durationForLog, attachToRecord, chipHtml, lookupDuration,
    decorateHistory, decorateDetailFromRecord, clearSession, sync
  });
  global.TallyItGameTimer = api;
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);

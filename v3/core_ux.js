/* TallyIt v95 core usage polish: last night's crew, saved recent names,
   non-destructive setup removal, and + Name pills. Pure helpers export for Node. */
(function (global) {
  'use strict';

  const INSTALL_KEY = 'tt_install_tip_dismissed';

  function lc(v) { return String(v == null ? '' : v).trim().toLowerCase(); }
  function clean(v) { return String(v == null ? '' : v).trim(); }

  function nameOf(p) {
    if (p == null) return '';
    if (typeof p === 'string') return clean(p);
    return clean(p.name || p.display_name || p.displayName);
  }

  function flattenPlayers(list) {
    const out = [];
    const seen = new Set();
    (Array.isArray(list) ? list : []).forEach((p) => {
      if (p && typeof p === 'object') {
        const team = p.partners || p.members;
        if (Array.isArray(team) && team.length) {
          team.forEach((m) => {
            const n = nameOf(m);
            const k = lc(n);
            if (n && !seen.has(k)) { seen.add(k); out.push(n); }
          });
          return;
        }
      }
      const n = nameOf(p);
      const k = lc(n);
      if (n && !seen.has(k)) { seen.add(k); out.push(n); }
    });
    return out;
  }

  function stampOf(rec) {
    const n = Date.parse((rec && (rec.endTime || rec.startTime || rec.created_at)) || 0);
    return Number.isFinite(n) ? n : 0;
  }

  function lastNightCrew(history) {
    if (!Array.isArray(history) || !history.length) return [];
    let rec = history[0];
    let best = stampOf(rec);
    history.forEach((g) => {
      const t = stampOf(g);
      if (t > best) { best = t; rec = g; }
    });
    return flattenPlayers(rec && (rec.players || rec.participants || rec.game_participants));
  }

  function lastNightCrewView(opts) {
    opts = opts || {};
    const names = lastNightCrew(opts.history);
    const current = new Set((opts.currentNames || []).map(lc).filter(Boolean));
    const missing = names.filter((n) => !current.has(lc(n)));
    const show = names.length > 0 && missing.length > 0;
    return {
      show: show,
      names: names,
      missing: missing,
      label: "LAST NIGHT'S CREW · 1 TAP",
      subtitle: names.join(', '),
      action: 'Add all'
    };
  }

  function fillLastNightCrew(opts) {
    opts = opts || {};
    const max = opts.maxPlayers > 0 ? opts.maxPlayers : Infinity;
    const out = [];
    const seen = new Set();
    (opts.currentNames || []).forEach((n) => {
      const name = clean(n);
      const k = lc(name);
      if (name && !seen.has(k) && out.length < max) { seen.add(k); out.push(name); }
    });
    (opts.crew || []).forEach((n) => {
      const name = clean(n);
      const k = lc(name);
      if (name && !seen.has(k) && out.length < max) { seen.add(k); out.push(name); }
    });
    return out;
  }

  function removeFromSetup(opts) {
    opts = opts || {};
    const name = lc(opts.name);
    return {
      saved: (opts.saved || []).slice(),
      setup: (opts.setup || []).filter((n) => lc(n) !== name)
    };
  }

  function forgetSavedName(opts) {
    opts = opts || {};
    const name = lc(opts.name);
    return {
      saved: (opts.saved || []).filter((n) => lc(n) !== name),
      setup: (opts.setup || []).filter((n) => lc(n) !== name)
    };
  }

  function recentNamePills(opts) {
    opts = opts || {};
    const current = new Set((opts.currentNames || []).map(lc).filter(Boolean));
    const out = [];
    const seen = new Set();
    (opts.saved || []).forEach((n) => {
      const name = clean(n);
      const k = lc(name);
      if (!name || seen.has(k) || current.has(k)) return;
      seen.add(k);
      out.push(name);
    });
    return out;
  }

  function freshSetupGuests(opts) {
    opts = opts || {};
    const self = lc(opts.selfName);
    const unseated = [];
    const seen = new Set();
    (opts.saved || []).forEach((n) => {
      const name = clean(n);
      const k = lc(name);
      if (!name || seen.has(k) || (self && k === self)) return;
      seen.add(k);
      unseated.push(name);
    });
    return { seatedGuests: [], unseatedGuests: unseated };
  }

  function addRecentName(opts) {
    opts = opts || {};
    const saved = (opts.saved || []).slice();
    const setup = (opts.setup || []).slice();
    const name = clean(opts.name);
    const max = opts.maxPlayers > 0 ? opts.maxPlayers : Infinity;
    if (!name) return { saved: saved, setup: setup, blocked: false };
    if (setup.length >= max && !setup.some((n) => lc(n) === lc(name))) {
      return { saved: saved, setup: setup, blocked: true };
    }
    if (!saved.some((n) => lc(n) === lc(name))) saved.push(name);
    if (!setup.some((n) => lc(n) === lc(name))) setup.push(name);
    return { saved: saved, setup: setup, blocked: false };
  }

  function isStandalone(opts) {
    opts = opts || {};
    if (opts.standalone === true || opts.displayModeStandalone === true) return true;
    if (opts.navigatorStandalone === true) return true;
    return false;
  }

  function shouldShowInstallTip(opts) {
    opts = opts || {};
    if (isStandalone(opts)) return false;
    if (!(opts.gamesLogged >= 1)) return false;
    if (opts.dismissed) return false;
    if (opts.view && opts.view !== 'view-new') return false;
    if (opts.setupStep && opts.setupStep !== 'choose') return false;
    return true;
  }

  function isIosDevice(ua, nav) {
    const s = String(ua || '');
    if (/iPhone|iPad|iPod/i.test(s)) return true;
    if (nav && /Macintosh/i.test(s) && Number(nav.maxTouchPoints) > 1) return true;
    return false;
  }

  function installTipCopy(opts) {
    opts = opts || {};
    const Nav = global.TallyItV116 || (typeof require === 'function' ? (function () { try { return require('./v116_setup_nav.js'); } catch (_) { return null; } })() : null);
    if (Nav && typeof Nav.installTipCopy === 'function' && (opts.env || opts.ua || opts.standalone || opts.forceEnv)) {
      return Nav.installTipCopy(opts);
    }
    return {
      title: 'Keep TallyIt on your Home Screen',
      subtitle: 'Opens full screen, like an app. Takes a few seconds.',
      steps: [
        'Tap Share at the bottom of Safari',
        'Choose Add to Home Screen',
        'Tap Add'
      ],
      installLabel: opts.canPrompt && !opts.ios ? 'Install TallyIt' : '',
      dismissLabel: 'Not now',
      footnote: 'On Android Chrome: menu ⋮ then Add to Home screen'
    };
  }

  const PURE = {
    INSTALL_KEY, lastNightCrew, lastNightCrewView, fillLastNightCrew,
    removeFromSetup, forgetSavedName, recentNamePills, addRecentName, freshSetupGuests,
    shouldShowInstallTip, installTipCopy, isIosDevice, flattenPlayers
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = PURE;

  const doc = global.document;
  if (!doc || !doc.createElement) return;

  const STYLE_ID = 'tt-core-ux-css';
  const CSS = [
    '#view-new[data-v21-step="setup"] #setup-screen{padding-bottom:8px}',
    '#setup-last-night{margin:12px 0 0}',
    '#setup-last-night[hidden],#setup-recent-wrap[hidden],#setup-recent-pills[hidden]{display:none!important}',
    '.tt-crew-card{display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;padding:12px;border-radius:16px;',
    'border:1.5px solid #2b7a73;background:#e6f3f0;color:#162235}',
    '#setup-screen[data-tt-setup-tone="dark"] .tt-crew-card{border-color:#3ca69c;background:rgba(29,122,114,.22);color:#f4f1ea}',
    '.tt-crew-copy{flex:1;min-width:0}',
    '.tt-crew-label{display:block;font-size:11px;font-weight:700;line-height:1.3;letter-spacing:.06em;text-transform:uppercase;color:#1d6f67}',
    '#setup-screen[data-tt-setup-tone="dark"] .tt-crew-label{color:#7de0d5}',
    '.tt-crew-sub{display:block;margin-top:4px;font-size:15px;font-weight:700;line-height:1.35;color:#162235;overflow-wrap:anywhere}',
    '#setup-screen[data-tt-setup-tone="dark"] .tt-crew-sub{color:#f4f1ea}',
    '.tt-crew-add{flex:none;min-width:44px;min-height:44px;padding:0 14px;border-radius:12px;border:0;cursor:pointer;',
    'background:#1d6f67;color:#ffffff;font-size:14px;font-weight:700;line-height:1}',
    '#setup-recent-wrap{margin:14px 0 4px}',
    '.tt-recent-label{margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#4d6066}',
    '#setup-screen[data-tt-setup-tone="dark"] .tt-recent-label{color:#b8ccd0}',
    '#setup-recent-pills{display:flex;flex-wrap:wrap;gap:8px;margin:0}',
    '.tt-recent-pill{display:inline-flex;align-items:center;gap:2px;min-height:44px;padding:0 4px 0 12px;border-radius:999px;',
    'border:1.5px dashed #8a9b9e;background:#fdfbf7;color:#162235;font-size:14px;font-weight:700;line-height:1}',
    '#setup-screen[data-tt-setup-tone="dark"] .tt-recent-pill{background:rgba(255,255,255,.06);color:#f4f1ea;border-color:#8a9b9e}',
    '.tt-recent-pill button{min-width:44px;min-height:44px;border:0;background:transparent;color:inherit;cursor:pointer;font:inherit}',
    '.tt-recent-add{padding:0 8px 0 0}',
    '.tt-recent-plus{color:#1d6f67;margin-right:4px}',
    '#setup-screen[data-tt-setup-tone="dark"] .tt-recent-plus{color:#7de0d5}',
    '.tt-recent-forget{opacity:.86;font-size:18px;font-weight:600;color:#4d5a68}',
    '#setup-screen[data-tt-setup-tone="dark"] .tt-recent-forget{color:#b8ccd0}'
  ].join('');

  function ensureCss() {
    if (doc.getElementById(STYLE_ID)) return;
    const s = doc.createElement('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    doc.head.appendChild(s);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function currentSetupNames() {
    try {
      const chips = doc.querySelectorAll('#player-chips .player-chip');
      const names = [];
      chips.forEach((c) => {
        const ident = c.querySelector('.seat-identity');
        const clone = (ident || c).cloneNode(true);
        clone.querySelectorAll('button').forEach((b) => b.remove());
        const t = clean(clone.textContent).replace(/\bYou\b/g, '').trim();
        if (t) names.push(t);
      });
      return names;
    } catch (_) { return []; }
  }

  function savedNames() {
    try {
      const st = global.ScoreTracker && ScoreTracker.getState && ScoreTracker.getState();
      return (st && st.players) || [];
    } catch (_) { return []; }
  }

  function historyList() {
    try {
      const st = global.ScoreTracker && ScoreTracker.getState && ScoreTracker.getState();
      return (st && st.history) || [];
    } catch (_) { return []; }
  }

  function gameLimits() {
    try {
      const setup = global.ScoreTracker && ScoreTracker.getSetup && ScoreTracker.getSetup();
      const games = (global.ScoreTracker && ScoreTracker.GAMES) || [];
      const g = games.find((x) => x.id === (setup && setup.game)) || {};
      return { min: g.minPlayers || 0, max: g.maxPlayers || 0 };
    } catch (_) { return { min: 0, max: 0 }; }
  }

  function setupTone() {
    const screen = doc.getElementById('setup-screen');
    if (!screen) return 'light';
    const raw = (getComputedStyle(screen).getPropertyValue('--st-card') || '').trim();
    let r = 245, g = 241, b = 228;
    const rgb = String(raw).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    const hex = String(raw).match(/#([0-9a-f]{6})/i);
    if (rgb) { r = Number(rgb[1]); g = Number(rgb[2]); b = Number(rgb[3]); }
    else if (hex) { r = parseInt(hex[1].slice(0, 2), 16); g = parseInt(hex[1].slice(2, 4), 16); b = parseInt(hex[1].slice(4, 6), 16); }
    const y = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return y < 0.45 ? 'dark' : 'light';
  }

  function renderSetupExtras() {
    ensureCss();
    const screen = doc.getElementById('setup-screen');
    if (screen) screen.setAttribute('data-tt-setup-tone', setupTone());
    const crewHost = doc.getElementById('setup-last-night');
    const pillHost = doc.getElementById('setup-recent-pills');
    const recentWrap = doc.getElementById('setup-recent-wrap');
    if (!crewHost && !pillHost) return;
    const current = currentSetupNames();
    const view = lastNightCrewView({ history: historyList(), currentNames: current });
    if (crewHost) {
      if (!view.show) {
        crewHost.hidden = true;
        crewHost.innerHTML = '';
      } else {
        crewHost.hidden = false;
        crewHost.innerHTML = '<div class="tt-crew-card" role="group" aria-label="' + esc(view.label) + '">'
          + '<div class="tt-crew-copy"><span class="tt-crew-label">' + esc(view.label) + '</span>'
          + '<span class="tt-crew-sub">' + esc(view.subtitle) + '</span></div>'
          + '<button type="button" class="tt-crew-add" data-tt-crew-add="1">' + esc(view.action) + '</button></div>';
      }
    }
    if (pillHost) {
      const self = (() => { try { return ScoreTracker.getState().selfPlayer; } catch (_) { return null; } })();
      const hide = new Set(current.map(lc));
      if (self && self.name) hide.add(lc(self.name));
      const pills = recentNamePills({ saved: savedNames(), currentNames: Array.from(hide) });
      if (!pills.length) {
        pillHost.hidden = true;
        pillHost.innerHTML = '';
        if (recentWrap) recentWrap.hidden = true;
      } else {
        pillHost.hidden = false;
        if (recentWrap) recentWrap.hidden = false;
        pillHost.innerHTML = pills.map((n) => '<span class="tt-recent-pill">'
          + '<button type="button" class="tt-recent-add" data-tt-recent-add="' + esc(n) + '"><span class="tt-recent-plus">+</span>' + esc(n) + '</button>'
          + '<button type="button" class="tt-recent-forget" data-tt-recent-forget="' + esc(n) + '" aria-label="Forget ' + esc(n) + '">×</button>'
          + '</span>').join('');
      }
    }
  }

  function onClick(e) {
    const addCrew = e.target && e.target.closest && e.target.closest('[data-tt-crew-add]');
    if (addCrew) {
      e.preventDefault();
      if (typeof global.applyLastNightCrew === 'function') global.applyLastNightCrew();
      return;
    }
    const add = e.target && e.target.closest && e.target.closest('[data-tt-recent-add]');
    if (add) {
      e.preventDefault();
      const name = add.getAttribute('data-tt-recent-add');
      if (typeof global.addRecentSavedPlayer === 'function') global.addRecentSavedPlayer(name);
      return;
    }
    const forget = e.target && e.target.closest && e.target.closest('[data-tt-recent-forget]');
    if (forget) {
      e.preventDefault();
      const name = forget.getAttribute('data-tt-recent-forget');
      if (typeof global.forgetSavedPlayer === 'function') global.forgetSavedPlayer(name);
    }
  }

  function init() {
    ensureCss();
    doc.addEventListener('click', onClick);
    renderSetupExtras();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();

  global.TallyItCoreUx = Object.assign({ renderSetupExtras: renderSetupExtras, gameLimits: gameLimits }, PURE);
})(typeof window !== 'undefined' ? window : globalThis);

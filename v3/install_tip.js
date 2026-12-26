/* TallyIt v95 dismissible Add to Home Screen tip. Play screen only.
   Never shown in standalone / installed display mode. No game art. */
(function (global) {
  'use strict';

  const UX = global.TallyItCoreUx || (typeof require === 'function' ? require('./core_ux.js') : null);
  if (typeof module !== 'undefined' && module.exports && (!global.document || !global.document.createElement)) {
    module.exports = UX;
    return;
  }

  const doc = global.document;
  if (!doc || !doc.createElement || !UX) return;

  const KEY = UX.INSTALL_KEY || 'tt_install_tip_dismissed';
  let deferredPrompt = null;
  let sheet = null;

  const IC_SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
  const IC_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/></svg>';
  const IC_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
  const STEP_ICONS = [IC_SHARE, IC_PLUS, IC_CHECK];

  const CSS = [
    '#tt-install-tip{position:fixed;inset:0;z-index:80;display:flex;align-items:flex-end;justify-content:center}',
    '#tt-install-tip[hidden]{display:none!important}',
    '#tt-install-tip .tt-install-scrim{position:absolute;inset:0;background:rgba(8,12,16,.55)}',
    '#tt-install-tip .tt-install-sheet{position:relative;z-index:1;width:100%;max-width:480px;box-sizing:border-box;',
    'background:#f6f1e7;color:#162235;border-radius:24px 24px 0 0;padding:10px 16px calc(16px + var(--tt-sab,0px));',
    'box-shadow:0 -12px 32px rgba(8,12,16,.28)}',
    '#tt-install-tip .tt-install-handle{width:36px;height:4px;border-radius:999px;background:#d4cbbd;margin:2px auto 12px}',
    '#tt-install-tip .tt-install-head{display:flex;align-items:flex-start;gap:10px;margin:0 0 14px}',
    '#tt-install-tip .tt-install-icon{width:44px;height:44px;border-radius:12px;background:#131b2c;flex:none;object-fit:cover}',
    '#tt-install-tip .tt-install-copy{flex:1;min-width:0}',
    '#tt-install-tip h2{margin:0;font-size:16px;font-weight:700;line-height:1.3;color:#162235}',
    '#tt-install-tip .tt-install-sub{margin:4px 0 0;font-size:13px;font-weight:600;line-height:1.35;color:#5a6470}',
    '#tt-install-tip .tt-install-x{flex:none;width:44px;height:44px;border:0;border-radius:50%;background:#e8e1d3;color:#2c3849;font-size:20px;cursor:pointer}',
    '#tt-install-tip .tt-install-step{display:flex;align-items:center;gap:10px;margin:0 0 8px;padding:12px 14px;border-radius:14px;',
    'background:#fcfaf5;border:1px solid #e6dfd2}',
    '#tt-install-tip .tt-install-num{width:26px;height:26px;border-radius:50%;background:#1d6f67;color:#fff;font-size:13px;font-weight:700;',
    'display:inline-flex;align-items:center;justify-content:center;flex:none}',
    '#tt-install-tip .tt-install-step p{margin:0;flex:1;min-width:0;font-size:14px;font-weight:600;line-height:1.35;color:#162235}',
    '#tt-install-tip .tt-install-step strong{font-weight:700}',
    '#tt-install-tip .tt-install-glyph{width:32px;height:32px;border-radius:8px;background:#e6f3f0;color:#1d6f67;display:inline-flex;align-items:center;justify-content:center;flex:none}',
    '#tt-install-tip .tt-install-glyph svg{width:18px;height:18px}',
    '#tt-install-tip .tt-install-later{display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;margin-top:8px;',
    'border:0;border-radius:14px;background:#e8e1d3;color:#162235;font-size:15px;font-weight:700;cursor:pointer}',
    '#tt-install-tip .tt-install-go{display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;margin-top:8px;',
    'border:0;border-radius:14px;background:#1d6f67;color:#fff;font-size:15px;font-weight:700;cursor:pointer}',
    '#tt-install-tip .tt-install-foot{margin:10px 0 0;text-align:center;font-size:12px;font-weight:600;line-height:1.4;color:#5a6470}',
    '@media (min-width:700px){#tt-install-tip{align-items:center;padding:24px}',
    '#tt-install-tip .tt-install-sheet{border-radius:24px;padding:16px 18px 18px;max-width:420px}}'
  ].join('');

  function ensureCss() {
    if (doc.getElementById('tt-install-tip-css')) return;
    const s = doc.createElement('style');
    s.id = 'tt-install-tip-css';
    s.textContent = CSS;
    doc.head.appendChild(s);
  }

  function dismissed() {
    try { return localStorage.getItem(KEY) === '1'; } catch (_) { return false; }
  }
  function setDismissed() {
    try { localStorage.setItem(KEY, '1'); } catch (_) {}
  }

  function standaloneNow() {
    try {
      if (global.navigator && global.navigator.standalone === true) return true;
      if (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (_) {}
    return false;
  }

  function gamesLogged() {
    try {
      const st = global.ScoreTracker && ScoreTracker.getState && ScoreTracker.getState();
      return ((st && st.history) || []).length;
    } catch (_) { return 0; }
  }

  function playScreen() {
    const v = doc.querySelector('#app-shell .view.active');
    const view = v ? v.id : '';
    let step = '';
    try { step = ScoreTracker.getSetup().step; } catch (_) { step = ''; }
    return { view: view, setupStep: step };
  }

  let openedFromMenu = false;

  function hide() {
    if (!openedFromMenu) setDismissed();
    openedFromMenu = false;
    if (sheet) sheet.hidden = true;
  }

  function closeMenus() {
    const Nav = global.TallyItV116;
    if (Nav && typeof Nav.closeOpenMenus === 'function') Nav.closeOpenMenus(doc);
    else {
      try { if (typeof global.closeHeaderMenu === 'function') global.closeHeaderMenu(); } catch (_) {}
    }
  }

  function currentCopy() {
    const Nav = global.TallyItV116;
    const ua = (global.navigator && navigator.userAgent) || '';
    if (Nav && typeof Nav.installTipCopy === 'function') {
      return Nav.installTipCopy({
        ua: ua,
        nav: global.navigator,
        standalone: standaloneNow(),
        canPrompt: !!deferredPrompt
      });
    }
    const ios = UX.isIosDevice(ua, global.navigator);
    return UX.installTipCopy({ ios: ios, canPrompt: !!deferredPrompt });
  }

  function ensureSheet() {
    if (sheet && doc.body.contains(sheet)) return sheet;
    sheet = doc.createElement('div');
    sheet.id = 'tt-install-tip';
    sheet.hidden = true;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', 'tt-install-tip-title');
    doc.body.appendChild(sheet);
    sheet.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-tt-install-x]') || t.closest('[data-tt-install-later]') || t.closest('[data-tt-install-scrim]')) {
        hide();
      } else if (t.closest('[data-tt-install-go]') && deferredPrompt) {
        const ev = deferredPrompt;
        deferredPrompt = null;
        Promise.resolve(ev.prompt()).then(() => ev.userChoice).then(() => hide()).catch(() => {});
      }
    });
    return sheet;
  }

  function stepHtml(text, i) {
    const safe = String(text || '').replace(/Share|Add to Home Screen|Add/g, (m) => '<strong>' + m + '</strong>');
    return '<div class="tt-install-step"><span class="tt-install-num">' + (i + 1) + '</span>'
      + '<p>' + safe + '</p>'
      + '<span class="tt-install-glyph">' + (STEP_ICONS[i] || IC_CHECK) + '</span></div>';
  }

  function paint(copy) {
    ensureCss();
    const root = ensureSheet();
    const steps = (copy.steps || []).map(stepHtml).join('');
    const note = copy.installedNote ? '<p class="tt-install-note">' + copy.installedNote + '</p>' : '';
    const foot = copy.footnote ? '<p class="tt-install-foot">' + copy.footnote + '</p>' : '';
    root.innerHTML = '<div class="tt-install-scrim" data-tt-install-scrim="1"></div>'
      + '<div class="tt-install-sheet">'
      + '<div class="tt-install-handle" aria-hidden="true"></div>'
      + '<div class="tt-install-head">'
      + '<img class="tt-install-icon" src="assets/icons/apple-touch-icon.png" alt="" width="44" height="44">'
      + '<div class="tt-install-copy"><h2 id="tt-install-tip-title">' + copy.title + '</h2>'
      + '<p class="tt-install-sub">' + copy.subtitle + '</p></div>'
      + '<button type="button" class="tt-install-x" data-tt-install-x="1" aria-label="Close">×</button>'
      + '</div>'
      + note
      + steps
      + (copy.installLabel ? '<button type="button" class="tt-install-go" data-tt-install-go="1">' + copy.installLabel + '</button>' : '')
      + '<button type="button" class="tt-install-later" data-tt-install-later="1">' + copy.dismissLabel + '</button>'
      + foot
      + '</div>';
    root.hidden = false;
  }

  function render() {
    const root = ensureSheet();
    if (openedFromMenu) { paint(currentCopy()); return; }
    const screen = playScreen();
    const show = UX.shouldShowInstallTip({
      standalone: standaloneNow(),
      navigatorStandalone: !!(global.navigator && global.navigator.standalone),
      gamesLogged: gamesLogged(),
      dismissed: dismissed(),
      view: screen.view,
      setupStep: screen.setupStep
    });
    if (!show) { root.hidden = true; return; }
    const menu = doc.getElementById('v20-header-menu');
    if (menu && !menu.hidden) return;
    paint(currentCopy());
  }

  function open() {
    closeMenus();
    openedFromMenu = true;
    paint(currentCopy());
  }

  global.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    render();
  });
  global.addEventListener('appinstalled', () => { hide(); });

  function kick() { try { render(); } catch (_) {} }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', kick);
  else kick();
  doc.addEventListener('click', () => { setTimeout(kick, 0); }, true);
  global.addEventListener('pageshow', kick);

  global.TallyItInstallTip = { render: render, open: open, dismissed: dismissed };
})(typeof window !== 'undefined' ? window : globalThis);

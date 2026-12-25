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

  const CSS = [
    '#tt-install-tip{position:fixed;left:50%;transform:translateX(-50%);z-index:70;width:min(420px,calc(100% - 24px));',
    'bottom:calc(var(--tt-nav-h,64px) + var(--tt-sab,0px) + 12px);box-sizing:border-box;padding:14px 14px 12px;border-radius:16px;',
    'background:#14161b;color:#f4f1ea;border:1px solid rgba(244,241,234,.22);box-shadow:0 12px 28px rgba(0,0,0,.35)}',
    '#tt-install-tip[hidden]{display:none!important}',
    '#tt-install-tip h2{margin:0 36px 8px 0;font-size:16px;font-weight:700;line-height:1.3;color:#f4f1ea}',
    '#tt-install-tip ol{margin:0 0 12px;padding:0 0 0 22px;color:#f4f1ea;font-size:14px;font-weight:600;line-height:1.45}',
    '#tt-install-tip .tt-install-actions{display:flex;gap:8px}',
    '#tt-install-tip button{min-height:44px;min-width:44px;border-radius:12px;font-size:14px;font-weight:700;cursor:pointer}',
    '#tt-install-tip .tt-install-go{flex:1;border:0;background:#d4a853;color:#0c0d10}',
    '#tt-install-tip .tt-install-later{flex:1;border:1px solid rgba(244,241,234,.4);background:transparent;color:#f4f1ea}',
    '#tt-install-tip .tt-install-x{position:absolute;top:6px;right:6px;border:0;background:transparent;color:#f4f1ea;font-size:20px}'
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

  function ensureSheet() {
    if (sheet && doc.body.contains(sheet)) return sheet;
    sheet = doc.createElement('div');
    sheet.id = 'tt-install-tip';
    sheet.hidden = true;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-labelledby', 'tt-install-tip-title');
    doc.body.appendChild(sheet);
    sheet.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-tt-install-x]') || t.closest('[data-tt-install-later]')) {
        setDismissed();
        sheet.hidden = true;
      } else if (t.closest('[data-tt-install-go]') && deferredPrompt) {
        const ev = deferredPrompt;
        deferredPrompt = null;
        Promise.resolve(ev.prompt()).then(() => ev.userChoice).then(() => {
          setDismissed();
          sheet.hidden = true;
        }).catch(() => {});
      }
    });
    return sheet;
  }

  function render() {
    ensureCss();
    const root = ensureSheet();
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
    const ios = UX.isIosDevice(global.navigator && navigator.userAgent, global.navigator);
    const copy = UX.installTipCopy({ ios: ios, canPrompt: !!deferredPrompt });
    const steps = (copy.steps || []).map((s) => '<li>' + s + '</li>').join('');
    root.innerHTML = '<button type="button" class="tt-install-x" data-tt-install-x="1" aria-label="Close">×</button>'
      + '<h2 id="tt-install-tip-title">' + copy.title + '</h2>'
      + (steps ? '<ol>' + steps + '</ol>' : '')
      + '<div class="tt-install-actions">'
      + (copy.installLabel ? '<button type="button" class="tt-install-go" data-tt-install-go="1">' + copy.installLabel + '</button>' : '')
      + '<button type="button" class="tt-install-later" data-tt-install-later="1">' + copy.dismissLabel + '</button>'
      + '</div>';
    root.hidden = false;
  }

  global.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    render();
  });
  global.addEventListener('appinstalled', () => { setDismissed(); if (sheet) sheet.hidden = true; });

  function kick() { try { render(); } catch (_) {} }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', kick);
  else kick();
  doc.addEventListener('click', () => { setTimeout(kick, 0); }, true);
  global.addEventListener('pageshow', kick);

  global.TallyItInstallTip = { render: render, dismissed: dismissed };
})(typeof window !== 'undefined' ? window : globalThis);

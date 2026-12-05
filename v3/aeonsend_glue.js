/* Aeon's End: UI glue (UI-owned, thin). The engine owns the Play entry, createGame at Start, finish and dock Undo (Scoring, fd1b16e).
   This file only does what the engine leaves to the UI, through public hooks:
   1. Score screen: body.theme-aeonsend while an Aeon's End game is open on #view-active, and AeonsEndUI mounts the board.
   2. Setup: #setup-screen.setup-theme-aeonsend (never body.theme-*) while Aeon's End is the selected game, and AeonsEndUI renders the steps. */
(function (global) {
  'use strict';
  var doc = global.document, KEY = 'aeonsend';
  function ST() { return global.ScoreTracker || null; }
  var busy = false;
  function sync() {
    if (busy) return; busy = true;
    try {
      var st = ST(), UI = global.AeonsEndUI; if (!st || !UI) return;
      var s = st.getState(), g = s.currentGame, view = doc.getElementById('view-active');
      var on = !!(g && g.type === KEY && view && view.classList.contains('active'));
      if (doc.body.classList.contains('theme-' + KEY) !== on) doc.body.classList.toggle('theme-' + KEY, on);
      if (on) { UI.mount(g); var meta = doc.querySelector('meta[name="theme-color"]'); if (meta && meta.getAttribute('content') !== '#0e0c0a') meta.setAttribute('content', '#0e0c0a'); }
      else if (doc.getElementById('ae-board')) UI.unmount();
      var scr = doc.getElementById('setup-screen'), step = doc.getElementById('v21-setup-step'), su = st.getSetup ? st.getSetup() : {};
      var son = !!(scr && step && !step.hidden && su.game === KEY && su.step === 'setup');
      if (scr) {
        if (son && !scr.classList.contains('setup-theme-' + KEY)) {
          Array.prototype.slice.call(scr.classList).forEach(function (c) { if (c.indexOf('setup-theme-') === 0) scr.classList.remove(c); });
          scr.classList.add('setup-theme-' + KEY); scr.dataset.game = KEY;
        } else if (!son && scr.classList.contains('setup-theme-' + KEY)) scr.classList.remove('setup-theme-' + KEY);
      }
      if (son) UI.renderSetup(); else UI.clearSetup();
    } finally { busy = false; }
  }
  function start() {
    var mo = new MutationObserver(function () { global.requestAnimationFrame ? global.requestAnimationFrame(sync) : sync(); });
    ['view-active', 'setup-screen', 'v21-setup-step'].forEach(function (id) { var e = doc.getElementById(id); if (e) mo.observe(e, { attributes: true, attributeFilter: ['class', 'hidden'] }); });
    var chips = doc.getElementById('player-chips'); if (chips) mo.observe(chips, { childList: true, subtree: true });
    doc.addEventListener('change', function (e) { if (e.target && e.target.closest && e.target.closest('#player-chips')) sync(); });
    sync();
  }
  if (doc) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start, { once: true }); else start(); }
  global.AeonsEndGlue = { sync: sync };
})(typeof window !== 'undefined' ? window : globalThis);

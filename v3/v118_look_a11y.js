/* TallyIt v118 — Look, Accessibility & Checks.
   Shared helpers: delete-account visibility, Yahtzee sheet Escape/focus trap,
   header-button backing after scroll. No emoji, no blur. */
(function (global) {
  'use strict';

  function deleteAccountVisible(opts) {
    opts = opts || {};
    if (!opts.signedIn) return false;
    if (opts.reason === 'admin' || opts.access === 'admin') return false;
    if (opts.reason === 'not_signed_in' || opts.access === 'signed_out') return false;
    if (opts.access === 'none') return false;
    return true;
  }

  function focusables(root) {
    if (!root || !root.querySelectorAll) return [];
    return Array.prototype.slice.call(root.querySelectorAll(
      'button:not([disabled]):not([hidden]), [href], input:not([disabled]):not([hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(function (el) {
      if (el.closest && el.closest('[hidden]')) return false;
      return el.offsetParent !== null || el === (root.ownerDocument && root.ownerDocument.activeElement);
    });
  }

  function trapTab(e, root) {
    if (!e || e.key !== 'Tab' || !root) return false;
    var f = focusables(root);
    if (!f.length) return false;
    var first = f[0], last = f[f.length - 1];
    var active = root.ownerDocument && root.ownerDocument.activeElement;
    if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); return true; }
    if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); return true; }
    return false;
  }

  function sheetKeydown(e, sheet, closeFn) {
    if (!e || !sheet || sheet.hidden) return false;
    if (e.key === 'Escape') { e.preventDefault(); if (typeof closeFn === 'function') closeFn(); return true; }
    if (e.key === 'Tab') return trapTab(e, sheet);
    return false;
  }

  var api = {
    deleteAccountVisible: deleteAccountVisible,
    focusables: focusables,
    trapTab: trapTab,
    sheetKeydown: sheetKeydown
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.TallyItV118 = api;

  var doc = global.document;
  if (!doc || !doc.addEventListener) return;

  var SCROLL_GAMES = {
    'theme-backgammon': 1, 'theme-spoons': 1, 'theme-nertz': 1, 'theme-cascadia': 1,
    'theme-flip7': 1, 'theme-carcassonne': 1, 'theme-hearts': 1, 'theme-ohhell': 1,
    'theme-rummikub': 1, 'theme-qwirkle': 1, 'theme-wingspan': 1, 'theme-harmonies': 1,
    'theme-tickettoride': 1, 'theme-terraformingmars': 1, 'theme-aeonsend': 1, 'theme-catan': 1,
    'theme-euchre': 1, 'theme-yahtzee': 1, 'theme-liars-dice': 1, 'theme-seven-wonders': 1
  };

  function gameNeedsScrollBacking() {
    var body = doc.body; if (!body) return false;
    if (body.classList.contains('tt-extras-header-overlay')) return true;
    var list = body.classList;
    for (var i = 0; i < list.length; i++) if (SCROLL_GAMES[list[i]]) return true;
    return false;
  }

  function scrolledY() {
    var y = global.scrollY || doc.documentElement.scrollTop || 0;
    var view = doc.getElementById('view-active');
    if (view && view.scrollTop > y) y = view.scrollTop;
    var shells = doc.querySelectorAll('#ca-shell, #bg-shell, #sp-shell, #nz-shell, .ca-body, .bg-board');
    for (var i = 0; i < shells.length; i++) if (shells[i].scrollTop > y) y = shells[i].scrollTop;
    return y;
  }

  function syncScrollClass() {
    var body = doc.body; if (!body) return;
    var on = gameNeedsScrollBacking() && scrolledY() > 2;
    body.classList.toggle('tt-hdr-scrolled', on);
  }

  function bindScroll() {
    syncScrollClass();
    global.addEventListener('scroll', syncScrollClass, { passive: true, capture: true });
    doc.addEventListener('scroll', syncScrollClass, { passive: true, capture: true });
    if (global.MutationObserver) {
      new MutationObserver(syncScrollClass).observe(doc.body, { attributes: true, attributeFilter: ['class'] });
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', bindScroll, { once: true });
  else bindScroll();
})(typeof window !== 'undefined' ? window : globalThis);

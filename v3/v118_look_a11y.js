/* TallyIt v118 — Look, Accessibility & Checks.
   Shared helpers: delete-account visibility, Yahtzee sheet Escape/focus trap.
   No emoji, no blur. */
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
})(typeof window !== 'undefined' ? window : globalThis);

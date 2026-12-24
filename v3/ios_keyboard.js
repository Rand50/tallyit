/* TallyIt iOS keyboard chrome (window.TallyItIosKeyboard).
   While a text, search, or number field is focused, body.tt-kb-open is set so
   mobile CSS can hide position:fixed bottom bars that iOS Safari lifts into
   the middle of the screen. A 120ms blur debounce keeps the class on when
   focus moves from one field to the next. */
(function (global) {
  'use strict';

  var BLUR_MS = 120;
  var SKIP_TYPES = {
    checkbox: 1, radio: 1, button: 1, submit: 1, reset: 1,
    file: 1, hidden: 1, range: 1, color: 1, image: 1
  };

  function isKeyboardField(el) {
    if (!el || !el.tagName) return false;
    var tag = String(el.tagName).toUpperCase();
    if (tag === 'TEXTAREA' || el.isContentEditable) return true;
    if (tag !== 'INPUT') return false;
    var type = String(el.type || 'text').toLowerCase();
    return !SKIP_TYPES[type];
  }

  function attach(doc) {
    if (!doc || !doc.body || doc.__ttKbBound) return;
    doc.__ttKbBound = true;
    var timer = null;

    function setOpen(on) {
      if (!doc.body || !doc.body.classList) return;
      var was = doc.body.classList.contains('tt-kb-open');
      if (on) doc.body.classList.add('tt-kb-open');
      else doc.body.classList.remove('tt-kb-open');
      if (was && !on) {
        try { global.dispatchEvent(new Event('resize')); } catch (_) {}
      }
    }

    function open() {
      if (timer) { clearTimeout(timer); timer = null; }
      setOpen(true);
    }

    function scheduleClose() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        timer = null;
        if (!isKeyboardField(doc.activeElement)) setOpen(false);
      }, BLUR_MS);
    }

    doc.addEventListener('focusin', function (e) {
      if (isKeyboardField(e && e.target) || isKeyboardField(doc.activeElement)) open();
    });
    doc.addEventListener('focusout', function () {
      scheduleClose();
    });
  }

  var api = { BLUR_MS: BLUR_MS, isKeyboardField: isKeyboardField, attach: attach };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.TallyItIosKeyboard = api;
  if (global.document) attach(global.document);
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

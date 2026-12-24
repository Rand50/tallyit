/* TallyIt iOS keyboard chrome (window.TallyItIosKeyboard).
   While a text, search, or number field is focused, body.tt-kb-open is set so
   phone CSS can hide position:fixed bottom bars that iOS Safari lifts into
   the middle of the screen. A 120ms blur debounce keeps the class on when
   focus moves from one field to the next. If a game re-render detaches the
   focused input, teardown still clears tt-kb-open. */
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

  function isLiveField(el) {
    return isKeyboardField(el) && el.isConnected !== false;
  }

  function attach(doc) {
    if (!doc || !doc.body || doc.__ttKbBound) return;
    doc.__ttKbBound = true;
    var timer = null;
    var watch = null;
    var tracked = null;

    function setOpen(on) {
      if (!doc.body || !doc.body.classList) return;
      var was = doc.body.classList.contains('tt-kb-open');
      if (on) doc.body.classList.add('tt-kb-open');
      else doc.body.classList.remove('tt-kb-open');
      if (on) startWatch();
      else {
        tracked = null;
        stopWatch();
      }
      if (was && !on) {
        try { global.dispatchEvent(new Event('resize')); } catch (_) {}
      }
    }

    function open(el) {
      if (timer) { clearTimeout(timer); timer = null; }
      if (isLiveField(el)) tracked = el;
      else if (isLiveField(doc.activeElement)) tracked = doc.activeElement;
      setOpen(true);
    }

    function shouldStayOpen() {
      if (tracked && tracked.isConnected === false) return false;
      return isLiveField(doc.activeElement);
    }

    function reconcile() {
      if (!doc.body || !doc.body.classList.contains('tt-kb-open')) return;
      if (!shouldStayOpen()) setOpen(false);
    }

    function scheduleClose() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        timer = null;
        if (!shouldStayOpen()) setOpen(false);
      }, BLUR_MS);
    }

    function startWatch() {
      if (watch) return;
      watch = setInterval(reconcile, 200);
    }
    function stopWatch() {
      if (!watch) return;
      clearInterval(watch);
      watch = null;
    }

    function laterCheck() {
      if (typeof global.requestAnimationFrame === 'function') global.requestAnimationFrame(reconcile);
      else setTimeout(reconcile, 0);
      scheduleClose();
    }

    doc.addEventListener('focusin', function (e) {
      if (isKeyboardField(e && e.target) || isLiveField(doc.activeElement)) open(e && e.target);
    });
    doc.addEventListener('focusout', function () {
      scheduleClose();
    });
    doc.addEventListener('blur', function (e) {
      if (isKeyboardField(e && e.target)) laterCheck();
    }, true);
    doc.addEventListener('change', function (e) {
      if (isKeyboardField(e && e.target)) laterCheck();
    }, true);
    function onPointer() {
      if (doc.body.classList.contains('tt-kb-open')) laterCheck();
    }
    doc.addEventListener('pointerdown', onPointer, true);
    doc.addEventListener('click', function (e) {
      var nav = e && e.target && e.target.closest && e.target.closest('.bottom-nav');
      if (nav) setOpen(false);
      else onPointer();
    }, true);
    doc.addEventListener('scroll', function () {
      if (doc.body.classList.contains('tt-kb-open')) reconcile();
    }, true);

    doc.__ttKbReconcile = reconcile;
    doc.__ttKbClose = function () { setOpen(false); };
  }

  function reconcile(doc) {
    var d = doc || global.document;
    if (d && typeof d.__ttKbReconcile === 'function') d.__ttKbReconcile();
  }

  var api = { BLUR_MS: BLUR_MS, isKeyboardField: isKeyboardField, attach: attach, reconcile: reconcile };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.TallyItIosKeyboard = api;
  if (global.document) attach(global.document);

  function hookShowView() {
    var orig = global.showView;
    if (typeof orig !== 'function' || orig.__ttKb) return;
    var wrapped = function () {
      try {
        if (global.document && typeof global.document.__ttKbClose === 'function') global.document.__ttKbClose();
        else if (global.document && global.document.body) global.document.body.classList.remove('tt-kb-open');
      } catch (_) {}
      return orig.apply(this, arguments);
    };
    wrapped.__ttKb = true;
    global.showView = wrapped;
  }
  if (global.document) {
    hookShowView();
    if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', hookShowView);
    setTimeout(hookShowView, 0);
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

/* Shared visualViewport keyboard clearance (window.TallyItKbClearance).
   Any focused input, textarea, select, or contenteditable inside a bottom
   sheet is lifted into the visible visualViewport so the iOS keyboard cannot
   cover the field or its Save/Submit/Join/Cancel actions. Closed-keyboard
   layout is unchanged. */
(function (global) {
  'use strict';

  var SKIP_TYPES = {
    checkbox: 1, radio: 1, button: 1, submit: 1, reset: 1,
    file: 1, hidden: 1, range: 1, color: 1, image: 1
  };
  var lifted = [];
  var bars = [];
  var watch = null;

  function startWatch() {
    if (watch) return;
    watch = setInterval(apply, 120);
  }
  function stopWatch() {
    if (!watch) return;
    clearInterval(watch);
    watch = null;
  }

  function isKeyboardField(el) {
    if (!el || !el.tagName) return false;
    var tag = String(el.tagName).toUpperCase();
    if (tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) return true;
    if (tag !== 'INPUT') return false;
    var type = String(el.type || 'text').toLowerCase();
    return !SKIP_TYPES[type];
  }

  function viewport() {
    var vv = global.visualViewport;
    var height = vv ? Math.round(vv.height) : Math.round(global.innerHeight || 0);
    var offsetTop = vv ? Math.round(vv.offsetTop) : 0;
    var inset = Math.max(0, Math.round((global.innerHeight || 0) - height - offsetTop));
    return { height: height, offsetTop: offsetTop, inset: inset };
  }

  function setVars(vp) {
    var root = global.document && global.document.documentElement;
    if (!root || !root.style) return;
    root.style.setProperty('--tt-vv-height', Math.max(240, vp.height) + 'px');
    root.style.setProperty('--tt-vv-offset-top', vp.offsetTop + 'px');
    root.style.setProperty('--tt-kb-inset', vp.inset + 'px');
  }

  function clearLift() {
    lifted.forEach(function (el) { if (el && el.classList) el.classList.remove('tt-kb-lift'); });
    bars.forEach(function (el) { if (el && el.classList) el.classList.remove('tt-kb-lift-bar'); });
    lifted = [];
    bars = [];
  }

  function isFixed(el) {
    if (!el || el.nodeType !== 1) return false;
    var pos = global.getComputedStyle(el).position;
    return pos === 'fixed' || pos === 'sticky';
  }

  function coversViewport(el) {
    var r = el.getBoundingClientRect();
    return r.width >= (global.innerWidth || 0) * 0.72 && r.height >= Math.min(280, (global.innerHeight || 0) * 0.35);
  }

  function findTargets(field) {
    var overlay = null;
    var bar = null;
    var n = field;
    while (n && n !== global.document.body && n !== global.document.documentElement) {
      if (n.getAttribute && (n.getAttribute('role') === 'dialog' || n.id === 'v102-join-sheet')) {
        overlay = n;
      }
      if (isFixed(n)) {
        if (coversViewport(n)) overlay = n;
        else bar = n;
      }
      n = n.parentElement;
    }
    if (!overlay && field.closest) {
      overlay = field.closest('[role="dialog"], .v20-modal-backdrop, .soc-modal-backdrop, .sfs-sheet-backdrop, #v102-join-sheet, #dn-sheet, #dice-modal, #lt-sheet, .lt-sheet, #v30-edit, #tt-fb-sheet, #ad-modal, #tt-dlg, #v21-end-game-modal, #req-game-modal, #soc-create-group-modal, #setup-all-friends-sheet, #v24-link-sheet, #v24-claim-sheet');
    }
    return { overlay: overlay, bar: overlay ? null : bar };
  }

  function reveal(field, overlay) {
    if (!field) return;
    var vp = viewport();
    var visibleBottom = vp.offsetTop + vp.height - 8;
    try { field.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (_) {}
    var root = overlay || field.form || field.parentElement;
    var actions = null;
    if (root && root.querySelector) {
      actions = root.querySelector('button[type="submit"], #v102-join-go, #btn-submit-game-request, #btn-save-display-name, #btn-send-friend-req, #btn-email-signin, #btn-add-player, .tt-dlg-primary, #v21-end-game-confirm, #tt-fb-send, #ad-confirm, #btn-confirm-create-group');
    }
    if (!actions && field.id === 'email') actions = global.document.getElementById('btn-email-signin');
    if (!actions && field.id === 'soc-add-friend-input') actions = global.document.getElementById('btn-send-friend-req');
    var targets = [field, actions].filter(Boolean);
    targets.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.bottom > visibleBottom || r.top < vp.offsetTop + 8) {
        try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (_) {}
      }
    });
    if (actions) {
      var ar = actions.getBoundingClientRect();
      if (ar.bottom > visibleBottom) {
        try { actions.scrollIntoView({ block: 'end', inline: 'nearest' }); } catch (_) {}
      }
    }
  }

  function apply() {
    var doc = global.document;
    if (!doc || !doc.documentElement) return viewport();
    var vp = viewport();
    setVars(vp);
    var field = isKeyboardField(doc.activeElement) ? doc.activeElement : null;
    var kbOpen = vp.inset >= 80 || !!field;
    doc.documentElement.classList.toggle('tt-vv-kb', !!(field && (vp.inset >= 40 || vp.height < (global.innerHeight || 0) - 40)));
    if (!field) {
      doc.documentElement.classList.remove('tt-vv-kb');
      clearLift();
      stopWatch();
      return vp;
    }
    startWatch();
    if (!doc.documentElement.classList.contains('tt-vv-kb')) {
      clearLift();
      return vp;
    }
    clearLift();
    var hit = findTargets(field);
    if (hit.overlay) {
      hit.overlay.classList.add('tt-kb-lift');
      lifted.push(hit.overlay);
    } else if (hit.bar) {
      hit.bar.classList.add('tt-kb-lift-bar');
      bars.push(hit.bar);
    }
    reveal(field, hit.overlay);
    return vp;
  }

  function bind() {
    var doc = global.document;
    if (!doc || doc.__ttKbClearBound) return;
    doc.__ttKbClearBound = true;
    var later = function () {
      apply();
      if (global.requestAnimationFrame) global.requestAnimationFrame(apply);
      setTimeout(apply, 80);
      setTimeout(apply, 280);
    };
    doc.addEventListener('focusin', function (e) {
      if (isKeyboardField(e && e.target)) later();
    });
    doc.addEventListener('focusout', function () { setTimeout(apply, 60); });
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', apply);
      global.visualViewport.addEventListener('scroll', apply);
    }
    global.addEventListener('resize', apply);
    apply();
  }

  if (global.document) {
    if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', bind, { once: true });
    else bind();
  }

  global.TallyItKbClearance = {
    apply: apply,
    viewport: viewport,
    isKeyboardField: isKeyboardField
  };
})(typeof window !== 'undefined' ? window : globalThis);

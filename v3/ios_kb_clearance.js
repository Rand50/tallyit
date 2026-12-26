/* Shared visualViewport keyboard clearance (window.TallyItKbClearance).
   Any focused input, textarea, select, or contenteditable inside a bottom
   sheet is lifted into the visible visualViewport so the iOS keyboard cannot
   cover the field or its Save/Submit/Join/Cancel actions. Closed-keyboard
   layout is unchanged. Lift uses data attributes so modal class observers
   never blur a focused field. Reveal runs on focus and keyboard-open only;
   user scrolling is never yanked back, and closing the keyboard never
   restores a stale scroll snapshot. */
(function (global) {
  'use strict';

  var SKIP_TYPES = {
    checkbox: 1, radio: 1, button: 1, submit: 1, reset: 1,
    file: 1, hidden: 1, range: 1, color: 1, image: 1
  };
  var ACTION_FOR = {
    'qw-custom-input': 'qw-custom-add',
    'nz-net-input': 'nz-confirm',
    'rk-delta-input': 'rk-confirm',
    email: 'btn-email-signin',
    'soc-add-friend-input': 'btn-send-friend-req',
    'new-player-name': 'btn-add-player',
    'req-game-name': 'btn-submit-game-request',
    'v102-join-code': 'v102-join-go',
    'soc-display-name': 'btn-save-display-name',
    'soc-group-name': 'btn-confirm-create-group',
    'ad-input': 'ad-confirm'
  };
  var lifted = [];
  var bars = [];
  var padded = [];
  var sessionOn = false;
  var pending = [];
  var userMoved = false;
  var programmaticScroll = false;
  var lastVvHeight = null;
  var lastPadKey = '';
  var settleUntil = 0;
  var pointerDrag = null;
  var SETTLE_MS = 350;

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

  function clearPending() {
    pending.forEach(function (id) {
      try { global.clearTimeout(id); } catch (_) {}
    });
    pending = [];
  }

  function later(fn, ms) {
    pending.push(global.setTimeout(fn, ms));
  }

  function clearPad() {
    padded.forEach(function (item) {
      if (!item || !item.el) return;
      item.el.removeAttribute('data-tt-kb-pad');
      item.el.style.removeProperty('padding-bottom');
      if (item.prev != null) item.el.style.paddingBottom = item.prev;
    });
    padded = [];
  }

  function clearLift() {
    lifted.forEach(function (el) {
      if (!el) return;
      el.removeAttribute('data-tt-kb-lift');
      el.removeAttribute('data-tt-kb-tall');
    });
    bars.forEach(function (el) { if (el) el.removeAttribute('data-tt-kb-lift-bar'); });
    lifted = [];
    bars = [];
    clearPad();
    lastPadKey = '';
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

  function isTallSheet(el) {
    if (!el) return false;
    if (el.id === 'v26-hist-sheet' || (el.classList && el.classList.contains('v26-hist-sheet'))) return true;
    var r = el.getBoundingClientRect();
    return r.height >= (global.innerHeight || 0) * 0.86;
  }

  function findTargets(field) {
    var overlay = null;
    var bar = null;
    var n = field;
    while (n && n !== global.document.body && n !== global.document.documentElement) {
      if (n.getAttribute && (n.getAttribute('role') === 'dialog' || n.id === 'v102-join-sheet' || n.id === 'v26-hist-sheet' || n.id === 'v27-hl-filter')) {
        overlay = n;
      }
      if (isFixed(n)) {
        if (coversViewport(n)) overlay = n;
        else bar = n;
      }
      n = n.parentElement;
    }
    if (!overlay && field.closest) {
      overlay = field.closest('[role="dialog"], .v20-modal-backdrop, .soc-modal-backdrop, .sfs-sheet-backdrop, #v102-join-sheet, #dn-sheet, #dice-modal, #lt-sheet, .lt-sheet, #v30-edit, #tt-fb-sheet, #ad-modal, #tt-dlg, #v21-end-game-modal, #req-game-modal, #soc-create-group-modal, #setup-all-friends-sheet, #v24-link-sheet, #v24-claim-sheet, #v26-hist-sheet, #v27-hl-filter');
    }
    return { overlay: overlay, bar: overlay ? null : bar };
  }

  function findAction(field, overlay) {
    var doc = global.document;
    if (field && field.id && ACTION_FOR[field.id]) {
      var known = doc.getElementById(ACTION_FOR[field.id]);
      if (known) return known;
    }
    var row = field && field.parentElement;
    if (row) {
      var near = row.querySelector('button, [type="submit"]');
      if (near && near !== field) return near;
    }
    var root = overlay || (field && field.form) || (field && field.parentElement);
    if (root && root.querySelector) {
      return root.querySelector('button[type="submit"], #v102-join-go, #btn-submit-game-request, #btn-save-display-name, #btn-send-friend-req, #btn-email-signin, #btn-add-player, .tt-dlg-primary, #v21-end-game-confirm, #tt-fb-send, #ad-confirm, #btn-confirm-create-group, #qw-custom-add, #nz-confirm, #rk-confirm');
    }
    return null;
  }

  function isScrollable(el) {
    if (!el || el.nodeType !== 1) return false;
    var cs = global.getComputedStyle(el);
    if (!/(auto|scroll)/.test(cs.overflowY) && !/(auto|scroll)/.test(cs.overflow)) return false;
    return el.scrollHeight > el.clientHeight + 4 || (el.scrollTop || 0) > 0;
  }

  function scrollParent(field) {
    var n = field && field.parentElement;
    while (n && n !== global.document.body) {
      if (isScrollable(n)) return n;
      n = n.parentElement;
    }
    var html = global.document.documentElement;
    if (html && (html.scrollHeight > html.clientHeight + 4 || (html.scrollTop || 0) > 0 || (global.scrollY || 0) > 0)) return html;
    var active = global.document.getElementById('view-active');
    if (active && field && active.contains(field) && isScrollable(active)) return active;
    return global.document.scrollingElement || html;
  }

  function safeAreaTop() {
    var root = global.document && global.document.documentElement;
    var sat = 0;
    if (root) {
      sat = parseFloat(global.getComputedStyle(root).getPropertyValue('--tt-sat')) || 0;
    }
    return Math.max(0, sat);
  }

  function topFloor() {
    return viewport().offsetTop + safeAreaTop() + 12;
  }

  function sheetScroller(overlay, field) {
    if (overlay && overlay.querySelector) {
      var named = overlay.querySelector('.v27-hl-sheet-body, .v26-hist-body');
      if (named && field && named.contains(field)) return named;
    }
    return scrollParent(field);
  }

  function sheetFooter(overlay) {
    if (!overlay || !overlay.querySelector) return null;
    var known = overlay.querySelector('.v27-hl-sheet-foot, .v26-hist-actions');
    if (known) return known;
    var nodes = overlay.querySelectorAll('*');
    var box = overlay.getBoundingClientRect();
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var pos = global.getComputedStyle(el).position;
      if (pos !== 'sticky' && pos !== 'fixed') continue;
      var r = el.getBoundingClientRect();
      if (r.height >= 28 && r.bottom >= box.bottom - 96 && r.top > box.top + 40) return el;
    }
    return null;
  }

  function sheetHeader(overlay) {
    if (!overlay || !overlay.querySelector) return null;
    return overlay.querySelector('.v27-hl-sheet-bar, .v26-hist-bar, .v27-hl-grab');
  }

  function scrollBy(scroller, dy) {
    if (!dy) return;
    var doc = global.document;
    programmaticScroll = true;
    var rootScroll = !scroller || scroller === doc.documentElement || scroller === doc.body || scroller === doc.scrollingElement;
    if (rootScroll) {
      var next = Math.max(0, (global.scrollY || doc.documentElement.scrollTop || 0) + dy);
      try { global.scrollTo(0, next); } catch (_) {}
      if (doc.documentElement) doc.documentElement.scrollTop = next;
      if (doc.body) doc.body.scrollTop = next;
    } else {
      scroller.scrollTop = (scroller.scrollTop || 0) + dy;
    }
    programmaticScroll = false;
  }

  function padScroller(el, inset) {
    if (!el) return;
    var next = Math.max(inset, 0) + 24 + 'px';
    for (var i = 0; i < padded.length; i++) {
      if (padded[i].el === el) {
        el.style.setProperty('padding-bottom', next, 'important');
        return;
      }
    }
    padded.push({ el: el, prev: el.style.paddingBottom || null });
    el.setAttribute('data-tt-kb-pad', '1');
    el.style.setProperty('padding-bottom', next, 'important');
  }

  function revealOverlay(field, overlay) {
    var vp = viewport();
    var scroller = sheetScroller(overlay, field);
    var footer = sheetFooter(overlay);
    var header = sheetHeader(overlay);
    var headerBottom = header ? header.getBoundingClientRect().bottom : overlay.getBoundingClientRect().top;
    var minTop = headerBottom + 8;
    var footerTop = footer ? footer.getBoundingClientRect().top : (vp.offsetTop + vp.height);
    var effectiveBottom = Math.min(vp.offsetTop + vp.height, footerTop) - 12;
    var r = field.getBoundingClientRect();
    if (r.bottom > effectiveBottom) scrollBy(scroller, Math.ceil(r.bottom - effectiveBottom));
    r = field.getBoundingClientRect();
    if (r.top < minTop) scrollBy(scroller, -Math.ceil(minTop - r.top));
    r = field.getBoundingClientRect();
    if (r.bottom > effectiveBottom) scrollBy(scroller, Math.ceil(r.bottom - effectiveBottom));
    var actions = findAction(field, overlay);
    if (actions && overlay.contains(actions) && actions !== footer && !(header && header.contains(actions))) {
      var ar = actions.getBoundingClientRect();
      r = field.getBoundingClientRect();
      if (ar.bottom > effectiveBottom && r.top > minTop) {
        var room = Math.floor(r.top - minTop);
        var need = Math.ceil(ar.bottom - effectiveBottom);
        if (room > 0) scrollBy(scroller, Math.min(room, need));
      }
    }
  }

  function beginSettle() {
    settleUntil = Date.now() + SETTLE_MS;
    userMoved = false;
  }

  function reveal(field, overlay) {
    if (!field || userMoved) return;
    beginSettle();
    if (overlay) {
      revealOverlay(field, overlay);
      return;
    }
    var vp = viewport();
    var visibleBottom = vp.offsetTop + vp.height - 12;
    var floor = topFloor();
    var actions = findAction(field, overlay);
    var scroller = scrollParent(field);
    if (actions) {
      var ar = actions.getBoundingClientRect();
      if (ar.bottom > visibleBottom) scrollBy(scroller, Math.ceil(ar.bottom - visibleBottom));
    }
    var fr = field.getBoundingClientRect();
    if (fr.bottom > visibleBottom) scrollBy(scroller, Math.ceil(fr.bottom - visibleBottom));
    if (actions) {
      var br = actions.getBoundingClientRect();
      if (br.bottom > visibleBottom) scrollBy(scroller, Math.ceil(br.bottom - visibleBottom));
    }
    // Keep the focused field below the safe-area floor even if that means
    // the confirm button sits closer to the keyboard.
    fr = field.getBoundingClientRect();
    if (fr.top < floor) scrollBy(scroller, -Math.ceil(floor - fr.top));
    if (actions) {
      var cr = actions.getBoundingClientRect();
      fr = field.getBoundingClientRect();
      if (cr.bottom > visibleBottom && fr.top > floor) {
        var room = Math.floor(fr.top - floor);
        var need = Math.ceil(cr.bottom - visibleBottom);
        if (room > 0) scrollBy(scroller, Math.min(room, need));
      }
    }
  }

  function endSession() {
    var doc = global.document;
    clearPending();
    if (doc && doc.documentElement) doc.documentElement.classList.remove('tt-vv-kb');
    clearLift();
    sessionOn = false;
    userMoved = false;
  }

  function padKey(field, hit, vp, scroller) {
    var overlayId = hit.overlay ? (hit.overlay.id || 'overlay') : '';
    var barId = hit.bar ? (hit.bar.id || 'bar') : '';
    var scrollId = scroller ? (scroller.id || scroller.className || 'scroller') : '';
    return [overlayId, barId, scrollId, vp.inset].join('|');
  }

  function apply(opts) {
    opts = opts || {};
    hookShowView();
    var doc = global.document;
    if (!doc || !doc.documentElement) return viewport();
    var vp = viewport();
    setVars(vp);
    var field = isKeyboardField(doc.activeElement) ? doc.activeElement : null;
    var kbVisible = vp.inset >= 40 || vp.height < (global.innerHeight || 0) - 40;
    if (!field || !kbVisible) {
      if (sessionOn || !field) endSession();
      lastVvHeight = vp.height;
      return vp;
    }
    doc.documentElement.classList.add('tt-vv-kb');
    if (!sessionOn) sessionOn = true;
    var hit = findTargets(field);
    var scroller = hit.overlay ? null : scrollParent(field);
    var key = padKey(field, hit, vp, scroller);
    if (key !== lastPadKey) {
      clearLift();
      if (hit.overlay) {
        hit.overlay.setAttribute('data-tt-kb-lift', '1');
        if (isTallSheet(hit.overlay)) hit.overlay.setAttribute('data-tt-kb-tall', '1');
        lifted.push(hit.overlay);
      } else {
        if (hit.bar) {
          hit.bar.setAttribute('data-tt-kb-lift-bar', '1');
          bars.push(hit.bar);
        }
        padScroller(scroller, vp.inset);
      }
      lastPadKey = key;
    }
    var allowReveal = opts.reveal !== false && !userMoved;
    if (allowReveal) reveal(field, hit.overlay);
    lastVvHeight = vp.height;
    return vp;
  }

  function onViewportResize() {
    var vp = viewport();
    var shrunk = lastVvHeight != null && vp.height < lastVvHeight - 8;
    apply({ reveal: !!(shrunk && !userMoved) });
  }

  function markUserMoved() {
    if (programmaticScroll) return;
    if (Date.now() < settleUntil) return;
    userMoved = true;
  }

  function onPointerDown(e) {
    pointerDrag = { x: (e && e.clientX) || 0, y: (e && e.clientY) || 0 };
  }
  function onPointerMove(e) {
    if (!pointerDrag) return;
    var dx = Math.abs(((e && e.clientX) || 0) - pointerDrag.x);
    var dy = Math.abs(((e && e.clientY) || 0) - pointerDrag.y);
    if (dx > 8 || dy > 8) markUserMoved();
  }
  function onPointerUp() {
    pointerDrag = null;
  }

  function hookShowView() {
    var current = global.showView;
    if (typeof current !== 'function' || current.__ttKbClear) return;
    function wrappedShowView() {
      endSession();
      return current.apply(this, arguments);
    }
    wrappedShowView.__ttKbClear = true;
    global.showView = wrappedShowView;
  }

  function bind() {
    var doc = global.document;
    if (!doc || doc.__ttKbClearBound) return;
    doc.__ttKbClearBound = true;
    lastVvHeight = viewport().height;
    var laterApply = function () {
      beginSettle();
      apply({ reveal: true });
      if (global.requestAnimationFrame) {
        global.requestAnimationFrame(function () { apply({ reveal: !userMoved }); });
      }
      later(function () { apply({ reveal: !userMoved }); }, 80);
      later(function () { apply({ reveal: !userMoved }); }, 280);
    };
    doc.addEventListener('focusin', function (e) {
      if (isKeyboardField(e && e.target)) laterApply();
    });
    doc.addEventListener('focusout', function () { later(function () { apply({ reveal: false }); }, 60); });
    doc.addEventListener('touchmove', markUserMoved, { passive: true });
    doc.addEventListener('wheel', markUserMoved, { passive: true });
    doc.addEventListener('pointerdown', onPointerDown, { passive: true });
    doc.addEventListener('pointermove', onPointerMove, { passive: true });
    doc.addEventListener('pointerup', onPointerUp, { passive: true });
    doc.addEventListener('pointercancel', onPointerUp, { passive: true });
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', onViewportResize);
    }
    global.addEventListener('resize', function () { apply({ reveal: false }); });
    hookShowView();
    apply({ reveal: false });
  }

  if (global.document) {
    if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', bind, { once: true });
    else bind();
  }

  global.TallyItKbClearance = {
    apply: apply,
    viewport: viewport,
    isKeyboardField: isKeyboardField,
    endSession: endSession
  };
})(typeof window !== 'undefined' ? window : globalThis);

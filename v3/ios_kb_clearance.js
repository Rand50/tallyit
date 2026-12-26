/* Shared visualViewport keyboard clearance (window.TallyItKbClearance).
   Any focused input, textarea, select, or contenteditable inside a bottom
   sheet is lifted into the visible visualViewport so the iOS keyboard cannot
   cover the field or its Save/Submit/Join/Cancel actions. Closed-keyboard
   layout is unchanged. Lift uses data attributes so modal class observers
   never blur a focused field. */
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
  var snap = null;
  var watch = null;
  var sessionOn = false;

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

  function addSnapNode(nodes, el) {
    if (!el) return;
    for (var i = 0; i < nodes.length; i++) if (nodes[i].el === el) return;
    nodes.push({ el: el, top: el.scrollTop || 0, left: el.scrollLeft || 0 });
  }

  function snapshotScroll(field) {
    if (snap) return;
    var doc = global.document;
    var nodes = [];
    addSnapNode(nodes, doc.scrollingElement);
    addSnapNode(nodes, doc.documentElement);
    addSnapNode(nodes, doc.body);
    ['view-active', 'view-social', 'view-history', 'view-new', 'setup-screen', 'login-view'].forEach(function (id) {
      addSnapNode(nodes, doc.getElementById(id));
    });
    var n = field;
    while (n && n !== doc.body) {
      var cs = global.getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowY) || /(auto|scroll)/.test(cs.overflow)) addSnapNode(nodes, n);
      n = n.parentElement;
    }
    snap = { win: global.scrollY || 0, nodes: nodes };
  }

  function restoreScroll() {
    if (!snap) return;
    try { global.scrollTo(0, snap.win || 0); } catch (_) {}
    snap.nodes.forEach(function (item) {
      if (!item.el) return;
      try {
        item.el.scrollTop = item.top || 0;
        item.el.scrollLeft = item.left || 0;
      } catch (_) {}
    });
    snap = null;
  }

  function clearPad() {
    padded.forEach(function (item) {
      if (!item || !item.el) return;
      item.el.removeAttribute('data-tt-kb-pad');
      if (item.prev == null) item.el.style.removeProperty('padding-bottom');
      else item.el.style.paddingBottom = item.prev;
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

  function scrollParent(field) {
    var n = field && field.parentElement;
    while (n && n !== global.document.body) {
      var cs = global.getComputedStyle(n);
      if ((/(auto|scroll)/.test(cs.overflowY) || /(auto|scroll)/.test(cs.overflow)) && n.scrollHeight > n.clientHeight + 4) return n;
      n = n.parentElement;
    }
    var active = global.document.getElementById('view-active');
    if (active && field && active.contains(field)) return active;
    return global.document.scrollingElement || global.document.documentElement;
  }

  function padScroller(el, inset) {
    if (!el) return;
    for (var i = 0; i < padded.length; i++) if (padded[i].el === el) return;
    padded.push({ el: el, prev: el.style.paddingBottom || null });
    el.setAttribute('data-tt-kb-pad', '1');
    el.style.paddingBottom = Math.max(inset, 0) + 24 + 'px';
  }

  function reveal(field, overlay) {
    if (!field) return;
    var vp = viewport();
    var visibleBottom = vp.offsetTop + vp.height - 12;
    var visibleTop = vp.offsetTop + 8;
    var actions = findAction(field, overlay);
    var targets = [field, actions].filter(Boolean);
    targets.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.bottom > visibleBottom || r.top < visibleTop) {
        try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (_) {}
      }
    });
    if (actions) {
      var ar = actions.getBoundingClientRect();
      if (ar.bottom > visibleBottom) {
        try { actions.scrollIntoView({ block: 'end', inline: 'nearest' }); } catch (_) {}
      }
    }
    var fr = field.getBoundingClientRect();
    if (fr.bottom > visibleBottom) {
      var scroller = scrollParent(field);
      if (scroller) scroller.scrollTop += Math.ceil(fr.bottom - visibleBottom + 12);
    }
    if (actions) {
      var br = actions.getBoundingClientRect();
      if (br.bottom > visibleBottom) {
        var scroller2 = scrollParent(field);
        if (scroller2) scroller2.scrollTop += Math.ceil(br.bottom - visibleBottom + 12);
      }
    }
  }

  function endSession() {
    var doc = global.document;
    if (doc && doc.documentElement) doc.documentElement.classList.remove('tt-vv-kb');
    clearLift();
    restoreScroll();
    stopWatch();
    sessionOn = false;
  }

  function apply() {
    var doc = global.document;
    if (!doc || !doc.documentElement) return viewport();
    var vp = viewport();
    setVars(vp);
    var field = isKeyboardField(doc.activeElement) ? doc.activeElement : null;
    var kbVisible = vp.inset >= 40 || vp.height < (global.innerHeight || 0) - 40;
    if (!field || !kbVisible) {
      if (sessionOn || !field) endSession();
      return vp;
    }
    doc.documentElement.classList.add('tt-vv-kb');
    startWatch();
    if (!sessionOn) {
      snapshotScroll(field);
      sessionOn = true;
    }
    clearLift();
    var hit = findTargets(field);
    if (hit.overlay) {
      hit.overlay.setAttribute('data-tt-kb-lift', '1');
      if (isTallSheet(hit.overlay)) hit.overlay.setAttribute('data-tt-kb-tall', '1');
      lifted.push(hit.overlay);
    } else {
      if (hit.bar) {
        hit.bar.setAttribute('data-tt-kb-lift-bar', '1');
        bars.push(hit.bar);
      }
      padScroller(scrollParent(field), vp.inset);
      padScroller(doc.getElementById('view-active'), vp.inset);
      padScroller(doc.scrollingElement, vp.inset);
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

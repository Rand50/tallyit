/* TallyIt v114 P0 scoring integrity UI: unconfirmed-score Log prompt, target-win banner.
   Scoring math stays in engine.js. */
(function (global) {
  'use strict';
  var doc = global.document;
  if (!doc) {
    global.TallyItV114 = { syncWinBanner: function () {}, promptPending: function () { return false; } };
    return;
  }

  function byId(id) { return doc.getElementById(id); }
  function st() {
    try { return global.ScoreTracker || null; } catch (_) { return null; }
  }
  function game() {
    var S = st();
    try { return S && S.getState ? S.getState().currentGame : null; } catch (_) { return null; }
  }

  function ensureWin() {
    var el = byId('v114-win');
    if (el) return el;
    el = doc.createElement('section');
    el.id = 'v114-win';
    el.hidden = true;
    el.setAttribute('role', 'status');
    el.innerHTML = '<p class="v114-win-kicker">Target reached</p>'
      + '<p class="v114-win-title" id="v114-win-title"></p>'
      + '<div class="v114-win-acts">'
      + '<button type="button" class="v114-win-btn" id="v114-win-log">Finish and save</button>'
      + '<button type="button" class="v114-win-btn v114-win-btn-ghost" id="v114-win-new">New Game</button>'
      + '</div>';
    placeWinBanner(el);
    byId('v114-win-log').addEventListener('click', function () {
      if (typeof global.openEndGameModal === 'function') global.openEndGameModal();
    });
    byId('v114-win-new').addEventListener('click', function () {
      if (typeof global.showView === 'function') global.showView('new');
    });
    return el;
  }

  function placeWinBanner(el) {
    var g = game();
    var type = g && g.type;
    var anchor = null;
    var parent = null;
    if (type === 'catan') {
      parent = doc.querySelector('#catan-board');
      anchor = parent && parent.querySelector('.cg-header');
    } else if (type === 'flip7') {
      parent = byId('flip7-board');
      anchor = parent && (parent.querySelector('.f7-sub') || parent.querySelector('.f7-top'));
    } else if (type === 'nertz') {
      parent = doc.querySelector('#nz-shell .nz-frame') || byId('nz-shell');
      anchor = parent && parent.querySelector('.nz-head');
    } else if (type === 'other') {
      parent = byId('generic-board');
      anchor = parent && parent.querySelector('.active-head');
    }
    if (parent && anchor && anchor.parentNode === parent) {
      if (el.parentNode !== parent || el.previousElementSibling !== anchor) {
        parent.insertBefore(el, anchor.nextSibling);
      }
      return;
    }
    var host = byId('view-active') || doc.body;
    if (el.parentNode !== host) host.appendChild(el);
  }

  function syncWinBanner() {
    var S = st();
    var g = game();
    var el = ensureWin();
    placeWinBanner(el);
    var info = S && typeof S.targetWinInfo === 'function' ? S.targetWinInfo() : null;
    var locked = S && typeof S.scoringLockedByTarget === 'function' ? S.scoringLockedByTarget() : false;
    if (doc.body) doc.body.classList.toggle('v114-target-locked', !!locked);
    if (!g || !info || !info.reached) {
      el.hidden = true;
      if (doc.body) doc.body.classList.remove('v114-win-on');
      return;
    }
    if (g.type === 'euchre' || g.type === 'hearts' || g.type === 'qwirkle') {
      el.hidden = true;
      if (doc.body) doc.body.classList.remove('v114-win-on');
      return;
    }
    var names = (info.names || []).filter(Boolean);
    var who = names.length ? names.join(' & ') : 'Winner';
    var verb = names.length > 1 ? 'tie' : 'wins';
    byId('v114-win-title').textContent = who + ' ' + verb + ' at the target of ' + info.target + '.';
    el.hidden = false;
    if (doc.body) doc.body.classList.add('v114-win-on');
  }

  function ensurePending() {
    var el = byId('v114-pending');
    if (el) return el;
    el = doc.createElement('div');
    el.id = 'v114-pending';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'v114-pending-title');
    el.innerHTML = '<div class="v114-pending-scrim" data-act="cancel"></div>'
      + '<div class="v114-pending-card">'
      + '<h3 class="v114-pending-title" id="v114-pending-title">You have an unconfirmed score</h3>'
      + '<p class="v114-pending-sub" id="v114-pending-sub">Add it to this game, discard it, or cancel and keep scoring.</p>'
      + '<div class="v114-pending-acts">'
      + '<button type="button" class="v114-pending-btn v114-pending-add" data-act="add">Add it</button>'
      + '<button type="button" class="v114-pending-btn v114-pending-discard" data-act="discard">Discard it</button>'
      + '<button type="button" class="v114-pending-btn v114-pending-cancel" data-act="cancel">Cancel</button>'
      + '</div></div>';
    doc.body.appendChild(el);
    el.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      el.hidden = true;
      doc.documentElement.classList.remove('v114-pending-open');
      var S = st();
      if (act === 'add' && S && S.commitPendingScore) S.commitPendingScore();
      if (act === 'discard' && S && S.discardPendingScore) S.discardPendingScore();
      if (act === 'add' || act === 'discard') {
        if (typeof global.openEndGameModal === 'function') {
          global.openEndGameModal.__v114skip = true;
          try { global.openEndGameModal(); } finally { global.openEndGameModal.__v114skip = false; }
        }
      }
    });
    return el;
  }

  function promptPending() {
    var S = st();
    if (!S || typeof S.pendingUnconfirmed !== 'function') return false;
    var pending = S.pendingUnconfirmed();
    if (!pending) return false;
    var el = ensurePending();
    var sub = byId('v114-pending-sub');
    if (sub) sub.textContent = (pending.label ? pending.label + '. ' : '') + 'Add it to this game, discard it, or cancel and keep scoring.';
    el.hidden = false;
    doc.documentElement.classList.add('v114-pending-open');
    return true;
  }

  function wrapLog() {
    var orig = global.openEndGameModal;
    if (typeof orig !== 'function' || orig.__v114) return;
    var wrapped = function () {
      if (!wrapped.__v114skip && promptPending()) return false;
      return orig.apply(this, arguments);
    };
    wrapped.__v114 = true;
    global.openEndGameModal = wrapped;
  }

  function init() {
    wrapLog();
    syncWinBanner();
  }

  global.TallyItV114 = {
    syncWinBanner: syncWinBanner,
    promptPending: promptPending,
    wrapLog: wrapLog
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
  global.addEventListener('load', wrapLog);
})(typeof window !== 'undefined' ? window : globalThis);

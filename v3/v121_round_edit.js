/* v121: tap a past round during play to edit it. window.TallyItRoundEdit */
(function (global) {
  'use strict';
  var doc = global.document;
  var sheet = null;
  var draft = null;

  function engine() { return global.ScoreTracker || null; }
  function state() { var e = engine(); return e && e.getState ? e.getState() : null; }
  function game() { var s = state(); return s && s.currentGame ? s.currentGame : null; }
  function persist() { var e = engine(); if (e && e.persistActive) e.persistActive(); }
  function rerender() {
    try { if (typeof global.renderHearts === 'function' && game() && game().type === 'hearts') global.renderHearts(); } catch (_) {}
    try { if (typeof global.renderOhHell === 'function' && game() && game().type === 'ohhell') global.renderOhHell(); } catch (_) {}
    try { if (typeof global.renderQwirkle === 'function' && game() && game().type === 'qwirkle') global.renderQwirkle(); } catch (_) {}
    try { if (global.SpoonsUI && global.SpoonsUI.render) global.SpoonsUI.render(); } catch (_) {}
    try {
      var ev = doc.createEvent('Event');
      ev.initEvent('tally:undo-change', true, true);
      doc.dispatchEvent(ev);
    } catch (_) {}
    try {
      if (global.TallyDockUndo && global.TallyDockUndo.notify) global.TallyDockUndo.notify();
    } catch (_) {}
    try {
      if (typeof global.showView === 'function') {
        var st = state();
        if (st && st.currentView === 'active' && typeof global.ScoreTracker !== 'undefined') {
          /* engine renderActive is not exported; click a harmless path */
        }
      }
    } catch (_) {}
    persist();
    try {
      if (game() && game().type === 'nertz' && typeof global.nzToggleHistory === 'function') {
        var open = game().nertzLogOpen;
        if (open && typeof global.nzUiSelect === 'function') global.nzUiSelect(game().nzSel || 0);
      }
    } catch (_) {}
    try { if (global.TallyItV117Refresh) global.TallyItV117Refresh(); } catch (_) {}
    try { if (typeof global.renderActive === 'function') global.renderActive(); } catch (_) {}
  }

  function viewportBox() {
    var vv = global.visualViewport;
    return {
      height: vv ? Math.round(vv.height) : Math.round(global.innerHeight || 0),
      offsetTop: vv ? Math.round(vv.offsetTop) : 0
    };
  }

  function placeSheet() {
    if (!sheet || sheet.hidden) return;
    var vp = viewportBox();
    sheet.style.setProperty('--v121-vv-top', vp.offsetTop + 'px');
    sheet.style.setProperty('--v121-vv-height', Math.max(240, vp.height) + 'px');
    sheet.style.top = vp.offsetTop + 'px';
    sheet.style.height = Math.max(240, vp.height) + 'px';
    sheet.style.bottom = 'auto';
    var active = doc.activeElement;
    if (active && sheet.contains(active) && typeof active.scrollIntoView === 'function') {
      try { active.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) {}
    }
    var save = sheet.querySelector('.v121-save');
    if (save && active && sheet.contains(active) && typeof save.scrollIntoView === 'function') {
      try { save.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) {}
    }
  }

  function ensureSheet() {
    sheet = doc.getElementById('v121-round-sheet');
    if (sheet) return sheet;
    sheet = doc.createElement('div');
    sheet.id = 'v121-round-sheet';
    sheet.hidden = true;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'Edit round');
    doc.body.appendChild(sheet);
    return sheet;
  }

  function close() {
    if (!sheet) return;
    sheet.hidden = true;
    sheet.innerHTML = '';
    draft = null;
    doc.documentElement.classList.remove('tt-sheet-open');
  }

  function num(id) {
    var el = doc.getElementById(id);
    return el ? Number(el.value) : 0;
  }
  function checked(id) {
    var el = doc.getElementById(id);
    if (!el) return false;
    if (el.getAttribute && el.getAttribute('aria-pressed') != null) return el.getAttribute('aria-pressed') === 'true';
    return !!el.checked;
  }

  function fieldsHtml(g, index) {
    var type = g.type;
    if (type === 'ohhell') {
      var r = g.rounds[index];
      return g.players.map(function (p, i) {
        var e = (r.entries || [])[i] || {};
        return '<div class="v121-row"><span class="v121-name">' + esc(p.name) + '</span><span class="v121-fields">' +
          '<input type="number" inputmode="numeric" id="v121-oh-bid-' + i + '" value="' + (e.bid || 0) + '" aria-label="Bid for ' + esc(p.name) + '">' +
          '<input type="number" inputmode="numeric" id="v121-oh-tricks-' + i + '" value="' + (e.tricksWon || 0) + '" aria-label="Tricks for ' + esc(p.name) + '">' +
          '</span></div>';
      }).join('');
    }
    if (type === 'hearts') {
      var h = (g.hands || g.rounds)[index];
      return g.players.map(function (p, i) {
        var e = (h.entries || [])[i] || {};
        return '<div class="v121-row"><span class="v121-name">' + esc(p.name) + '</span><span class="v121-fields">' +
          '<input type="number" inputmode="numeric" id="v121-ht-hearts-' + i + '" min="0" max="13" value="' + (e.hearts || 0) + '" aria-label="Hearts for ' + esc(p.name) + '">' +
          '<label class="v121-check"><input type="checkbox" id="v121-ht-qs-' + i + '"' + (e.queenOfSpades ? ' checked' : '') + '> Q</label>' +
          '<label class="v121-check"><input type="checkbox" id="v121-ht-moon-' + i + '"' + ((h.shooterIdx === i) || e.shotMoon ? ' checked' : '') + '> Moon</label>' +
          '</span></div>';
      }).join('');
    }
    if (type === 'nertz' || type === 'rummikub') {
      var rr = g.rounds[index];
      var entries = (rr.detail && rr.detail.entries) || g.players.map(function (p, i) { return { name: p.name, delta: (rr.deltas || [])[i] || 0 }; });
      var nzCallers = [];
      if (type === 'nertz') {
        if (global.NertzLogic && typeof global.NertzLogic.nzRoundCallerIdxs === 'function') nzCallers = global.NertzLogic.nzRoundCallerIdxs(rr, g.players.length) || [];
        else if (Array.isArray(rr.callerIdxs)) nzCallers = rr.callerIdxs;
        else if (rr.detail && Array.isArray(rr.detail.callerIdxs)) nzCallers = rr.detail.callerIdxs;
        else if (rr.callerIdx != null) nzCallers = [rr.callerIdx];
        else if (rr.detail && rr.detail.callerIdx != null) nzCallers = [rr.detail.callerIdx];
      }
      return g.players.map(function (p, i) {
        var e = entries[i] || {};
        var marked = !!(e.calledNertz || nzCallers.indexOf(i) >= 0);
        var extra = type === 'nertz'
          ? '<button type="button" class="v121-nz-pill" id="v121-nz-nertz-' + i + '" aria-pressed="' + (marked ? 'true' : 'false') + '" aria-label="' + esc(p.name) + ' got Nertz">NERTZ</button>'
          : '';
        return '<div class="v121-row"><span class="v121-name">' + esc(p.name) + '</span><span class="v121-fields">' +
          '<input type="number" inputmode="numeric" id="v121-delta-' + i + '" value="' + (Number(e.delta != null ? e.delta : e.net) || 0) + '" aria-label="Round score for ' + esc(p.name) + '">' +
          extra + '</span></div>';
      }).join('');
    }
    if (type === 'qwirkle') {
      var t = ((g.qw && g.qw.history) || [])[index] || {};
      return '<div class="v121-row"><span class="v121-name">' + esc(t.playerName || '') + '</span><span class="v121-fields">' +
        '<input type="number" inputmode="numeric" id="v121-qw-pts" value="' + (t.points || 0) + '" aria-label="Turn points">' +
        '<input type="number" inputmode="numeric" id="v121-qw-qw" min="0" max="3" value="' + (t.qwirkles || 0) + '" aria-label="Qwirkles">' +
        '<label class="v121-check"><input type="checkbox" id="v121-qw-out"' + (t.wentOut ? ' checked' : '') + '> Out</label>' +
        '</span></div>';
    }
    if (type === 'backgammon') {
      var bg = (g.bg && g.bg.rounds) || g.rounds || [];
      var d = (bg[index] && bg[index].detail) || {};
      var players = (g.bg && g.bg.players) || g.players;
      return '<div class="v121-row"><span class="v121-name">Winner</span><span class="v121-fields"><select id="v121-bg-who">' +
        players.map(function (p, i) { return '<option value="' + i + '"' + ((d.winnerIndex === i) ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') +
        '</select></span></div>' +
        '<div class="v121-row"><span class="v121-name">Result</span><span class="v121-fields"><select id="v121-bg-kind">' +
        ['single', 'gammon', 'backgammon'].map(function (k) { return '<option value="' + k + '"' + ((d.winType === k) ? ' selected' : '') + '>' + k + '</option>'; }).join('') +
        '</select></span></div>';
    }
    if (type === 'euchre') {
      var eu = g.eu || g;
      var hand = (eu.history || [])[index] || {};
      return '<div class="v121-row"><span class="v121-name">Scoring team</span><span class="v121-fields"><select id="v121-eu-team">' +
        '<option value="0"' + (hand.scoringTeam === 0 ? ' selected' : '') + '>Team 1</option>' +
        '<option value="1"' + (hand.scoringTeam === 1 ? ' selected' : '') + '>Team 2</option>' +
        '</select></span></div>' +
        '<div class="v121-row"><span class="v121-name">Points</span><span class="v121-fields"><select id="v121-eu-pts">' +
        [1, 2, 4].map(function (n) { return '<option value="' + n + '"' + (hand.points === n ? ' selected' : '') + '>+' + n + '</option>'; }).join('') +
        '</select></span></div>';
    }
    if (type === 'spoons') {
      var st = (global.TallyItSpoons && global.TallyItSpoons.getRawState && global.TallyItSpoons.getRawState()) || g.spoons || {};
      var elim = (st.eliminations || [])[index] || {};
      return '<div class="v121-row"><span class="v121-name">Went out</span><span class="v121-fields"><select id="v121-sp-who">' +
        (st.players || g.players || []).map(function (p, i) {
          return '<option value="' + i + '"' + (elim.playerIndex === i ? ' selected' : '') + '>' + esc(p.name) + '</option>';
        }).join('') + '</select></span></div>';
    }
    return '<p class="v121-err">This game has no editable round fields.</p>';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function applySave() {
    var g = game();
    if (!g || !draft) return;
    var i = draft.index;
    var res = { ok: false, error: 'Could not save that edit.' };
    try {
      if (g.type === 'ohhell') {
        var entries = g.players.map(function (_, k) { return { bid: num('v121-oh-bid-' + k), tricksWon: num('v121-oh-tricks-' + k) }; });
        res = global.TallyItOhHell.editRound(g, i, entries);
      } else if (g.type === 'hearts') {
        var hEntries = g.players.map(function (_, k) {
          return { hearts: num('v121-ht-hearts-' + k), queenOfSpades: checked('v121-ht-qs-' + k), shotMoon: checked('v121-ht-moon-' + k) };
        });
        res = global.TallyItHearts.editRound(g, i, hEntries);
      } else if (g.type === 'nertz') {
        var nz = g.players.map(function (_, k) { return { delta: num('v121-delta-' + k), calledNertz: checked('v121-nz-nertz-' + k) }; });
        res = global.NertzLogic.editRound(g, i, nz);
      } else if (g.type === 'rummikub') {
        var rk = g.players.map(function (_, k) { return { delta: num('v121-delta-' + k) }; });
        res = global.RummikubLogic.editRound(g, i, rk);
      } else if (g.type === 'qwirkle') {
        res = global.TallyItQwirkle.editRound(g.qw, i, { points: num('v121-qw-pts'), qwirkles: num('v121-qw-qw'), wentOut: checked('v121-qw-out') });
        if (res && res.ok !== false && typeof global.renderQwirkle === 'function') {
          g.qw = res.state || g.qw;
        }
      } else if (g.type === 'backgammon') {
        var bgRes = global.TallyItBackgammon.editRound(g.bg, i, { winnerIndex: num('v121-bg-who'), winType: doc.getElementById('v121-bg-kind').value });
        res = bgRes;
        if (bgRes && bgRes.ok) g.bg = bgRes.state;
      } else if (g.type === 'euchre') {
        var euRes = global.EuchreLogic.editRound(g.eu, i, { scoringTeam: num('v121-eu-team'), points: num('v121-eu-pts') });
        res = euRes;
        if (euRes && euRes.ok) g.eu = euRes.state;
      } else if (g.type === 'spoons') {
        var next = global.TallyItSpoons.editRound(global.TallyItSpoons.getRawState(), i, num('v121-sp-who'));
        if (!next) res = { ok: false, error: 'Could not save that edit.' };
        else {
          global.TallyItSpoons.restore(next);
          res = { ok: true };
        }
      }
    } catch (e) {
      res = { ok: false, error: (e && e.message) || 'Could not save that edit.' };
    }
    if (!res || res.ok === false) {
      var err = sheet.querySelector('.v121-err');
      if (err) { err.hidden = false; err.textContent = (res && res.error) || 'Could not save that edit.'; }
      return;
    }
    g._v121EditPending = true;
    close();
    rerender();
    var crossed = !!(g.isGameOver || (g.bg && g.bg.over) || (g.eu && g.eu.over) || (g.qw && g.qw.isGameOver) || (g.spoons && g.spoons.isGameOver));
    try {
      if (g.type === 'spoons' && global.TallyItSpoons && global.TallyItSpoons.getState) {
        crossed = crossed || !!(global.TallyItSpoons.getState() || {}).isGameOver;
      }
    } catch (_) {}
    if (crossed && typeof global.openEndGameModal === 'function') {
      try { global.openEndGameModal(); } catch (_) {}
    } else if (!crossed) {
      try {
        var modal = doc.getElementById('v21-end-game-modal');
        if (modal && !modal.hidden && typeof global.closeEndGameModal === 'function') global.closeEndGameModal();
      } catch (_) {}
    }
  }

  function open(index) {
    var g = game();
    if (!g) return;
    draft = { index: index };
    ensureSheet();
    sheet.hidden = false;
    sheet.setAttribute('data-game', g.type === 'other' ? 'custom' : g.type);
    sheet.setAttribute('data-tt-kb-lift', '1');
    doc.documentElement.classList.add('tt-sheet-open');
    var label = g.type === 'hearts' || g.type === 'euchre' ? 'hand' : (g.type === 'qwirkle' ? 'turn' : 'round');
    sheet.innerHTML = '<div class="v121-card">' +
      '<h2 class="v121-title">Edit ' + label + ' ' + (index + 1) + '</h2>' +
      '<p class="v121-err" hidden></p>' +
      '<div class="v121-body">' + fieldsHtml(g, index) + '</div>' +
      '<div class="v121-actions">' +
      '<button type="button" class="v121-cancel">Cancel</button>' +
      '<button type="button" class="v121-save">Save</button>' +
      '</div></div>';
    sheet.querySelector('.v121-cancel').addEventListener('click', close);
    sheet.querySelector('.v121-save').addEventListener('click', applySave);
    sheet.querySelectorAll('.v121-nz-pill').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var on = btn.getAttribute('aria-pressed') === 'true';
        btn.setAttribute('aria-pressed', on ? 'false' : 'true');
      });
    });
    placeSheet();
    var first = sheet.querySelector('input, select');
    if (first) try { first.focus(); } catch (_) {}
  }

  function undoEdit() {
    var g = game();
    if (!g || !g._v121EditPending) return false;
    var ok = false;
    try {
      if (g.type === 'ohhell') ok = global.TallyItOhHell.undoRoundEdit(g).ok;
      else if (g.type === 'hearts') ok = global.TallyItHearts.undoRoundEdit(g).ok;
      else if (g.type === 'nertz') ok = global.NertzLogic.undoRoundEdit(g).ok;
      else if (g.type === 'rummikub') ok = global.RummikubLogic.undoRoundEdit(g).ok;
      else if (g.type === 'qwirkle') {
        var qr = global.TallyItQwirkle.undoRoundEdit(g.qw);
        ok = !!(qr && qr.ok !== false);
        if (ok) g.qw = qr.state || g.qw;
      } else if (g.type === 'backgammon') {
        var br = global.TallyItBackgammon.undoRoundEdit(g.bg);
        ok = !!(br && br.ok);
        if (ok) g.bg = br.state;
      } else if (g.type === 'euchre') {
        var er = global.EuchreLogic.undoRoundEdit(g.eu);
        ok = !!(er && er.ok);
        if (ok) g.eu = er.state;
      } else if (g.type === 'spoons') {
        var raw = global.TallyItSpoons.getRawState();
        if (raw && raw._v121EditUndo) { global.TallyItSpoons.restore(global.TallyItSpoons.undoRoundEdit(raw)); ok = true; }
      }
    } catch (_) { ok = false; }
    if (ok) {
      delete g._v121EditPending;
      rerender();
    }
    return ok;
  }

  function bindHistory() {
    if (!doc || doc._v121HistBound) return;
    doc._v121HistBound = true;
    doc.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      var g = game();
      if (!g) return;
      var item = t.closest('.oh-history-item, .ht-history-item, .qw-history-item, .rk-history-row, .nz-hist-round, #bg-history li, .sp-h-row, .sp-row.is-out, .eu-recent-hand');
      if (!item) return;
      if (item.classList.contains('bg-ledger-empty') || item.classList.contains('sp-h-empty')) return;
      var index = -1;
      if (item.dataset.round) index = Number(item.dataset.round) - 1;
      else if (item.dataset.hand) index = Number(item.dataset.hand) - 1;
      else if (item.dataset.turn) index = Number(item.dataset.turn) - 1;
      else if (item.dataset.idx != null && item.dataset.idx !== '') index = Number(item.dataset.idx);
      else if (item.parentNode && item.parentNode.id === 'bg-history') index = Array.prototype.indexOf.call(item.parentNode.children, item);
      if (index >= 0) {
        ev.preventDefault();
        open(index);
      }
    });
  }

  function onViewport() { placeSheet(); }

  if (doc) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', bindHistory);
    else bindHistory();
  }
  if (global.visualViewport) {
    global.visualViewport.addEventListener('resize', onViewport);
    global.visualViewport.addEventListener('scroll', onViewport);
  }
  global.addEventListener('resize', onViewport);

  global.TallyItRoundEdit = { open: open, close: close, undoEdit: undoEdit, placeSheet: placeSheet };
})(typeof window !== 'undefined' ? window : globalThis);

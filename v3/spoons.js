/* ==========================================================================
   TallyIt v44 - Spoons UI (window.SpoonsUI). Smoked Walnut & Hammered Copper.
   Renders #sp-shell (spoons_markup.html) from window.TallyItSpoons (spoons_scoring.js, loaded first).

   UI CONTRACT (what this file reads / calls on window.TallyItSpoons)
   ------------------------------------------------------------------
   getState() -> null | {
       gameId: 'spoons',
       round: number,                         // round being played (1-based)
       players: [{ id:'p0', name, userId|null, outRound:number|null, place:number }],   // seat order
       history: [{ round:number, outPlayerId:'pN' }],                                   // one entry per knock-out, undone entries removed
       winnerId: 'pN' | null,                 // set as soon as one player is left
       isGameOver: boolean,
       canUndo: boolean }
   knockOut(playerId)   Missed Spoon: that player is out for the current round (throws if already out / game over)
   undo()               reverses the last knock-out (throws when nothing to undo)
   finishAndSave({save?}) -> Promise<record>   builds the standard record, hands it to opts.save or window.TallyItSaveGame,
                                              clears the active game; throws unless exactly one player remains
   Events on document: 'tallyit:spoons-change' (detail = getState(), also fired with null after save/reset)
                       'tallyit:spoons-saved'  (detail = record)

   WHAT THIS FILE EXPOSES: window.SpoonsUI = { render(), knockOut(id), undo(), finish(), toggleHistory() }
   The engine calls SpoonsUI.render() whenever the Spoons screen is shown; the UI re-renders itself on every change event.
   Finish & Save passes window.TallyItSaveGame (defined by the engine) so the game lands in History like every other game.
   No letters, no stepper, no emojis. Names are inserted with textContent (never innerHTML).
   ========================================================================== */
(function (global) {
  'use strict';

  var doc = global.document;
  var historyOpen = false;
  var msgTimer = null;
  var lastOutId = null;
  var SPOON_SRC = 'assets/spoons/spoons_silver_spoon.webp';

  function api() { return global.TallyItSpoons || null; }
  function $(id) { return doc.getElementById(id); }
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function visible() { var s = $('sp-shell'); return !!(s && s.offsetParent !== null); }
  function titleFor(round, over) { return over ? 'SPOONS · ROUND ' + round + ' · FINAL' : 'SPOONS · ROUND ' + round; }

  function spoonImg(cls) {
    var img = doc.createElement('img');
    img.className = cls || 'sp-asset-spoon';
    img.src = SPOON_SRC;
    img.alt = '';
    img.width = 140;
    img.height = 640;
    img.decoding = 'async';
    img.draggable = false;
    img.setAttribute('aria-hidden', 'true');
    return img;
  }

  function fanAngles(n) {
    if (n <= 0) return [];
    if (n === 1) return [0];
    var spread = Math.min(26, 8 + n * 4);
    var start = -spread;
    var step = (2 * spread) / (n - 1);
    var out = [];
    for (var i = 0; i < n; i++) out.push(start + i * step);
    return out;
  }

  function renderFan(count) {
    var fan = $('sp-fan');
    if (!fan) return;
    fan.textContent = '';
    var shown = Math.max(0, count | 0);
    var draw = Math.min(shown, 8);
    fan.setAttribute('data-count', String(draw));
    var angles = fanAngles(draw);
    for (var i = 0; i < draw; i++) {
      var img = spoonImg('sp-fan-spoon');
      var x = draw === 1 ? 0 : ((i / (draw - 1)) - 0.5) * Math.min(108, 28 + draw * 16);
      img.setAttribute('style', '--sp-rot:' + angles[i] + 'deg;--sp-x:' + x + 'px');
      fan.appendChild(img);
    }
  }

  function showMsg(text) {
    var m = $('sp-msg'); if (!m) return;
    if (msgTimer) { clearTimeout(msgTimer); msgTimer = null; }
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.textContent = text; m.hidden = false;
    msgTimer = setTimeout(function () { m.hidden = true; }, 4000);
  }

  function renderEmpty() {
    var list = $('sp-list'); if (!list) return;
    list.textContent = '';
    list.appendChild(el('div', 'sp-h-empty', 'No Spoons game in progress. Start one from Play.'));
    if ($('sp-round')) $('sp-round').textContent = 'SPOONS · ROUND 1';
    if ($('sp-center-label')) $('sp-center-label').textContent = 'Spoons in Center';
    renderFan(0);
    if ($('sp-winner')) $('sp-winner').hidden = true;
    if ($('sp-prompt')) $('sp-prompt').hidden = true;
    var fin0 = $('sp-btn-finish'); if (fin0) fin0.disabled = true;
    if ($('sp-history-list')) $('sp-history-list').textContent = '';
    if ($('sp-history-count')) $('sp-history-count').textContent = '0 rounds';
  }

  function render() {
    if (!doc || !$('sp-shell')) return;
    var A = api(), st = A ? A.getState() : null;
    if (!st) { renderEmpty(); return; }
    var byId = {}; st.players.forEach(function (p) { byId[p.id] = p; });
    var left = st.players.filter(function (p) { return p.outRound == null; }).length;
    var winner = st.winnerId ? byId[st.winnerId] : null;
    var center = Math.max(0, left - 1);

    if ($('sp-round')) $('sp-round').textContent = titleFor(st.round, st.isGameOver);
    if ($('sp-prompt')) $('sp-prompt').hidden = true;
    if ($('sp-q')) $('sp-q').textContent = 'Who missed the spoon?';
    if ($('sp-hint')) $('sp-hint').textContent = left + ' of ' + st.players.length + ' still in. Tap Missed Spoon to knock them out.';

    var label = $('sp-center-label');
    if (label) {
      if (st.isGameOver && winner) label.textContent = winner.name + ' wins';
      else label.textContent = center + (center === 1 ? ' Spoon in Center' : ' Spoons in Center');
    }
    renderFan(st.isGameOver ? 0 : center);

    var wb = $('sp-winner');
    if (wb) {
      wb.hidden = !st.isGameOver;
      if (st.isGameOver && winner) {
        $('sp-win-name').textContent = winner.name + ' wins';
        $('sp-win-sub').textContent = 'Won after ' + st.history.length + (st.history.length === 1 ? ' round' : ' rounds') + '. Save the game to add it to History.';
      }
    }

    var list = $('sp-list'); list.textContent = '';
    var active = [];
    var out = [];
    st.players.forEach(function (p) { (p.outRound == null ? active : out).push(p); });
    out.sort(function (a, b) { return a.outRound - b.outRound; });

    active.forEach(function (p) {
      var isWin = !!(winner && winner.id === p.id);
      var row = el('div', 'sp-row' + (isWin ? ' is-winner' : '') + (lastOutId === p.id ? ' is-just-out' : ''));
      row.setAttribute('role', 'listitem');
      row.dataset.id = p.id;
      row.appendChild(el('span', 'sp-name', p.name));
      var tok = el('span', 'sp-row-spoon');
      tok.appendChild(spoonImg('sp-asset-spoon'));
      row.appendChild(tok);
      if (!st.isGameOver) {
        var btn = el('button', 'sp-missed', 'Missed Spoon');
        btn.type = 'button';
        btn.setAttribute('aria-label', 'Missed Spoon: ' + p.name);
        btn.addEventListener('click', function () { knockOut(p.id); });
        row.appendChild(btn);
      } else {
        row.appendChild(el('span', 'sp-win-kicker', isWin ? 'Winner' : ''));
      }
      list.appendChild(row);
    });
    out.forEach(function (p) {
      var row = el('div', 'sp-row is-out' + (lastOutId === p.id ? ' is-just-out' : ''));
      row.setAttribute('role', 'button');
      row.setAttribute('tabindex', '0');
      row.dataset.id = p.id;
      row.dataset.round = String(p.outRound);
      row.setAttribute('aria-label', 'Edit round ' + p.outRound);
      row.appendChild(el('span', 'sp-out-label', p.name + ' — Out (Rd ' + p.outRound + ')'));
      list.appendChild(row);
    });
    lastOutId = null;

    var fin = $('sp-btn-finish');
    if (fin) fin.disabled = !st.isGameOver;

    var hl = $('sp-history-list');
    if (hl) {
      hl.textContent = '';
      if ($('sp-history-count')) $('sp-history-count').textContent = st.history.length + (st.history.length === 1 ? ' round' : ' rounds');
      if (!st.history.length) hl.appendChild(el('li', 'sp-h-empty', 'No one is out yet.'));
      st.history.slice().reverse().forEach(function (h) {
        var who = byId[h.outPlayerId], li = el('li', 'sp-h-row');
        li.dataset.round = String(h.round);
        li.setAttribute('role', 'button');
        li.setAttribute('tabindex', '0');
        li.setAttribute('aria-label', 'Edit round ' + h.round);
        li.appendChild(el('span', 'sp-h-round', 'Round ' + h.round));
        var w = el('span', 'sp-h-who'); w.appendChild(el('b', null, who ? who.name : '?')); w.appendChild(doc.createTextNode(' went out'));
        li.appendChild(w); hl.appendChild(li);
      });
    }
    var hs = $('sp-history'), hb = $('sp-btn-history');
    if (hs) hs.hidden = !historyOpen;
    if (hb) hb.setAttribute('aria-expanded', String(historyOpen));
  }

  function knockOut(id) {
    var A = api(); if (!A) return;
    try {
      lastOutId = id; A.knockOut(id); showMsg('');
      try {
        const st = global.ScoreTracker && ScoreTracker.getState && ScoreTracker.getState();
        if (st && st.currentGame) delete st.currentGame._v121EditPending;
      } catch (_) {}
    }
    catch (e) { lastOutId = null; showMsg(e && e.message ? e.message : 'Could not knock that player out.'); }
  }
  function undo() {
    var A = api(); if (!A) return false;
    var before = A.getState();
    if (!before || !before.canUndo) return false;
    try { A.undo(); showMsg(''); render(); return true; } catch (e) { showMsg(e && e.message ? e.message : 'Nothing to undo.'); return false; }
  }
  function finish() {
    var A = api(); if (!A) return;
    var btn = $('sp-btn-finish'); if (btn) btn.disabled = true;
    Promise.resolve().then(function () { return A.finishAndSave({ save: global.TallyItSaveGame }); })
      .catch(function (e) { showMsg(e && e.message ? e.message : 'Could not save the game.'); render(); });
  }
  function toggleHistory() { historyOpen = !historyOpen; render(); }

  if (doc) doc.addEventListener('tallyit:spoons-change', function () { if (visible()) render(); });

  global.SpoonsUI = { render: render, knockOut: knockOut, undo: undo, finish: finish, toggleHistory: toggleHistory };
})(typeof window !== 'undefined' ? window : globalThis);

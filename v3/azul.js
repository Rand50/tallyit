/* Azul UI (window.AzulUI). Reads window.AzulLogic. */
(function (global) {
  'use strict';
  var doc = global.document;
  var selected = 0;
  var editing = null;
  var FLOOR_PILLS = [1, 2, 3, 4, 5, 6, 7];

  function api() { return global.AzulLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'azul' ? (g.az || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That score change is not legal.');
      return false;
    }
    if (global.AzulEngineSync) global.AzulEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('az-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }

  var DIAMOND = '<span class="az-seat-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3.2l8.8 8.8L12 20.8 3.2 12z"/><path d="M12 7.2L16.8 12 12 16.8 7.2 12z"/></svg></span>';

  function player() {
    var s = state();
    if (!s || !s.players) return null;
    if (typeof s.selected === 'number') selected = s.selected;
    if (selected < 0 || selected >= s.players.length) selected = 0;
    return s.players[selected];
  }

  function pickSeat(i) {
    var A = api(); var s = state();
    selected = i;
    editing = null;
    if (A && s) apply(A.selectPlayer(s, i));
    else render();
  }

  function renderStandings(s, A) {
    var box = $('az-standings'); if (!box) return;
    box.textContent = '';
    var ranked = A.standings(s);
    var leaderScore = ranked.length ? ranked[0].score : 0;
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      var isPick = selected === i;
      var isLead = A.playerTotal(s, i) === leaderScore && leaderScore > 0;
      btn.className = 'az-seat' + (isPick ? ' is-pick' : '') + (isLead && !isPick ? ' is-lead' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', isPick ? 'true' : 'false');
      btn.dataset.seat = String(i);
      var name = doc.createElement('span'); name.className = 'az-seat-name'; name.textContent = p.name;
      var line = doc.createElement('span'); line.className = 'az-seat-line';
      var score = doc.createElement('span'); score.className = 'az-seat-score'; score.textContent = String(A.playerTotal(s, i));
      line.appendChild(score);
      if (isPick) line.insertAdjacentHTML('beforeend', DIAMOND);
      btn.appendChild(name);
      btn.appendChild(line);
      btn.addEventListener('click', function () { pickSeat(i); });
      box.appendChild(btn);
    });
  }

  function renderTabs(s) {
    var box = $('az-tabs'); if (!box) return;
    box.textContent = '';
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'az-tab' + (selected === i ? ' is-pick' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', selected === i ? 'true' : 'false');
      btn.textContent = p.name;
      btn.addEventListener('click', function () { pickSeat(i); });
      box.appendChild(btn);
    });
  }

  function signed(n) {
    if (n > 0) return '+' + n;
    return String(n);
  }

  function renderRound(s, A) {
    var p = player();
    var ri = s.currentRound || 0;
    var round = p && p.rounds ? p.rounds[ri] : { tilePoints: 0, floorCount: 0 };
    var br = A.roundBreakdown(s, selected, ri);
    var h = $('az-round-h');
    if (h) h.textContent = 'ROUND ' + (ri + 1);
    var prev = $('az-round-prev');
    var next = $('az-round-next');
    if (prev) prev.disabled = ri <= 0;
    if (next) next.disabled = ri >= s.roundCount - 1;
    var tiles = round.tilePoints || 0;
    if (editing === 'tiles') {
      var valBtn = $('az-tiles-val');
      if (valBtn && valBtn.tagName !== 'INPUT') {
        var inp = doc.createElement('input');
        inp.type = 'number';
        inp.inputMode = 'numeric';
        inp.min = '0';
        inp.step = '1';
        inp.id = 'az-tiles-val';
        inp.className = 'az-val';
        inp.value = String(tiles);
        inp.setAttribute('aria-label', 'Tile Points score');
        inp.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') { ev.preventDefault(); commitTiles(inp.value); }
          if (ev.key === 'Escape') { editing = null; render(); }
        });
        inp.addEventListener('blur', function () { commitTiles(inp.value); });
        valBtn.replaceWith(inp);
        setTimeout(function () { try { inp.focus({ preventScroll: true }); inp.select(); } catch (_) {} }, 0);
      }
    } else {
      var cur = $('az-tiles-val');
      if (cur && cur.tagName === 'INPUT') {
        var btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'az-val';
        btn.id = 'az-tiles-val';
        cur.replaceWith(btn);
        cur = btn;
      }
      if (cur) {
        cur.textContent = String(tiles);
        cur.setAttribute('aria-label', 'Tile Points ' + tiles + ', tap to type a score');
        if (!cur.dataset.bound) {
          cur.dataset.bound = '1';
          cur.addEventListener('click', function () { editing = 'tiles'; render(); });
        }
      }
    }
    var pills = $('az-floor-pills');
    if (pills) {
      pills.textContent = '';
      FLOOR_PILLS.forEach(function (n) {
        var b = doc.createElement('button');
        b.type = 'button';
        b.className = 'az-pill' + (round.floorCount === n ? ' is-on' : '');
        b.textContent = String(A.FLOOR_PENALTIES[n]);
        b.setAttribute('aria-pressed', round.floorCount === n ? 'true' : 'false');
        b.setAttribute('aria-label', 'Floor Line ' + A.FLOOR_PENALTIES[n] + ' (' + n + ' broken tile' + (n === 1 ? '' : 's') + ')');
        b.addEventListener('click', function () { apply(A.toggleFloorCount(s, selected, ri, n)); });
        pills.appendChild(b);
      });
    }
    var rs = $('az-round-score');
    if (rs) rs.textContent = signed(br.net);
    var clamp = $('az-clamp');
    if (clamp) clamp.hidden = !br.clamped;
  }

  function commitTiles(raw) {
    if (editing !== 'tiles') return;
    var A = api(); var s = state();
    if (!A || !s) return;
    var n = Math.trunc(Number(raw));
    editing = null;
    if (!Number.isFinite(n)) { render(); return; }
    apply(A.setTilePoints(s, selected, s.currentRound || 0, n));
  }

  function renderBonuses(s, A) {
    var p = player();
    if (!p) return;
    var rows = $('az-rows-val'); if (rows) rows.textContent = String(p.completedRows || 0);
    var cols = $('az-cols-val'); if (cols) cols.textContent = String(p.completedColumns || 0);
    var colors = $('az-colors-val'); if (colors) colors.textContent = String(p.completedColors || 0);
    var total = $('az-total');
    if (total) total.textContent = String(A.playerTotal(s, selected));
  }

  function bindOnce() {
    if (!doc || bindOnce.done) return;
    bindOnce.done = true;
    var minus = $('az-tiles-minus');
    var plus = $('az-tiles-plus');
    var val = $('az-tiles-val');
    var prev = $('az-round-prev');
    var next = $('az-round-next');
    var add = $('az-add-round');
    if (minus) minus.addEventListener('click', function () {
      var A = api(); var s = state(); if (!A || !s) return;
      apply(A.adjustTilePoints(s, selected, s.currentRound || 0, -1));
    });
    if (plus) plus.addEventListener('click', function () {
      var A = api(); var s = state(); if (!A || !s) return;
      apply(A.adjustTilePoints(s, selected, s.currentRound || 0, 1));
    });
    if (val) {
      val.dataset.bound = '1';
      val.addEventListener('click', function () { editing = 'tiles'; render(); });
    }
    if (prev) prev.addEventListener('click', function () {
      var A = api(); var s = state(); if (!A || !s) return;
      apply(A.setCurrentRound(s, Math.max(0, (s.currentRound || 0) - 1)));
    });
    if (next) next.addEventListener('click', function () {
      var A = api(); var s = state(); if (!A || !s) return;
      apply(A.setCurrentRound(s, Math.min(s.roundCount - 1, (s.currentRound || 0) + 1)));
    });
    if (add) add.addEventListener('click', function () {
      var A = api(); var s = state(); if (!A || !s) return;
      apply(A.addRound(s));
    });
    doc.querySelectorAll('#az-shell .az-bonus-row').forEach(function (row) {
      row.querySelectorAll('.az-step').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var A = api(); var s = state(); if (!A || !s) return;
          apply(A.adjustBonus(s, selected, row.dataset.bonus, Number(btn.dataset.dir) || 0));
        });
      });
    });
  }

  function render() {
    var A = api(); var s = state();
    if (!A || !s || !doc || !s.players) return;
    bindOnce();
    if (typeof s.selected === 'number') selected = s.selected;
    if (selected < 0 || selected >= s.players.length) selected = 0;
    showMsg('');
    renderStandings(s, A);
    renderTabs(s);
    renderRound(s, A);
    renderBonuses(s, A);
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 2 || list.length > 4) return { ok: false, error: 'Azul needs 2 to 4 players.' };
    return { ok: true, sides: list };
  }

  global.AzulUI = { render: render };
  global.AzulSetup = { pending: pending };
})(typeof window !== 'undefined' ? window : globalThis);

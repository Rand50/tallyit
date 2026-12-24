/* Libertalia UI (window.LibertaliaUI). Reads window.LibertaliaLogic. */
(function (global) {
  'use strict';
  var doc = global.document;

  function api() { return global.LibertaliaLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'libertalia' ? (g.lb || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That doubloon score is not legal.');
      return false;
    }
    if (global.LibertaliaEngineSync) global.LibertaliaEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('lb-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }

  function selectedPlayer(s) {
    var i = s && typeof s.selectedPlayer === 'number' ? s.selectedPlayer : 0;
    if (!s || !s.players || i < 0 || i >= s.players.length) return 0;
    return i;
  }
  function selectedVoyage(s) {
    var i = s && typeof s.selectedVoyage === 'number' ? s.selectedVoyage : 0;
    if (i < 0 || i > 2) return 0;
    return i;
  }

  function renderVoyages(s) {
    var pick = selectedVoyage(s);
    var cols = doc.querySelectorAll('#lb-ledger .lb-col');
    for (var i = 0; i < cols.length; i++) {
      var btn = cols[i];
      var voyage = Number(btn.getAttribute('data-voyage'));
      btn.classList.toggle('is-pick', pick === voyage);
      btn.setAttribute('aria-selected', pick === voyage ? 'true' : 'false');
    }
  }

  function renderLedger(s, A) {
    var body = $('lb-ledger-body'); if (!body) return;
    body.textContent = '';
    var pickP = selectedPlayer(s);
    var pickV = selectedVoyage(s);
    s.players.forEach(function (p, pi) {
      var tr = doc.createElement('tr');
      tr.className = pi === pickP ? 'is-pick' : '';
      var name = doc.createElement('th');
      name.scope = 'row';
      name.className = 'lb-name';
      var nameBtn = doc.createElement('button');
      nameBtn.type = 'button';
      nameBtn.className = 'lb-name-btn';
      nameBtn.textContent = p.name;
      nameBtn.addEventListener('click', function () {
        var A2 = api(); var cur = state(); if (!A2 || !cur) return;
        apply(A2.selectPlayer(cur, pi));
      });
      name.appendChild(nameBtn);
      tr.appendChild(name);
      for (var v = 0; v < 3; v++) {
        (function (voyage) {
          var td = doc.createElement('td');
          var btn = doc.createElement('button');
          btn.type = 'button';
          btn.className = 'lb-cell' + (pi === pickP && voyage === pickV ? ' is-pick' : '');
          btn.dataset.player = String(pi);
          btn.dataset.voyage = String(voyage);
          btn.textContent = String((p.voyages && p.voyages[voyage]) || 0);
          btn.setAttribute('aria-label', p.name + ' Voyage ' + (voyage + 1) + ' doubloons');
          btn.addEventListener('click', function () {
            var A2 = api(); var cur = state(); if (!A2 || !cur) return;
            apply(A2.selectCell(cur, pi, voyage));
          });
          td.appendChild(btn);
          tr.appendChild(td);
        })(v);
      }
      var tot = doc.createElement('td');
      tot.className = 'lb-total-cell';
      var badge = doc.createElement('span');
      badge.className = 'lb-doubloon';
      badge.textContent = String(A.playerTotal(p));
      tot.appendChild(badge);
      tr.appendChild(tot);
      body.appendChild(tr);
    });
  }

  function renderEntry(s) {
    var pi = selectedPlayer(s);
    var vi = selectedVoyage(s);
    var val = (s.players[pi].voyages && s.players[pi].voyages[vi]) || 0;
    var lab = $('lb-entry-lab');
    if (lab) lab.textContent = 'Voyage ' + (vi + 1) + ' doubloons';
    var input = $('lb-direct');
    if (input && doc.activeElement !== input) input.value = String(val);
    var minus = $('lb-minus'); if (minus) minus.disabled = val <= 0;
  }

  function renderTie(s, A) {
    var box = $('lb-tie'); if (!box) return;
    var tied = A.isTied(s);
    box.hidden = !tied;
    var rows = $('lb-tie-rows'); if (!rows) return;
    var active = doc.activeElement;
    if (active && active.classList && active.classList.contains('lb-tie-input') && rows.contains(active)) return;
    rows.textContent = '';
    if (!tied) return;
    A.tiedLeaders(s).forEach(function (row) {
      var wrap = doc.createElement('label');
      wrap.className = 'lb-tie-row';
      var name = doc.createElement('span');
      name.className = 'lb-tie-name';
      name.textContent = row.p.name;
      var input = doc.createElement('input');
      input.type = 'number';
      input.inputMode = 'numeric';
      input.min = '0';
      input.max = '99';
      input.step = '1';
      input.className = 'lb-tie-input';
      input.setAttribute('aria-label', row.p.name + ' Reputation');
      if (row.p.reputation != null) input.value = String(row.p.reputation);
      input.addEventListener('change', function () {
        var A2 = api(); var cur = state(); if (!A2 || !cur) return;
        apply(A2.setReputation(cur, row.i, input.value));
      });
      wrap.appendChild(name);
      wrap.appendChild(input);
      rows.appendChild(wrap);
    });
  }

  function bindOnce() {
    if (!doc || bindOnce.done) return;
    bindOnce.done = true;
    function bump(delta) {
      var A = api(); var s = state(); if (!A || !s) return;
      apply(A.bumpScore(s, selectedPlayer(s), selectedVoyage(s), delta));
    }
    var minus = $('lb-minus'); if (minus) minus.addEventListener('click', function () { bump(-1); });
    var plus = $('lb-plus'); if (plus) plus.addEventListener('click', function () { bump(1); });
    var plus5 = $('lb-plus5'); if (plus5) plus5.addEventListener('click', function () { bump(5); });
    var input = $('lb-direct');
    if (input) {
      input.addEventListener('change', function () {
        var A = api(); var s = state(); if (!A || !s) return;
        apply(A.setScore(s, selectedPlayer(s), selectedVoyage(s), input.value));
      });
    }
    var cols = doc.querySelectorAll('#lb-ledger .lb-col');
    for (var i = 0; i < cols.length; i++) {
      cols[i].addEventListener('click', function (ev) {
        var A = api(); var cur = state(); if (!A || !cur) return;
        apply(A.selectVoyage(cur, Number(ev.currentTarget.getAttribute('data-voyage'))));
      });
    }
  }

  function render() {
    var A = api(); var s = state();
    if (!A || !s || !doc || !s.players) return;
    bindOnce();
    showMsg('');
    renderVoyages(s);
    renderLedger(s, A);
    renderEntry(s);
    renderTie(s, A);
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 6) return { ok: false, error: 'Libertalia needs 1 to 6 players.' };
    return { ok: true, sides: list };
  }

  global.LibertaliaUI = { render: render };
  global.LibertaliaSetup = { pending: pending };
})(typeof window !== 'undefined' ? window : globalThis);

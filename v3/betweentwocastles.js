/* Between Two Castles UI (window.BetweenTwoCastlesUI). Reads window.BetweenTwoCastlesLogic. */
(function (global) {
  'use strict';
  var doc = global.document;

  function api() { return global.BetweenTwoCastlesLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'betweentwocastles' ? (g.btc || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That castle score is not legal.');
      return false;
    }
    if (global.BetweenTwoCastlesEngineSync) global.BetweenTwoCastlesEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('btc-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }

  var ICONS = {
    food: { bg: '#f0c14a', fg: '#7a4b00', d: '<circle cx="12" cy="13.2" r="5.2"/><path d="M12 8.2c.4-1.8 1.8-3 3.4-3.2"/><path d="M10.2 8.6c-.8-1.4-.4-2.8.6-3.6"/>' },
    living: { bg: '#d94b8c', fg: '#fff', d: '<path d="M5 13.5h14v5.2H5z"/><path d="M6.2 13.5V10a2 2 0 0 1 2-2h7.6a2 2 0 0 1 2 2v3.5"/><path d="M5 18.7v1.4M19 18.7v1.4"/>' },
    utility: { bg: '#e07a2f', fg: '#fff', d: '<path d="M12 4.8c2.4 2.6 4.4 4.6 4.4 7.4A4.4 4.4 0 0 1 12 16.6 4.4 4.4 0 0 1 7.6 12.2c0-2.8 2-4.8 4.4-7.4z"/><path d="M12 16.6v2.6"/>' },
    outdoor: { bg: '#3f9a4a', fg: '#fff', d: '<path d="M12 19.2V11"/><path d="M12 12.4c-3.4 0-5.4-2.2-5.4-4.4C9.2 8 12 9.4 12 12.4z"/><path d="M12 11.2c3.2 0 5.2-2 5.2-4.2C14.6 7 12 8.4 12 11.2z"/>' },
    activity: { bg: '#7cb342', fg: '#fff', d: '<circle cx="9" cy="16.4" r="2.1"/><circle cx="16.2" cy="14.8" r="2.1"/><path d="M11.1 16.4V7.2l7.2-1.6v9.2"/>' },
    corridor: { bg: '#8a9099', fg: '#fff', d: '<path d="M6 18.5h4v-3h4v-3h4v-3h-3"/><path d="M6 18.5V8.5"/>' },
    downstairs: { bg: '#3d6cb3', fg: '#fff', d: '<path d="M18 5.5h-4v3h-4v3H6v3h3"/><path d="M18 5.5v10"/>' },
    sleeping: { bg: '#4a6fd4', fg: '#fff', d: '<path d="M14.8 6.2A6.4 6.4 0 1 0 18 16.4 5.2 5.2 0 0 1 14.8 6.2z"/>' },
    ballrooms: { bg: '#d4a017', fg: '#fff', d: '<path d="M5 16.8h14"/><path d="M7 16.8V11l5-4.4 5 4.4v5.8"/><path d="M10 16.8v-3.2h4v3.2"/>' },
    towers: { bg: '#6b7280', fg: '#fff', d: '<path d="M8 19.2V9.2l4-3.4 4 3.4v10"/><path d="M8 12.2h8"/><path d="M10.4 19.2v-3.4h3.2v3.4"/>' },
    fountains: { bg: '#2aa3a0', fg: '#fff', d: '<path d="M12 5.4c1.8 2.2 3 3.6 3 5.2A3 3 0 0 1 12 13.6 3 3 0 0 1 9 10.6c0-1.6 1.2-3 3-5.2z"/><path d="M6.4 16.8c1.6-1.4 3.4-2 5.6-2s4 .6 5.6 2"/><path d="M5.4 19.2h13.2"/>' },
    grandFoyers: { bg: '#e06aa0', fg: '#fff', d: '<path d="M5.4 19.2V10.4L12 5.6l6.6 4.8v8.8"/><path d="M9.2 19.2v-5.2h5.6v5.2"/>' },
    bonusCards: { bg: '#8b5a2b', fg: '#fff', d: '<rect x="6.2" y="6.4" width="8.4" height="11.2" rx="1.2"/><rect x="9.4" y="5.2" width="8.4" height="11.2" rx="1.2"/>' },
    royalAttendants: { bg: '#7a4a28', fg: '#fff', d: '<circle cx="12" cy="8.2" r="2.4"/><path d="M7.4 18.6c.6-3.2 2.4-4.8 4.6-4.8s4 1.6 4.6 4.8"/>' },
    throneRoom: { bg: '#c9a227', fg: '#fff', d: '<path d="M7 18.8V11l5-4.6 5 4.6v7.8"/><path d="M9.4 18.8v-4h5.2v4"/><path d="M8.2 11h7.6"/>' }
  };

  function iconSvg(key) {
    var ic = ICONS[key] || ICONS.food;
    return '<span class="btc-ico" style="background:' + ic.bg + ';color:' + ic.fg + '" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' + ic.d + '</svg></span>';
  }

  function selectedCastle(s) {
    var i = s && typeof s.selectedCastle === 'number' ? s.selectedCastle : 0;
    if (!s || !s.castles || i < 0 || i >= s.castles.length) return 0;
    return i;
  }
  function selectedRow(s, A) {
    var keys = A.activeKeys(s);
    if (s && s.selectedRow && keys.indexOf(s.selectedRow) >= 0) return s.selectedRow;
    return keys[0];
  }

  function renderTabs(s, A) {
    var box = $('btc-castle-tabs'); if (!box) return;
    box.textContent = '';
    var pick = selectedCastle(s);
    s.castles.forEach(function (c, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'btc-tab' + (pick === i ? ' is-pick' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', pick === i ? 'true' : 'false');
      btn.textContent = A.castleLabel(s, i);
      btn.addEventListener('click', function () {
        var A2 = api(); var cur = state(); if (!A2 || !cur) return;
        apply(A2.selectCastle(cur, i));
      });
      box.appendChild(btn);
    });
  }

  function renderRows(s, A) {
    var host = $('btc-rows'); if (!host) return;
    host.textContent = '';
    var idx = selectedCastle(s);
    var castle = s.castles[idx];
    var rowKey = selectedRow(s, A);
    A.activeRows(s).forEach(function (row) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'btc-row' + (row.key === rowKey ? ' is-pick' : '');
      btn.dataset.key = row.key;
      btn.innerHTML = iconSvg(row.key);
      var lab = doc.createElement('span'); lab.className = 'btc-lab'; lab.textContent = row.label;
      var val = doc.createElement('span'); val.className = 'btc-val';
      val.textContent = String((castle.scores && castle.scores[row.key]) || 0);
      btn.appendChild(lab);
      btn.appendChild(val);
      btn.addEventListener('click', function () {
        var A2 = api(); var cur = state(); if (!A2 || !cur) return;
        apply(A2.selectRow(cur, row.key));
      });
      host.appendChild(btn);
    });
  }

  function renderStandings(s, A) {
    var box = $('btc-standings'); if (!box) return;
    box.textContent = '';
    A.standings(s).forEach(function (r) {
      var li = doc.createElement('li');
      li.className = 'btc-standing' + (r.isWinner && r.score > 0 ? ' is-lead' : '');
      li.innerHTML = '<span class="btc-place">' + r.place + '</span>' +
        '<span class="btc-who">' + r.name + '</span>' +
        '<span class="btc-pair">' + r.lowerCastle + ' / ' + r.higherCastle + '</span>' +
        '<strong class="btc-low">' + r.lowerCastle + '</strong>';
      box.appendChild(li);
    });
  }

  function renderEntry(s, A) {
    var idx = selectedCastle(s);
    var key = selectedRow(s, A);
    var row = A.ROWS.filter(function (r) { return r.key === key; })[0];
    var val = (s.castles[idx].scores && s.castles[idx].scores[key]) || 0;
    var lab = $('btc-direct-lab'); if (lab) lab.textContent = row ? row.label : 'Score';
    var input = $('btc-direct');
    if (input && doc.activeElement !== input) input.value = String(val);
    var minus = $('btc-minus'); if (minus) minus.disabled = val <= 0;
  }

  function bindOnce() {
    if (!doc || bindOnce.done) return;
    bindOnce.done = true;
    var castlesBtn = $('btc-mode-castles');
    var playersBtn = $('btc-mode-players');
    if (castlesBtn) castlesBtn.addEventListener('click', function () {
      var A = api(); var s = state(); if (!A || !s) return;
      apply(A.setView(s, 'castles'));
    });
    if (playersBtn) playersBtn.addEventListener('click', function () {
      var A = api(); var s = state(); if (!A || !s) return;
      apply(A.setView(s, 'players'));
    });
    function bump(delta) {
      var A = api(); var s = state(); if (!A || !s) return;
      apply(A.bumpScore(s, selectedCastle(s), selectedRow(s, A), delta));
    }
    var minus = $('btc-minus'); if (minus) minus.addEventListener('click', function () { bump(-1); });
    var plus = $('btc-plus'); if (plus) plus.addEventListener('click', function () { bump(1); });
    var plus5 = $('btc-plus5'); if (plus5) plus5.addEventListener('click', function () { bump(5); });
    var input = $('btc-direct');
    if (input) {
      input.addEventListener('change', function () {
        var A = api(); var s = state(); if (!A || !s) return;
        apply(A.setScore(s, selectedCastle(s), selectedRow(s, A), input.value));
      });
    }
    var undo = $('btc-undo');
    if (undo) undo.addEventListener('click', function () {
      if (global.TallyDockUndo && typeof global.TallyDockUndo.undo === 'function') global.TallyDockUndo.undo('betweentwocastles');
    });
    var save = $('btc-save');
    if (save) save.addEventListener('click', function () {
      if (global.TallyItV262 && typeof global.TallyItV262.log === 'function') global.TallyItV262.log();
      else {
        var logBtn = $('v262-log');
        if (logBtn) logBtn.click();
      }
    });
  }

  function render() {
    var A = api(); var s = state();
    if (!A || !s || !doc || !s.players || !s.castles) return;
    bindOnce();
    showMsg('');
    var view = s.view === 'players' ? 'players' : 'castles';
    var shell = $('btc-shell');
    if (shell) shell.classList.toggle('is-players', view === 'players');
    var cBtn = $('btc-mode-castles');
    var pBtn = $('btc-mode-players');
    if (cBtn) { cBtn.classList.toggle('is-pick', view === 'castles'); cBtn.setAttribute('aria-selected', view === 'castles' ? 'true' : 'false'); }
    if (pBtn) { pBtn.classList.toggle('is-pick', view === 'players'); pBtn.setAttribute('aria-selected', view === 'players' ? 'true' : 'false'); }
    renderTabs(s, A);
    var idx = selectedCastle(s);
    var title = $('btc-castle-title'); if (title) title.textContent = A.castleLabel(s, idx);
    var builders = $('btc-builders'); if (builders) builders.textContent = A.castleBuilders(s, idx);
    var total = A.castleTotal(s, s.castles[idx]);
    var score = $('btc-castle-score'); if (score) score.textContent = String(total);
    var tot = $('btc-castle-total'); if (tot) tot.textContent = String(total);
    renderRows(s, A);
    renderEntry(s, A);
    renderStandings(s, A);
    var undo = $('btc-undo');
    if (undo) undo.disabled = !A.canUndo(s);
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 2 || list.length > 8) return { ok: false, error: 'Between Two Castles needs 2 to 8 players.' };
    return { ok: true, sides: list };
  }

  global.BetweenTwoCastlesUI = { render: render };
  global.BetweenTwoCastlesSetup = { pending: pending };
})(typeof window !== 'undefined' ? window : globalThis);

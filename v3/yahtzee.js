/* Yahtzee UI (window.YahtzeeUI). Reads window.YahtzeeLogic. */
(function (global) {
  'use strict';
  var doc = global.document;
  var selected = 0;
  var openKey = null;

  function api() { return global.YahtzeeLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'yahtzee' ? (g.yz || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That score change is not legal.');
      return false;
    }
    if (global.YahtzeeEngineSync) global.YahtzeeEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('yz-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }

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
    closeSheet();
    if (A && s) apply(A.selectPlayer(s, i));
    else render();
  }

  function dieSvg(face) {
    var pips = {
      1: [[12, 12]],
      2: [[7, 7], [17, 17]],
      3: [[7, 7], [12, 12], [17, 17]],
      4: [[7, 7], [17, 7], [7, 17], [17, 17]],
      5: [[7, 7], [17, 7], [12, 12], [7, 17], [17, 17]],
      6: [[7, 7], [17, 7], [7, 12], [17, 12], [7, 17], [17, 17]]
    };
    var dots = (pips[face] || []).map(function (pt) {
      return '<circle cx="' + pt[0] + '" cy="' + pt[1] + '" r="1.7" fill="currentColor"/>';
    }).join('');
    return '<svg class="yz-die" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="3.2" fill="#fff" stroke="currentColor" stroke-width="1.75"/>' + dots + '</svg>';
  }

  function renderStandings(s, A) {
    var box = $('yz-standings'); if (!box) return;
    box.textContent = '';
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'yz-seat' + (selected === i ? ' is-pick' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', selected === i ? 'true' : 'false');
      btn.dataset.seat = String(i);
      var name = doc.createElement('span'); name.className = 'yz-seat-name'; name.textContent = p.name;
      var score = doc.createElement('span'); score.className = 'yz-seat-score'; score.textContent = String(A.playerTotal(s, i));
      btn.appendChild(name);
      btn.appendChild(score);
      btn.addEventListener('click', function () { pickSeat(i); });
      box.appendChild(btn);
    });
  }

  function renderTabs(s) {
    var box = $('yz-tabs'); if (!box) return;
    box.textContent = '';
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'yz-tab' + (selected === i ? ' is-pick' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', selected === i ? 'true' : 'false');
      btn.textContent = p.name;
      btn.addEventListener('click', function () { pickSeat(i); });
      box.appendChild(btn);
    });
  }

  function scoreLabel(v) {
    return v === null || v === undefined ? '' : String(v);
  }

  function renderRows(s, A, section, hostId) {
    var host = $(hostId); if (!host) return;
    host.textContent = '';
    var p = player();
    A.CATEGORIES.filter(function (c) { return c.section === section; }).forEach(function (cat) {
      var val = p && p.scores ? p.scores[cat.key] : null;
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'yz-row' + (val !== null && val !== undefined ? ' is-scored' : '') + (cat.key === 'yahtzee' ? ' is-yahtzee' : '') + (cat.kind === 'fixed' ? ' is-fixed' : '');
      btn.dataset.key = cat.key;
      btn.setAttribute('aria-label', cat.label + (val === null || val === undefined ? ', not scored' : ', ' + val));
      if (cat.kind === 'upper') {
        btn.insertAdjacentHTML('beforeend', dieSvg(cat.face));
      }
      var lab = doc.createElement('span');
      lab.className = 'yz-lab';
      lab.textContent = cat.section === 'upper' ? cat.short : cat.label;
      var num = doc.createElement('span');
      num.className = 'yz-val';
      num.textContent = scoreLabel(val);
      btn.appendChild(lab);
      btn.appendChild(num);
      btn.addEventListener('click', function () { openScore(cat.key); });
      host.appendChild(btn);
    });
  }

  function renderMeter(s, A) {
    var sum = A.playerSummary(s, selected);
    var text = $('yz-bonus-text');
    if (text) text.textContent = 'Bonus +35 (' + sum.upperSubtotal + '/63)';
    var meter = $('yz-meter');
    if (meter) meter.setAttribute('aria-valuenow', String(Math.min(63, sum.upperSubtotal)));
    var fill = $('yz-meter-fill');
    if (fill) fill.style.width = Math.min(100, Math.round((sum.upperSubtotal / 63) * 100)) + '%';
    var up = $('yz-upper-sub'); if (up) up.textContent = String(sum.upperSubtotal);
    var low = $('yz-lower-sub'); if (low) low.textContent = String(sum.lowerTotal);
    var grand = $('yz-grand'); if (grand) grand.textContent = String(sum.grandTotal);
    var yb = $('yz-bonus-val'); if (yb) yb.textContent = String(sum.yahtzeeBonusPoints);
    var plus = $('yz-bonus-plus');
    var minus = $('yz-bonus-minus');
    var scored = s.players[selected] && s.players[selected].scores && s.players[selected].scores.yahtzee === 50;
    if (plus) plus.disabled = !scored;
    if (minus) minus.disabled = !sum.yahtzeeBonus;
    var box = $('yz-yzbonus');
    if (box) box.classList.toggle('is-ready', !!scored);
  }

  function renderFinish(s, A) {
    var box = $('yz-finish'); if (!box) return;
    var done = A.isGameComplete(s);
    box.hidden = !done;
    if (!done) return;
    var ranked = A.standings(s);
    var winners = ranked.filter(function (r) { return r.isWinner; }).map(function (r) { return r.name; });
    var line = $('yz-finish-winner');
    if (line) line.textContent = winners.join(', ') + (winners.length > 1 ? ' share the win' : ' wins') + ' with ' + ranked[0].score;
  }

  function closeSheet() {
    openKey = null;
    var sheet = $('yz-sheet');
    if (sheet) sheet.hidden = true;
  }

  function openScore(key) {
    var A = api(); var s = state();
    if (!A || !s) return;
    var cat = A.CATEGORIES.filter(function (c) { return c.key === key; })[0];
    if (!cat) return;
    openKey = key;
    var sheet = $('yz-sheet');
    var title = $('yz-sheet-title');
    var hint = $('yz-sheet-hint');
    var chips = $('yz-sheet-chips');
    if (title) title.textContent = cat.label;
    if (hint) {
      hint.textContent = cat.kind === 'upper'
        ? 'Tap how many ' + cat.short + ' you rolled.'
        : cat.kind === 'fixed'
          ? 'Score ' + cat.value + ', or scratch with 0.'
          : 'Enter the sum of all five dice, or 0 to scratch.';
    }
    if (chips) {
      chips.textContent = '';
      var values = [];
      if (cat.kind === 'upper') values = A.upperChoices(cat.key);
      else if (cat.kind === 'fixed') values = [cat.value, 0];
      else {
        values = [0];
        for (var n = 5; n <= 30; n++) values.push(n);
      }
      values.forEach(function (v) {
        var b = doc.createElement('button');
        b.type = 'button';
        b.className = 'yz-chip' + (cat.kind === 'fixed' && v === cat.value ? ' is-hit' : '') + (v === 0 ? ' is-scratch' : '');
        b.textContent = String(v);
        b.addEventListener('click', function () {
          apply(A.setScore(s, selected, key, v));
          closeSheet();
        });
        chips.appendChild(b);
      });
    }
    if (sheet) sheet.hidden = false;
  }

  function bindOnce() {
    if (!doc || bindOnce.done) return;
    bindOnce.done = true;
    var prev = $('yz-prev');
    var next = $('yz-next');
    if (prev) prev.addEventListener('click', function () {
      var s = state(); if (!s) return;
      pickSeat((selected - 1 + s.players.length) % s.players.length);
    });
    if (next) next.addEventListener('click', function () {
      var s = state(); if (!s) return;
      pickSeat((selected + 1) % s.players.length);
    });
    var plus = $('yz-bonus-plus');
    var minus = $('yz-bonus-minus');
    if (plus) plus.addEventListener('click', function () {
      var A = api(); var s = state(); if (!A || !s) return;
      apply(A.addYahtzeeBonus(s, selected));
    });
    if (minus) minus.addEventListener('click', function () {
      var A = api(); var s = state(); if (!A || !s) return;
      apply(A.removeYahtzeeBonus(s, selected));
    });
    var close = $('yz-sheet-close');
    var scrim = $('yz-sheet-scrim');
    if (close) close.addEventListener('click', closeSheet);
    if (scrim) scrim.addEventListener('click', closeSheet);
    var clear = $('yz-sheet-clear');
    if (clear) clear.addEventListener('click', function () {
      var A = api(); var s = state(); if (!A || !s || !openKey) return;
      apply(A.clearScore(s, selected, openKey));
      closeSheet();
    });
    var finish = $('yz-finish-btn');
    if (finish) finish.addEventListener('click', function () {
      if (global.TallyItV262 && typeof global.TallyItV262.log === 'function') global.TallyItV262.log();
      else {
        var logBtn = $('v262-log');
        if (logBtn) logBtn.click();
      }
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
    renderRows(s, A, 'upper', 'yz-upper-rows');
    renderRows(s, A, 'lower', 'yz-lower-rows');
    renderMeter(s, A);
    renderFinish(s, A);
    if (openKey) openScore(openKey);
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 8) return { ok: false, error: 'Yahtzee needs 1 to 8 players.' };
    return { ok: true, sides: list };
  }

  global.YahtzeeUI = { render: render };
  global.YahtzeeSetup = { pending: pending };
})(typeof window !== 'undefined' ? window : globalThis);

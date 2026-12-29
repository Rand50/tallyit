/* Yahtzee UI (window.YahtzeeUI). Reads window.YahtzeeLogic. */
(function (global) {
  'use strict';
  var doc = global.document;
  var selected = 0;
  var openKey = null;
  var sheetFocus = null;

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
      1: [[16, 15.2]],
      2: [[10.4, 9.6], [21.6, 20.8]],
      3: [[10.4, 9.6], [16, 15.2], [21.6, 20.8]],
      4: [[10.4, 9.6], [21.6, 9.6], [10.4, 20.8], [21.6, 20.8]],
      5: [[10.4, 9.6], [21.6, 9.6], [16, 15.2], [10.4, 20.8], [21.6, 20.8]],
      6: [[10.4, 9.4], [21.6, 9.4], [10.4, 15.2], [21.6, 15.2], [10.4, 21], [21.6, 21]]
    };
    var dots = (pips[face] || []).map(function (pt) {
      return '<circle cx="' + pt[0] + '" cy="' + pt[1] + '" r="1.85" fill="#e31c23"/>';
    }).join('');
    return '<svg class="yz-die" viewBox="0 0 32 32" aria-hidden="true">' +
      '<ellipse cx="16.4" cy="28.4" rx="9.6" ry="2.1" fill="rgba(42,26,18,0.2)"/>' +
      '<path d="M8.2 9.2 L23.4 6.6 L27 10.4 L27 23.6 L23.2 26.8 L8.6 26.8 L5.4 23.2 L5.4 12 Z" fill="#cfc6b8"/>' +
      '<rect x="5" y="4.6" width="21.2" height="21.2" rx="4.4" fill="#fffdf8" stroke="#efe6d8" stroke-width="0.8"/>' +
      '<path d="M8.2 7.2 H22.6" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/>' +
      '<path d="M7.4 8.4 V22.8" stroke="#f3eee6" stroke-width="1.2" stroke-linecap="round"/>' +
      dots + '</svg>';
  }

  var CROWN = '<span class="yz-crown" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 16.5 6.2 8.8 12 13l5.8-4.2L20 16.5z"/><path d="M5 18.5h14"/></svg></span>';

  function renderStandings(s, A) {
    var box = $('yz-standings'); if (!box) return;
    box.textContent = '';
    var ranked = A.standings(s);
    var lead = ranked.length ? ranked[0].score : 0;
    var leaders = {};
    ranked.forEach(function (r) { if (lead > 0 && r.score === lead) leaders[r.index] = true; });
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'yz-seat' + (selected === i ? ' is-pick' : '') + (leaders[i] ? ' is-lead' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', selected === i ? 'true' : 'false');
      btn.dataset.seat = String(i);
      var name = doc.createElement('span'); name.className = 'yz-seat-name';
      if (leaders[i]) name.insertAdjacentHTML('beforeend', CROWN);
      name.appendChild(doc.createTextNode(p.name));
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
      btn.className = 'yz-row' + (val !== null && val !== undefined ? ' is-scored' : '') + (cat.key === 'yahtzee' ? ' is-yahtzee' : '') + (cat.kind === 'fixed' ? ' is-fixed' : '') + (cat.kind === 'upper' ? ' tt-44-exempt' : '');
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
    var back = sheetFocus; sheetFocus = null;
    if (back && typeof back.focus === 'function') {
      try { back.focus({ preventScroll: true }); } catch (_) { try { back.focus(); } catch (__) {} }
    }
  }

  function sheetOpen() {
    var sheet = $('yz-sheet');
    return !!(sheet && !sheet.hidden);
  }

  function onSheetKey(e) {
    if (!sheetOpen()) return;
    var sheet = $('yz-sheet');
    var V = global.TallyItV118;
    if (V && typeof V.sheetKeydown === 'function') { V.sheetKeydown(e, sheet, closeSheet); return; }
    if (e.key === 'Escape') { e.preventDefault(); closeSheet(); }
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
        ? 'Tap your ' + cat.label + ' score (0–5 ' + cat.short + ').'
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
        if (cat.kind === 'upper') {
          var count = cat.face ? (v / cat.face) : 0;
          b.textContent = count + ' × ' + cat.face + ' = ' + v;
        } else {
          b.textContent = String(v);
        }
        b.addEventListener('click', function () {
          apply(A.setScore(s, selected, key, v));
          closeSheet();
        });
        chips.appendChild(b);
      });
    }
    if (sheet) {
      sheet.hidden = false;
      if (!sheetFocus) sheetFocus = doc.activeElement;
      var closeBtn = $('yz-sheet-close');
      if (closeBtn) { try { closeBtn.focus({ preventScroll: true }); } catch (_) { closeBtn.focus(); } }
    }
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
    doc.addEventListener('keydown', onSheetKey);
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

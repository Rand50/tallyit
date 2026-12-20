/* Backgammon UI (window.BackgammonUI). Reads window.TallyItBackgammon via the engine's current game. */
(function (global) {
  'use strict';
  var doc = global.document;
  var selected = -1;
  var pickDoubler = false;

  function api() { return global.TallyItBackgammon || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'backgammon' ? (g.bg || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That move is not legal.');
      return false;
    }
    if (global.BackgammonEngineSync) global.BackgammonEngineSync(result.state);
    selected = -1;
    pickDoubler = false;
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('bg-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }
  function targetLabel(s) {
    if (!s.rules || !s.rules.target) return 'Backgammon · Unlimited';
    return 'Backgammon · ' + s.rules.target + ' pt match';
  }
  function checker(kind) {
    var d = doc.createElement('span');
    d.className = 'bg-checker bg-checker-' + kind;
    d.setAttribute('aria-hidden', 'true');
    return d;
  }
  function renderPlaques(s) {
    var box = $('bg-plaques'); if (!box) return;
    box.textContent = '';
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'bg-plaque' + (i === 0 ? ' is-ivory' : ' is-obsidian') + (selected === i ? ' is-pick' : '');
      btn.dataset.seat = String(i);
      btn.setAttribute('aria-pressed', selected === i ? 'true' : 'false');
      btn.appendChild(checker(i === 0 ? 'ivory' : 'obsidian'));
      var name = doc.createElement('span'); name.className = 'bg-plaque-name'; name.textContent = p.name;
      var score = doc.createElement('span'); score.className = 'bg-plaque-score';
      score.textContent = s.rules.target ? (p.score + ' / ' + s.rules.target) : String(p.score);
      btn.appendChild(name); btn.appendChild(score);
      btn.addEventListener('click', function () {
        if (s.over) return;
        selected = i; render();
      });
      box.appendChild(btn);
    });
  }
  function renderHistory(s) {
    var list = $('bg-history'); if (!list) return;
    list.textContent = '';
    if (!s.rounds.length) {
      var empty = doc.createElement('li');
      empty.className = 'bg-ledger-empty';
      empty.textContent = 'No games recorded yet.';
      list.appendChild(empty);
      return;
    }
    s.rounds.forEach(function (r, k) {
      var d = r.detail || {};
      var li = doc.createElement('li');
      var kind = d.winType === 'drop' ? 'Drop' : d.winType === 'gammon' ? 'Gammon' : d.winType === 'backgammon' ? 'Backgammon' : 'Single';
      li.textContent = (k + 1) + '. ' + (d.winner || '') + '  ' + kind + ' · cube ' + d.cube + ' · ' + d.points + '  (' + (d.running ? d.running.join('-') : '') + ')';
      list.appendChild(li);
    });
  }
  function render() {
    if (!doc || !$('bg-shell')) return;
    var A = api(), s = state();
    if (!A || !s) return;
    $('bg-match-label').textContent = targetLabel(s);
    renderPlaques(s);
    var cubeVal = s.cube.offered != null ? s.cube.offered : s.cube.value;
    $('bg-cube-value').textContent = String(cubeVal);
    var owner = $('bg-owner');
    owner.hidden = s.cube.owner == null;
    if (s.cube.owner != null) owner.querySelector('span').textContent = s.players[s.cube.owner].name;
    $('bg-crawford').hidden = !s.crawford.active;
    var hint = $('bg-cube-hint');
    var pick = $('bg-double-pick');
    var ans = $('bg-double-answer');
    pick.hidden = true; pick.textContent = '';
    ans.hidden = true;
    if (s.over) {
      hint.textContent = 'Match over';
    } else if (!s.rules.doublingCube) {
      hint.textContent = 'Cube off';
    } else if (s.crawford.active) {
      hint.textContent = 'Cube out this game';
    } else if (s.cube.offered != null) {
      hint.textContent = s.players[s.cube.offeredBy].name + ' doubles to ' + s.cube.offered;
      ans.hidden = false;
    } else if (pickDoubler && s.cube.owner == null) {
      hint.textContent = 'Who is doubling?';
      pick.hidden = false;
      s.players.forEach(function (p, i) {
        var b = doc.createElement('button');
        b.type = 'button'; b.className = 'bg-chip'; b.textContent = p.name + ' doubles';
        b.addEventListener('click', function () { apply(A.offerDouble(s, i)); });
        pick.appendChild(b);
      });
    } else if (s.cube.owner != null) {
      hint.textContent = s.players[s.cube.owner].name + ' may double';
    } else {
      hint.textContent = 'Tap to double';
    }
    $('bg-cube').disabled = !!(s.over || !s.rules.doublingCube || s.crawford.active || s.cube.offered != null);
    var chips = $('bg-chips');
    chips.hidden = !!(s.over || s.cube.offered != null);
    $('bg-roll').hidden = !s.rules.diceRoller;
    $('bg-prompt').hidden = !!s.over;
    var over = $('bg-over');
    over.hidden = !s.over;
    if (s.over) over.textContent = (s.winner || 'Match') + ' wins the match. Log the game from the dock.';
    renderHistory(s);
  }

  function bind() {
    var play = $('bg-btn-play');
    if (play) play.addEventListener('click', function () { if (global.showView) global.showView('new'); });
    var end = $('bg-btn-end');
    if (end) end.addEventListener('click', function () { if (global.openEndGameModal) global.openEndGameModal(); });
    var cube = $('bg-cube');
    if (cube) cube.addEventListener('click', function () {
      var A = api(), s = state(); if (!A || !s) return;
      cube.classList.remove('is-flip');
      void cube.offsetWidth;
      cube.classList.add('is-flip');
      if (s.cube.owner == null) { pickDoubler = true; render(); return; }
      apply(A.offerDouble(s, s.cube.owner));
    });
    var take = $('bg-take');
    if (take) take.addEventListener('click', function () { var A = api(), s = state(); if (A && s) apply(A.takeDouble(s)); });
    var drop = $('bg-drop');
    if (drop) drop.addEventListener('click', function () { var A = api(), s = state(); if (A && s) apply(A.dropDouble(s)); });
    var chips = $('bg-chips');
    if (chips) chips.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-win]'); if (!btn) return;
      var A = api(), s = state(); if (!A || !s) return;
      if (selected < 0) { showMsg('Tap the player who won this game.'); return; }
      showMsg('');
      apply(A.recordWin(s, selected, btn.getAttribute('data-win')));
    });
    var roll = $('bg-roll');
    if (roll) roll.addEventListener('click', function () { if (global.openDiceModal) global.openDiceModal(); });
  }

  if (doc) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', bind, { once: true });
    else bind();
  }
  global.BackgammonUI = { render: render };
})(typeof window !== 'undefined' ? window : globalThis);

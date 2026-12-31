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
  function crest() {
    var svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'bg-crest');
    svg.setAttribute('aria-hidden', 'true');
    var use = doc.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#bg-ico-crest');
    svg.appendChild(use);
    return svg;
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
      btn.appendChild(crest());
      var name = doc.createElement('span'); name.className = 'bg-plaque-name';
      name.textContent = (s.mode === 'teams') ? p.name : p.name;
      btn.appendChild(name);
      if (s.mode === 'teams' && Array.isArray(p.members) && p.members.length) {
        var mates = doc.createElement('span'); mates.className = 'bg-plaque-mates';
        mates.textContent = p.members.map(function (m) { return m.name; }).join(' & ');
        btn.appendChild(mates);
      }
      var score = doc.createElement('span'); score.className = 'bg-plaque-score';
      score.textContent = s.rules.target ? (p.score + ' / ' + s.rules.target) : String(p.score);
      btn.appendChild(score);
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
      li.dataset.idx = String(k);
      li.setAttribute('role', 'button');
      li.setAttribute('tabindex', '0');
      li.setAttribute('aria-label', 'Edit game ' + (k + 1));
      var num = doc.createElement('span'); num.className = 'bg-ledger-n';
      num.textContent = (k + 1) + '.';
      var who = doc.createElement('span'); who.className = 'bg-ledger-who';
      who.textContent = d.winner || '';
      var run = doc.createElement('span'); run.className = 'bg-ledger-run';
      run.textContent = d.running ? d.running.join('-') : '';
      li.appendChild(num); li.appendChild(who); li.appendChild(run);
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
    owner.hidden = false;
    owner.classList.toggle('is-unclaimed', s.cube.owner == null);
    owner.querySelector('span').textContent = s.cube.owner == null ? 'OWNER' : s.players[s.cube.owner].name;
    owner.setAttribute('aria-label', s.cube.owner == null ? 'Cube unclaimed' : ('Cube owner ' + s.players[s.cube.owner].name));
    $('bg-crawford').hidden = !s.crawford.active;
    var hint = $('bg-cube-hint');
    var pick = $('bg-double-pick');
    var ans = $('bg-double-answer');
    pick.hidden = true; pick.textContent = '';
    ans.hidden = true;
    var hintStatus = true;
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
      hintStatus = false;
    }
    hint.classList.toggle('is-status', hintStatus);
    $('bg-cube').disabled = !!(s.over || !s.rules.doublingCube || s.crawford.active || s.cube.offered != null);
    var chips = $('bg-chips');
    chips.hidden = !!(s.over || s.cube.offered != null);
    $('bg-prompt').hidden = !!s.over;
    var over = $('bg-over');
    over.hidden = !s.over;
    if (s.over) over.textContent = (s.winner || 'Match') + ' wins the match. Finish the game from the dock.';
    renderHistory(s);
    fitBoardToHistory();
    if (global.requestAnimationFrame) global.requestAnimationFrame(function () { fitBoardToHistory(); });
    global.setTimeout(fitBoardToHistory, 0);
  }
  function fitBoardToHistory() {
    var board = doc.querySelector('.bg-board');
    var ledger = board && board.querySelector('.bg-ledger');
    if (!board || !ledger || !board.getClientRects().length) return;
    board.style.removeProperty('height');
    board.style.removeProperty('max-height');
    ledger.style.removeProperty('margin-top');
    var base = board.clientHeight;
    var topBefore = ledger.getBoundingClientRect().top;
    var overflow = Math.max(board.scrollHeight - base, ledger.getBoundingClientRect().bottom - board.getBoundingClientRect().bottom);
    if (overflow > 0.5) {
      board.style.maxHeight = 'none';
      board.style.height = Math.ceil(base + overflow + 10) + 'px';
      var shift = ledger.getBoundingClientRect().top - topBefore;
      if (shift > 0.5) ledger.style.marginTop = Math.max(0, (parseFloat(global.getComputedStyle(ledger).marginTop) || 0) - shift) + 'px';
    }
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
      try {
        const st = global.ScoreTracker && ScoreTracker.getState && ScoreTracker.getState();
        if (st && st.currentGame) delete st.currentGame._v121EditPending;
      } catch (_) {}
    });
  }

  if (doc) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', bind, { once: true });
    else bind();
  }
  var setupMode = 'solo';
  var sideOf = {};

  function setupPlayers() {
    var st = eng() && eng().getState && eng().getState();
    var setup = eng() && eng().getSetup && eng().getSetup();
    if (!setup || setup.game !== 'backgammon') return [];
    var names = [];
    var chips = doc.querySelectorAll('#player-chips .player-chip');
    chips.forEach(function (c) {
      var t = (c.textContent || '').replace(/You/g, '').replace(/×/g, '').trim();
      if (t) names.push(t);
    });
    return names;
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (setupMode !== 'teams') {
      if (list.length !== 2) return { ok: false, error: 'Backgammon 1 vs 1 needs exactly 2 players.' };
      return { ok: true, mode: 'solo', sides: list };
    }
    var ivory = [], obsidian = [];
    list.forEach(function (p, i) {
      var key = String((p && p.name) || p || '').toLowerCase();
      var side = sideOf[key];
      if (side !== 'ivory' && side !== 'obsidian') side = (i % 2 === 0 ? 'ivory' : 'obsidian');
      (side === 'obsidian' ? obsidian : ivory).push(p);
    });
    if (!ivory.length || !obsidian.length) return { ok: false, error: 'Put at least one player on Ivory and one on Obsidian.' };
    if (list.length < 3) return { ok: false, error: 'Team play needs a teammate. Add another player, or switch to 1 vs 1.' };
    return {
      ok: true,
      mode: 'teams',
      sides: [
        { name: 'Ivory', members: ivory },
        { name: 'Obsidian', members: obsidian }
      ]
    };
  }

  function renderSetup() {
    var scr = doc.getElementById('setup-screen');
    var host = doc.getElementById('setup-players-section');
    if (!scr || !host) return;
    var on = scr.classList.contains('setup-theme-backgammon');
    var box = doc.getElementById('bg-setup');
    if (!on) { if (box) box.hidden = true; return; }
    if (!box) {
      box = doc.createElement('div');
      box.id = 'bg-setup';
      host.parentNode.insertBefore(box, host.nextSibling);
    }
    box.hidden = false;
    var names = setupPlayers();
    names.forEach(function (n, i) {
      var k = n.toLowerCase();
      if (!sideOf[k]) sideOf[k] = i % 2 === 0 ? 'ivory' : 'obsidian';
    });
    box.textContent = '';
    var modes = doc.createElement('div');
    modes.className = 'bg-setup-modes';
    modes.setAttribute('role', 'radiogroup');
    modes.setAttribute('aria-label', 'Backgammon sides');
    [['solo', '1 vs 1'], ['teams', 'Teams']].forEach(function (pair) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'bg-setup-mode' + (setupMode === pair[0] ? ' is-on' : '');
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', setupMode === pair[0] ? 'true' : 'false');
      b.dataset.mode = pair[0];
      b.textContent = pair[1];
      b.addEventListener('click', function () {
        setupMode = pair[0];
        renderSetup();
        try { if (eng() && eng().v21RefreshSetupMeta) eng().v21RefreshSetupMeta(); } catch (_) {}
        try { if (typeof global.v21RefreshSetupMeta === 'function') global.v21RefreshSetupMeta(); } catch (_) {}
      });
      modes.appendChild(b);
    });
    box.appendChild(modes);
    if (setupMode !== 'teams') return;
    var hint = doc.createElement('p');
    hint.className = 'bg-setup-hint';
    hint.textContent = 'Assign each player to Ivory or Obsidian.';
    box.appendChild(hint);
    names.forEach(function (n) {
      var row = doc.createElement('div');
      row.className = 'bg-setup-row';
      var lab = doc.createElement('span');
      lab.className = 'bg-setup-name';
      lab.textContent = n;
      row.appendChild(lab);
      ['ivory', 'obsidian'].forEach(function (side) {
        var b = doc.createElement('button');
        b.type = 'button';
        b.className = 'bg-setup-side' + (sideOf[n.toLowerCase()] === side ? ' is-on' : '');
        b.dataset.side = side;
        b.dataset.player = n;
        b.textContent = side === 'ivory' ? 'Ivory' : 'Obsidian';
        b.addEventListener('click', function () { sideOf[n.toLowerCase()] = side; renderSetup(); });
        row.appendChild(b);
      });
      box.appendChild(row);
    });
  }

  function watchSetup() {
    var scr = doc.getElementById('setup-screen');
    var chips = doc.getElementById('player-chips');
    if (!scr) return;
    var mo = new MutationObserver(function () { renderSetup(); });
    mo.observe(scr, { attributes: true, attributeFilter: ['class'] });
    if (chips) mo.observe(chips, { childList: true, subtree: true });
    renderSetup();
  }

  if (doc) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', watchSetup, { once: true });
    else watchSetup();
  }

  if (doc) global.addEventListener('resize', function () { fitBoardToHistory(); });
  global.BackgammonUI = { render: render, fitBoardToHistory: fitBoardToHistory };
  function setTeams(teams) {
    (teams || []).forEach(function (tm, ti) {
      var side = ti === 1 ? 'obsidian' : 'ivory';
      (tm.players || []).forEach(function (p) {
        sideOf[String(p.name || '').toLowerCase()] = side;
      });
    });
    renderSetup();
  }
  global.BackgammonSetup = { pending: pending, render: renderSetup, mode: function () { return setupMode; }, setTeams: setTeams };
})(typeof window !== 'undefined' ? window : globalThis);

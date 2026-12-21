/* Euchre UI (window.EuchreUI). Reads window.EuchreLogic. */
(function (global) {
  'use strict';
  var doc = global.document;
  var setupTarget = 10;
  var setupStick = true;
  var setupDealer = 0;

  function api() { return global.EuchreLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'euchre' ? (g.eu || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That hand could not be scored.');
      return false;
    }
    if (global.EuchreEngineSync) global.EuchreEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('eu-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }
  function suitClass(suit) {
    return 'eu-cube-suit is-' + (suit || 'spades');
  }

  function renderPips(el, score, target, team) {
    if (!el) return;
    el.textContent = '';
    var n = Math.max(1, target || 10);
    for (var i = 0; i < n; i++) {
      var pip = doc.createElement('span');
      pip.className = 'eu-pip' + (i < score ? ' is-on' : '');
      el.appendChild(pip);
    }
    el.setAttribute('aria-label', 'Team ' + (team + 1) + ' ' + score + ' of ' + n);
  }

  function render() {
    var A = api();
    var s = state();
    if (!A || !s || !doc) return;
    var label = $('eu-hand-label');
    if (label) label.textContent = 'HAND ' + s.hand + ' · RACE TO ' + s.targetScore;
    var dealer = $('eu-dealer');
    if (dealer) dealer.textContent = 'Dealer: ' + A.dealerName(s);
    var cube = $('eu-cube-suit');
    if (cube) {
      cube.setAttribute('class', suitClass(s.trump));
      var use = cube.querySelector('use');
      if (use) use.setAttribute('href', '#eu-suit-' + s.trump);
    }
    [0, 1].forEach(function (team) {
      var name = $('eu-team-' + team + '-name');
      if (name) name.textContent = A.teamLabel(s, team);
      var score = $('eu-score-' + team);
      if (score) score.textContent = String(s.scores[team]);
      renderPips($('eu-pips-' + team), s.scores[team], s.targetScore, team);
      var card = $('eu-team-' + team);
      if (card) {
        var lead = s.scores[team] > s.scores[1 - team];
        card.classList.toggle('is-lead', lead && s.winnerTeam == null);
        card.classList.toggle('is-win', s.winnerTeam === team);
      }
      var maker = $('eu-maker-' + team);
      if (maker) {
        maker.textContent = A.teamLabel(s, team);
        maker.classList.toggle('is-on', s.makerTeam === team);
        maker.setAttribute('aria-pressed', s.makerTeam === team ? 'true' : 'false');
      }
    });
    doc.querySelectorAll('#eu-suits .eu-suit').forEach(function (btn) {
      var on = btn.getAttribute('data-suit') === s.trump;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var alone = $('eu-alone');
    if (alone) alone.setAttribute('aria-checked', s.alone ? 'true' : 'false');
    var over = s.winnerTeam != null;
    doc.querySelectorAll('#eu-actions .eu-act').forEach(function (btn) { btn.disabled = over; });
    var win = $('eu-win');
    if (win) {
      if (over) {
        win.hidden = false;
        win.textContent = A.teamLabel(s, s.winnerTeam) + ' win the race to ' + s.targetScore + '.';
      } else {
        win.hidden = true;
        win.textContent = '';
      }
    }
  }

  function bind() {
    if (!doc) return;
    doc.querySelectorAll('#eu-suits .eu-suit').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var s = state(); if (!s) return;
        apply(api().setTrump(s, btn.getAttribute('data-suit')));
      });
    });
    [0, 1].forEach(function (team) {
      var btn = $('eu-maker-' + team);
      if (btn) btn.addEventListener('click', function () {
        var s = state(); if (!s) return;
        apply(api().setMaker(s, team));
      });
    });
    var alone = $('eu-alone');
    if (alone) alone.addEventListener('click', function () {
      var s = state(); if (!s) return;
      apply(api().setAlone(s, !s.alone));
    });
    doc.querySelectorAll('#eu-actions .eu-act').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var s = state(); if (!s) return;
        var outcome = btn.getAttribute('data-outcome');
        if (outcome === 'lone' && !s.alone) {
          var marked = api().setAlone(s, true);
          if (!marked.ok) { showMsg(marked.error); return; }
          s = marked.state;
        }
        if (outcome === 'march' && s.alone) outcome = 'lone';
        apply(api().scoreHand(s, outcome));
      });
    });
  }

  function setupPlayers() {
    var names = [];
    doc.querySelectorAll('#player-chips .player-chip').forEach(function (c) {
      var t = (c.textContent || '').replace(/You/g, '').replace(/\u00d7/g, '').trim();
      if (t) names.push(t);
    });
    return names;
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (list.length !== 4) return { ok: false, error: 'Euchre needs exactly 4 players — two partnerships of two.' };
    return {
      ok: true,
      sides: list,
      targetScore: setupTarget,
      stickTheDealer: setupStick,
      dealerIndex: setupDealer
    };
  }

  function renderSetup() {
    var scr = doc.getElementById('setup-screen');
    var host = doc.getElementById('setup-players-section');
    if (!scr || !host) return;
    var on = scr.classList.contains('setup-theme-euchre');
    var box = doc.getElementById('eu-setup');
    if (!on) { if (box) box.hidden = true; return; }
    if (!box) {
      box = doc.createElement('div');
      box.id = 'eu-setup';
      host.parentNode.insertBefore(box, host.nextSibling);
    }
    box.hidden = false;
    box.textContent = '';
    var names = setupPlayers();
    var pair = doc.createElement('p');
    pair.className = 'eu-setup-pairs';
    var t1 = names.length >= 2 ? names[0] + ' & ' + names[1] : 'Team 1';
    var t2 = names.length >= 4 ? names[2] + ' & ' + names[3] : 'Team 2';
    pair.textContent = t1 + '  vs  ' + t2;
    box.appendChild(pair);

    var tLab = doc.createElement('p');
    tLab.className = 'eu-setup-label';
    tLab.textContent = 'Race to';
    box.appendChild(tLab);
    var pills = doc.createElement('div');
    pills.className = 'eu-setup-pills';
    pills.setAttribute('role', 'radiogroup');
    pills.setAttribute('aria-label', 'Target score');
    [10, 11, 15].forEach(function (n) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'eu-setup-pill' + (setupTarget === n ? ' is-on' : '');
      b.setAttribute('data-target', String(n));
      b.textContent = String(n);
      b.addEventListener('click', function () { setupTarget = n; renderSetup(); });
      pills.appendChild(b);
    });
    box.appendChild(pills);

    var stick = doc.createElement('button');
    stick.type = 'button';
    stick.className = 'eu-setup-stick' + (setupStick ? ' is-on' : '');
    stick.id = 'eu-setup-stick';
    stick.setAttribute('aria-pressed', setupStick ? 'true' : 'false');
    stick.textContent = setupStick ? 'Stick the Dealer: On' : 'Stick the Dealer: Off';
    stick.addEventListener('click', function () { setupStick = !setupStick; renderSetup(); });
    box.appendChild(stick);

    var dLab = doc.createElement('p');
    dLab.className = 'eu-setup-label';
    dLab.textContent = 'First dealer';
    box.appendChild(dLab);
    var dealers = doc.createElement('div');
    dealers.className = 'eu-setup-dealers';
    (names.length ? names : ['Player 1', 'Player 2', 'Player 3', 'Player 4']).forEach(function (n, i) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'eu-setup-dealer' + (setupDealer === i ? ' is-on' : '');
      b.textContent = n;
      b.addEventListener('click', function () { setupDealer = i; renderSetup(); });
      dealers.appendChild(b);
    });
    box.appendChild(dealers);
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
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { bind(); watchSetup(); }, { once: true });
    else { bind(); watchSetup(); }
  }

  global.EuchreUI = { render: render };
  global.EuchreSetup = {
    pending: pending,
    render: renderSetup,
    target: function () { return setupTarget; },
    stick: function () { return setupStick; }
  };
})(typeof window !== 'undefined' ? window : globalThis);

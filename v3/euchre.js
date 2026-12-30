/* Euchre UI (window.EuchreUI). Reads window.EuchreLogic. */
(function (global) {
  'use strict';
  var doc = global.document;
  var setupTarget = 10;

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

  function renderRecent(s, A) {
    var el = $('eu-recent');
    if (!el) return;
    var hands = (s.history || []).slice(-4).reverse();
    if (!hands.length) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = '';
    hands.forEach(function (h) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'eu-recent-hand';
      btn.dataset.hand = String(h.hand);
      btn.setAttribute('aria-label', 'Edit hand ' + h.hand);
      btn.textContent = 'H' + h.hand + ' ' + A.teamLabel(s, h.scoringTeam) + ' +' + h.points;
      el.appendChild(btn);
    });
  }

  function render() {
    var A = api();
    var s = state();
    if (!A || !s || !doc) return;
    var label = $('eu-hand-label');
    if (label) label.textContent = 'EUCHRE · HAND ' + s.hand + ' · RACE TO ' + s.targetScore;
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
    });
    renderRecent(s, A);
    var over = s.winnerTeam != null;
    if (over) {
      var recentEl = $('eu-recent');
      if (recentEl) { recentEl.hidden = true; recentEl.textContent = ''; }
    }
    doc.querySelectorAll('#eu-shell .eu-act').forEach(function (btn) { btn.disabled = over; });
    var win = $('eu-win');
    var winText = $('eu-win-text');
    if (win && winText) {
      if (over) {
        win.hidden = false;
        winText.textContent = A.teamLabel(s, s.winnerTeam) + ' win the race to ' + s.targetScore + '.';
      } else {
        win.hidden = true;
        winText.textContent = '';
      }
    }
  }

  function bind() {
    if (!doc) return;
    doc.querySelectorAll('#eu-shell .eu-act').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var s = state(); if (!s) return;
        apply(api().scoreHand(s, Number(btn.getAttribute('data-team')), Number(btn.getAttribute('data-points'))));
        try {
          const st = global.ScoreTracker && ScoreTracker.getState && ScoreTracker.getState();
          if (st && st.currentGame) delete st.currentGame._v121EditPending;
        } catch (_) {}
      });
    });
    var logBtn = $('eu-btn-log');
    if (logBtn) logBtn.addEventListener('click', function () {
      if (global.openEndGameModal) global.openEndGameModal();
    });
    var newBtn = $('eu-btn-new');
    if (newBtn) newBtn.addEventListener('click', function () {
      var A = api();
      var s = state();
      if (A && s && typeof A.newGameSameCrew === 'function') {
        apply(A.newGameSameCrew(s));
        return;
      }
      if (global.showView) global.showView('new');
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
    return { ok: true, sides: list, targetScore: setupTarget };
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
    var shown = orderedSides(names.map(function (n) { return { name: n }; })).map(function (p) { return p.name || p; });
    var t1 = shown.length >= 2 ? shown[0] + ' & ' + shown[1] : 'Team 1';
    var t2 = shown.length >= 4 ? shown[2] + ' & ' + shown[3] : 'Team 2';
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
  var setupTeams = null;
  function setTeams(teams) {
    setupTeams = Array.isArray(teams) ? teams : null;
    renderSetup();
  }
  function orderedSides(chosen) {
    var list = Array.isArray(chosen) ? chosen.slice() : [];
    if (!setupTeams || setupTeams.length !== 2) return list;
    var byName = {};
    list.forEach(function (p) { byName[String((p && p.name) || p || '').toLowerCase()] = p; });
    var ordered = [];
    setupTeams.forEach(function (tm) {
      (tm.players || []).forEach(function (p) {
        var hit = byName[String(p.name || '').toLowerCase()];
        if (hit) ordered.push(hit);
      });
    });
    return ordered.length === list.length ? ordered : list;
  }

  global.EuchreSetup = {
    pending: function (chosen) {
      var base = pending(chosen);
      if (!base.ok) return base;
      base.sides = orderedSides(chosen);
      return base;
    },
    render: renderSetup,
    target: function () { return setupTarget; },
    setTeams: setTeams
  };
})(typeof window !== 'undefined' ? window : globalThis);

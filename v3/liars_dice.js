/* Liar's Dice UI (window.LiarsDiceUI). Reads window.LiarsDiceLogic. */
(function (global) {
  'use strict';
  var doc = global.document;

  function api() { return global.LiarsDiceLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'liarsdice' ? (g.ld || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That die change is not legal.');
      return false;
    }
    if (global.LiarsDiceEngineSync) global.LiarsDiceEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('ld-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }

  var DIE = '<svg class="liars-dice-die" viewBox="0 0 36 38" aria-hidden="true">'
    + '<ellipse cx="18" cy="35.2" rx="11.2" ry="2.2" fill="rgba(42,33,24,0.26)"/>'
    + '<rect x="5.2" y="4.4" width="25.6" height="25.6" rx="5.4" fill="#cbb892"/>'
    + '<rect x="4.2" y="3.2" width="25.6" height="25.6" rx="5.4" fill="#f4ead4"/>'
    + '<rect x="5.4" y="4.2" width="23.2" height="10.2" rx="4.2" fill="#fff8ea"/>'
    + '<rect x="4.2" y="3.2" width="25.6" height="25.6" rx="5.4" fill="none" stroke="#8a7048" stroke-width="1.2"/>'
    + '<circle cx="11.2" cy="10.4" r="1.7" fill="#2f2418"/>'
    + '<circle cx="22.8" cy="10.4" r="1.7" fill="#2f2418"/>'
    + '<circle cx="17" cy="16" r="1.7" fill="#2a2118"/>'
    + '<circle cx="11.2" cy="21.6" r="1.7" fill="#2f2418"/>'
    + '<circle cx="22.8" cy="21.6" r="1.7" fill="#2f2418"/>'
    + '</svg>';
  var ANCHOR = '<span class="liars-dice-anchor" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="5.2" r="2.1"/><path d="M12 7.4v11.2"/><path d="M7.2 11.2h9.6"/><path d="M5.4 16.6c1.6 2.4 4 3.6 6.6 3.6s5-1.2 6.6-3.6"/></svg></span>';

  function renderDice(count, start) {
    var wrap = doc.createElement('span');
    wrap.className = 'liars-dice-dice';
    wrap.setAttribute('aria-hidden', 'true');
    var n = Math.max(0, count || 0);
    var cap = Math.max(n, start || 5);
    for (var i = 0; i < cap; i++) {
      var hold = doc.createElement('span');
      hold.className = 'liars-dice-die-slot' + (i < n ? ' is-on' : '');
      hold.innerHTML = DIE;
      wrap.appendChild(hold);
    }
    return wrap;
  }

  function renderGrid(s, A) {
    var box = $('ld-grid'); if (!box) return;
    box.textContent = '';
    var last = A.lastStanding(s);
    var best = s.players.reduce(function (m, p) { return Math.max(m, p.dice || 0); }, 0);
    s.players.forEach(function (p, i) {
      var card = doc.createElement('article');
      var out = (p.dice || 0) <= 0;
      var lead = !out && (p.dice || 0) === best && best > 0;
      card.className = 'liars-dice-card' + (out ? ' is-out' : '') + (lead ? ' is-lead' : '') + (last === i ? ' is-last' : '');
      card.dataset.seat = String(i);

      var who = doc.createElement('div');
      who.className = 'liars-dice-who';
      who.insertAdjacentHTML('beforeend', ANCHOR);
      var name = doc.createElement('h2');
      name.className = 'liars-dice-name';
      name.textContent = p.name;
      who.appendChild(name);
      if (out) {
        var badge = doc.createElement('span');
        badge.className = 'liars-dice-out';
        badge.textContent = 'Out';
        who.appendChild(badge);
      }

      var mid = doc.createElement('div');
      mid.className = 'liars-dice-mid';
      mid.appendChild(renderDice(p.dice || 0, s.startingDice));
      var count = doc.createElement('span');
      count.className = 'liars-dice-count';
      count.textContent = String(p.dice || 0);
      count.setAttribute('aria-label', p.name + ' has ' + (p.dice || 0) + ' dice');
      mid.appendChild(count);

      var acts = doc.createElement('div');
      acts.className = 'liars-dice-acts';
      var plus = doc.createElement('button');
      plus.type = 'button';
      plus.className = 'liars-dice-plus';
      plus.textContent = '+1';
      plus.disabled = (p.dice || 0) >= s.startingDice;
      plus.setAttribute('aria-label', 'Restore one die for ' + p.name);
      plus.addEventListener('click', function () {
        var L = api(); var cur = state(); if (!L || !cur) return;
        apply(L.restoreDie(cur, i));
      });
      var minus = doc.createElement('button');
      minus.type = 'button';
      minus.className = 'liars-dice-minus';
      minus.textContent = '\u22121 Die';
      minus.disabled = out;
      minus.setAttribute('aria-label', 'Remove one die from ' + p.name);
      minus.addEventListener('click', function () {
        var L = api(); var cur = state(); if (!L || !cur) return;
        apply(L.loseDie(cur, i));
      });
      acts.appendChild(plus);
      acts.appendChild(minus);

      card.appendChild(who);
      card.appendChild(mid);
      card.appendChild(acts);
      box.appendChild(card);
    });
    box.classList.toggle('is-many', s.players.length >= 5);
  }

  function bindOnce() {
    if (!doc || bindOnce.done) return;
    bindOnce.done = true;
    var fin = $('ld-finish');
    if (fin) fin.addEventListener('click', function () {
      var log = $('v262-log');
      if (log) log.click();
      else if (global.TallyItV262 && typeof global.TallyItV262.log === 'function') global.TallyItV262.log();
    });
  }

  function render() {
    var A = api(); var s = state();
    if (!A || !s || !doc || !s.players) return;
    bindOnce();
    showMsg('');
    var total = A.totalDice(s);
    var bar = $('ld-bar-text');
    if (bar) bar.textContent = total + ' DICE ON TABLE \u00b7 ROUND ' + (s.round || 1);
    var standing = A.standingCount(s);
    var st = $('ld-standing');
    if (st) st.textContent = standing === 1 ? '1 still standing' : standing + ' still standing';
    renderGrid(s, A);
    var win = $('ld-win');
    var last = A.lastStanding(s);
    if (win) {
      if (last == null) { win.hidden = true; }
      else {
        win.hidden = false;
        var txt = $('ld-win-text');
        if (txt) txt.textContent = s.players[last].name + ' is the last player with dice.';
      }
    }
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 2 || list.length > 8) return { ok: false, error: "Liar's Dice needs 2 to 8 players." };
    return { ok: true, sides: list };
  }

  global.LiarsDiceUI = { render: render };
  global.LiarsDiceSetup = { pending: pending };
})(typeof window !== 'undefined' ? window : globalThis);

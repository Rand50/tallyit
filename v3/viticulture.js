/* Viticulture UI (window.ViticultureUI). Reads window.ViticultureLogic. */
(function (global) {
  'use strict';
  var doc = global.document;

  function api() { return global.ViticultureLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'viticulture' ? (g.vt || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That VP change is not legal.');
      return false;
    }
    if (global.ViticultureEngineSync) global.ViticultureEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('vt-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }

  var VINE = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 40c8-2 12-10 12-18"/><path d="M20 22c-6-1-10-6-10-12 6 1 10 6 10 12z"/><path d="M20 22c6-1 10-6 10-12-6 1-10 6-10 12z"/><path d="M22 28c4 1 8-1 10-5"/><circle cx="30" cy="30" r="2.2"/><circle cx="34" cy="26" r="2.2"/><circle cx="32" cy="34" r="2.2"/></svg>';

  function selectedIndex(s) {
    var i = s && typeof s.selectedPlayer === 'number' ? s.selectedPlayer : 0;
    if (!s || !s.players || i < 0 || i >= s.players.length) return 0;
    return i;
  }

  function renderCards(s, A) {
    var host = $('vt-cards'); if (!host) return;
    host.textContent = '';
    var pick = selectedIndex(s);
    var target = s.target || 20;
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'vt-card' + (pick === i ? ' is-pick' : '');
      btn.setAttribute('role', 'listitem');
      btn.setAttribute('aria-pressed', pick === i ? 'true' : 'false');
      btn.dataset.index = String(i);
      var pct = Math.max(0, Math.min(100, (Number(p.score) || 0) / target * 100));
      var reached = (Number(p.score) || 0) >= target;
      btn.innerHTML =
        '<span class="vt-vine vt-vine-tl">' + VINE + '</span>' +
        '<span class="vt-vine vt-vine-tr">' + VINE + '</span>' +
        '<span class="vt-card-top"><span class="vt-name"></span><strong class="vt-vp"></strong></span>' +
        '<span class="vt-bar-row" aria-hidden="true"><span class="vt-bar"><span class="vt-fill"></span></span><span class="vt-mark"></span></span>' +
        (reached ? '<span class="vt-card-final">Final year</span>' : '');
      btn.querySelector('.vt-name').textContent = p.name;
      btn.querySelector('.vt-vp').textContent = String(p.score || 0);
      btn.querySelector('.vt-fill').style.width = pct + '%';
      btn.querySelector('.vt-mark').textContent = String(target);
      btn.addEventListener('click', function () {
        var A2 = api(); var cur = state(); if (!A2 || !cur) return;
        apply(A2.selectPlayer(cur, i));
      });
      host.appendChild(btn);
    });
  }

  function renderPad(s) {
    var idx = selectedIndex(s);
    var who = $('vt-pad-who');
    if (who) who.textContent = (s.players[idx] && s.players[idx].name) || 'Player';
    var minus = doc.querySelector('.vt-step[data-delta="-1"]');
    if (minus) minus.disabled = (s.players[idx].score || 0) <= 0;
  }

  function renderMeta(s) {
    var goal = $('vt-goal');
    var tus = $('vt-tuscany');
    var fin = $('vt-final-year');
    var edition = doc.querySelector('.vt-edition');
    var target = s.target || 20;
    if (goal) goal.textContent = 'Goal: ' + target + ' VP — reaching ' + target + ' finishes the year';
    if (tus) tus.hidden = !s.tuscany;
    if (fin) fin.hidden = !s.finalYear;
    if (edition) edition.textContent = s.tuscany ? 'Tuscany' : 'Essential Edition';
  }

  function renderTie(s, A) {
    var box = $('vt-tie');
    var rows = $('vt-tie-rows');
    if (!box || !rows) return;
    var leaders = A.tiedLeaders(s);
    var show = leaders.length > 1;
    box.hidden = !show;
    rows.textContent = '';
    if (!show) return;
    leaders.forEach(function (row) {
      var wrap = doc.createElement('div');
      wrap.className = 'vt-tie-row';
      wrap.innerHTML = '<span class="vt-tie-name"></span>' +
        '<label>Lira <input type="number" inputmode="numeric" min="0" max="99" data-field="lira"></label>' +
        '<label>Cellar <input type="number" inputmode="numeric" min="0" max="99" data-field="cellar"></label>' +
        '<label>Grapes <input type="number" inputmode="numeric" min="0" max="99" data-field="grapes"></label>';
      wrap.querySelector('.vt-tie-name').textContent = row.p.name;
      ['lira', 'cellar', 'grapes'].forEach(function (field) {
        var input = wrap.querySelector('input[data-field="' + field + '"]');
        if (row.p[field] != null) input.value = String(row.p[field]);
        input.addEventListener('change', function () {
          var A2 = api(); var cur = state(); if (!A2 || !cur) return;
          apply(A2.setTiebreak(cur, row.i, field, input.value));
        });
      });
      rows.appendChild(wrap);
    });
  }

  function bindOnce() {
    if (!doc || bindOnce.done) return;
    bindOnce.done = true;
    doc.querySelectorAll('.vt-step').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var A = api(); var s = state(); if (!A || !s) return;
        apply(A.bumpScore(s, selectedIndex(s), Number(btn.getAttribute('data-delta'))));
      });
    });
  }

  function render() {
    var A = api(); var s = state();
    if (!A || !s || !doc || !s.players) return;
    bindOnce();
    showMsg('');
    renderMeta(s);
    renderCards(s, A);
    renderPad(s);
    renderTie(s, A);
  }

  function tuscanyFromSetup() {
    try {
      var v22 = global.TallyItV22 && global.TallyItV22._state && global.TallyItV22._state();
      if (v22 && v22.hr && v22.hr.gameKey === 'viticulture' && v22.hr.rules && typeof v22.hr.rules.tuscany === 'boolean') {
        return v22.hr.rules.tuscany;
      }
    } catch (_) {}
    try {
      var setup = eng() && eng().getSetup && eng().getSetup();
      if (setup && /tuscany/i.test(setup.version || '')) return true;
    } catch (_) {}
    var btn = $('vt-tuscany-toggle');
    return !!(btn && btn.classList.contains('is-on'));
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 6) return { ok: false, error: 'Viticulture needs 1 to 6 players.' };
    return { ok: true, tuscany: tuscanyFromSetup(), sides: list };
  }

  function renderSetup() {
    var scr = doc.getElementById('setup-screen');
    var box = doc.getElementById('vt-setup');
    if (!scr || !box) return;
    var on = scr.classList.contains('setup-theme-viticulture');
    box.hidden = !on;
    var btn = doc.getElementById('vt-tuscany-toggle');
    if (!btn) return;
    var tus = on && tuscanyFromSetup();
    btn.classList.toggle('is-on', !!tus);
    btn.setAttribute('aria-pressed', tus ? 'true' : 'false');
    btn.textContent = tus ? 'On' : 'Off';
  }

  function bindSetup() {
    var btn = $('vt-tuscany-toggle');
    if (btn && !btn.dataset.bound) {
      btn.dataset.bound = '1';
      btn.addEventListener('click', function () {
        var next = !tuscanyFromSetup();
        var v22 = global.TallyItV22;
        if (v22 && typeof v22.setRule === 'function') {
          try { v22.setRule('tuscany', next, true); } catch (_) {}
        }
        btn.classList.toggle('is-on', next);
        btn.setAttribute('aria-pressed', next ? 'true' : 'false');
        btn.textContent = next ? 'On' : 'Off';
        renderSetup();
      });
    }
  }

  function watchSetup() {
    var scr = doc.getElementById('setup-screen');
    if (!scr) return;
    var mo = new MutationObserver(function () { renderSetup(); });
    mo.observe(scr, { attributes: true, attributeFilter: ['class'] });
    renderSetup();
  }

  if (doc) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { bindSetup(); watchSetup(); }, { once: true });
    else { bindSetup(); watchSetup(); }
  }

  global.ViticultureUI = { render: render };
  global.ViticultureSetup = { pending: pending, render: renderSetup, tuscany: tuscanyFromSetup };
})(typeof window !== 'undefined' ? window : globalThis);

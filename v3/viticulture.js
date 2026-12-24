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

  var CLUSTER = '<svg viewBox="0 0 56 56" aria-hidden="true">' +
    '<path d="M10 46c8-4 12-12 13-22" fill="none" stroke="#6a7a32" stroke-width="1.6" stroke-linecap="round"/>' +
    '<path d="M22 18c-8 1-13-5-12-12 8 1 13 6 12 12z" fill="#6f8a34"/>' +
    '<path d="M24 20c8-1 13-7 12-14-8 1-13 7-12 14z" fill="#8aa344"/>' +
    '<path d="M18 28c-7 2-12-2-13-8 7 0 12 3 13 8z" fill="#5c742c"/>' +
    '<circle cx="30" cy="28" r="4.1" fill="#6b2d62"/>' +
    '<circle cx="37" cy="25" r="4.1" fill="#7a356e"/>' +
    '<circle cx="33" cy="34" r="4.1" fill="#5a2454"/>' +
    '<circle cx="40" cy="32" r="4.1" fill="#6b2d62"/>' +
    '<circle cx="36" cy="40" r="4.1" fill="#7a356e"/>' +
    '<circle cx="29" cy="39" r="3.6" fill="#5a2454"/>' +
    '<circle cx="42" cy="38" r="3.4" fill="#6b2d62"/>' +
    '</svg>';
  var CREST = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.4l2.1 3.4 3.9.4-2.9 2.7.9 3.8L12 10.8 7.999 12.7l.9-3.8-2.9-2.7 3.9-.4z" fill="#f0d27a" stroke="#8a6232" stroke-width="1.1" stroke-linejoin="round"/><path d="M6.2 13.2h11.6l-1.2 7.2H7.4z" fill="#d4a84a" stroke="#8a6232" stroke-width="1.1" stroke-linejoin="round"/></svg>';
  var SETUP_ART = 'assets/viticulture/viticulture-header-a.webp';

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
        '<span class="vt-cluster vt-cluster-tl">' + CLUSTER + '</span>' +
        '<span class="vt-cluster vt-cluster-tr">' + CLUSTER + '</span>' +
        '<span class="vt-cluster vt-cluster-bl">' + CLUSTER + '</span>' +
        '<span class="vt-cluster vt-cluster-br">' + CLUSTER + '</span>' +
        '<span class="vt-card-top"><span class="vt-name"></span><strong class="vt-vp"></strong></span>' +
        '<span class="vt-bar-row" aria-hidden="true"><span class="vt-bar"><span class="vt-fill"></span><span class="vt-goal-tick"></span></span><span class="vt-mark"></span></span>' +
        (reached ? '<span class="vt-card-final"><span class="vt-crest">' + CREST + '</span> Final year</span>' : '');
      btn.querySelector('.vt-name').textContent = p.name;
      btn.querySelector('.vt-vp').textContent = String(p.score || 0);
      btn.querySelector('.vt-fill').style.width = pct + '%';
      btn.querySelector('.vt-mark').textContent = '| ' + String(target);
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
    if (tus) {
      tus.hidden = false;
      tus.classList.toggle('is-on', !!s.tuscany);
      tus.textContent = 'Tuscany: 25';
    }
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
    var active = doc.activeElement;
    if (active && active.tagName === 'INPUT' && rows.contains(active)) return;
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

  function swapSetupArt(on) {
    var art = doc.getElementById('v23-hero-art');
    if (!art) return;
    if (on) {
      if (art.getAttribute('src') !== SETUP_ART) art.setAttribute('src', SETUP_ART);
      art.hidden = false;
    }
  }

  function renderSetup() {
    var scr = doc.getElementById('setup-screen');
    var box = doc.getElementById('vt-setup');
    if (!scr || !box) return;
    var on = scr.classList.contains('setup-theme-viticulture');
    box.hidden = !on;
    swapSetupArt(on);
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

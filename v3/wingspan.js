/* Wingspan UI (window.WingspanUI). Reads window.WingspanLogic. */
(function (global) {
  'use strict';
  var doc = global.document;
  var selected = 0;
  var editing = null;
  var setupNectar = false;

  function api() { return global.WingspanLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'wingspan' ? (g.ws || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That score change is not legal.');
      return false;
    }
    if (global.WingspanEngineSync) global.WingspanEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('ws-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }

  var ICO = {
    birds: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 16.5c2.2-1.2 3.6-3.4 4.2-6.2.4 1.6 1.6 2.8 3.2 3.2"/><path d="M8.2 10.2c1.8-3.4 4.6-5.4 8.2-5.6 1.6 1.8 2.2 4.2 1.4 6.6-2.2.8-4.6.6-6.6-.6"/><path d="M16.8 6.2c1.4-.2 2.8.4 3.6 1.6"/><circle cx="15.2" cy="7.4" r="0.7" fill="currentColor" stroke="none"/><path d="M9.2 16.8c.2 1.6-.4 3-1.6 4"/><path d="M12.4 16.2c.6 1.6.4 3.2-.6 4.4"/></svg>',
    foodOnCards: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V8"/><path d="M12 9.2c-2.2-1.2-3.6-3.2-4-5.6 2.4.4 4 2 4.8 4.2"/><path d="M12 9.2c2.2-1.2 3.6-3.2 4-5.6-2.4.4-4 2-4.8 4.2"/><path d="M12 13c-2-.8-3.4-2.4-4-4.4 2.2.3 3.6 1.6 4.4 3.4"/><path d="M12 13c2-.8 3.4-2.4 4-4.4-2.2.3-3.6 1.6-4.4 3.4"/><path d="M12 16.6c-1.8-.6-3.1-1.8-3.6-3.6 2 .3 3.3 1.4 4 3"/><path d="M12 16.6c1.8-.6 3.1-1.8 3.6-3.6-2 .3-3.3 1.4-4 3"/></svg>',
    eggs: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.8c3.4 0 6.2 4.2 6.2 8.6 0 4-2.6 7.2-6.2 7.2S5.8 16.4 5.8 12.4C5.8 8 8.6 3.8 12 3.8z"/><circle cx="10.2" cy="11.2" r="0.7" fill="currentColor" stroke="none"/><circle cx="13.4" cy="13.6" r="0.55" fill="currentColor" stroke="none"/><circle cx="11.1" cy="15.4" r="0.45" fill="currentColor" stroke="none"/></svg>',
    roundGoals: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.8"/></svg>',
    tuckedCards: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 14.5c1.6-3.8 4.6-6.2 8.4-6.6 2.8 1.4 4.6 3.8 5.2 6.8-2.4 2.2-5.6 3.2-9 2.8-2-.3-3.6-1.3-4.6-3z"/><path d="M7.2 15.8c1.4 1.6 3.4 2.4 5.6 2.2"/><path d="M9.4 12.2c.8-1.6 2.2-2.6 4-2.8"/></svg>',
    bonusCards: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.2 4.6c-5.2.8-9.4 4.6-11.2 9.8L5.2 19l4.2-1.4c5.2-1.8 9-6 9.8-11.2z"/><path d="M8.4 15.2c2.2-2.4 4.8-4.2 7.8-5.2"/></svg>',
    nectar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2c3.1 4.1 6 7.2 6 10.8a6 6 0 1 1-12 0c0-3.6 2.9-6.7 6-10.8z"/></svg>'
  };
  var HAB_ART = {
    forest: '<svg viewBox="0 0 72 88" aria-hidden="true"><path d="M50 86c-2-18 2-34 10-48" fill="none" stroke="#4d6b3c" stroke-width="1.4"/><path d="M58 42c-8 2-14-2-16-8 8-1 14 2 16 8z" fill="none" stroke="#4d6b3c" stroke-width="1.3"/><path d="M54 54c-8 1-13-3-14-9 7 0 12 3 14 9z" fill="none" stroke="#4d6b3c" stroke-width="1.3"/><path d="M52 66c-7 1-12-2-13-8 7 0 11 3 13 8z" fill="none" stroke="#4d6b3c" stroke-width="1.3"/></svg>',
    grassland: '<svg viewBox="0 0 72 88" aria-hidden="true"><path d="M18 86c2-16 0-28-4-40" fill="none" stroke="#8a7030" stroke-width="1.3"/><path d="M30 86c1-18 4-32 2-46" fill="none" stroke="#8a7030" stroke-width="1.3"/><path d="M44 86c-1-16 2-30 6-44" fill="none" stroke="#8a7030" stroke-width="1.3"/><path d="M56 86c2-14 0-26-2-38" fill="none" stroke="#8a7030" stroke-width="1.3"/><path d="M26 48c-4-2-6-6-6-10 4 1 7 4 8 8" fill="none" stroke="#8a7030" stroke-width="1.2"/><path d="M34 44c4-3 6-7 6-12-4 2-7 6-8 10" fill="none" stroke="#8a7030" stroke-width="1.2"/></svg>',
    wetland: '<svg viewBox="0 0 72 88" aria-hidden="true"><path d="M28 86V38" fill="none" stroke="#2f5c62" stroke-width="1.4"/><path d="M40 86V32" fill="none" stroke="#2f5c62" stroke-width="1.4"/><path d="M52 86V42" fill="none" stroke="#2f5c62" stroke-width="1.4"/><ellipse cx="28" cy="34" rx="3.2" ry="8" fill="none" stroke="#2f5c62" stroke-width="1.3"/><ellipse cx="40" cy="28" rx="3.2" ry="8" fill="none" stroke="#2f5c62" stroke-width="1.3"/><ellipse cx="52" cy="38" rx="3.2" ry="8" fill="none" stroke="#2f5c62" stroke-width="1.3"/></svg>',
    nectar: '<svg viewBox="0 0 72 88" aria-hidden="true"><path d="M36 18c8 10 14 18 14 28a14 14 0 1 1-28 0c0-10 6-18 14-28z" fill="none" stroke="#8a6a28" stroke-width="1.4"/></svg>'
  };
  var FEATHER = '<span class="ws-seat-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 4c-6 1-11 6-13 12l-3 4 4-1c6-2 11-7 12-15z"/><path d="M8 16l6-6"/></svg></span>';

  function player() {
    var s = state();
    if (!s) return null;
    if (selected < 0 || selected >= s.players.length) selected = 0;
    return s.players[selected];
  }

  function renderBoard(s, A) {
    var box = $('ws-board'); if (!box) return;
    box.textContent = '';
    var ranked = A.standings(s);
    var lead = ranked[0] ? ranked[0].score : 0;
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'ws-seat' + (selected === i ? ' is-pick' : '') + (A.playerTotal(s, i) === lead && lead > 0 ? ' is-lead' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', selected === i ? 'true' : 'false');
      btn.dataset.seat = String(i);
      var name = doc.createElement('span'); name.className = 'ws-seat-name'; name.textContent = p.name;
      var line = doc.createElement('span'); line.className = 'ws-seat-line';
      var score = doc.createElement('span'); score.className = 'ws-seat-score'; score.textContent = String(A.playerTotal(s, i));
      line.innerHTML = FEATHER;
      line.insertBefore(score, line.firstChild);
      btn.appendChild(name);
      btn.appendChild(line);
      btn.addEventListener('click', function () { selected = i; editing = null; render(); });
      box.appendChild(btn);
    });
  }

  function rowEl(s, A, cat) {
    var p = player();
    var val = p ? (Number(p[cat.key]) || 0) : 0;
    var row = doc.createElement('div');
    row.className = 'ws-row';
    row.dataset.cat = cat.key;
    var badge = doc.createElement('span');
    badge.className = 'ws-badge';
    badge.innerHTML = ICO[cat.key] || '';
    var lab = doc.createElement('span');
    lab.className = 'ws-lab';
    lab.textContent = cat.label;
    var minus = doc.createElement('button');
    minus.type = 'button';
    minus.className = 'ws-step';
    minus.setAttribute('aria-label', 'Decrease ' + cat.label);
    minus.textContent = '\u2212';
    minus.addEventListener('click', function () { apply(A.adjustScore(s, selected, cat.key, -1)); });
    var plus = doc.createElement('button');
    plus.type = 'button';
    plus.className = 'ws-step';
    plus.setAttribute('aria-label', 'Increase ' + cat.label);
    plus.textContent = '+';
    plus.addEventListener('click', function () { apply(A.adjustScore(s, selected, cat.key, 1)); });
    row.appendChild(badge);
    row.appendChild(lab);
    row.appendChild(minus);
    if (editing === cat.key) {
      var wrap = doc.createElement('label');
      wrap.className = 'ws-edit';
      var inp = doc.createElement('input');
      inp.type = 'number';
      inp.inputMode = 'numeric';
      inp.min = '0';
      inp.step = '1';
      inp.value = String(val);
      inp.setAttribute('aria-label', cat.label + ' score');
      inp.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { commitEdit(cat.key, inp.value); }
        if (ev.key === 'Escape') { editing = null; render(); }
      });
      inp.addEventListener('blur', function () { commitEdit(cat.key, inp.value); });
      wrap.appendChild(inp);
      row.appendChild(wrap);
      setTimeout(function () { try { inp.focus(); inp.select(); } catch (_) {} }, 0);
    } else {
      var num = doc.createElement('button');
      num.type = 'button';
      num.className = 'ws-val';
      num.setAttribute('aria-label', cat.label + ' ' + val + ', tap to type a score');
      num.textContent = String(val);
      num.addEventListener('click', function () { editing = cat.key; render(); });
      row.appendChild(num);
    }
    row.appendChild(plus);
    return row;
  }

  function commitEdit(key, raw) {
    var A = api(); var s = state();
    if (!A || !s) return;
    var n = Math.trunc(Number(raw));
    editing = null;
    if (!Number.isFinite(n)) { render(); return; }
    apply(A.setScore(s, selected, key, n));
  }

  function renderHabitats(s, A) {
    var host = $('ws-habitats'); if (!host) return;
    host.textContent = '';
    A.HABITATS.forEach(function (hab) {
      var band = doc.createElement('section');
      band.className = 'ws-hab is-' + hab.key;
      band.setAttribute('aria-label', hab.label);
      hab.cats.forEach(function (key) {
        var cat = A.BASE_CATS.filter(function (c) { return c.key === key; })[0];
        if (cat) band.appendChild(rowEl(s, A, cat));
      });
      host.appendChild(band);
    });
    if (s.oceaniaNectar) {
      var nectar = doc.createElement('section');
      nectar.className = 'ws-hab is-nectar';
      nectar.setAttribute('aria-label', 'Nectar');
      nectar.appendChild(rowEl(s, A, A.NECTAR_CAT));
      host.appendChild(nectar);
    }
  }

  function render() {
    var A = api(); var s = state();
    if (!A || !s || !doc) return;
    if (typeof s.selected === 'number') selected = s.selected;
    if (selected < 0 || selected >= s.players.length) selected = 0;
    showMsg('');
    renderBoard(s, A);
    var pill = $('ws-nectar-pill');
    if (pill) {
      pill.hidden = !s.oceaniaNectar;
      pill.classList.toggle('is-on', !!s.oceaniaNectar);
      pill.setAttribute('aria-pressed', s.oceaniaNectar ? 'true' : 'false');
      pill.textContent = 'Oceania Nectar on';
    }
    renderHabitats(s, A);
  }

  function bind() {
    var pill = $('ws-nectar-pill');
    if (pill && !pill.dataset.bound) {
      pill.dataset.bound = '1';
      pill.addEventListener('click', function () {
        var A = api(); var s = state();
        if (!A || !s) return;
        apply(A.setOceaniaNectar(s, !s.oceaniaNectar));
      });
    }
  }

  function setupPlayers() {
    var setup = eng() && eng().getSetup && eng().getSetup();
    if (!setup || setup.game !== 'wingspan') return [];
    var names = [];
    doc.querySelectorAll('#player-chips .player-chip').forEach(function (c) {
      var t = (c.textContent || '').replace(/You/g, '').replace(/\u00d7/g, '').trim();
      if (t) names.push(t);
    });
    return names;
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 7) return { ok: false, error: 'Wingspan needs 1 to 7 players.' };
    return { ok: true, oceaniaNectar: !!setupNectar, sides: list };
  }

  function renderSetup() {
    var scr = doc.getElementById('setup-screen');
    var host = doc.getElementById('setup-players-section');
    if (!scr || !host) return;
    var on = scr.classList.contains('setup-theme-wingspan');
    var box = doc.getElementById('ws-setup');
    if (!on) { if (box) box.hidden = true; return; }
    if (!box) {
      box = doc.createElement('div');
      box.id = 'ws-setup';
      host.parentNode.insertBefore(box, host.nextSibling);
    }
    box.hidden = false;
    box.textContent = '';
    var hint = doc.createElement('p');
    hint.className = 'ws-setup-hint';
    hint.textContent = 'Highest total wins. Score Birds, Food on Cards, Eggs, Round Goals, Tucked Cards, and Bonus Cards.';
    box.appendChild(hint);
    var btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'ws-setup-pill' + (setupNectar ? ' is-on' : '');
    btn.setAttribute('aria-pressed', setupNectar ? 'true' : 'false');
    btn.textContent = setupNectar ? 'Oceania Nectar on' : 'Oceania Nectar off';
    btn.addEventListener('click', function () { setupNectar = !setupNectar; renderSetup(); });
    box.appendChild(btn);
    var note = doc.createElement('p');
    note.className = 'ws-setup-note';
    note.textContent = setupNectar
      ? 'Adds a Nectar row. Enter nectar points directly, including habitat majority.'
      : 'Base game stays on the six habitat categories.';
    box.appendChild(note);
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

  global.WingspanUI = { render: render };
  global.WingspanSetup = { pending: pending, render: renderSetup, nectar: function () { return setupNectar; } };
})(typeof window !== 'undefined' ? window : globalThis);

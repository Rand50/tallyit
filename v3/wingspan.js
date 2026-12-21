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
    birds: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14c4-1 7-4 8-8 3 2 6 2 8 1-1 4-1 7 1 10-4 0-7 1-9 3-2-2-5-4-8-6z"/><circle cx="14.5" cy="8.5" r="0.7" fill="currentColor" stroke="none"/></svg>',
    foodOnCards: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20c0-6 0-10 0-14"/><path d="M12 10c-3-1-5-3-6-6 3 0 5 2 6 4"/><path d="M12 12c3-1 5-3 6-6-3 0-5 2-6 4"/><path d="M12 15c-2.5-.6-4.5-2-5.5-4.5 2.6.2 4.4 1.6 5.5 3.2"/><path d="M12 15c2.5-.6 4.5-2 5.5-4.5-2.6.2-4.4 1.6-5.5 3.2"/></svg>',
    eggs: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="13" rx="5.2" ry="7"/><path d="M12 3.5v2"/></svg>',
    roundGoals: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>',
    tuckedCards: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="10" height="14" rx="1.5"/><path d="M16 8h2.5A1.5 1.5 0 0 1 20 9.5v9A1.5 1.5 0 0 1 18.5 20H9"/></svg>',
    bonusCards: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.1 5.1 5.4.5-4.1 3.6 1.3 5.3L12 15.8 7.3 18l1.3-5.3L4.5 9.1l5.4-.5z"/></svg>',
    nectar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c3 4 6 7.2 6 11a6 6 0 1 1-12 0c0-3.8 3-7 6-11z"/></svg>'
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
      btn.innerHTML = FEATHER;
      var name = doc.createElement('span'); name.className = 'ws-seat-name'; name.textContent = p.name;
      var score = doc.createElement('span'); score.className = 'ws-seat-score'; score.textContent = String(A.playerTotal(s, i));
      btn.appendChild(name);
      btn.appendChild(score);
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
      var art = doc.createElement('div');
      art.className = 'ws-hab-art';
      art.innerHTML = HAB_ART[hab.key] || '';
      band.appendChild(art);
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
      var artN = doc.createElement('div');
      artN.className = 'ws-hab-art';
      artN.innerHTML = HAB_ART.nectar;
      nectar.appendChild(artN);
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

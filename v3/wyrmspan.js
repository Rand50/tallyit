/* Wyrmspan UI (window.WyrmspanUI). Reads window.WyrmspanLogic. */
(function (global) {
  'use strict';
  var doc = global.document;
  var selected = 0;
  var editing = null;
  var helperOpen = false;

  function api() { return global.WyrmspanLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'wyrmspan' ? (g.wy || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That score change is not legal.');
      return false;
    }
    if (global.WyrmspanEngineSync) global.WyrmspanEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('wy-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }

  var GEMS = {
    guild: { hi: '#F6D48A', mid: '#E0A84A', base: '#C88A2E', shade: '#A56E1C', deep: '#8A5A12' },
    dragons: { hi: '#8EB6E8', mid: '#4A7FBF', base: '#2F5F9A', shade: '#1E4474', deep: '#16345A' },
    abilities: { hi: '#D2B4F0', mid: '#9A6BC4', base: '#7A4EA3', shade: '#5A347C', deep: '#3F2458' },
    eggs: { hi: '#F0A8A0', mid: '#D4655A', base: '#B83E36', shade: '#8A2A26', deep: '#641C1A' },
    cached: { hi: '#F6E08A', mid: '#E0B84A', base: '#C9A227', shade: '#9A7818', deep: '#6E5410' },
    tucked: { hi: '#8ED4CC', mid: '#4AADA4', base: '#2F8A84', shade: '#1F6662', deep: '#164844' },
    objectives: { hi: '#9ED4A0', mid: '#4EAE62', base: '#2F8A45', shade: '#1F6632', deep: '#164824' },
    leftovers: { hi: '#D4E08A', mid: '#A8BE4A', base: '#7A9430', shade: '#5A7020', deep: '#3E5016' }
  };

  function iconSvg(key) {
    var g = GEMS[key] || GEMS.guild;
    var cid = 'wy-gem-' + key;
    return '<span class="wy-ico" aria-hidden="true">' +
      '<svg viewBox="0 0 32 32">' +
      '<defs><clipPath id="' + cid + '"><circle cx="16" cy="16" r="11.3"/></clipPath></defs>' +
      '<circle cx="16" cy="16" r="14.7" fill="#8A6A28"/>' +
      '<circle cx="16" cy="16" r="13.6" fill="#E4C57A"/>' +
      '<circle cx="16" cy="16" r="12.3" fill="#F7E7B8"/>' +
      '<g clip-path="url(#' + cid + ')">' +
      '<circle cx="16" cy="16" r="11.3" fill="' + g.base + '"/>' +
      '<polygon points="16,4.7 25.1,11.4 16,16.1 6.9,11.4" fill="' + g.hi + '"/>' +
      '<polygon points="6.9,11.4 16,16.1 12.2,26.8 5.1,18.6" fill="' + g.shade + '"/>' +
      '<polygon points="25.1,11.4 26.9,18.6 19.8,26.8 16,16.1" fill="' + g.deep + '"/>' +
      '<polygon points="12.2,26.8 16,16.1 19.8,26.8" fill="' + g.mid + '"/>' +
      '<polygon points="6.9,11.4 16,4.7 16,16.1" fill="' + g.mid + '" opacity="0.55"/>' +
      '<polygon points="16,4.7 19.6,9.3 16,11.5 12.4,9.3" fill="#fff" opacity="0.58"/>' +
      '</g>' +
      '<circle cx="16" cy="16" r="11.3" fill="none" stroke="' + g.deep + '" stroke-width="0.7"/>' +
      '</svg></span>';
  }

  function player() {
    var s = state();
    if (!s) return null;
    if (typeof s.selected === 'number') selected = s.selected;
    if (selected < 0 || selected >= s.players.length) selected = 0;
    return s.players[selected];
  }

  function pickSeat(i) {
    var A = api(); var s = state();
    selected = i;
    editing = null;
    if (A && s) apply(A.selectPlayer(s, i));
    else render();
  }

  function renderPills(s, A) {
    var box = $('wy-pills'); if (!box) return;
    box.textContent = '';
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'wy-pill' + (selected === i ? ' is-pick' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', selected === i ? 'true' : 'false');
      btn.textContent = p.name;
      if (selected === i) {
        var notch = doc.createElement('span');
        notch.className = 'wy-pill-notch';
        notch.setAttribute('aria-hidden', 'true');
        btn.appendChild(notch);
      }
      btn.addEventListener('click', function () { pickSeat(i); });
      box.appendChild(btn);
    });
  }

  function commitEdit(key, raw) {
    var A = api(); var s = state();
    if (!A || !s) return;
    var n = Math.trunc(Number(raw));
    editing = null;
    if (!Number.isFinite(n)) { render(); return; }
    apply(A.setScore(s, selected, key, n));
  }

  function renderRows(s, A) {
    var host = $('wy-rows'); if (!host) return;
    var active = doc.activeElement;
    if (editing && active && active.tagName === 'INPUT' && host.contains(active)) return;
    host.textContent = '';
    var p = player();
    A.CATEGORIES.forEach(function (cat) {
      var val = p ? (Number(p[cat.key]) || 0) : 0;
      var row = doc.createElement('div');
      row.className = 'wy-row';
      row.dataset.cat = cat.key;
      if (cat.key === 'objectives') row.title = 'Public objectives pay 4/1/0, 5/2/1, 6/3/2, then 7/4/3. Tied places share the higher payout.';
      row.innerHTML = iconSvg(cat.key);
      var lab = doc.createElement('span');
      lab.className = 'wy-lab';
      lab.textContent = cat.label;
      var minus = doc.createElement('button');
      minus.type = 'button';
      minus.className = 'wy-step';
      minus.setAttribute('aria-label', 'Decrease ' + cat.label);
      minus.textContent = '\u2212';
      minus.addEventListener('click', function () { apply(A.adjustScore(s, selected, cat.key, -1)); });
      var plus = doc.createElement('button');
      plus.type = 'button';
      plus.className = 'wy-step';
      plus.setAttribute('aria-label', 'Increase ' + cat.label);
      plus.textContent = '+';
      plus.addEventListener('click', function () { apply(A.adjustScore(s, selected, cat.key, 1)); });
      row.appendChild(lab);
      row.appendChild(minus);
      if (editing === cat.key) {
        var wrap = doc.createElement('label');
        wrap.className = 'wy-edit';
        var inp = doc.createElement('input');
        inp.type = 'number';
        inp.inputMode = 'numeric';
        inp.min = '0';
        inp.step = '1';
        inp.value = String(val);
        inp.setAttribute('aria-label', cat.label + ' score');
        inp.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') commitEdit(cat.key, inp.value);
          if (ev.key === 'Escape') { editing = null; render(); }
        });
        inp.addEventListener('blur', function () { commitEdit(cat.key, inp.value); });
        wrap.appendChild(inp);
        row.appendChild(wrap);
        setTimeout(function () { try { inp.focus(); inp.select(); } catch (_) {} }, 0);
      } else {
        var num = doc.createElement('button');
        num.type = 'button';
        num.className = 'wy-val';
        num.setAttribute('aria-label', cat.label + ' ' + val + ', tap to type a score');
        num.textContent = String(val);
        num.addEventListener('click', function () { editing = cat.key; render(); });
        row.appendChild(num);
      }
      row.appendChild(plus);
      host.appendChild(row);
    });
  }

  function renderHelper(s) {
    var p = player();
    var toggle = $('wy-helper-toggle');
    var body = $('wy-helper-body');
    if (toggle) {
      toggle.setAttribute('aria-expanded', helperOpen ? 'true' : 'false');
    }
    if (body) body.hidden = !helperOpen;
    var coins = $('wy-coins');
    var items = $('wy-items');
    if (coins && doc.activeElement !== coins) coins.value = String((p && p.coins) || 0);
    if (items && doc.activeElement !== items) items.value = String((p && p.items) || 0);
  }

  function renderTie(s, A) {
    var box = $('wy-tie');
    var rows = $('wy-tie-rows');
    if (!box || !rows) return;
    var need = A.needsTiebreak(s);
    box.hidden = !need;
    rows.textContent = '';
    if (!need) return;
    var best = A.standings(s)[0] ? A.standings(s)[0].score : 0;
    s.players.forEach(function (p, i) {
      if (A.playerTotal(s, i) !== best) return;
      var row = doc.createElement('div');
      row.className = 'wy-tie-row';
      var name = doc.createElement('span');
      name.className = 'wy-lab';
      name.textContent = p.name;
      var minus = doc.createElement('button');
      minus.type = 'button';
      minus.className = 'wy-step';
      minus.setAttribute('aria-label', 'Decrease visible dragons for ' + p.name);
      minus.textContent = '\u2212';
      minus.addEventListener('click', function () {
        apply(A.setVisibleDragons(s, i, Math.max(0, (Number(p.visibleDragons) || 0) - 1)));
      });
      var val = doc.createElement('span');
      val.className = 'wy-val';
      val.textContent = String(Number(p.visibleDragons) || 0);
      var plus = doc.createElement('button');
      plus.type = 'button';
      plus.className = 'wy-step';
      plus.setAttribute('aria-label', 'Increase visible dragons for ' + p.name);
      plus.textContent = '+';
      plus.addEventListener('click', function () {
        apply(A.setVisibleDragons(s, i, (Number(p.visibleDragons) || 0) + 1));
      });
      row.appendChild(name);
      row.appendChild(minus);
      row.appendChild(val);
      row.appendChild(plus);
      rows.appendChild(row);
    });
  }

  function renderStandings(s, A) {
    var box = $('wy-standings'); if (!box) return;
    box.textContent = '';
    A.standings(s).forEach(function (r) {
      var li = doc.createElement('li');
      li.className = 'wy-standing' + (r.isWinner && r.score > 0 ? ' is-lead' : '');
      li.innerHTML = '<span class="wy-place">' + r.place + '</span>' +
        '<span class="wy-who">' + r.name + '</span>' +
        '<strong class="wy-pts">' + r.score + '</strong>';
      box.appendChild(li);
    });
  }

  function bindOnce() {
    if (!doc || bindOnce.done) return;
    bindOnce.done = true;
    var toggle = $('wy-helper-toggle');
    if (toggle) toggle.addEventListener('click', function () {
      helperOpen = !helperOpen;
      render();
    });
    function commitHelper() {
      var A = api(); var s = state(); if (!A || !s) return;
      var coins = $('wy-coins'); var items = $('wy-items');
      apply(A.setLeftovers(s, selected, coins ? coins.value : 0, items ? items.value : 0));
    }
    var coins = $('wy-coins');
    var items = $('wy-items');
    if (coins) coins.addEventListener('change', commitHelper);
    if (items) items.addEventListener('change', commitHelper);
  }

  function render() {
    var A = api(); var s = state();
    if (!A || !s || !doc || !s.players) return;
    bindOnce();
    if (typeof s.selected === 'number') selected = s.selected;
    if (selected < 0 || selected >= s.players.length) selected = 0;
    showMsg('');
    renderPills(s, A);
    var title = $('wy-pad-title');
    if (title) title.textContent = (s.players[selected] && s.players[selected].name) || 'Scorepad';
    renderRows(s, A);
    renderHelper(s);
    renderTie(s, A);
    var tot = $('wy-total');
    if (tot) tot.textContent = String(A.playerTotal(s, selected));
    renderStandings(s, A);
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 5) return { ok: false, error: 'Wyrmspan needs 1 to 5 players.' };
    return { ok: true, sides: list };
  }

  global.WyrmspanUI = { render: render };
  global.WyrmspanSetup = { pending: pending };
})(typeof window !== 'undefined' ? window : globalThis);

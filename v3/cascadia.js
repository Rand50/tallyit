/* Cascadia UI (window.CascadiaUI). Reads window.CascadiaLogic. */
(function (global) {
  'use strict';
  var doc = global.document;
  var selected = 0;
  var editing = null;

  function api() { return global.CascadiaLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'cascadia' ? (g.ca || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That score change is not legal.');
      return false;
    }
    if (global.CascadiaEngineSync) global.CascadiaEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('ca-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }

  var FEATHER = '<span class="ca-seat-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 4c-6 1-11 6-13 12l-3 4 4-1c6-2 11-7 12-15z"/><path d="M8 16l6-6"/></svg></span>';

  function player() {
    var s = state();
    if (!s || !s.players) return null;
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

  function renderStandings(s, A) {
    var box = $('ca-standings'); if (!box) return;
    box.textContent = '';
    var ranked = A.standings(s);
    var leaderScore = ranked.length ? ranked[0].score : 0;
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      var isPick = selected === i;
      var isLead = A.playerTotal(s, i) === leaderScore && leaderScore > 0;
      btn.className = 'ca-seat' + (isPick ? ' is-pick' : '') + (isLead && !isPick ? ' is-lead' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', isPick ? 'true' : 'false');
      btn.dataset.seat = String(i);
      var name = doc.createElement('span'); name.className = 'ca-seat-name'; name.textContent = p.name;
      var line = doc.createElement('span'); line.className = 'ca-seat-line';
      var score = doc.createElement('span'); score.className = 'ca-seat-score'; score.textContent = String(A.playerTotal(s, i));
      line.appendChild(score);
      if (isPick) line.insertAdjacentHTML('beforeend', FEATHER);
      btn.appendChild(name);
      btn.appendChild(line);
      btn.addEventListener('click', function () { pickSeat(i); });
      box.appendChild(btn);
    });
  }

  function renderTabs(s) {
    var box = $('ca-tabs'); if (!box) return;
    box.textContent = '';
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'ca-tab' + (selected === i ? ' is-pick' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', selected === i ? 'true' : 'false');
      btn.textContent = p.name;
      btn.addEventListener('click', function () { pickSeat(i); });
      box.appendChild(btn);
    });
  }

  function iconEl(key) {
    var img = doc.createElement('img');
    img.className = 'ca-ico';
    img.src = 'assets/cascadia/cascadia-icon-' + key + '.png';
    img.alt = '';
    img.width = 44;
    img.height = 44;
    img.decoding = 'async';
    return img;
  }

  function rowEl(s, A, cat, bonus) {
    var p = player();
    var val = p ? (Number(p[cat.key]) || 0) : 0;
    var row = doc.createElement('div');
    row.className = 'ca-row' + (bonus != null ? ' has-bonus' : '');
    row.dataset.cat = cat.key;
    row.appendChild(iconEl(cat.key === 'natureTokens' ? 'pinecone' : cat.key));
    var lab = doc.createElement('span');
    lab.className = 'ca-lab';
    lab.textContent = cat.label;
    var minus = doc.createElement('button');
    minus.type = 'button';
    minus.className = 'ca-step';
    minus.setAttribute('aria-label', 'Decrease ' + cat.label);
    minus.textContent = '\u2212';
    minus.addEventListener('click', function () { apply(A.adjustScore(s, selected, cat.key, -1)); });
    var plus = doc.createElement('button');
    plus.type = 'button';
    plus.className = 'ca-step';
    plus.setAttribute('aria-label', 'Increase ' + cat.label);
    plus.textContent = '+';
    plus.addEventListener('click', function () { apply(A.adjustScore(s, selected, cat.key, 1)); });
    row.appendChild(lab);
    row.appendChild(minus);
    if (editing === cat.key) {
      var wrap = doc.createElement('label');
      wrap.className = 'ca-edit';
      var inp = doc.createElement('input');
      inp.type = 'number';
      inp.inputMode = 'numeric';
      inp.min = '0';
      inp.step = '1';
      inp.value = String(val);
      inp.setAttribute('aria-label', cat.label + ' score');
      inp.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); commitEdit(cat.key, inp.value); }
        if (ev.key === 'Escape') { editing = null; render(); }
      });
      inp.addEventListener('blur', function () { commitEdit(cat.key, inp.value); });
      wrap.appendChild(inp);
      row.appendChild(wrap);
      setTimeout(function () { try { inp.focus({ preventScroll: true }); inp.select(); } catch (_) {} }, 0);
    } else {
      var num = doc.createElement('button');
      num.type = 'button';
      num.className = 'ca-val';
      num.setAttribute('aria-label', cat.label + ' ' + val + ', tap to type a score');
      num.textContent = String(val);
      num.addEventListener('click', function () { editing = cat.key; render(); });
      row.appendChild(num);
    }
    row.appendChild(plus);
    if (bonus != null) {
      var pill = doc.createElement('span');
      pill.className = 'ca-bonus' + (bonus > 0 ? ' is-on' : '');
      pill.hidden = !(bonus > 0);
      pill.textContent = bonus > 0 ? ('+' + bonus) : '';
      pill.setAttribute('aria-label', bonus > 0 ? (cat.label + ' majority bonus +' + bonus) : '');
      row.appendChild(pill);
    }
    return row;
  }

  function commitEdit(key, raw) {
    if (editing !== key) return;
    var A = api(); var s = state();
    if (!A || !s) return;
    var n = Math.trunc(Number(raw));
    editing = null;
    if (!Number.isFinite(n)) { render(); return; }
    apply(A.setScore(s, selected, key, n));
  }

  function renderLedger(s, A) {
    var wild = $('ca-wildlife');
    var hab = $('ca-habitats');
    var tok = $('ca-tokens');
    if (!wild || !hab || !tok) return;
    var active = doc.activeElement;
    if (editing && active && active.tagName === 'INPUT' && (wild.contains(active) || hab.contains(active) || tok.contains(active))) return;
    wild.textContent = '';
    hab.textContent = '';
    tok.textContent = '';
    A.WILDLIFE.forEach(function (cat) { wild.appendChild(rowEl(s, A, cat, null)); });
    var table = A.habitatBonuses(s);
    A.HABITATS.forEach(function (cat) {
      var bonus = (table[cat.key] && table[cat.key][selected]) || 0;
      hab.appendChild(rowEl(s, A, cat, bonus));
    });
    tok.appendChild(rowEl(s, A, A.TOKEN, null));
    var total = $('ca-total');
    if (total) total.textContent = String(A.playerTotal(s, selected));
  }

  function render() {
    var A = api(); var s = state();
    if (!A || !s || !doc || !s.players) return;
    if (typeof s.selected === 'number') selected = s.selected;
    if (selected < 0 || selected >= s.players.length) selected = 0;
    showMsg('');
    renderStandings(s, A);
    renderTabs(s);
    renderLedger(s, A);
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 6) return { ok: false, error: 'Cascadia needs 1 to 6 players.' };
    return { ok: true, sides: list };
  }

  global.CascadiaUI = { render: render };
  global.CascadiaSetup = { pending: pending };
})(typeof window !== 'undefined' ? window : globalThis);

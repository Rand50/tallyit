/* Harmonies UI (window.HarmoniesUI). Reads window.HarmoniesLogic. */
(function (global) {
  'use strict';
  var doc = global.document;
  var selected = 0;
  var editing = null;

  function api() { return global.HarmoniesLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'harmonies' ? (g.hm || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That score change is not legal.');
      return false;
    }
    if (global.HarmoniesEngineSync) global.HarmoniesEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('hm-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }

  var ICO = {
    trees: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2 L16.6 9.2 H14.4 L18.2 14.6 H13.4 V20.2 H10.6 V14.6 H5.8 L9.6 9.2 H7.4 Z"/></svg>',
    mountains: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 19 L9 7 L12.4 12.2 L16 6.2 L21 19"/><path d="M3 19 H21"/><path d="M9 7 L10.7 10.4"/><path d="M16 6.2 L17.5 9.4"/></svg>',
    fields: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7.2" cy="7.2" r="2.2"/><path d="M7.2 4.2 V2.8"/><path d="M7.2 11.6 V9.6"/><path d="M4.2 7.2 H2.8"/><path d="M11.6 7.2 H10.2"/><path d="M5 5 L4 4"/><path d="M9.4 5 L10.4 4"/><path d="M5 9.4 L4 10.4"/><path d="M14.2 20.4 V12.2"/><path d="M14.2 14.2 c1.8-.6 3-2.2 3-4.2"/><path d="M14.2 16.4 c-1.8-.5 -3-2 -3-3.8"/><path d="M18.4 20.4 V13.4"/><path d="M18.4 15.2 c1.4-.4 2.4-1.6 2.4-3"/></svg>',
    buildings: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.2 L12 4.6 L20 11.2"/><path d="M6.2 10.6 V19.4 H17.8 V10.6"/><path d="M10.2 19.4 V14.2 H13.8 V19.4"/><path d="M8.2 12.6 H10"/><path d="M14 12.6 H15.8"/></svg>',
    water: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4 c2.8 3.6 5.4 6.6 5.4 10.2 a5.4 5.4 0 0 1-10.8 0 c0-3.6 2.6-6.6 5.4-10.2 z"/></svg>',
    animals: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7.2" cy="8.2" r="1.7"/><circle cx="12" cy="6.2" r="1.7"/><circle cx="16.8" cy="8.2" r="1.7"/><ellipse cx="12" cy="15.2" rx="4.4" ry="3.3"/></svg>',
    naturesSpirit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2 L15.6 9.2 L12 20.8 L8.4 9.2 Z"/><path d="M8.4 9.2 H15.6"/><path d="M19.2 4.2 L19.8 5.6 L21.2 6.2 L19.8 6.8 L19.2 8.2 L18.6 6.8 L17.2 6.2 L18.6 5.6 Z"/></svg>'
  };
  var FEATHER = '<span class="hm-seat-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 4c-6 1-11 6-13 12l-3 4 4-1c6-2 11-7 12-15z"/><path d="M8 16l6-6"/></svg></span>';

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

  function renderBoard(s, A) {
    var box = $('hm-board'); if (!box) return;
    box.textContent = '';
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'hm-seat' + (selected === i ? ' is-pick' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', selected === i ? 'true' : 'false');
      btn.dataset.seat = String(i);
      var name = doc.createElement('span'); name.className = 'hm-seat-name'; name.textContent = p.name;
      var line = doc.createElement('span'); line.className = 'hm-seat-line';
      var score = doc.createElement('span'); score.className = 'hm-seat-score'; score.textContent = String(A.playerTotal(s, i));
      line.innerHTML = FEATHER;
      line.insertBefore(score, line.firstChild);
      btn.appendChild(name);
      btn.appendChild(line);
      btn.addEventListener('click', function () { pickSeat(i); });
      btn.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pickSeat(i); }
      });
      box.appendChild(btn);
    });
  }

  function rowEl(s, A, cat, sub) {
    var p = player();
    var val = p ? (Number(p[cat.key]) || 0) : 0;
    var row = doc.createElement('div');
    row.className = 'hm-row' + (cat.key === 'naturesSpirit' ? ' is-spirit' : '');
    row.dataset.cat = cat.key;
    var badge = doc.createElement('span');
    badge.className = 'hm-badge';
    badge.innerHTML = ICO[cat.key] || '';
    var lab = doc.createElement('span');
    lab.className = 'hm-lab';
    var labName = doc.createElement('span');
    labName.className = 'hm-lab-name';
    labName.textContent = cat.label;
    lab.appendChild(labName);
    if (sub) {
      var labSub = doc.createElement('span');
      labSub.className = 'hm-lab-sub';
      labSub.textContent = sub;
      lab.appendChild(labSub);
    }
    var minus = doc.createElement('button');
    minus.type = 'button';
    minus.className = 'hm-step';
    minus.setAttribute('aria-label', 'Decrease ' + cat.label);
    minus.textContent = '\u2212';
    minus.addEventListener('click', function () { apply(A.adjustScore(s, selected, cat.key, -1)); });
    var plus = doc.createElement('button');
    plus.type = 'button';
    plus.className = 'hm-step';
    plus.setAttribute('aria-label', 'Increase ' + cat.label);
    plus.textContent = '+';
    plus.addEventListener('click', function () { apply(A.adjustScore(s, selected, cat.key, 1)); });
    row.appendChild(badge);
    row.appendChild(lab);
    row.appendChild(minus);
    if (editing === cat.key) {
      var wrap = doc.createElement('label');
      wrap.className = 'hm-edit';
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
      num.className = 'hm-val';
      num.setAttribute('aria-label', cat.label + ' ' + val + ', tap to type a score');
      num.textContent = String(val);
      num.addEventListener('click', function () { editing = cat.key; render(); });
      row.appendChild(num);
    }
    row.appendChild(plus);
    return row;
  }

  function commitEdit(key, raw) {
    if (editing !== key) return;
    var A = api(); var s = state();
    if (!A || !s) return;
    var n = Math.trunc(Number(raw));
    editing = null;
    if (!Number.isFinite(n)) { render(); return; }
    if (key === 'animalCubes') apply(A.setAnimalCubes(s, selected, n));
    else apply(A.setScore(s, selected, key, n));
  }

  function renderBands(s, A) {
    var host = $('hm-bands'); if (!host) return;
    var active = doc.activeElement;
    if (editing && active && active.tagName === 'INPUT' && (host.contains(active) || ($('hm-foot') && $('hm-foot').contains(active)))) return;
    host.textContent = '';
    A.BANDS.forEach(function (band) {
      var section = doc.createElement('section');
      section.className = 'hm-band is-' + band.key;
      section.setAttribute('aria-label', band.label);
      band.cats.forEach(function (key) {
        var cat = A.BASE_CATS.filter(function (c) { return c.key === key; })[0];
        if (!cat) return;
        var sub = key === 'water' ? A.waterSubtitle(s) : '';
        section.appendChild(rowEl(s, A, cat, sub));
      });
      host.appendChild(section);
    });
    var spirit = $('hm-spirit');
    if (!spirit) return;
    spirit.textContent = '';
    spirit.hidden = !s.naturesSpirit;
    if (s.naturesSpirit) spirit.appendChild(rowEl(s, A, A.SPIRIT_CAT, 'Expansion'));
  }

  function scoreTie(s, A) {
    var totals = s.players.map(function (_, i) { return A.playerTotal(s, i); });
    var best = totals.reduce(function (m, n) { return Math.max(m, n); }, 0);
    var tied = totals.filter(function (n) { return n === best; }).length > 1;
    var anyCubes = s.players.some(function (p) { return (Number(p.animalCubes) || 0) > 0; });
    return (tied && best > 0) || anyCubes;
  }

  function renderFoot(s, A) {
    var foot = $('hm-foot'); if (!foot) return;
    var active = doc.activeElement;
    if (editing && active && active.tagName === 'INPUT' && foot.contains(active)) return;
    foot.textContent = '';
    var p = player();
    var total = A.playerTotal(s, selected);
    var ranked = A.standings(s);
    var mine = ranked.filter(function (r) { return r.index === selected; })[0];
    var leaders = ranked.filter(function (r) { return r.isWinner; });
    var lead = doc.createElement('p');
    lead.className = 'hm-lead';
    if (leaders.length && leaders[0].score > 0) {
      if (leaders.length === 1 && mine && mine.isWinner) lead.textContent = p.name + ' is ahead';
      else if (leaders.length > 1) lead.textContent = 'Tied · ' + leaders.map(function (r) { return r.name; }).join(', ');
      else lead.textContent = leaders.map(function (r) { return r.name; }).join(', ') + ' ahead';
    } else {
      lead.textContent = 'Highest total wins';
    }
    var bar = doc.createElement('div');
    bar.className = 'hm-total';
    var lab = doc.createElement('span');
    lab.className = 'hm-total-lab';
    lab.textContent = 'Total';
    var num = doc.createElement('span');
    num.className = 'hm-total-num';
    num.id = 'hm-total';
    num.textContent = String(total);
    bar.appendChild(lab);
    bar.appendChild(num);
    foot.appendChild(lead);
    foot.appendChild(bar);
    if (scoreTie(s, A)) {
      var cubes = doc.createElement('div');
      cubes.className = 'hm-cubes';
      var cLab = doc.createElement('span');
      cLab.className = 'hm-cubes-lab';
      cLab.innerHTML = 'Animal cubes<small>Most cubes wins a tie</small>';
      var minus = doc.createElement('button');
      minus.type = 'button';
      minus.className = 'hm-step';
      minus.setAttribute('aria-label', 'Decrease Animal cubes');
      minus.textContent = '\u2212';
      minus.addEventListener('click', function () { apply(A.adjustAnimalCubes(s, selected, -1)); });
      var plus = doc.createElement('button');
      plus.type = 'button';
      plus.className = 'hm-step';
      plus.setAttribute('aria-label', 'Increase Animal cubes');
      plus.textContent = '+';
      plus.addEventListener('click', function () { apply(A.adjustAnimalCubes(s, selected, 1)); });
      var cur = p ? (Number(p.animalCubes) || 0) : 0;
      cubes.appendChild(cLab);
      cubes.appendChild(minus);
      if (editing === 'animalCubes') {
        var wrap = doc.createElement('label');
        wrap.className = 'hm-edit';
        var inp = doc.createElement('input');
        inp.type = 'number';
        inp.inputMode = 'numeric';
        inp.min = '0';
        inp.step = '1';
        inp.value = String(cur);
        inp.setAttribute('aria-label', 'Animal cubes');
        inp.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') commitEdit('animalCubes', inp.value);
          if (ev.key === 'Escape') { editing = null; render(); }
        });
        inp.addEventListener('blur', function () { commitEdit('animalCubes', inp.value); });
        wrap.appendChild(inp);
        cubes.appendChild(wrap);
        setTimeout(function () { try { inp.focus({ preventScroll: true }); inp.select(); } catch (_) {} }, 0);
      } else {
        var val = doc.createElement('button');
        val.type = 'button';
        val.className = 'hm-val';
        val.setAttribute('aria-label', 'Animal cubes ' + cur + ', tap to type');
        val.textContent = String(cur);
        val.addEventListener('click', function () { editing = 'animalCubes'; render(); });
        cubes.appendChild(val);
      }
      cubes.appendChild(plus);
      foot.appendChild(cubes);
    }
  }

  function render() {
    var A = api(); var s = state();
    if (!A || !s || !doc || !s.players) return;
    if (typeof s.selected === 'number') selected = s.selected;
    if (selected < 0 || selected >= s.players.length) selected = 0;
    showMsg('');
    var shell = $('hm-shell');
    if (shell) shell.classList.toggle('is-spirit', !!s.naturesSpirit);
    renderBoard(s, A);
    renderBands(s, A);
    renderFoot(s, A);
  }

  function rules() {
    try {
      var v22 = global.TallyItV22 && global.TallyItV22._state && global.TallyItV22._state();
      if (v22 && v22.hr && v22.hr.gameKey === 'harmonies' && v22.hr.rules) return v22.hr.rules;
    } catch (_) {}
    return null;
  }

  function spiritFromSetup() {
    var hr = rules();
    if (hr && typeof hr.naturesSpirit === 'boolean') return hr.naturesSpirit;
    try {
      var setup = eng() && eng().getSetup && eng().getSetup();
      if (setup && /nature/i.test(setup.version || '')) return true;
    } catch (_) {}
    return false;
  }

  function sideFromSetup() {
    var hr = rules();
    if (hr && hr.boardSide) return String(hr.boardSide).toLowerCase() === 'islands' ? 'islands' : 'river';
    try {
      var setup = eng() && eng().getSetup && eng().getSetup();
      if (setup && /island/i.test(setup.version || '')) return 'islands';
    } catch (_) {}
    return 'river';
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 4) return { ok: false, error: 'Harmonies needs 1 to 4 players.' };
    return { ok: true, naturesSpirit: spiritFromSetup(), boardSide: sideFromSetup(), sides: list };
  }

  function renderSetup() {
    var scr = doc.getElementById('setup-screen');
    var box = doc.getElementById('hm-setup');
    if (!scr || !box) return;
    var on = scr.classList.contains('setup-theme-harmonies');
    box.hidden = !on;
    var btn = doc.getElementById('hm-spirit-toggle');
    if (!btn) return;
    var spirit = on && spiritFromSetup();
    btn.classList.toggle('is-on', !!spirit);
    btn.setAttribute('aria-pressed', spirit ? 'true' : 'false');
    btn.textContent = spirit ? 'On' : 'Off';
  }

  function bind() {
    var btn = $('hm-spirit-toggle');
    if (btn && !btn.dataset.bound) {
      btn.dataset.bound = '1';
      btn.addEventListener('click', function () {
        var v22 = global.TallyItV22;
        if (!v22 || typeof v22.setRule !== 'function') return;
        var next = !spiritFromSetup();
        try { v22.setRule('naturesSpirit', next, true); } catch (_) {}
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
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { bind(); watchSetup(); }, { once: true });
    else { bind(); watchSetup(); }
  }

  global.HarmoniesUI = { render: render };
  global.HarmoniesSetup = { pending: pending, render: renderSetup, spirit: spiritFromSetup, side: sideFromSetup };
})(typeof window !== 'undefined' ? window : globalThis);

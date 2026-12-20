/* Terraforming Mars UI (window.TerraformingMarsUI). Reads window.TerraformingMarsLogic. */
(function (global) {
  'use strict';
  var doc = global.document;
  var selected = 0;
  var awardPick = {};

  function api() { return global.TerraformingMarsLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'terraformingmars' ? (g.tm || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That score change is not legal.');
      return false;
    }
    if (global.TerraformingMarsEngineSync) global.TerraformingMarsEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('tm-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }
  var cubeSeq = 0;
  var CUBE_FACE = {
    red: { t: '#ff7a70', l: '#d23a32', r: '#8e221c', e: '#ffd0cb' },
    blue: { t: '#7eb0ff', l: '#2f6fd0', r: '#1c4588', e: '#d6e6ff' },
    green: { t: '#7ee09a', l: '#2f9a4a', r: '#1c6430', e: '#d4f5de' },
    yellow: { t: '#ffe08a', l: '#e0b42a', r: '#9a7614', e: '#fff3c4' },
    black: { t: '#6a6a70', l: '#2a2a2c', r: '#141416', e: '#c8c8cc' }
  };
  function cube(color) {
    var face = CUBE_FACE[color] || CUBE_FACE.black;
    var id = 'tm-cube-' + (++cubeSeq);
    var el = doc.createElement('span');
    el.className = 'tm-cube is-' + color;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<svg class="tm-cube-svg" viewBox="0 0 32 36" focusable="false">'
      + '<polygon points="16,2 30,10 16,18 2,10" fill="' + face.t + '" stroke="' + face.e + '" stroke-width="0.8"/>'
      + '<polygon points="2,10 16,18 16,34 2,26" fill="' + face.l + '" stroke="' + face.e + '" stroke-width="0.8"/>'
      + '<polygon points="16,18 30,10 30,26 16,34" fill="' + face.r + '" stroke="' + face.e + '" stroke-width="0.8"/>'
      + '<polyline points="16,2 30,10" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1"/>'
      + '</svg>';
    el.dataset.cube = id;
    return el;
  }
  function player() {
    var s = state();
    if (!s) return null;
    if (selected < 0 || selected >= s.players.length) selected = 0;
    return s.players[selected];
  }

  function renderStandings(s, A) {
    var box = $('tm-standings'); if (!box) return;
    box.textContent = '';
    var ranked = A.standings(s);
    var lead = ranked[0] ? ranked[0].score : 0;
    var leadMc = ranked[0] ? ranked[0].mc : 0;
    s.players.forEach(function (p, i) {
      var vp = A.playerVP(s, i);
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'tm-seat' + (selected === i ? ' is-pick' : '') + (vp.totalVP === lead && vp.mc === leadMc ? ' is-lead' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', selected === i ? 'true' : 'false');
      btn.dataset.seat = String(i);
      var name = doc.createElement('span'); name.className = 'tm-seat-name'; name.textContent = p.name;
      var score = doc.createElement('span'); score.className = 'tm-seat-vp'; score.textContent = String(vp.totalVP);
      btn.appendChild(cube(p.color));
      btn.appendChild(name);
      btn.appendChild(score);
      btn.addEventListener('click', function () { selected = i; render(); });
      box.appendChild(btn);
    });
  }

  function renderMilestones(s, A) {
    var wrap = $('tm-milestones');
    var row = $('tm-ms-row');
    var h = $('tm-ms-h');
    if (!wrap || !row) return;
    if (!A.milestonesEnabled(s)) { wrap.hidden = true; return; }
    wrap.hidden = false;
    var claimed = A.claimedCount(s);
    if (h) h.textContent = 'Milestones (' + claimed + '/3 claimed)';
    row.textContent = '';
    A.mapOf(s).milestones.forEach(function (m) {
      var owner = s.milestones[m.id];
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'tm-ms' + (owner == null && claimed >= 3 ? ' is-lock' : '');
      btn.dataset.ms = m.id;
      btn.disabled = owner == null && claimed >= 3;
      var lab = doc.createElement('span'); lab.textContent = m.name;
      btn.appendChild(lab);
      if (owner != null) {
        btn.appendChild(cube(s.players[owner].color));
        var vp = doc.createElement('span'); vp.className = 'tm-ms-vp'; vp.textContent = '+5';
        btn.appendChild(vp);
        btn.setAttribute('aria-label', m.name + ' claimed by ' + s.players[owner].name);
      } else {
        btn.setAttribute('aria-label', 'Claim ' + m.name);
      }
      btn.addEventListener('click', function () {
        apply(A.claimMilestone(s, selected, m.id));
      });
      row.appendChild(btn);
    });
  }

  function renderAwards(s, A) {
    var wrap = $('tm-awards');
    var list = $('tm-aw-list');
    var h = $('tm-aw-h');
    var note = $('tm-aw-note');
    if (!wrap || !list) return;
    if (!A.awardsEnabled(s)) { wrap.hidden = true; return; }
    wrap.hidden = false;
    var funded = A.fundedCount(s);
    if (h) h.textContent = s.players.length === 2 ? 'Awards (5 / 0 VP)' : 'Awards (5 / 2 VP)';
    if (note) note.textContent = A.awardPayoutNote(s);
    list.textContent = '';
    A.mapOf(s).awards.forEach(function (a) {
      var rec = s.awards[a.id] || { funded: false, first: [], second: [] };
      var row = doc.createElement('div');
      row.className = 'tm-aw' + (!rec.funded && funded >= 3 ? ' is-lock' : '');
      var name = doc.createElement('button');
      name.type = 'button';
      name.className = 'tm-aw-name';
      name.textContent = a.name;
      name.disabled = !rec.funded && funded >= 3;
      name.setAttribute('aria-pressed', rec.funded ? 'true' : 'false');
      name.addEventListener('click', function () { apply(A.fundAward(s, a.id)); });
      row.appendChild(name);
      var places = doc.createElement('div');
      places.className = 'tm-aw-places';
      if (rec.funded) {
        [['first', '1st (+5)'], ['second', '2nd (+2)']].forEach(function (pair) {
          if (pair[0] === 'second' && s.players.length < 3) return;
          var slot = doc.createElement('div');
          slot.className = 'tm-aw-slot is-' + pair[0];
          var lab = doc.createElement('button');
          lab.type = 'button';
          lab.className = 'tm-aw-slot-btn';
          lab.textContent = pair[0] === 'first' ? '1st · +5' : '2nd · +2';
          lab.addEventListener('click', function () {
            awardPick[a.id] = pair[0];
            apply(A.toggleAwardSeat(s, a.id, pair[0], selected));
          });
          slot.appendChild(lab);
          var chips = doc.createElement('div');
          chips.className = 'tm-aw-chips';
          s.players.forEach(function (p, i) {
            var chip = doc.createElement('button');
            chip.type = 'button';
            chip.className = 'tm-chip' + ((rec[pair[0]] || []).indexOf(i) >= 0 ? ' is-on' : '');
            chip.setAttribute('aria-label', p.name + ' ' + pair[1]);
            chip.appendChild(cube(p.color));
            chip.addEventListener('click', function () {
              apply(A.toggleAwardSeat(s, a.id, pair[0], i));
            });
            chips.appendChild(chip);
          });
          slot.appendChild(chips);
          places.appendChild(slot);
        });
      }
      row.appendChild(places);
      list.appendChild(row);
    });
  }

  function renderTiles(s) {
    var p = s.players[selected];
    [['greeneries', p.greeneries], ['cityAdjVP', p.cityAdjVP], ['cardVP', p.cardVP], ['mc', p.mc]].forEach(function (pair) {
      var el = $('tm-val-' + pair[0]);
      if (el) el.textContent = String(pair[1]);
    });
    var tr = $('tm-tr-val'); if (tr) tr.textContent = String(p.tr);
  }

  function render() {
    var A = api(), s = state();
    if (!A || !s || !doc) return;
    if (selected >= s.players.length) selected = 0;
    var mapLab = $('tm-map-label');
    if (mapLab) mapLab.textContent = A.mapOf(s).name + (s.solo ? ' · Solo' : '');
    renderStandings(s, A);
    renderMilestones(s, A);
    renderAwards(s, A);
    renderTiles(s);
  }

  function openEdit(kind) {
    var s = state(); var p = player(); if (!s || !p) return;
    if (kind === 'tr') {
      var box = $('tm-tr-edit'); var inp = $('tm-tr-input');
      if (!box || !inp) return;
      box.hidden = false; inp.value = String(p.tr); inp.focus(); inp.select();
      return;
    }
    var box2 = $('tm-field-edit'); var inp2 = $('tm-field-input'); var lab = $('tm-field-edit-lab');
    if (!box2 || !inp2) return;
    var labels = { greeneries: 'Greeneries', cityAdjVP: 'City Adj. VP', cardVP: 'Card VP', mc: 'M€ Tiebreaker' };
    if (lab) lab.textContent = labels[kind] || 'Value';
    box2.hidden = false; box2.dataset.field = kind; inp2.value = String(p[kind]);
    if (kind === 'cardVP') inp2.removeAttribute('min'); else inp2.min = '0';
    inp2.focus(); inp2.select();
  }

  function commitEdit(kind, raw) {
    var A = api(), s = state(); if (!A || !s) return;
    var n = Math.trunc(Number(raw));
    if (!Number.isFinite(n)) { showMsg('Enter a whole number.'); return; }
    var r;
    if (kind === 'tr') r = A.setTR(s, selected, n);
    else if (kind === 'greeneries') r = A.setGreeneries(s, selected, n);
    else if (kind === 'cityAdjVP') r = A.setCityAdj(s, selected, n);
    else if (kind === 'cardVP') r = A.setCardVP(s, selected, n);
    else r = A.setMC(s, selected, n);
    apply(r);
  }

  function bind() {
    var minus = $('tm-tr-minus'), plus = $('tm-tr-plus'), globe = $('tm-tr-globe');
    if (minus) minus.addEventListener('click', function () { var A = api(), s = state(); if (A && s) apply(A.adjustTR(s, selected, -1)); });
    if (plus) plus.addEventListener('click', function () { var A = api(), s = state(); if (A && s) apply(A.adjustTR(s, selected, 1)); });
    if (globe) globe.addEventListener('click', function () { openEdit('tr'); });
    doc.querySelectorAll('#tm-shell .tm-jump').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var A = api(), s = state(); if (A && s) apply(A.adjustTR(s, selected, Number(btn.dataset.tr)));
      });
    });
    doc.querySelectorAll('#tm-tiles .tm-tile').forEach(function (tile) {
      var field = tile.dataset.field;
      tile.querySelectorAll('.tm-step').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var A = api(), s = state(); if (!A || !s) return;
          var d = Number(btn.dataset.delta);
          var r = field === 'greeneries' ? A.adjustGreeneries(s, selected, d)
            : field === 'cityAdjVP' ? A.adjustCityAdj(s, selected, d)
            : field === 'cardVP' ? A.adjustCardVP(s, selected, d)
            : A.adjustMC(s, selected, d);
          apply(r);
        });
      });
      tile.querySelectorAll('.tm-tile-art, .tm-tile-score').forEach(function (art) {
        art.addEventListener('click', function () { openEdit(field); });
      });
    });
    var trInp = $('tm-tr-input');
    if (trInp) trInp.addEventListener('change', function () { commitEdit('tr', trInp.value); $('tm-tr-edit').hidden = true; });
    var fInp = $('tm-field-input');
    if (fInp) fInp.addEventListener('change', function () {
      var box = $('tm-field-edit');
      commitEdit(box && box.dataset.field, fInp.value);
      if (box) box.hidden = true;
    });
  }

  var setupMap = 'tharsis';
  var setupColors = {};

  function setupPlayers() {
    var setup = eng() && eng().getSetup && eng().getSetup();
    if (!setup || setup.game !== 'terraformingmars') return [];
    var names = [];
    doc.querySelectorAll('#player-chips .player-chip').forEach(function (c) {
      var t = (c.textContent || '').replace(/You/g, '').replace(/×/g, '').trim();
      if (t) names.push(t);
    });
    return names;
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 1 || list.length > 5) return { ok: false, error: 'Terraforming Mars needs 1 to 5 players.' };
    var used = [];
    var sides = list.map(function (p, i) {
      var key = String(p.name || '').toLowerCase();
      var color = setupColors[key];
      var colors = (api() && api().COLORS) || ['red', 'blue', 'green', 'yellow', 'black'];
      if (!color || used.indexOf(color) >= 0) color = colors.filter(function (c) { return used.indexOf(c) < 0; })[0];
      used.push(color);
      var o = { name: p.name, color: color };
      if (p.userId) o.userId = p.userId;
      if (p.isSelf) o.isSelf = true;
      return o;
    });
    return { ok: true, map: setupMap, sides: sides };
  }

  function renderSetup() {
    var scr = doc.getElementById('setup-screen');
    var host = doc.getElementById('setup-players-section');
    if (!scr || !host) return;
    var on = scr.classList.contains('setup-theme-terraformingmars');
    var box = doc.getElementById('tm-setup');
    if (!on) { if (box) box.hidden = true; return; }
    if (!box) {
      box = doc.createElement('div');
      box.id = 'tm-setup';
      host.parentNode.insertBefore(box, host.nextSibling);
    }
    box.hidden = false;
    box.textContent = '';
    var maps = doc.createElement('div');
    maps.className = 'tm-setup-maps';
    maps.setAttribute('role', 'radiogroup');
    maps.setAttribute('aria-label', 'Terraforming Mars map');
    [['tharsis', 'Tharsis'], ['hellas', 'Hellas'], ['elysium', 'Elysium']].forEach(function (pair) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'tm-setup-map' + (setupMap === pair[0] ? ' is-on' : '');
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', setupMap === pair[0] ? 'true' : 'false');
      b.textContent = pair[1];
      b.addEventListener('click', function () { setupMap = pair[0]; renderSetup(); });
      maps.appendChild(b);
    });
    box.appendChild(maps);
    var hint = doc.createElement('p');
    hint.className = 'tm-setup-hint';
    hint.textContent = setupPlayers().length === 1
      ? 'Solo starts TR at 14. Milestones and Awards are off.'
      : '2–5 players start TR at 20. Tap a cube to change color.';
    box.appendChild(hint);
    var colors = (api() && api().COLORS) || ['red', 'blue', 'green', 'yellow', 'black'];
    setupPlayers().forEach(function (n, i) {
      var key = n.toLowerCase();
      if (!setupColors[key]) setupColors[key] = colors[i] || colors[0];
      var row = doc.createElement('div');
      row.className = 'tm-setup-row';
      var lab = doc.createElement('span');
      lab.className = 'tm-setup-name';
      lab.textContent = n;
      row.appendChild(lab);
      var cubes = doc.createElement('div');
      cubes.className = 'tm-setup-cubes';
      colors.forEach(function (c) {
        var b = doc.createElement('button');
        b.type = 'button';
        b.className = 'tm-setup-cube is-' + c + (setupColors[key] === c ? ' is-on' : '');
        b.setAttribute('aria-label', n + ' ' + c + ' cube');
        b.addEventListener('click', function () {
          var taken = Object.keys(setupColors).some(function (k) { return k !== key && setupColors[k] === c; });
          if (taken) return;
          setupColors[key] = c;
          renderSetup();
        });
        cubes.appendChild(b);
      });
      row.appendChild(cubes);
      box.appendChild(row);
    });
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

  global.TerraformingMarsUI = { render: render };
  global.TerraformingMarsSetup = { pending: pending, render: renderSetup, map: function () { return setupMap; } };
})(typeof window !== 'undefined' ? window : globalThis);

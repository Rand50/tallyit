/* Between Two Cities UI (window.BetweenTwoCitiesUI). Reads window.BetweenTwoCitiesLogic. */
(function (global) {
  'use strict';
  var doc = global.document;
  var selectedCity = 0;

  function api() { return global.BetweenTwoCitiesLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'betweentwocities' ? (g.b2c || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That score change is not legal.');
      return false;
    }
    if (global.BetweenTwoCitiesEngineSync) global.BetweenTwoCitiesEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('b2c-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }

  var ICONS = {
    shops: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4.6 11.4 7.4 5.2h17.2l2.8 6.2v3.4c0 1.7-1.4 3-3.1 3s-3.1-1.3-3.1-3c0 1.7-1.4 3-3.1 3s-3.1-1.3-3.1-3c0 1.7-1.4 3-3.1 3s-3.1-1.3-3.1-3c0 1.7-1.4 3-3.1 3s-3.1-1.3-3.1-3z" fill="currentColor"/><path d="M8.2 6.6h2.4v6.2H8.2zm4.6 0h2.4v6.2h-2.4zm4.6 0h2.4v6.2h-2.4zm4.6 0h2.4v6.2H22z" fill="#fbf6ea"/><path d="M6.4 17.6h19.2V27H6.4z" fill="currentColor"/><path d="M13.4 20.2h5.2V27h-5.2z" fill="#fbf6ea"/></svg>',
    factories: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M13.1 4.6h2.4l.5 2.3 2.1.9 1.9-1.4 1.7 1.7-1.4 1.9.9 2.1 2.3.5v2.4l-2.3.5-.9 2.1 1.4 1.9-1.7 1.7-1.9-1.4-2.1.9-.5 2.3h-2.4l-.5-2.3-2.1-.9-1.9 1.4-1.7-1.7 1.4-1.9-.9-2.1-2.3-.5v-2.4l2.3-.5.9-2.1-1.4-1.9 1.7-1.7 1.9 1.4 2.1-.9z" fill="currentColor"/><circle cx="14.3" cy="14.6" r="3.1" fill="#fbf6ea"/><path d="M22.4 16.8h1.8l.4 1.6 1.5.6 1.3-1 1.2 1.2-1 1.3.6 1.5 1.6.4v1.8l-1.6.4-.6 1.5 1 1.3-1.2 1.2-1.3-1-1.5.6-.4 1.6h-1.8l-.4-1.6-1.5-.6-1.3 1-1.2-1.2 1-1.3-.6-1.5-1.6-.4v-1.8l1.6-.4.6-1.5-1-1.3 1.2-1.2 1.3 1 1.5-.6z" fill="currentColor"/><circle cx="23.3" cy="23.4" r="2.1" fill="#fbf6ea"/></svg>',
    taverns: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M11.2 6.2h2.4v14.1a4.3 4.3 0 1 1-2.4-3.9V9.4l11.2-2.4v11.3a4.3 4.3 0 1 1-2.4-3.9V9.1L11.2 11z" fill="currentColor"/></svg>',
    offices: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7.2 25.2 10 16.4 22.6 4.6l4.8 4.8L15.6 21.2z" fill="currentColor"/><path d="M21.2 6.2 25.8 10.8 23.6 13 19 8.4z" fill="#fbf6ea"/><path d="M6.4 26.6h19.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    parks: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M14.8 19.4h2.4V27h-2.4z" fill="currentColor"/><circle cx="16" cy="10.2" r="5.4" fill="currentColor"/><circle cx="10.6" cy="14.6" r="4.6" fill="currentColor"/><circle cx="21.4" cy="14.6" r="4.6" fill="currentColor"/><circle cx="16" cy="16.2" r="4.8" fill="currentColor"/><path d="M10.2 27h11.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    houses: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4.8 15.1 16 5.6l11.2 9.5H25V27H7V15.1z" fill="currentColor"/><path d="M20.6 8.2h2.6v4.2h-2.6z" fill="currentColor"/><path d="M13.3 18.4h5.4V27h-5.4z" fill="#fbf6ea"/><path d="M9.2 16.6h3.4v3.4H9.2zm10.2 0h3.4v3.4h-3.4z" fill="#fbf6ea"/></svg>',
    civic: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7.2 8.4c0-2.2 2.2-3.8 4.2-3.8h9.2c2 0 4.2 1.6 4.2 3.8v1.4H7.2z" fill="currentColor"/><circle cx="8.6" cy="9.2" r="2.6" fill="currentColor"/><circle cx="23.4" cy="9.2" r="2.6" fill="currentColor"/><circle cx="8.6" cy="9.2" r="1.1" fill="#fbf6ea"/><circle cx="23.4" cy="9.2" r="1.1" fill="#fbf6ea"/><path d="M6.4 10.8h19.2v2.2H6.4z" fill="currentColor"/><path d="M11.2 13.2h9.6v10.2h-9.6z" fill="currentColor"/><path d="M13.1 13.2h1.1v10.2h-1.1zm2.35 0h1.1v10.2h-1.1zm2.35 0h1.1v10.2h-1.1z" fill="#fbf6ea"/><path d="M9.4 23.6h13.2v1.8H9.4z" fill="currentColor"/><path d="M7.6 25.6h16.8V28H7.6z" fill="currentColor"/></svg>',
    districts: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5.4 5.4h9.2v9.2H5.4zm12 0h9.2v9.2h-9.2zM5.4 17.4h9.2v9.2H5.4zm12 0h9.2v9.2h-9.2z" fill="currentColor"/></svg>'
  };

  function pickCity(i) {
    var A = api(); var s = state();
    selectedCity = i;
    if (A && s) apply(A.selectCity(s, i));
    else render();
  }

  function renderTabs(s) {
    var box = $('b2c-city-tabs'); if (!box) return;
    box.textContent = '';
    s.cities.forEach(function (c, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'b2c-tab' + (selectedCity === i ? ' is-pick' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', selectedCity === i ? 'true' : 'false');
      btn.dataset.city = String(i);
      btn.textContent = s.players.length === 2 ? c.label : ('City ' + (i + 1));
      btn.addEventListener('click', function () { pickCity(i); });
      box.appendChild(btn);
    });
  }

  function renderCity(s, A) {
    var city = s.cities[selectedCity];
    var title = $('b2c-city-h');
    var total = $('b2c-city-total');
    if (title) title.textContent = city ? city.label : 'City';
    if (total) total.textContent = String(A.cityTotal(s, selectedCity));
    var host = $('b2c-rows'); if (!host) return;
    var focused = doc.activeElement;
    if (focused && focused.classList && focused.classList.contains('b2c-val') && host.contains(focused)) {
      A.activeKeys(s).forEach(function (key) {
        var row = host.querySelector('.b2c-row[data-key="' + key + '"]');
        var input = row && row.querySelector('.b2c-val');
        if (!input || input === focused) return;
        var next = String(city && city.scores ? city.scores[key] : 0);
        if (input.value !== next) input.value = next;
      });
      if (total) total.textContent = String(A.cityTotal(s, selectedCity));
      return;
    }
    host.textContent = '';
    A.activeKeys(s).forEach(function (key) {
      var cat = A.CATEGORIES.filter(function (c) { return c.key === key; })[0];
      var val = city && city.scores ? city.scores[key] : 0;
      var row = doc.createElement('div');
      row.className = 'b2c-row b2c-row-' + key;
      row.dataset.key = key;
      var icon = doc.createElement('span');
      icon.className = 'b2c-ico';
      icon.innerHTML = ICONS[key] || '';
      var lab = doc.createElement('span');
      lab.className = 'b2c-lab';
      lab.textContent = cat ? cat.label : key;
      var minus = doc.createElement('button');
      minus.type = 'button';
      minus.className = 'b2c-step';
      minus.setAttribute('aria-label', 'Subtract 1 from ' + (cat ? cat.label : key));
      minus.textContent = '\u22121';
      minus.addEventListener('click', function () { apply(A.adjustScore(s, selectedCity, key, -1)); });
      var input = doc.createElement('input');
      input.type = 'number';
      input.inputMode = 'numeric';
      input.min = '0';
      input.max = '99';
      input.className = 'b2c-val';
      input.value = String(val);
      input.setAttribute('aria-label', (cat ? cat.label : key) + ' score');
      input.addEventListener('focus', function () {
        if (input.value === '0') input.value = '';
        else try { input.select(); } catch (_) {}
      });
      input.addEventListener('input', function () {
        var raw = String(input.value || '');
        if (/^0\d/.test(raw)) {
          var n = Math.trunc(Number(raw));
          if (Number.isFinite(n)) input.value = String(n);
        }
        var live = state();
        var apiNow = api();
        if (!live || !apiNow) return;
        var typed = Math.trunc(Number(input.value));
        if (!Number.isFinite(typed) || input.value === '') typed = (city && city.scores ? city.scores[key] : 0) || 0;
        var preview = Object.assign({}, live);
        preview.cities = live.cities.map(function (c, i) {
          if (i !== selectedCity) return c;
          var scores = Object.assign({}, c.scores || {});
          scores[key] = Math.max(0, typed);
          return Object.assign({}, c, { scores: scores });
        });
        var totalEl = $('b2c-city-total');
        if (totalEl) totalEl.textContent = String(apiNow.cityTotal(preview, selectedCity));
      });
      input.addEventListener('change', function () {
        apply(A.setScore(state(), selectedCity, key, input.value === '' ? 0 : input.value));
      });
      input.addEventListener('blur', function () {
        if (input.value === '') input.value = '0';
      });
      var plus = doc.createElement('button');
      plus.type = 'button';
      plus.className = 'b2c-step';
      plus.setAttribute('aria-label', 'Add 1 to ' + (cat ? cat.label : key));
      plus.textContent = '+1';
      plus.addEventListener('click', function () { apply(A.adjustScore(state(), selectedCity, key, 1)); });
      var plus5 = doc.createElement('button');
      plus5.type = 'button';
      plus5.className = 'b2c-step b2c-step-five';
      plus5.setAttribute('aria-label', 'Add 5 to ' + (cat ? cat.label : key));
      plus5.textContent = '+5';
      plus5.addEventListener('click', function () { apply(A.adjustScore(state(), selectedCity, key, 5)); });
      row.appendChild(icon);
      row.appendChild(lab);
      row.appendChild(minus);
      row.appendChild(input);
      row.appendChild(plus);
      row.appendChild(plus5);
      host.appendChild(row);
    });
  }

  function renderStrip(s, A) {
    var box = $('b2c-score-strip'); if (!box) return;
    box.textContent = '';
    s.players.forEach(function (p, i) {
      var sum = A.playerSummary(s, i);
      var tile = doc.createElement('div');
      tile.className = 'b2c-score-tile' + (sum.lowerCity > 0 && A.standings(s)[0] && A.standings(s)[0].lowerCity === sum.lowerCity && A.standings(s)[0].higherCity === sum.higherCity ? ' is-lead' : '');
      var name = doc.createElement('span'); name.className = 'b2c-score-name'; name.textContent = p.name;
      var score = doc.createElement('strong'); score.className = 'b2c-score-num'; score.textContent = String(sum.lowerCity);
      var lab = doc.createElement('span'); lab.className = 'b2c-score-lab'; lab.textContent = 'Lower city';
      tile.appendChild(name);
      tile.appendChild(score);
      tile.appendChild(lab);
      box.appendChild(tile);
    });
  }

  function renderStandings(s, A) {
    var list = $('b2c-stand-list'); if (!list) return;
    list.textContent = '';
    A.standings(s).forEach(function (r) {
      var li = doc.createElement('li');
      li.className = 'b2c-stand-row' + (r.isWinner && r.score > 0 ? ' is-lead' : '');
      li.dataset.player = String(r.index);
      var place = doc.createElement('span'); place.className = 'b2c-place'; place.textContent = String(r.place);
      var name = doc.createElement('span'); name.className = 'b2c-stand-name'; name.textContent = r.name;
      var score = doc.createElement('strong'); score.className = 'b2c-stand-score'; score.textContent = String(r.lowerCity);
      var pair = doc.createElement('span'); pair.className = 'b2c-stand-pair'; pair.textContent = r.leftCity + ' + ' + r.rightCity;
      li.appendChild(place);
      li.appendChild(name);
      li.appendChild(score);
      li.appendChild(pair);
      list.appendChild(li);
    });
  }

  function render() {
    var A = api(); var s = state();
    if (!A || !s || !doc || !s.cities) return;
    if (typeof s.selectedCity === 'number') selectedCity = s.selectedCity;
    if (selectedCity < 0 || selectedCity >= s.cities.length) selectedCity = 0;
    showMsg('');
    renderStrip(s, A);
    renderTabs(s);
    renderCity(s, A);
    renderStandings(s, A);
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 2 || list.length > 7) return { ok: false, error: 'Between Two Cities needs 2 to 7 players.' };
    return { ok: true, sides: list };
  }

  global.BetweenTwoCitiesUI = { render: render };
  global.BetweenTwoCitiesSetup = { pending: pending };
})(typeof window !== 'undefined' ? window : globalThis);

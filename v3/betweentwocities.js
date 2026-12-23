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
    shops: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 13h20v13H6z" fill="none" stroke="currentColor" stroke-width="1.75"/><path d="M5 13l3-7h16l3 7" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/><path d="M5 13c0 2.2 1.8 4 4 4s4-1.8 4-4c0 2.2 1.8 4 4 4s4-1.8 4-4c0 2.2 1.8 4 4 4s4-1.8 4-4" fill="none" stroke="currentColor" stroke-width="1.75"/><path d="M13 26v-7h6v7" fill="none" stroke="currentColor" stroke-width="1.75"/></svg>',
    factories: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="4.2" fill="none" stroke="currentColor" stroke-width="1.75"/><path d="M16 5.5v3.2M16 23.3v3.2M5.5 16h3.2M23.3 16h3.2M8.4 8.4l2.3 2.3M21.3 21.3l2.3 2.3M23.6 8.4l-2.3 2.3M10.7 21.3l-2.3 2.3" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/><circle cx="16" cy="16" r="9.2" fill="none" stroke="currentColor" stroke-width="1.75"/></svg>',
    taverns: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12 7v13.2a4.2 4.2 0 1 0 2.2 3.7V12.4L24 10.2V18a4.2 4.2 0 1 0 2.2 3.7V7.2L12 10.2" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/></svg>',
    offices: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 24.5l2.2-8.4L22.8 5.5l3.7 3.7-12.6 12.6z" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/><path d="M20.4 7.9l3.7 3.7" fill="none" stroke="currentColor" stroke-width="1.75"/><path d="M7 26.5h18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>',
    parks: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 27V18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/><path d="M16 6.5c4.8 0 8.2 3.4 8.2 7.4 0 3.2-2.2 5.6-5.2 6.3H13c-3-.7-5.2-3.1-5.2-6.3 0-4 3.4-7.4 8.2-7.4z" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/><path d="M11 27h10" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>',
    houses: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5.5 15.2L16 6.5l10.5 8.7" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/><path d="M8.2 14.2V26h15.6V14.2" fill="none" stroke="currentColor" stroke-width="1.75"/><path d="M13.4 26v-7.2h5.2V26" fill="none" stroke="currentColor" stroke-width="1.75"/></svg>',
    civic: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 12.5h20L16 6.2 6 12.5z" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/><path d="M8.2 12.5v11M13.2 12.5v11M18.8 12.5v11M23.8 12.5v11" fill="none" stroke="currentColor" stroke-width="1.75"/><path d="M6 23.5h20M5 26.5h22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>',
    districts: '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="6" y="6" width="8.5" height="8.5" fill="none" stroke="currentColor" stroke-width="1.75"/><rect x="17.5" y="6" width="8.5" height="8.5" fill="none" stroke="currentColor" stroke-width="1.75"/><rect x="6" y="17.5" width="8.5" height="8.5" fill="none" stroke="currentColor" stroke-width="1.75"/><rect x="17.5" y="17.5" width="8.5" height="8.5" fill="none" stroke="currentColor" stroke-width="1.75"/></svg>'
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
      input.addEventListener('change', function () {
        apply(A.setScore(state(), selectedCity, key, input.value));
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

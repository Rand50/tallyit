/* Ticket to Ride UI (window.TicketToRideUI). Reads window.TallyItTicketToRide via the engine's current game. */
(function (global) {
  'use strict';
  var doc = global.document;
  var selected = 0;
  var ticketValue = null;
  var ticketMode = 'completed';
  var logOpen = false;

  function api() { return global.TallyItTicketToRide || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'tickettoride' ? (g.ttr || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That play is not legal.');
      return false;
    }
    closeTicketSheet();
    if (global.TicketToRideEngineSync) global.TicketToRideEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('ttr-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }
  function needSeat(s) {
    if (selected < 0 || selected >= s.players.length) {
      showMsg('Tap a player card first.');
      return false;
    }
    return true;
  }
  function svgWrap(cls, markup) {
    var wrap = doc.createElement('span');
    wrap.className = cls;
    wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML = markup;
    return wrap;
  }
  function trainCar() {
    return svgWrap('ttr-train', '<svg viewBox="0 0 72 18" focusable="false"><rect x="1.2" y="3.2" width="15.2" height="8.4" rx="1.2"/><rect x="3.4" y="4.8" width="3.2" height="2.6" rx="0.4" fill="#1a100c"/><rect x="8.2" y="4.8" width="3.2" height="2.6" rx="0.4" fill="#1a100c"/><rect x="19.2" y="3.2" width="15.2" height="8.4" rx="1.2"/><rect x="21.4" y="4.8" width="3.2" height="2.6" rx="0.4" fill="#1a100c"/><rect x="26.2" y="4.8" width="3.2" height="2.6" rx="0.4" fill="#1a100c"/><rect x="37.2" y="3.2" width="15.2" height="8.4" rx="1.2"/><rect x="39.4" y="4.8" width="3.2" height="2.6" rx="0.4" fill="#1a100c"/><rect x="44.2" y="4.8" width="3.2" height="2.6" rx="0.4" fill="#1a100c"/><rect x="55.2" y="3.2" width="15.2" height="8.4" rx="1.2"/><rect x="57.4" y="4.8" width="3.2" height="2.6" rx="0.4" fill="#1a100c"/><rect x="62.2" y="4.8" width="3.2" height="2.6" rx="0.4" fill="#1a100c"/><circle cx="5.4" cy="14.1" r="1.7"/><circle cx="12.2" cy="14.1" r="1.7"/><circle cx="23.4" cy="14.1" r="1.7"/><circle cx="30.2" cy="14.1" r="1.7"/><circle cx="41.4" cy="14.1" r="1.7"/><circle cx="48.2" cy="14.1" r="1.7"/><circle cx="59.4" cy="14.1" r="1.7"/><circle cx="66.2" cy="14.1" r="1.7"/></svg>');
  }
  function trackIcon() {
    return svgWrap('ttr-track', '<svg viewBox="0 0 48 24" focusable="false"><path d="M5 16 C 16 5, 28 21, 43 8"/><path d="M12 11.2l1.6 3.4M20 14.6l.4 3.6M28 13.4l1.2 3.5M36 10.2l1.8 3.2" stroke-width="1.3"/><circle cx="5" cy="16" r="2.2"/><circle cx="43" cy="8" r="2.2"/></svg>');
  }
  function renderCards(s) {
    var box = $('ttr-cards'); if (!box) return;
    box.textContent = '';
    box.dataset.count = String(s.players.length);
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'ttr-card is-' + p.color + (selected === i ? ' is-pick' : '');
      btn.dataset.seat = String(i);
      btn.setAttribute('aria-pressed', selected === i ? 'true' : 'false');
      var name = doc.createElement('span'); name.className = 'ttr-card-name';
      name.textContent = p.name;
      btn.appendChild(name);
      if (s.mode === 'teams' && Array.isArray(p.members) && p.members.length) {
        var mates = doc.createElement('span'); mates.className = 'ttr-card-mates';
        mates.textContent = p.members.map(function (m) { return m.name; }).join(' & ');
        btn.appendChild(mates);
      }
      var score = doc.createElement('span'); score.className = 'ttr-card-score';
      score.textContent = String(p.score);
      btn.appendChild(score);
      var pts = doc.createElement('span'); pts.className = 'ttr-card-pts';
      pts.textContent = 'pts';
      btn.appendChild(pts);
      var trains = doc.createElement('span'); trains.className = 'ttr-card-trains';
      trains.textContent = p.trains + ' trains';
      btn.appendChild(trains);
      btn.appendChild(trainCar());
      btn.addEventListener('click', function () { selected = i; showMsg(''); render(); });
      box.appendChild(btn);
    });
  }
  function renderRoutes(s) {
    var box = $('ttr-routes'); if (!box) return;
    box.textContent = '';
    var lens = s.rules.route8 ? [1, 2, 3, 4, 5, 6, 8] : [1, 2, 3, 4, 5, 6];
    lens.forEach(function (len) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'ttr-route';
      b.dataset.len = String(len);
      b.appendChild(trackIcon());
      var copy = doc.createElement('span');
      copy.className = 'ttr-route-copy';
      var n = doc.createElement('span'); n.className = 'ttr-route-len'; n.textContent = String(len);
      var pts = doc.createElement('span'); pts.className = 'ttr-route-pts'; pts.textContent = '(+' + api().ROUTE_POINTS[len] + ')';
      copy.appendChild(n); copy.appendChild(pts);
      b.appendChild(copy);
      b.addEventListener('click', function () {
        var A = api(), cur = state(); if (!A || !cur) return;
        if (!needSeat(cur)) return;
        apply(A.claimRoute(cur, selected, len));
      });
      box.appendChild(b);
    });
  }
  function renderChips() {
    var box = $('ttr-ticket-chips'); if (!box) return;
    box.textContent = '';
    var s = state();
    var chips = (api() && api().ticketChipsFor)
      ? api().ticketChipsFor(s && s.rules && s.rules.edition)
      : (api() && api().TICKET_CHIPS) || [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 16, 17, 20, 21, 22];
    chips.forEach(function (n) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'ttr-chip' + (ticketValue === n ? ' is-on' : '');
      b.dataset.value = String(n);
      b.textContent = String(n);
      b.addEventListener('click', function () {
        ticketValue = n;
        var inp = $('ttr-ticket-custom'); if (inp) inp.value = '';
        renderChips();
      });
      box.appendChild(b);
    });
  }
  function currentTicketValue() {
    var inp = $('ttr-ticket-custom');
    var custom = inp && String(inp.value || '').trim();
    if (custom) return Number(custom);
    return ticketValue;
  }
  function openTicketSheet(mode) {
    var s = state(); if (!s) return;
    if (!needSeat(s)) return;
    ticketMode = mode;
    ticketValue = null;
    var custom = $('ttr-ticket-custom'); if (custom) custom.value = '';
    var sheet = $('ttr-ticket-sheet');
    var title = $('ttr-ticket-title');
    if (title) title.textContent = mode === 'failed' ? 'Failed ticket value' : 'Completed ticket value';
    renderChips();
    if (sheet) sheet.hidden = false;
  }
  function closeTicketSheet() {
    var sheet = $('ttr-ticket-sheet');
    if (sheet) sheet.hidden = true;
  }
  function renderStations(s) {
    var wrap = $('ttr-stations');
    var row = $('ttr-station-row');
    if (!wrap || !row) return;
    wrap.hidden = !s.rules.trainStations;
    row.textContent = '';
    if (!s.rules.trainStations) return;
    var p = s.players[selected] || s.players[0];
    [0, 1, 2, 3].forEach(function (n) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'ttr-station' + (p && p.unusedStations === n ? ' is-on' : '');
      b.dataset.n = String(n);
      b.textContent = String(n);
      b.addEventListener('click', function () {
        var A = api(), cur = state(); if (!A || !cur) return;
        if (!needSeat(cur)) return;
        apply(A.setStations(cur, selected, n));
      });
      row.appendChild(b);
    });
  }
  function renderBonus(s) {
    var longest = $('ttr-longest');
    var globe = $('ttr-globe');
    var showL = s.rules.bonus === 'longest' || s.rules.bonus === 'both';
    var showG = s.rules.bonus === 'globetrotter' || s.rules.bonus === 'both';
    if (longest) {
      longest.hidden = !showL;
      longest.classList.toggle('is-on', !!(s.players[selected] && s.players[selected].longestRoute));
    }
    if (globe) {
      globe.hidden = !showG;
      globe.classList.toggle('is-on', !!(s.players[selected] && s.players[selected].globetrotter));
    }
  }
  function logLine(d) {
    if (!d) return '';
    if (d.kind === 'route') return d.who + ' claimed a ' + d.length + '-car route (+' + d.points + ')';
    if (d.kind === 'ticket') return d.who + (d.completed ? ' completed a ' : ' failed a ') + d.value + ' ticket';
    if (d.kind === 'stations') return d.who + ' has ' + d.unused + ' unused stations';
    if (d.kind === 'bonus') return d.who + (d.on ? ' took ' : ' dropped ') + (d.bonus === 'globetrotter' ? 'Globetrotter' : 'Longest Route');
    return d.who || 'Play';
  }
  function renderLog(s) {
    var list = $('ttr-log');
    var toggle = $('ttr-log-toggle');
    if (!list) return;
    list.hidden = !logOpen;
    if (toggle) toggle.setAttribute('aria-expanded', logOpen ? 'true' : 'false');
    list.textContent = '';
    if (!s.rounds.length) {
      var empty = doc.createElement('li');
      empty.className = 'ttr-log-empty';
      empty.textContent = 'No routes or tickets logged yet.';
      list.appendChild(empty);
      return;
    }
    s.rounds.slice().reverse().forEach(function (r) {
      var li = doc.createElement('li');
      li.textContent = logLine(r.detail);
      list.appendChild(li);
    });
  }
  function render() {
    if (!doc || !$('ttr-shell')) return;
    var A = api(), s = state();
    if (!A || !s) return;
    if (selected >= s.players.length) selected = 0;
    var edition = s.rules.edition === 'europe' ? 'Europe' : (s.rules.startingTrains !== 45 || s.rules.route8 || s.rules.trainStations ? 'Custom' : 'USA');
    $('ttr-match-label').textContent = 'Ticket to Ride · ' + edition;
    $('ttr-final').hidden = !s.finalRound;
    renderCards(s);
    renderRoutes(s);
    renderStations(s);
    renderBonus(s);
    renderLog(s);
  }

  function bind() {
    var play = $('ttr-btn-play');
    if (play) play.addEventListener('click', function () { if (global.showView) global.showView('new'); });
    var end = $('ttr-btn-end');
    if (end) end.addEventListener('click', function () { if (global.openEndGameModal) global.openEndGameModal(); });
    var plus = $('ttr-ticket-plus');
    if (plus) plus.addEventListener('click', function () { openTicketSheet('completed'); });
    var minus = $('ttr-ticket-minus');
    if (minus) minus.addEventListener('click', function () { openTicketSheet('failed'); });
    var cancel = $('ttr-ticket-cancel');
    if (cancel) cancel.addEventListener('click', closeTicketSheet);
    var confirm = $('ttr-ticket-confirm');
    if (confirm) confirm.addEventListener('click', function () {
      var A = api(), s = state(); if (!A || !s) return;
      if (!needSeat(s)) return;
      var value = currentTicketValue();
      if (value == null || value === '' || !Number.isFinite(Number(value))) { showMsg('Tap a ticket value first.'); return; }
      apply(A.recordTicket(s, selected, { completed: ticketMode !== 'failed', value: Number(value) }));
    });
    var sheet = $('ttr-ticket-sheet');
    if (sheet) sheet.addEventListener('click', function (e) { if (e.target === sheet) closeTicketSheet(); });
    var longest = $('ttr-longest');
    if (longest) longest.addEventListener('click', function () {
      var A = api(), s = state(); if (!A || !s) return;
      if (!needSeat(s)) return;
      apply(A.toggleBonus(s, selected, 'longest'));
    });
    var globe = $('ttr-globe');
    if (globe) globe.addEventListener('click', function () {
      var A = api(), s = state(); if (!A || !s) return;
      if (!needSeat(s)) return;
      apply(A.toggleBonus(s, selected, 'globetrotter'));
    });
    var logToggle = $('ttr-log-toggle');
    if (logToggle) logToggle.addEventListener('click', function () { logOpen = !logOpen; render(); });
  }

  if (doc) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', bind, { once: true });
    else bind();
  }

  var setupMode = 'solo';
  var teamCount = 2;
  var teamOf = {};

  function setupPlayers() {
    var setup = eng() && eng().getSetup && eng().getSetup();
    if (!setup || setup.game !== 'tickettoride') return [];
    var names = [];
    var chips = doc.querySelectorAll('#player-chips .player-chip');
    chips.forEach(function (c) {
      var t = (c.textContent || '').replace(/You/g, '').replace(/×/g, '').trim();
      if (t) names.push(t);
    });
    return names;
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (setupMode !== 'teams') {
      if (list.length < 2 || list.length > 5) return { ok: false, error: 'Ticket to Ride needs 2 to 5 players.' };
      return { ok: true, mode: 'solo', sides: list };
    }
    var buckets = [[], [], []];
    list.forEach(function (p, i) {
      var idx = teamOf[String(p.name || '').toLowerCase()];
      if (idx == null) idx = i % teamCount;
      if (idx >= teamCount) idx = teamCount - 1;
      buckets[idx].push(p);
    });
    var sides = [];
    var names = (api() && api().TEAM_NAMES) || ['Red Line', 'Blue Line', 'Green Line'];
    for (var t = 0; t < teamCount; t++) {
      if (!buckets[t].length) return { ok: false, error: 'Put at least one player on each active team.' };
      sides.push({ name: names[t], members: buckets[t] });
    }
    if (sides.length < 2) return { ok: false, error: 'Teams need at least 2 teams.' };
    return { ok: true, mode: 'teams', sides: sides };
  }

  function renderSetup() {
    var scr = doc.getElementById('setup-screen');
    var host = doc.getElementById('setup-players-section');
    if (!scr || !host) return;
    var on = scr.classList.contains('setup-theme-tickettoride');
    var box = doc.getElementById('ttr-setup');
    if (!on) { if (box) box.hidden = true; return; }
    if (!box) {
      box = doc.createElement('div');
      box.id = 'ttr-setup';
      host.parentNode.insertBefore(box, host.nextSibling);
    }
    box.hidden = false;
    var names = setupPlayers();
    names.forEach(function (n, i) {
      var k = n.toLowerCase();
      if (teamOf[k] == null) teamOf[k] = i % teamCount;
    });
    box.textContent = '';
    var modes = doc.createElement('div');
    modes.className = 'ttr-setup-modes';
    modes.setAttribute('role', 'radiogroup');
    modes.setAttribute('aria-label', 'Ticket to Ride sides');
    [['solo', 'Solo'], ['teams', 'Teams']].forEach(function (pair) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'ttr-setup-mode' + (setupMode === pair[0] ? ' is-on' : '');
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', setupMode === pair[0] ? 'true' : 'false');
      b.dataset.mode = pair[0];
      b.textContent = pair[1];
      b.addEventListener('click', function () { setupMode = pair[0]; renderSetup(); });
      modes.appendChild(b);
    });
    box.appendChild(modes);
    if (setupMode !== 'teams') return;
    var counts = doc.createElement('div');
    counts.className = 'ttr-setup-modes';
    [2, 3].forEach(function (n) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'ttr-setup-mode' + (teamCount === n ? ' is-on' : '');
      b.dataset.teams = String(n);
      b.textContent = n + ' teams';
      b.addEventListener('click', function () { teamCount = n; renderSetup(); });
      counts.appendChild(b);
    });
    box.appendChild(counts);
    var hint = doc.createElement('p');
    hint.className = 'ttr-setup-hint';
    hint.textContent = 'Assign each player to a railway line.';
    box.appendChild(hint);
    var labels = ['Red', 'Blue', 'Green'];
    names.forEach(function (n) {
      var row = doc.createElement('div');
      row.className = 'ttr-setup-row';
      var lab = doc.createElement('span');
      lab.className = 'ttr-setup-name';
      lab.textContent = n;
      row.appendChild(lab);
      for (var t = 0; t < teamCount; t++) {
        (function (side) {
          var b = doc.createElement('button');
          b.type = 'button';
          b.className = 'ttr-setup-side' + (teamOf[n.toLowerCase()] === side ? ' is-on' : '');
          b.dataset.team = String(side);
          b.dataset.player = n;
          b.textContent = labels[side];
          b.addEventListener('click', function () { teamOf[n.toLowerCase()] = side; renderSetup(); });
          row.appendChild(b);
        })(t);
      }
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
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', watchSetup, { once: true });
    else watchSetup();
  }

  global.TicketToRideUI = { render: render };
  function setTeams(teams) {
    (teams || []).forEach(function (tm, ti) {
      (tm.players || []).forEach(function (p) {
        teamOf[String(p.name || '').toLowerCase()] = ti;
      });
    });
    if (teams && teams.length) teamCount = teams.length;
    renderSetup();
  }
  global.TicketToRideSetup = { pending: pending, render: renderSetup, mode: function () { return setupMode; }, setTeams: setTeams };
})(typeof window !== 'undefined' ? window : globalThis);

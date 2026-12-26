/* Between Two Castles UI (window.BetweenTwoCastlesUI). Reads window.BetweenTwoCastlesLogic. */
(function (global) {
  'use strict';
  var doc = global.document;
  var SCAN_URL = 'https://lezfdnqqfejqyxqwlcfg.supabase.co/functions/v1/scan-castle';
  var scanDraft = null;
  var scanThumb = '';
  var scanBusy = false;

  function api() { return global.BetweenTwoCastlesLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function state() {
    var st = eng() && eng().getState && eng().getState();
    var g = st && st.currentGame;
    return g && g.type === 'betweentwocastles' ? (g.btc || g) : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That castle score is not legal.');
      return false;
    }
    if (global.BetweenTwoCastlesEngineSync) global.BetweenTwoCastlesEngineSync(result.state);
    render();
    return true;
  }
  function showMsg(text) {
    var m = $('btc-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }

  var ICONS = {
    food: { bg: '#f0c14a', fg: '#7a4b00', d: '<circle cx="12" cy="13.2" r="5.2"/><path d="M12 8.2c.4-1.8 1.8-3 3.4-3.2"/><path d="M10.2 8.6c-.8-1.4-.4-2.8.6-3.6"/>' },
    living: { bg: '#d94b8c', fg: '#fff', d: '<path d="M5 13.5h14v5.2H5z"/><path d="M6.2 13.5V10a2 2 0 0 1 2-2h7.6a2 2 0 0 1 2 2v3.5"/><path d="M5 18.7v1.4M19 18.7v1.4"/>' },
    utility: { bg: '#e07a2f', fg: '#fff', d: '<path d="M12 4.8c2.4 2.6 4.4 4.6 4.4 7.4A4.4 4.4 0 0 1 12 16.6 4.4 4.4 0 0 1 7.6 12.2c0-2.8 2-4.8 4.4-7.4z"/><path d="M12 16.6v2.6"/>' },
    outdoor: { bg: '#3f9a4a', fg: '#fff', d: '<path d="M12 19.2V11"/><path d="M12 12.4c-3.4 0-5.4-2.2-5.4-4.4C9.2 8 12 9.4 12 12.4z"/><path d="M12 11.2c3.2 0 5.2-2 5.2-4.2C14.6 7 12 8.4 12 11.2z"/>' },
    activity: { bg: '#7cb342', fg: '#fff', d: '<circle cx="9" cy="16.4" r="2.1"/><circle cx="16.2" cy="14.8" r="2.1"/><path d="M11.1 16.4V7.2l7.2-1.6v9.2"/>' },
    corridor: { bg: '#8a9099', fg: '#fff', d: '<path d="M6 18.5h4v-3h4v-3h4v-3h-3"/><path d="M6 18.5V8.5"/>' },
    downstairs: { bg: '#3d6cb3', fg: '#fff', d: '<path d="M18 5.5h-4v3h-4v3H6v3h3"/><path d="M18 5.5v10"/>' },
    sleeping: { bg: '#4a6fd4', fg: '#fff', d: '<path d="M14.8 6.2A6.4 6.4 0 1 0 18 16.4 5.2 5.2 0 0 1 14.8 6.2z"/>' },
    ballrooms: { bg: '#d4a017', fg: '#fff', d: '<path d="M5 16.8h14"/><path d="M7 16.8V11l5-4.4 5 4.4v5.8"/><path d="M10 16.8v-3.2h4v3.2"/>' },
    towers: { bg: '#6b7280', fg: '#fff', d: '<path d="M8 19.2V9.2l4-3.4 4 3.4v10"/><path d="M8 12.2h8"/><path d="M10.4 19.2v-3.4h3.2v3.4"/>' },
    fountains: { bg: '#2aa3a0', fg: '#fff', d: '<path d="M12 5.4c1.8 2.2 3 3.6 3 5.2A3 3 0 0 1 12 13.6 3 3 0 0 1 9 10.6c0-1.6 1.2-3 3-5.2z"/><path d="M6.4 16.8c1.6-1.4 3.4-2 5.6-2s4 .6 5.6 2"/><path d="M5.4 19.2h13.2"/>' },
    grandFoyers: { bg: '#e06aa0', fg: '#fff', d: '<path d="M5.4 19.2V10.4L12 5.6l6.6 4.8v8.8"/><path d="M9.2 19.2v-5.2h5.6v5.2"/>' },
    bonusCards: { bg: '#8b5a2b', fg: '#fff', d: '<rect x="6.2" y="6.4" width="8.4" height="11.2" rx="1.2"/><rect x="9.4" y="5.2" width="8.4" height="11.2" rx="1.2"/>' },
    royalAttendants: { bg: '#7a4a28', fg: '#fff', d: '<circle cx="12" cy="8.2" r="2.4"/><path d="M7.4 18.6c.6-3.2 2.4-4.8 4.6-4.8s4 1.6 4.6 4.8"/>' },
    throneRoom: { bg: '#c9a227', fg: '#fff', d: '<path d="M7 18.8V11l5-4.6 5 4.6v7.8"/><path d="M9.4 18.8v-4h5.2v4"/><path d="M8.2 11h7.6"/>' }
  };

  function iconSvg(key) {
    var ic = ICONS[key] || ICONS.food;
    return '<span class="btc-ico" style="background:' + ic.bg + ';color:' + ic.fg + '" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' + ic.d + '</svg></span>';
  }

  function selectedCastle(s) {
    var i = s && typeof s.selectedCastle === 'number' ? s.selectedCastle : 0;
    if (!s || !s.castles || i < 0 || i >= s.castles.length) return 0;
    return i;
  }
  function selectedRow(s, A) {
    var keys = A.activeKeys(s);
    var input = focusedScoreInput();
    if (input) {
      var row = input.closest ? input.closest('.btc-row') : null;
      var key = row && row.dataset ? row.dataset.key : '';
      if (key && keys.indexOf(key) >= 0) return key;
    }
    if (s && s.selectedRow && keys.indexOf(s.selectedRow) >= 0) return s.selectedRow;
    return keys[0];
  }

  function renderTabs(s, A) {
    var box = $('btc-castle-tabs'); if (!box) return;
    box.textContent = '';
    var pick = selectedCastle(s);
    s.castles.forEach(function (c, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'btc-tab' + (pick === i ? ' is-pick' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', pick === i ? 'true' : 'false');
      btn.textContent = A.castleLabel(s, i);
      btn.addEventListener('click', function () {
        var A2 = api(); var cur = state(); if (!A2 || !cur) return;
        apply(A2.selectCastle(cur, i));
      });
      box.appendChild(btn);
    });
  }

  function focusedScoreInput() {
    var a = doc && doc.activeElement;
    if (!a || String(a.tagName).toUpperCase() !== 'INPUT') return null;
    if (!a.classList || !a.classList.contains('btc-val')) return null;
    var host = $('btc-rows');
    return host && host.contains(a) ? a : null;
  }

  function typingDirect() {
    return !!focusedScoreInput();
  }

  function setText(el, text) {
    if (el && el.textContent !== text) el.textContent = text;
  }

  function normalizeDirectValue(raw) {
    var text = String(raw == null ? '' : raw);
    if (text === '') return '';
    if (!/^0\d/.test(text)) return text;
    var n = Math.trunc(Number(text));
    return Number.isFinite(n) ? String(n) : text;
  }

  function typedScore(s, A) {
    var stored = (s.castles[selectedCastle(s)].scores && s.castles[selectedCastle(s)].scores[selectedRow(s, A)]) || 0;
    var input = focusedScoreInput();
    if (!input) return stored;
    var raw = normalizeDirectValue(input.value);
    if (raw === '') return stored;
    var n = Math.trunc(Number(raw));
    if (!Number.isFinite(n)) return stored;
    return Math.max(0, n);
  }

  function previewState(s, A) {
    if (!typingDirect()) return s;
    var idx = selectedCastle(s);
    var key = selectedRow(s, A);
    var next = Object.assign({}, s);
    next.castles = s.castles.map(function (c, i) {
      if (i !== idx) return c;
      var scores = Object.assign({}, c.scores || {});
      scores[key] = typedScore(s, A);
      return Object.assign({}, c, { scores: scores });
    });
    return next;
  }

  function paintRowValues(s, A) {
    var host = $('btc-rows'); if (!host) return;
    var idx = selectedCastle(s);
    var castle = s.castles[idx];
    var rowKey = selectedRow(s, A);
    var focused = focusedScoreInput();
    A.activeRows(s).forEach(function (row) {
      var el = host.querySelector('.btc-row[data-key="' + row.key + '"]');
      if (!el) return;
      var pick = row.key === rowKey;
      if (el.classList.contains('is-pick') !== pick) el.classList.toggle('is-pick', pick);
      var input = el.querySelector('.btc-val');
      if (!input || input === focused) return;
      var shown = String((castle.scores && castle.scores[row.key]) || 0);
      if (input.value !== shown) input.value = shown;
    });
  }

  function paintStandings(s, A) {
    var box = $('btc-standings'); if (!box) return;
    var rows = A.standings(previewState(s, A));
    var items = box.querySelectorAll('.btc-standing');
    if (items.length !== rows.length) {
      renderStandings(s, A, true);
      return;
    }
    rows.forEach(function (r) {
      var li = box.querySelector('.btc-standing[data-player="' + r.index + '"]');
      if (!li) return;
      var lead = !!(r.isWinner && r.score > 0);
      if (li.classList.contains('is-lead') !== lead) li.classList.toggle('is-lead', lead);
      setText(li.querySelector('.btc-place'), String(r.place));
      setText(li.querySelector('.btc-who'), r.name);
      setText(li.querySelector('.btc-pair'), r.lowerCastle + ' / ' + r.higherCastle);
      setText(li.querySelector('.btc-low'), String(r.lowerCastle));
    });
  }

  function paintLiveEntry(s, A) {
    var input = focusedScoreInput();
    if (input) {
      var digits = String(input.value || '').replace(/\D/g, '');
      var normalized = normalizeDirectValue(digits);
      if (normalized !== '' && input.value !== normalized) {
        input.value = normalized;
        try { input.setSelectionRange(normalized.length, normalized.length); } catch (_) {}
      } else if (input.value !== digits) {
        input.value = digits;
      }
    }
    var n = typedScore(s, A);
    paintRowValues(s, A);
    var idx = selectedCastle(s);
    var key = selectedRow(s, A);
    var preview = A.castleTotal(s, s.castles[idx]) - ((s.castles[idx].scores && s.castles[idx].scores[key]) || 0) + n;
    setText($('btc-castle-score'), String(preview));
    setText($('btc-castle-total'), String(preview));
    paintStandings(s, A);
  }

  function renderedRowKeys(host) {
    var rows = host.querySelectorAll('.btc-row');
    var keys = [];
    for (var i = 0; i < rows.length; i++) keys.push((rows[i].dataset && rows[i].dataset.key) || '');
    return keys;
  }

  function sameActiveRows(host, s, A) {
    var have = renderedRowKeys(host);
    var want = A.activeRows(s);
    if (!have.length || have.length !== want.length) return false;
    for (var i = 0; i < want.length; i++) {
      if (have[i] !== want[i].key) return false;
    }
    return true;
  }

  function renderRows(s, A) {
    var host = $('btc-rows'); if (!host) return;
    bindRows();
    if (sameActiveRows(host, s, A)) {
      paintRowValues(s, A);
      return;
    }
    host.textContent = '';
    var idx = selectedCastle(s);
    var castle = s.castles[idx];
    var rowKey = selectedRow(s, A);
    A.activeRows(s).forEach(function (row) {
      var el = doc.createElement('div');
      el.className = 'btc-row' + (row.key === rowKey ? ' is-pick' : '');
      el.dataset.key = row.key;
      el.innerHTML = iconSvg(row.key);
      var lab = doc.createElement('span'); lab.className = 'btc-lab'; lab.textContent = row.label;
      var cue = doc.createElement('span'); cue.className = 'btc-tap-cue'; cue.textContent = 'tap'; cue.setAttribute('aria-hidden', 'true');
      var input = doc.createElement('input');
      input.type = 'text';
      input.inputMode = 'numeric';
      input.setAttribute('pattern', '[0-9]*');
      input.className = 'btc-val';
      input.value = String((castle.scores && castle.scores[row.key]) || 0);
      input.setAttribute('placeholder', 'tap');
      input.setAttribute('aria-label', row.label + ' score');
      input.setAttribute('autocomplete', 'off');
      input.setAttribute('enterkeyhint', 'done');
      el.appendChild(lab);
      el.appendChild(cue);
      el.appendChild(input);
      host.appendChild(el);
    });
  }

  function renderStandings(s, A, force) {
    var box = $('btc-standings'); if (!box) return;
    if (!force && typingDirect() && box.querySelector('.btc-standing')) {
      paintStandings(s, A);
      return;
    }
    box.textContent = '';
    A.standings(previewState(s, A)).forEach(function (r) {
      var li = doc.createElement('li');
      li.className = 'btc-standing' + (r.isWinner && r.score > 0 ? ' is-lead' : '');
      li.dataset.player = String(r.index);
      li.innerHTML = '<span class="btc-place">' + r.place + '</span>' +
        '<span class="btc-who">' + r.name + '</span>' +
        '<span class="btc-pair">' + r.lowerCastle + ' / ' + r.higherCastle + '</span>' +
        '<strong class="btc-low">' + r.lowerCastle + '</strong>';
      box.appendChild(li);
    });
  }

  function commitScoreInput(input) {
    if (!input) return;
    var row = input.closest ? input.closest('.btc-row') : null;
    var key = row && row.dataset ? row.dataset.key : '';
    var raw = normalizeDirectValue(String(input.value || '').replace(/\D/g, ''));
    if (raw === '') { input.value = '0'; raw = '0'; }
    else if (input.value !== raw) input.value = raw;
    var A = api(); var s = state(); if (!A || !s || !key) return;
    var stored = (s.castles[selectedCastle(s)].scores && s.castles[selectedCastle(s)].scores[key]) || 0;
    if (String(stored) === String(Number(raw))) return;
    apply(A.setScore(s, selectedCastle(s), key, raw));
  }

  function bindRows() {
    var host = $('btc-rows');
    if (!host || host.__btcBound) return;
    host.__btcBound = true;
    host.addEventListener('click', function (e) {
      var row = e.target.closest && e.target.closest('.btc-row');
      if (!row || !host.contains(row)) return;
      var input = row.querySelector('.btc-val');
      if (input && e.target !== input) {
        try { input.focus(); } catch (_) {}
      }
    });
    host.addEventListener('focusin', function (e) {
      var input = e.target;
      if (!input || !input.classList || !input.classList.contains('btc-val')) return;
      var row = input.closest ? input.closest('.btc-row') : null;
      var key = row && row.dataset ? row.dataset.key : '';
      var A = api(); var s = state();
      if (A && s && key && s.selectedRow !== key) apply(A.selectRow(s, key));
      if (input.value === '0') input.value = '';
      else try { input.select(); } catch (_) {}
    });
    host.addEventListener('input', function (e) {
      var input = e.target;
      if (!input || !input.classList || !input.classList.contains('btc-val')) return;
      var A = api(); var s = state(); if (!A || !s) return;
      paintLiveEntry(s, A);
    });
    host.addEventListener('focusout', function (e) {
      var input = e.target;
      if (!input || !input.classList || !input.classList.contains('btc-val')) return;
      commitScoreInput(input);
    });
  }

  function showAuthNote(html) {
    var box = $('btc-scan-auth'); if (!box) return;
    if (!html) { box.hidden = true; box.textContent = ''; return; }
    box.hidden = false;
    box.innerHTML = html;
    var btn = box.querySelector('button');
    if (btn) btn.addEventListener('click', function () {
      try { if (typeof global.showView === 'function') global.showView('login-view'); } catch (_) {}
    });
  }

  function setSheetOpen(on) {
    var sheet = $('btc-scan-sheet'); if (!sheet) return;
    sheet.hidden = !on;
    try {
      if (doc.documentElement) doc.documentElement.classList.toggle('tt-sheet-open', !!on);
    } catch (_) {}
  }

  function compressPhoto(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          var longest = Math.max(w, h) || 1;
          if (longest > 1280) {
            var scale = 1280 / longest;
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
          }
          var canvas = doc.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          var dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          URL.revokeObjectURL(url);
          resolve(dataUrl);
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(e);
        }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('photo')); };
      img.src = url;
    });
  }

  async function currentSession() {
    try {
      var client = global.sb;
      if (client && client.auth && typeof client.auth.getSession === 'function') {
        var res = await client.auth.getSession();
        return res && res.data && res.data.session ? res.data.session : null;
      }
    } catch (_) {}
    return null;
  }

  function roomNote(scan, key) {
    var rooms = (scan.rooms || []).filter(function (r) { return r.category === key; });
    if (!rooms.length) return '';
    var bits = rooms.map(function (r) { return (r.points || 0) + ' pts'; });
    var label = rooms.length + ' ' + (rooms[0].name ? '' : '');
    var names = rooms.map(function (r) { return r.name; }).filter(Boolean);
    if (rooms.length === 1 && rooms[0].note) return rooms[0].note;
    return rooms.length + ' rooms (' + bits.join(' + ') + ')' + (names.length ? ': ' + names.join(', ') : '');
  }

  function draftTotal(A, s) {
    if (!scanDraft) return 0;
    return A.activeKeys(s).reduce(function (n, k) { return n + (scanDraft.categories[k] || 0); }, 0);
  }

  var TILE_CYCLE = ['food', 'living', 'utility', 'outdoor', 'activity', 'corridor', 'downstairs', 'sleeping', 'ballrooms', 'towers', 'fountains', 'grandFoyers', 'throneRoom', 'secret'];

  function renderScanCounts(A, s) {
    var box = $('btc-scan-counts'); if (!box) return;
    if (!scanDraft || !scanDraft.counts) { box.hidden = true; box.textContent = ''; return; }
    var bits = A.activeRows(s).map(function (row) {
      var n = scanDraft.counts[row.key] || 0;
      return n ? (n + ' ' + row.label) : '';
    }).filter(Boolean);
    box.hidden = !bits.length;
    box.textContent = bits.length ? ('Detected rooms: ' + bits.join(' · ')) : '';
  }

  function cycleTile(row, col) {
    var A = api(); var s = state(); if (!A || !s || !scanDraft || !scanDraft.grid || !Array.isArray(scanDraft.grid.tiles)) return;
    var tile = scanDraft.grid.tiles.find(function (t) { return t.row === row && t.col === col; });
    if (!tile) return;
    var i = TILE_CYCLE.indexOf(tile.category);
    tile.category = TILE_CYCLE[(i + 1) % TILE_CYCLE.length];
    scanDraft = A.sanitizeScan({
      confidence: scanDraft.confidence,
      tiles: scanDraft.grid.tiles,
      attendants: scanDraft.grid.attendants,
      bonusCard: scanDraft.grid.bonusCard,
      adjacentCastles: scanDraft.grid.adjacentCastles,
      warnings: scanDraft.warnings
    });
    fillReview(s, A, false);
  }

  function renderScanTiles() {
    var host = $('btc-scan-tiles'); if (!host) return;
    host.textContent = '';
    var tiles = scanDraft && scanDraft.grid && scanDraft.grid.tiles;
    if (!tiles || !tiles.length) { host.hidden = true; return; }
    host.hidden = false;
    tiles.forEach(function (tile) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'btc-scan-tile';
      var chip = (global.TallyItFtu && TallyItFtu.scanTileChipText) ? TallyItFtu.scanTileChipText(tile) : (tile.name || tile.category);
      btn.textContent = chip;
      btn.setAttribute('aria-label', 'Adjust ' + chip);
      btn.addEventListener('click', function () { cycleTile(tile.row, tile.col); });
      host.appendChild(btn);
    });
  }

  function renderScanRows(s, A) {
    var host = $('btc-scan-rows'); if (!host) return;
    host.textContent = '';
    if (!scanDraft) return;
    renderScanCounts(A, s);
    renderScanTiles();
    A.activeRows(s).forEach(function (row) {
      var wrap = doc.createElement('div');
      wrap.className = 'btc-scan-row';
      wrap.dataset.key = row.key;
      var lab = doc.createElement('div');
      var title = doc.createElement('span'); title.className = 'btc-scan-row-lab'; title.textContent = row.label;
      var note = doc.createElement('span'); note.className = 'btc-scan-row-note';
      note.textContent = roomNote(scanDraft, row.key) || ((scanDraft.categories[row.key] || 0) + ' pts');
      lab.appendChild(title);
      lab.appendChild(note);
      var minus = doc.createElement('button');
      minus.type = 'button'; minus.className = 'btc-scan-step'; minus.textContent = '-';
      minus.setAttribute('aria-label', 'Subtract 1 from ' + row.label);
      var val = doc.createElement('span'); val.className = 'btc-scan-val';
      val.textContent = String(scanDraft.categories[row.key] || 0);
      var plus = doc.createElement('button');
      plus.type = 'button'; plus.className = 'btc-scan-step'; plus.textContent = '+';
      plus.setAttribute('aria-label', 'Add 1 to ' + row.label);
      minus.addEventListener('click', function () { bumpDraft(row.key, -1); });
      plus.addEventListener('click', function () { bumpDraft(row.key, 1); });
      wrap.appendChild(lab);
      wrap.appendChild(minus);
      wrap.appendChild(val);
      wrap.appendChild(plus);
      host.appendChild(wrap);
    });
  }

  function bumpDraft(key, delta) {
    var A = api(); var s = state(); if (!A || !s || !scanDraft) return;
    var cur = scanDraft.categories[key] || 0;
    scanDraft.categories[key] = Math.max(0, Math.min(A.MAX_ROW, cur + delta));
    scanDraft.total = draftTotal(A, s);
    fillReview(s, A, false);
  }

  function fillReview(s, A, scanning) {
    var thumb = $('btc-scan-thumb');
    if (thumb) {
      if (scanThumb) { thumb.src = scanThumb; thumb.hidden = false; }
      else thumb.hidden = true;
    }
    var conf = $('btc-scan-conf');
    var total = $('btc-scan-total');
    var status = $('btc-scan-status');
    var warn = $('btc-scan-warn');
    var applyBtn = $('btc-scan-apply');
    if (scanning) {
      if (conf) conf.textContent = 'Scanning';
      if (total) total.textContent = '—';
      if (status) { status.hidden = false; status.textContent = 'Reading the castle photo…'; }
      if (warn) { warn.hidden = true; warn.textContent = ''; }
      var rows = $('btc-scan-rows'); if (rows) rows.textContent = '';
      var tiles = $('btc-scan-tiles'); if (tiles) { tiles.textContent = ''; tiles.hidden = true; }
      var counts = $('btc-scan-counts'); if (counts) { counts.hidden = true; counts.textContent = ''; }
      if (applyBtn) applyBtn.disabled = true;
      return;
    }
    if (!scanDraft) return;
    var label = scanDraft.confidence === 'high' ? 'High' : scanDraft.confidence === 'medium' ? 'Medium' : 'Low';
    if (conf) conf.textContent = label + ' confidence';
    if (total) total.textContent = String(draftTotal(A, s));
    if (status) { status.hidden = true; status.textContent = ''; }
    renderScanRows(s, A);
    if (warn) {
      var notes = (scanDraft.warnings || []).slice();
      if (notes.length) {
        warn.hidden = false;
        warn.textContent = 'Double-check: ' + notes.join(' ');
      } else {
        warn.hidden = true;
        warn.textContent = '';
      }
    }
    if (applyBtn) applyBtn.disabled = false;
  }

  function showScanError(text) {
    scanBusy = false;
    scanDraft = null;
    var status = $('btc-scan-status');
    if (status) { status.hidden = false; status.textContent = text; }
    var applyBtn = $('btc-scan-apply'); if (applyBtn) applyBtn.disabled = true;
    var rows = $('btc-scan-rows'); if (rows) rows.textContent = '';
  }

  async function sendScan(dataUrl, castleName) {
    if (global.btcScanMock) {
      return { ok: true, data: global.btcScanMock };
    }
    var session = await currentSession();
    if (!session || !session.access_token) {
      return { ok: false, error: 'not_signed_in', message: 'Scan Castle needs a free TallyIt account. Sign in, then try again.' };
    }
    var res;
    try {
      res = await fetch(SCAN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + session.access_token
        },
        body: JSON.stringify({ image: dataUrl, mimeType: 'image/jpeg', castleName: castleName })
      });
    } catch (_) {
      return { ok: false, error: 'network', message: 'Could not reach Scan Castle. Check the connection, then retry or enter scores by hand.' };
    }
    var body = null;
    try { body = await res.json(); } catch (_) { body = null; }
    if (res.status === 401) return { ok: false, error: 'not_signed_in', message: 'Scan Castle needs a free TallyIt account. Sign in, then try again.' };
    if (res.status === 429) return { ok: false, error: 'rate_limited', message: (body && body.message) || 'Scan Castle is limited to 15 scans per day. Enter scores by hand or try tomorrow.' };
    if (!res.ok || !body || body.ok !== true) {
      return { ok: false, error: (body && body.error) || 'scan_failed', message: (body && body.message) || 'Could not read that castle photo. Retry or enter scores by hand.' };
    }
    return { ok: true, data: body };
  }

  async function onPhotoChosen(file) {
    var A = api(); var s = state(); if (!A || !s || !file) return;
    showAuthNote('');
    setSheetOpen(true);
    scanBusy = true;
    scanDraft = null;
    fillReview(s, A, true);
    var dataUrl;
    try { dataUrl = await compressPhoto(file); }
    catch (_) {
      showScanError('That photo could not be read. Retake it or enter scores by hand.');
      return;
    }
    scanThumb = dataUrl;
    fillReview(s, A, true);
    var idx = selectedCastle(s);
    var result = await sendScan(dataUrl, A.castleLabel(s, idx));
    if (!result.ok) {
      if (result.error === 'not_signed_in') {
        setSheetOpen(false);
        showAuthNote('Scan Castle needs a free TallyIt account. <button type="button">Sign in</button>');
        return;
      }
      showScanError(result.message);
      return;
    }
    scanDraft = A.sanitizeScan(result.data);
    scanBusy = false;
    fillReview(s, A, false);
  }

  function closeScan(retake) {
    scanBusy = false;
    scanDraft = null;
    setSheetOpen(false);
    if (retake) {
      var input = $('btc-scan-file');
      if (input) { input.value = ''; input.click(); }
    }
  }

  function applyScanDraft() {
    var A = api(); var s = state(); if (!A || !s || !scanDraft || scanBusy) return;
    var ok = apply(A.applyScan(s, selectedCastle(s), scanDraft.categories));
    if (ok) {
      scanDraft = null;
      setSheetOpen(false);
    }
  }

  async function startScan() {
    showAuthNote('');
    if (global.btcScanMock) {
      var input = $('btc-scan-file');
      if (input) input.click();
      return;
    }
    var session = await currentSession();
    if (!session || !session.access_token) {
      showAuthNote('Scan Castle needs a free TallyIt account. <button type="button">Sign in</button>');
      return;
    }
    var file = $('btc-scan-file');
    if (file) file.click();
  }

  function previewScan(raw, thumb) {
    var A = api(); var s = state(); if (!A || !s) return;
    scanThumb = thumb || scanThumb || '';
    scanDraft = A.sanitizeScan(raw);
    scanBusy = false;
    setSheetOpen(true);
    fillReview(s, A, false);
  }

  function bindOnce() {
    if (!doc || bindOnce.done) return;
    bindOnce.done = true;
    bindRows();
    var scanBtn = $('btc-scan-btn'); if (scanBtn) scanBtn.addEventListener('click', function () { startScan(); });
    // Scan Castle lives in Extras; startScan stays available for that menu.
    var file = $('btc-scan-file');
    if (file) file.addEventListener('change', function () {
      var picked = file.files && file.files[0];
      if (picked) onPhotoChosen(picked);
    });
    var applyBtn = $('btc-scan-apply'); if (applyBtn) applyBtn.addEventListener('click', applyScanDraft);
    var cancelBtn = $('btc-scan-cancel'); if (cancelBtn) cancelBtn.addEventListener('click', function () { closeScan(true); });
    var scrim = $('btc-scan-scrim'); if (scrim) scrim.addEventListener('click', function () { closeScan(false); });
  }

  function render() {
    var A = api(); var s = state();
    if (!A || !s || !doc || !s.players || !s.castles) return;
    bindOnce();
    showMsg('');
    if (!(typingDirect() && $('btc-castle-tabs') && $('btc-castle-tabs').querySelector('.btc-tab'))) renderTabs(s, A);
    var idx = selectedCastle(s);
    var title = $('btc-castle-title'); if (title) title.textContent = A.castleLabel(s, idx);
    var builders = $('btc-builders'); if (builders) builders.textContent = A.castleBuilders(s, idx);
    if (typingDirect()) {
      paintLiveEntry(s, A);
    } else {
      var total = A.castleTotal(s, s.castles[idx]);
      setText($('btc-castle-score'), String(total));
      setText($('btc-castle-total'), String(total));
    }
    renderRows(s, A);
    renderStandings(s, A);
  }

  function pending(chosen) {
    var list = Array.isArray(chosen) ? chosen : [];
    if (list.length < 2 || list.length > 8) return { ok: false, error: 'Between Two Castles needs 2 to 8 players.' };
    return { ok: true, sides: list };
  }

  global.BetweenTwoCastlesUI = { render: render, previewScan: previewScan, startScan: startScan };
  global.BetweenTwoCastlesSetup = { pending: pending };
})(typeof window !== 'undefined' ? window : globalThis);

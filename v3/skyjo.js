/* Skyjo UI (window.SkyjoUI). Reads window.SkyjoLogic. */
(function (global) {
  'use strict';
  var doc = global.document;
  var typeIdx = -1;
  var editIdx = -1;
  var editWent = null;

  function api() { return global.SkyjoLogic || null; }
  function eng() { return global.ScoreTracker || null; }
  function $(id) { return doc.getElementById(id); }
  function game() {
    var st = eng() && eng().getState && eng().getState();
    return st && st.currentGame && st.currentGame.type === 'skyjo' ? st.currentGame : null;
  }
  function sjState() {
    var g = game();
    return g && g.sj ? g.sj : null;
  }
  function apply(result) {
    if (!result || !result.ok) {
      showMsg((result && result.error) || 'That Skyjo score is not legal.');
      return false;
    }
    if (global.SkyjoEngineSync) global.SkyjoEngineSync(result.state);
    render();
    return true;
  }
  function landAfterSave() {
    if ((global.innerWidth || 0) >= 700) return;
    var save = $('sj-save');
    var dock = doc.querySelector('#v262-ctl .v262-ctl-in');
    var word = doc.querySelector('.sj-wordmark');
    if (!save || !dock) return;
    var inset = function () {
      var n = 0;
      try { n = parseFloat(global.getComputedStyle(doc.documentElement).getPropertyValue('--tt-sat')); } catch (_) {}
      return isFinite(n) ? n : 0;
    };
    var run = function () {
      var sr = save.getBoundingClientRect();
      var dr = dock.getBoundingClientRect();
      var delta = sr.bottom - (dr.top - 16);
      if (delta > 0.5) {
        try { global.scrollTo(0, Math.max(0, (global.scrollY || 0) + delta)); } catch (_) {}
      }
      if (word) {
        var sat = inset();
        var wr = word.getBoundingClientRect();
        if (wr.top < sat) {
          sr = save.getBoundingClientRect();
          dr = dock.getBoundingClientRect();
          var up = sat - wr.top;
          var room = (dr.top - 16) - sr.bottom;
          if (room >= up) {
            try { global.scrollTo(0, Math.max(0, (global.scrollY || 0) - up)); } catch (_) {}
          }
        }
      }
      var head = $('sj-hist-head');
      if (head && !head.hidden) {
        sr = save.getBoundingClientRect();
        dr = dock.getBoundingClientRect();
        var hr = head.getBoundingClientRect();
        if (hr.top < dr.top - 0.5 && hr.bottom > dr.top + 0.5) {
          var showHead = hr.bottom - (dr.top - 8);
          var hideHead = dr.top - hr.top + 1;
          var headRoom = (dr.top - 16) - sr.bottom;
          if (showHead > 0 && headRoom >= showHead) {
            try { global.scrollTo(0, Math.max(0, (global.scrollY || 0) - showHead)); } catch (_) {}
          } else if (hideHead > 0) {
            try { global.scrollTo(0, (global.scrollY || 0) + hideHead); } catch (_) {}
          }
        }
      }
      var histRow = doc.querySelector('.sj-hist-row');
      if (!histRow) return;
      sr = save.getBoundingClientRect();
      dr = dock.getBoundingClientRect();
      var rr = histRow.getBoundingClientRect();
      if (!(rr.top < dr.top - 0.5 && rr.bottom > dr.top + 0.5)) return;
      var down = rr.bottom - (dr.top - 8);
      if (down > 0 && sr.top - down >= 0) {
        try { global.scrollTo(0, (global.scrollY || 0) + down); } catch (_) {}
        return;
      }
      var upHide = rr.top < dr.top ? (dr.top - rr.top) : 0;
      var clear = dr.top - sr.bottom;
      if (upHide > 0 && clear - upHide >= 16) {
        try { global.scrollTo(0, Math.max(0, (global.scrollY || 0) - upHide)); } catch (_) {}
      }
    };
    if (global.requestAnimationFrame) global.requestAnimationFrame(function () { global.requestAnimationFrame(run); });
    else run();
    global.setTimeout(run, 60);
    global.setTimeout(run, 180);
  }
  function showMsg(text) {
    var m = $('sj-msg'); if (!m) return;
    if (!text) { m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = text;
  }
  function viewportBox() {
    var vv = global.visualViewport;
    return {
      height: vv ? Math.round(vv.height) : Math.round(global.innerHeight || 0),
      offsetTop: vv ? Math.round(vv.offsetTop) : 0
    };
  }
  function placeSheet(sheet) {
    if (!sheet || sheet.hidden) return;
    var vp = viewportBox();
    sheet.style.setProperty('--sj-vv-top', vp.offsetTop + 'px');
    sheet.style.setProperty('--sj-vv-height', Math.max(240, vp.height) + 'px');
  }
  function openSheet(id) {
    var sheet = $(id); if (!sheet) return;
    sheet.hidden = false;
    doc.documentElement.classList.add('tt-sheet-open');
    placeSheet(sheet);
  }
  function closeSheet(id) {
    var sheet = $(id); if (!sheet) return;
    sheet.hidden = true;
    if (($('sj-type-sheet') && $('sj-type-sheet').hidden) && ($('sj-edit-sheet') && $('sj-edit-sheet').hidden)) {
      doc.documentElement.classList.remove('tt-sheet-open');
    }
  }

  function render() {
    var shell = $('sj-shell');
    var s = sjState();
    var A = api();
    if (!shell) return;
    shell.hidden = !s;
    if (!s || !A) return;
    var preview = A.previewRound(s);
    var roundsSaved = (s.rounds || []).length;
    var low = null;
    if (roundsSaved > 0) {
      s.players.forEach(function (p) {
        var n = Number(p.score) || 0;
        if (low == null || n < low) low = n;
      });
    }
    $('sj-round-label').textContent = 'Round ' + (roundsSaved + 1);
    $('sj-end-label').textContent = 'First to ' + (s.endScore || 100);
    var list = $('sj-players');
    list.textContent = '';
    s.players.forEach(function (p, i) {
      var row = doc.createElement('div');
      var tied = low != null && (Number(p.score) || 0) === low;
      row.className = 'sj-row' + (tied ? ' is-lead' : '');
      row.setAttribute('role', 'listitem');
      var who = doc.createElement('div');
      var name = doc.createElement('span');
      name.className = 'sj-name';
      name.textContent = p.name;
      who.appendChild(name);
      if (preview.wentOut === i && preview.doubled) {
        var note = doc.createElement('span');
        note.className = 'sj-note';
        note.textContent = 'Went out · ' + preview.raw[i] + ' × 2 = ' + preview.applied[i];
        who.appendChild(note);
      } else if (preview.wentOut === i) {
        var note2 = doc.createElement('span');
        note2.className = 'sj-note';
        note2.textContent = 'Went out';
        who.appendChild(note2);
      }
      var score = doc.createElement('button');
      score.type = 'button';
      score.className = 'sj-score';
      var val = s.draft && s.draft.totals ? s.draft.totals[i] : null;
      score.textContent = val == null ? '—' : String(val);
      score.setAttribute('aria-label', p.name + ' card total, tap to type');
      score.addEventListener('click', function () { openType(i); });
      var minus = doc.createElement('button');
      minus.type = 'button';
      minus.className = 'sj-minus';
      minus.textContent = '−';
      minus.setAttribute('aria-pressed', val != null && val < 0 ? 'true' : 'false');
      minus.setAttribute('aria-label', 'Make ' + p.name + ' total negative');
      minus.addEventListener('click', function () {
        var cur = sjState(); if (!cur) return;
        var now = cur.draft.totals[i];
        if (now == null) now = 0;
        apply(A.setDraftTotal(cur, i, -now));
      });
      var total = doc.createElement('span');
      total.className = 'sj-total';
      total.textContent = String(p.score || 0);
      row.appendChild(who); row.appendChild(score); row.appendChild(minus); row.appendChild(total);
      list.appendChild(row);
    });
    var out = $('sj-out-row');
    out.textContent = '';
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'sj-out-btn';
      btn.setAttribute('aria-label', p.name);
      btn.title = p.name;
      var outName = doc.createElement('span');
      outName.className = 'sj-out-name';
      outName.textContent = p.name;
      btn.appendChild(outName);
      btn.setAttribute('aria-pressed', s.draft && s.draft.wentOut === i ? 'true' : 'false');
      btn.addEventListener('click', function () { apply(A.setWentOut(sjState(), i)); });
      out.appendChild(btn);
    });
    var hist = $('sj-hist');
    var histHead = $('sj-hist-head');
    var hasRounds = !!(s.rounds && s.rounds.length);
    if (histHead) histHead.hidden = !hasRounds;
    hist.hidden = !hasRounds;
    hist.textContent = '';
    (s.rounds || []).forEach(function (r, idx) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'sj-hist-row';
      var bits = (r.detail && r.detail.totals ? r.detail.totals : r.deltas).map(function (n, i) {
        return s.players[i].name + ' ' + n;
      }).join(' · ');
      btn.innerHTML = '<strong>R' + (idx + 1) + '</strong><span></span>';
      btn.querySelector('span').textContent = bits;
      btn.addEventListener('click', function () { openEdit(idx); });
      hist.appendChild(btn);
    });
  }

  function openType(i) {
    var s = sjState(); if (!s) return;
    typeIdx = i;
    $('sj-type-title').textContent = s.players[i].name + ' card total';
    var val = s.draft.totals[i];
    $('sj-type-input').value = val == null ? '' : String(Math.abs(val));
    $('sj-type-minus').setAttribute('aria-pressed', val != null && val < 0 ? 'true' : 'false');
    openSheet('sj-type-sheet');
    $('sj-type-input').focus();
  }
  function saveType() {
    var A = api(); var s = sjState(); if (!A || !s || typeIdx < 0) return;
    var raw = String($('sj-type-input').value || '').replace(/[^\d]/g, '');
    var n = raw === '' ? 0 : parseInt(raw, 10);
    if ($('sj-type-minus').getAttribute('aria-pressed') === 'true') n = -n;
    if (apply(A.setDraftTotal(s, typeIdx, n))) closeSheet('sj-type-sheet');
  }
  function openEdit(idx) {
    var s = sjState(); if (!s || !s.rounds[idx]) return;
    editIdx = idx;
    var r = s.rounds[idx];
    var totals = (r.detail && r.detail.totals) || r.deltas;
    editWent = r.detail && r.detail.wentOut != null ? r.detail.wentOut : r.by;
    $('sj-edit-title').textContent = 'Edit round ' + (idx + 1);
    var box = $('sj-edit-fields');
    box.textContent = '';
    s.players.forEach(function (p, i) {
      var row = doc.createElement('div');
      row.className = 'sj-edit-field';
      var name = doc.createElement('span');
      name.textContent = p.name;
      var minus = doc.createElement('button');
      minus.type = 'button';
      minus.className = 'sj-minus';
      minus.textContent = '−';
      minus.setAttribute('aria-label', 'Make ' + p.name + ' total negative');
      var input = doc.createElement('input');
      input.type = 'text';
      input.inputMode = 'numeric';
      input.setAttribute('data-idx', String(i));
      input.setAttribute('aria-label', p.name + ' card total');
      var n = Number(totals[i]);
      input.value = Number.isFinite(n) ? String(Math.abs(n)) : '';
      minus.setAttribute('aria-pressed', n < 0 ? 'true' : 'false');
      minus.addEventListener('click', function () {
        var on = minus.getAttribute('aria-pressed') === 'true';
        minus.setAttribute('aria-pressed', on ? 'false' : 'true');
      });
      row.appendChild(name);
      row.appendChild(minus);
      row.appendChild(input);
      box.appendChild(row);
    });
    var out = $('sj-edit-out');
    out.textContent = '';
    s.players.forEach(function (p, i) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'sj-out-btn';
      btn.setAttribute('aria-label', p.name);
      btn.title = p.name;
      var editName = doc.createElement('span');
      editName.className = 'sj-out-name';
      editName.textContent = p.name;
      btn.appendChild(editName);
      btn.setAttribute('aria-pressed', editWent === i ? 'true' : 'false');
      btn.addEventListener('click', function () {
        editWent = i;
        Array.prototype.forEach.call(out.querySelectorAll('button'), function (b, bi) {
          b.setAttribute('aria-pressed', bi === i ? 'true' : 'false');
        });
      });
      out.appendChild(btn);
    });
    openSheet('sj-edit-sheet');
  }
  function saveEdit() {
    var A = api(); var s = sjState(); if (!A || !s || editIdx < 0) return;
    var fields = $('sj-edit-fields').querySelectorAll('.sj-edit-field');
    var totals = [];
    for (var i = 0; i < fields.length; i++) {
      var raw = String(fields[i].querySelector('input').value || '').replace(/[^\d]/g, '');
      var n = raw === '' ? 0 : parseInt(raw, 10);
      if (fields[i].querySelector('.sj-minus').getAttribute('aria-pressed') === 'true') n = -n;
      totals.push(n);
    }
    if (apply(A.editRound(s, editIdx, { totals: totals, wentOut: editWent }))) closeSheet('sj-edit-sheet');
  }

  function bind() {
    if (!$('sj-save') || $('sj-save').dataset.bound) return;
    $('sj-save').dataset.bound = '1';
    $('sj-save').addEventListener('click', function () {
      var A = api(); var s = sjState(); if (!A || !s) return;
      if (apply(A.commitRound(s))) landAfterSave();
    });
    $('sj-type-cancel').addEventListener('click', function () { closeSheet('sj-type-sheet'); });
    $('sj-type-save').addEventListener('click', saveType);
    $('sj-type-minus').addEventListener('click', function () {
      var on = $('sj-type-minus').getAttribute('aria-pressed') === 'true';
      $('sj-type-minus').setAttribute('aria-pressed', on ? 'false' : 'true');
    });
    $('sj-edit-cancel').addEventListener('click', function () { closeSheet('sj-edit-sheet'); });
    $('sj-edit-save').addEventListener('click', saveEdit);
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', function () {
        placeSheet($('sj-type-sheet')); placeSheet($('sj-edit-sheet'));
      });
      global.visualViewport.addEventListener('scroll', function () {
        placeSheet($('sj-type-sheet')); placeSheet($('sj-edit-sheet'));
      });
    }
  }

  global.SkyjoUI = { render: function () { bind(); render(); } };
})(typeof window !== 'undefined' ? window : globalThis);

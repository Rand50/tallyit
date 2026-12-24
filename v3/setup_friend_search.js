/* TallyIt Game Setup: friend search + multi-select.
   Pure helpers are unit-tested. UI lives on QUICK-ADD FRIENDS and the All friends sheet.
   Empty search keeps the existing 1-tap friend chips. */
(function (global) {
  'use strict';

  const lc = (s) => String(s == null ? '' : s).trim().toLowerCase();
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  function friendId(f) {
    return String((f && (f.userId || f.user_id || f.id)) || '');
  }
  function friendName(f) {
    return String((f && (f.displayName || f.display_name || f.name || f.fullName || f.full_name)) || 'Friend');
  }
  function haystack(f) {
    if (!f) return '';
    return [
      f.displayName, f.display_name, f.name, f.fullName, f.full_name,
      f.username, f.userName, f.handle, f.friendCode, f.friend_code
    ].filter((v) => v != null && String(v).trim() !== '').map(lc).join(' ');
  }
  function filterFriends(friends, query) {
    const list = Array.isArray(friends) ? friends : [];
    const q = lc(query);
    if (!q) return list.slice();
    return list.filter((f) => haystack(f).indexOf(q) !== -1);
  }
  function remainingSlots(rosterCount, maxPlayers) {
    const max = Number(maxPlayers);
    if (!max || max < 1) return Infinity;
    return Math.max(0, max - (Number(rosterCount) || 0));
  }
  function idList(ids) {
    return (ids || []).map((id) => String(id)).filter(Boolean);
  }
  function isAdded(uid, addedIds) {
    const id = String(uid || '');
    return !!id && idList(addedIds).some((a) => a.toLowerCase() === id.toLowerCase());
  }
  function togglePick(selectedIds, uid, opts) {
    const o = opts || {};
    const id = String(uid || '');
    const selected = idList(selectedIds);
    if (!id) return selected;
    if (isAdded(id, o.addedIds)) return selected;
    const idx = selected.findIndex((s) => s.toLowerCase() === id.toLowerCase());
    if (idx !== -1) {
      selected.splice(idx, 1);
      return selected;
    }
    if (selected.length >= remainingSlots(o.rosterCount, o.maxPlayers)) return selected;
    selected.push(id);
    return selected;
  }
  function rowState(friend, opts) {
    const o = opts || {};
    const uid = friendId(friend);
    const added = isAdded(uid, o.addedIds);
    const selected = idList(o.selectedIds).some((s) => s.toLowerCase() === uid.toLowerCase());
    const room = remainingSlots(o.rosterCount, o.maxPlayers);
    const capped = !added && !selected && idList(o.selectedIds).length >= room;
    return {
      uid,
      name: friendName(friend),
      added,
      selected,
      capped,
      disabled: added || capped,
      label: added ? 'Added' : (selected ? 'Selected' : 'Select')
    };
  }
  function planBatchAdd(spec) {
    const s = spec || {};
    const friends = Array.isArray(s.friends) ? s.friends : [];
    const byId = new Map(friends.map((f) => [friendId(f).toLowerCase(), f]));
    const added = idList(s.addedIds);
    const room = remainingSlots(s.rosterCount, s.maxPlayers);
    const add = [];
    let skippedDup = 0;
    idList(s.selectedIds).forEach((id) => {
      if (isAdded(id, added) || add.some((f) => friendId(f).toLowerCase() === id.toLowerCase())) {
        skippedDup += 1;
        return;
      }
      const f = byId.get(id.toLowerCase());
      if (!f) return;
      if (add.length >= room) return;
      add.push(f);
    });
    const wanted = idList(s.selectedIds).filter((id) => !isAdded(id, added)).length;
    return { add, skippedDup, capped: wanted > add.length };
  }
  function addLabel(n) {
    const c = Number(n) || 0;
    return c === 1 ? 'Add 1 friend' : 'Add ' + c + ' friends';
  }
  function capNote(maxPlayers) {
    const max = Number(maxPlayers) || 0;
    return max ? ('Max ' + max + ' players for this game') : '';
  }

  const api = {
    friendId, friendName, haystack, filterFriends, remainingSlots,
    togglePick, rowState, planBatchAdd, addLabel, capNote, isAdded
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.TallyItSetupFriendSearch = api;

  const doc = global.document;
  if (!doc) return;

  const SEARCH_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
  const CHECK_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  const X_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

  let query = '';
  let sheetQuery = '';
  let selectedIds = [];
  let sheetOpen = false;
  let bound = false;
  let lastCtx = { friends: [], addedIds: [], rosterCount: 0, maxPlayers: 0 };

  function byId(id) { return doc.getElementById(id); }
  function ctxNow() {
    if (typeof global.setupFriendSearchContext === 'function') {
      try { return global.setupFriendSearchContext() || lastCtx; } catch (_) { return lastCtx; }
    }
    return lastCtx;
  }

  function setHidden(el, hide) {
    if (!el) return;
    hide = !!hide;
    if (el.hidden === hide && el.classList.contains('hidden') === hide) return;
    el.hidden = hide;
    el.classList.toggle('hidden', hide);
  }

  function renderRows(host, friends, q, ctx) {
    if (!host) return;
    const hits = filterFriends(friends, q);
    let html;
    if (!hits.length) {
      html = '<p class="sfs-empty" role="status">No matching friends</p>';
    } else {
      html = hits.map((f) => {
        const st = rowState(f, {
          selectedIds,
          addedIds: ctx.addedIds,
          rosterCount: ctx.rosterCount,
          maxPlayers: ctx.maxPlayers
        });
        const cls = ['sfs-row', st.selected ? 'is-selected' : '', st.added ? 'is-added' : '', st.disabled ? 'is-disabled' : ''].filter(Boolean).join(' ');
        const mark = st.added ? 'Added' : (st.selected ? CHECK_ICO : '');
        return '<button type="button" class="' + cls + '" data-sfs-uid="' + esc(st.uid) + '"'
          + (st.disabled ? ' disabled' : '')
          + ' aria-pressed="' + (st.selected ? 'true' : 'false') + '"'
          + ' aria-label="' + esc(st.name + (st.added ? ', Added' : (st.selected ? ', selected' : ''))) + '">'
          + '<span class="sfs-check" aria-hidden="true">' + mark + '</span>'
          + '<span class="sfs-name">' + esc(st.name) + '</span>'
          + (st.added ? '<span class="sfs-added">Added</span>' : '')
          + '</button>';
      }).join('');
    }
    if (host.getAttribute && host.getAttribute('data-sfs-html') === html) return;
    if (host.setAttribute) host.setAttribute('data-sfs-html', html);
    host.innerHTML = html;
  }

  function renderCta(prefix, ctx) {
    const wrap = byId(prefix + '-cta');
    const btn = byId(prefix + '-add');
    const clear = byId(prefix + '-clear');
    const note = byId(prefix + '-cap');
    const n = selectedIds.length;
    setHidden(wrap, n < 1);
    if (btn) {
      const label = addLabel(n);
      if (btn.textContent !== label) btn.textContent = label;
      btn.disabled = n < 1;
    }
    if (clear && clear.hidden !== (n < 1)) clear.hidden = n < 1;
    const room = remainingSlots(ctx.rosterCount, ctx.maxPlayers);
    const showCap = !!(ctx.maxPlayers && (n >= room || ctx.rosterCount >= ctx.maxPlayers));
    if (note) {
      const text = showCap ? capNote(ctx.maxPlayers) : '';
      if (note.textContent !== text) note.textContent = text;
      setHidden(note, !showCap);
    }
  }

  function syncClear(inputId, clearId, value) {
    const clear = byId(clearId);
    const hideClear = !String(value || '').length;
    if (clear && clear.hidden !== hideClear) clear.hidden = hideClear;
    const input = byId(inputId);
    // Never rewrite a focused field. iOS Safari drops the caret and jumps the keyboard.
    if (input && doc.activeElement !== input && input.value !== value) input.value = value;
  }

  function keepScroll(run) {
    const y = global.scrollY || 0;
    const sheet = doc.querySelector && doc.querySelector('.sfs-sheet');
    const sheetY = sheet ? sheet.scrollTop : 0;
    const results = byId('setup-friend-search-results');
    const resultsY = results ? results.scrollTop : 0;
    const sheetResults = byId('setup-all-friends-results');
    const sheetResultsY = sheetResults ? sheetResults.scrollTop : 0;
    run();
    if ((global.scrollY || 0) !== y && typeof global.scrollTo === 'function') global.scrollTo(0, y);
    if (sheet && sheet.scrollTop !== sheetY) sheet.scrollTop = sheetY;
    if (results && results.scrollTop !== resultsY) results.scrollTop = resultsY;
    if (sheetResults && sheetResults.scrollTop !== sheetResultsY) sheetResults.scrollTop = sheetResultsY;
  }

  function paintInline(ctx) {
    keepScroll(() => {
      const friends = ctx.friends || [];
      const searching = lc(query).length > 0;
      const picks = byId('setup-friend-picks');
      const results = byId('setup-friend-search-results');
      const searchWrap = byId('setup-friend-search-wrap');
      setHidden(searchWrap, !friends.length);
      syncClear('setup-friend-search', 'setup-friend-search-clear', query);
      if (picks) setHidden(picks, searching);
      if (results) {
        setHidden(results, !searching);
        if (searching) renderRows(results, friends, query, ctx);
      }
      renderCta('setup-friend', ctx);
    });
  }

  function paintSheet(ctx) {
    keepScroll(() => {
      const sheet = byId('setup-all-friends-sheet');
      if (!sheet) return;
      setHidden(sheet, !sheetOpen);
      if (!sheetOpen) return;
      const friends = ctx.friends || [];
      syncClear('setup-all-friends-search', 'setup-all-friends-search-clear', sheetQuery);
      renderRows(byId('setup-all-friends-results'), friends, sheetQuery, ctx);
      renderCta('setup-all-friends', ctx);
    });
  }

  function paint() {
    const ctx = ctxNow();
    lastCtx = ctx;
    paintInline(ctx);
    paintSheet(ctx);
  }

  function pruneSelected(ctx) {
    const live = new Set((ctx.friends || []).map((f) => friendId(f).toLowerCase()));
    selectedIds = selectedIds.filter((id) => live.has(String(id).toLowerCase()) && !isAdded(id, ctx.addedIds));
  }

  function sync(ctx) {
    lastCtx = ctx || ctxNow();
    pruneSelected(lastCtx);
    paint();
  }

  function onToggle(uid) {
    const ctx = ctxNow();
    selectedIds = togglePick(selectedIds, uid, {
      addedIds: ctx.addedIds,
      rosterCount: ctx.rosterCount,
      maxPlayers: ctx.maxPlayers
    });
    paint();
  }

  function clearSelection() {
    selectedIds = [];
    paint();
  }

  function commitAdd() {
    const ctx = ctxNow();
    const plan = planBatchAdd({
      friends: ctx.friends,
      selectedIds,
      addedIds: ctx.addedIds,
      rosterCount: ctx.rosterCount,
      maxPlayers: ctx.maxPlayers
    });
    if (typeof global.addSetupFriendsBatch === 'function') {
      global.addSetupFriendsBatch(plan.add.map((f) => friendId(f)));
    }
    selectedIds = [];
    query = '';
    sheetQuery = '';
    sheetOpen = false;
    paint();
  }

  function openSheet() {
    sheetOpen = true;
    sheetQuery = query;
    paint();
    const input = byId('setup-all-friends-search');
    if (input) try { input.focus(); } catch (_) {}
  }
  function closeSheet() {
    sheetOpen = false;
    paint();
  }

  function bind() {
    if (bound) return;
    bound = true;
    const inline = byId('setup-friend-search');
    if (inline) {
      inline.addEventListener('input', () => {
        query = inline.value;
        const ctx = ctxNow();
        lastCtx = ctx;
        paintInline(ctx);
      });
    }
    const sheetInput = byId('setup-all-friends-search');
    if (sheetInput) {
      sheetInput.addEventListener('input', () => {
        sheetQuery = sheetInput.value;
        const ctx = ctxNow();
        lastCtx = ctx;
        paintSheet(ctx);
      });
    }
    doc.addEventListener('click', (ev) => {
      const t = ev.target && ev.target.closest ? ev.target.closest('[data-sfs-uid], [data-sfs-act]') : null;
      if (!t) return;
      if (t.hasAttribute('data-sfs-uid')) {
        if (t.disabled) return;
        onToggle(t.getAttribute('data-sfs-uid'));
        return;
      }
      const act = t.getAttribute('data-sfs-act');
      if (act === 'clear-search') { query = ''; paint(); const i = byId('setup-friend-search'); if (i) i.focus(); }
      else if (act === 'clear-sheet-search') { sheetQuery = ''; paint(); const i = byId('setup-all-friends-search'); if (i) i.focus(); }
      else if (act === 'clear-picks') clearSelection();
      else if (act === 'add') commitAdd();
      else if (act === 'close-sheet') closeSheet();
    });
    const sheet = byId('setup-all-friends-sheet');
    if (sheet) {
      sheet.addEventListener('click', (ev) => { if (ev.target === sheet) closeSheet(); });
    }
    doc.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && sheetOpen) { ev.preventDefault(); closeSheet(); }
    });
  }

  api.sync = sync;
  api.bind = bind;
  api.openSheet = openSheet;
  api.closeSheet = closeSheet;
  api.getSelectedIds = () => selectedIds.slice();
  api._reset = () => { query = ''; sheetQuery = ''; selectedIds = []; sheetOpen = false; };

  global.openSetupAllFriends = openSheet;
  global.closeSetupAllFriends = closeSheet;

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})(typeof window !== 'undefined' ? window : globalThis);

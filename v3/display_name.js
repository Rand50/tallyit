/* Edit Name: account menu + Friends profile card. Saves through SocialAPI.updateDisplayName. */
(function (global) {
  'use strict';
  var doc = global.document;
  var MAX = 40;
  var HINT_FROM = 32;
  var PENCIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';

  function byId(id) { return doc.getElementById(id); }
  function clean(raw) { return String(raw == null ? '' : raw).trim().slice(0, MAX); }
  function hintText(raw) {
    var n = String(raw == null ? '' : raw).length;
    if (n < HINT_FROM) return '';
    var left = Math.max(0, MAX - n);
    return left === 1 ? '1 left' : left + ' left';
  }
  function validate(raw) { return clean(raw) ? null : 'Enter a name.'; }

  function currentName() {
    var api = global.SocialAPI;
    var st = global.ScoreTracker && global.ScoreTracker.getState ? global.ScoreTracker.getState() : null;
    var cached = api && api.getCachedProfile ? api.getCachedProfile() : null;
    var social = st && st.social && st.social.profile;
    return clean(
      (social && social.display_name) ||
      (cached && cached.display_name) ||
      (st && st.selfPlayer && st.selfPlayer.name) ||
      (api && api.getLocalDisplayName ? api.getLocalDisplayName() : '')
    );
  }

  function sheetOpen() {
    var s = byId('dn-sheet');
    return !!(s && !s.hidden);
  }
  function setOpen(on) {
    var s = byId('dn-sheet');
    if (!s) return;
    s.hidden = !on;
    s.classList.toggle('hidden', !on);
  }
  function paintHint() {
    var inp = byId('soc-display-name'), hint = byId('dn-hint');
    if (hint) hint.textContent = inp ? hintText(inp.value) : '';
  }
  function setError(msg) {
    var err = byId('dn-error'), inp = byId('soc-display-name');
    if (err) err.textContent = msg || '';
    if (inp) inp.setAttribute('aria-invalid', msg ? 'true' : 'false');
  }
  function openSheet() {
    var inp = byId('soc-display-name');
    if (inp) inp.value = currentName();
    setError('');
    paintHint();
    setOpen(true);
    if (inp) {
      try { inp.focus(); inp.select(); } catch (_) {}
    }
  }
  function closeSheet() { setOpen(false); setError(''); }

  async function save() {
    var inp = byId('soc-display-name');
    var msg = validate(inp ? inp.value : '');
    if (msg) { setError(msg); if (inp) try { inp.focus(); } catch (_) {} return { ok: false, error: msg }; }
    setError('');
    var r;
    if (typeof global.saveDisplayName === 'function') r = await global.saveDisplayName();
    else if (global.SocialAPI && global.SocialAPI.updateDisplayName) {
      r = await global.SocialAPI.updateDisplayName(inp.value);
      if (r && r.ok && global.ScoreTracker && global.ScoreTracker.applyDisplayName) global.ScoreTracker.applyDisplayName(r.profile);
    }
    if (!r || !r.ok) {
      setError((r && r.error) || 'Could not save your name.');
      return r || { ok: false };
    }
    closeSheet();
    return r;
  }

  function bind() {
    var menu = byId('btn-menu-edit-name');
    if (menu && !menu.__dn) {
      menu.__dn = true;
      menu.addEventListener('click', function () {
        if (typeof global.closeHeaderMenu === 'function') global.closeHeaderMenu();
        openSheet();
      });
    }
    var edit = byId('btn-edit-display-name');
    if (edit && !edit.__dn) {
      edit.__dn = true;
      edit.addEventListener('click', function () { openSheet(); });
    }
    var form = byId('dn-form');
    if (form && !form.__dn) {
      form.__dn = true;
      form.addEventListener('submit', function (e) { e.preventDefault(); save(); });
    }
    var cancel = byId('dn-cancel');
    if (cancel && !cancel.__dn) {
      cancel.__dn = true;
      cancel.addEventListener('click', function () { closeSheet(); });
    }
    var scrim = doc.querySelector('#dn-sheet .dn-scrim');
    if (scrim && !scrim.__dn) {
      scrim.__dn = true;
      scrim.addEventListener('click', function () { closeSheet(); });
    }
    var inp = byId('soc-display-name');
    if (inp && !inp.__dnHint) {
      inp.__dnHint = true;
      inp.addEventListener('input', function () { paintHint(); if (clean(inp.value)) setError(''); });
    }
    if (!doc.__dnKeys) {
      doc.__dnKeys = true;
      doc.addEventListener('keydown', function (e) {
        if (!sheetOpen()) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSheet(); }
      }, true);
    }
    var menuBtn = byId('btn-header-menu');
    if (menuBtn && !menuBtn.__dnName) {
      menuBtn.__dnName = true;
      menuBtn.addEventListener('click', function () {
        var name = currentName();
        var el = byId('v20-hmenu-name');
        if (el && name) el.textContent = name;
        var label = byId('soc-display-name-label');
        if (label && name && !sheetOpen()) label.textContent = name;
      });
    }
  }

  function init() { bind(); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init, { once: true });
  else init();

  global.TallyItDisplayName = {
    MAX: MAX,
    clean: clean,
    hintText: hintText,
    validate: validate,
    open: openSheet,
    close: closeSheet,
    save: save,
    currentName: currentName
  };
})(window);

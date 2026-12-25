/* TallyIt auth gate (UI, Dec 5 2026; Rand: "No one should be able to see/use the app unless they sign in.")
 * window.TallyItAuthGate: local game ownership + the server-verified marker the auth script (auth.html) uses.
 *
 *   ownerId()                 -> user id whose local games are visible right now, or null (signed out: nothing shows)
 *   prepareOwner(uid)         -> { legacy: {inProgress, finished, total} | null }
 *                                Moves the live local game keys to the signed-in owner. Another account's games are
 *                                moved into that account's stash (never deleted); this account's stash is restored.
 *                                Untagged leftovers (pre-gate guest games) go to the unowned stash and are offered once.
 *   keepLegacy(uid)           folds the unowned stash into uid's games (pendingSync so History syncs them)
 *   dismissLegacy(uid)        "Not mine": the unowned stash stays on the device, out of this account; not asked again
 *   askKeep(counts)           -> Promise<'keep'|'dismiss'>  (Keep-games card, role=dialog)
 *   signedOut()               hides every local game (ownerId() -> null)
 *   markVerified(uid) / clearVerified() / withinGrace(uid)   30-day offline grace for a session the server verified here
 *
 * Live keys (read/written by engine.js and multi_session.js, unchanged names): gst_active, gst_cache,
 * tallyit_active_sessions_v1, tallyit_focused_session_id_v1.  Owner marker: tallyit_local_owner_v1.
 * Stash: tallyit_local_stash_v1:<uid> and tallyit_local_stash_v1:__unowned (JSON map of live key -> raw value).
 */
(function (global) {
  'use strict';
  const OWNER_KEY = 'tallyit_local_owner_v1';
  const STASH_PREFIX = 'tallyit_local_stash_v1:';
  const UNOWNED = '__unowned';
  const DISMISS_PREFIX = 'tallyit_keep_dismissed_v1:';
  const VERIFIED_KEY = 'tallyit_auth_verified_v1';
  const GRACE_MS = 30 * 24 * 60 * 60 * 1000;
  const K_ACTIVE = 'gst_active', K_CACHE = 'gst_cache', K_SESS = 'tallyit_active_sessions_v1', K_FOCUS = 'tallyit_focused_session_id_v1';
  const LIVE_KEYS = [K_ACTIVE, K_CACHE, K_SESS, K_FOCUS];
  let activeOwner = null;

  const ls = () => { try { return global.localStorage || null; } catch (_) { return null; } };
  function get(k) { try { const s = ls(); return s ? s.getItem(k) : null; } catch (_) { return null; } }
  function set(k, v) { try { const s = ls(); if (s) s.setItem(k, v); return true; } catch (e) { console.warn('[auth-gate] write failed', k, e); return false; } }
  function del(k) { try { const s = ls(); if (s) s.removeItem(k); } catch (_) {} }
  function parse(raw, fb) { try { const v = JSON.parse(raw); return v == null ? fb : v; } catch (_) { return fb; } }

  function readLive() { const o = {}; LIVE_KEYS.forEach((k) => { const v = get(k); if (v != null) o[k] = v; }); return o; }
  function writeLive(snap) { LIVE_KEYS.forEach((k) => { if (snap && snap[k] != null) set(k, snap[k]); else del(k); }); }
  function readStash(uid) { return parse(get(STASH_PREFIX + uid), null); }
  function writeStash(uid, snap) { if (isEmpty(snap)) { del(STASH_PREFIX + uid); return true; } return set(STASH_PREFIX + uid, JSON.stringify(snap)); }

  function sessionsOf(snap) { const a = parse(snap && snap[K_SESS], []); return Array.isArray(a) ? a.filter((s) => s && s.id && s.snapshot) : []; }
  function cacheOf(snap) { const c = parse(snap && snap[K_CACHE], null); return c && typeof c === 'object' ? c : null; }
  function activeOf(snap) { const g = parse(snap && snap[K_ACTIVE], null); return g && Array.isArray(g.players) ? g : null; }
  function counts(snap) {
    const sess = sessionsOf(snap), act = activeOf(snap), c = cacheOf(snap);
    const actId = act && String(act.sessionId || act.id || '');
    const inProgress = sess.length + (act && !sess.some((s) => s.id === actId) ? 1 : 0);
    const finished = c && Array.isArray(c.history) ? c.history.length : 0;
    return { inProgress, finished, total: inProgress + finished };
  }
  function isEmpty(snap) {
    if (!snap) return true;
    const c = cacheOf(snap);
    return counts(snap).total === 0 && !(c && Array.isArray(c.players) && c.players.length);
  }
  const hKey = (g) => g && (g.id || g.endTime || JSON.stringify(g));
  // Union of two snapshots for one owner: nothing is dropped; `base` wins on the same id.
  function merge(base, extra, uid, forcePending) {
    base = base || {}; extra = extra || {};
    const out = {};
    const seen = new Set(), sess = [];
    sessionsOf(base).concat(sessionsOf(extra)).forEach((s) => { if (seen.has(s.id)) return; seen.add(s.id); if (uid && !s.ownerId) s.ownerId = uid; sess.push(s); });
    if (sess.length) out[K_SESS] = JSON.stringify(sess);
    const focus = base[K_FOCUS] || extra[K_FOCUS]; if (focus) out[K_FOCUS] = focus;
    const act = base[K_ACTIVE] || extra[K_ACTIVE]; if (act) out[K_ACTIVE] = act;
    const cb = cacheOf(base), ce = cacheOf(extra);
    if (cb || ce) {
      const pl = [], ps = new Set();
      [...((cb && cb.players) || []), ...((ce && ce.players) || [])].forEach((n) => { n = String(n || '').trim(); if (n && !ps.has(n.toLowerCase())) { ps.add(n.toLowerCase()); pl.push(n); } });
      const hm = new Map();
      ((ce && ce.history) || []).forEach((g) => g && hm.set(hKey(g), g));
      ((cb && cb.history) || []).forEach((g) => g && hm.set(hKey(g), g));
      const hist = [...hm.values()].sort((a, b) => (Date.parse(b.endTime || b.startTime || 0) || 0) - (Date.parse(a.endTime || a.startTime || 0) || 0));
      const pending = !!forcePending || !!(cb && cb.pendingSync) || !!(ce && ce.pendingSync);
      out[K_CACHE] = JSON.stringify({ userId: uid || (cb && cb.userId) || (ce && ce.userId) || null, players: pl, history: hist, pendingSync: pending, updatedAt: new Date().toISOString() });
    }
    return out;
  }
  function tag(snap, uid) {
    if (!snap || !uid) return snap;
    const sess = sessionsOf(snap);
    if (sess.length && sess.some((s) => !s.ownerId)) { sess.forEach((s) => { if (!s.ownerId) s.ownerId = uid; }); snap[K_SESS] = JSON.stringify(sess); }
    const c = cacheOf(snap);
    if (c && !c.userId) { c.userId = uid; snap[K_CACHE] = JSON.stringify(c); }
    return snap;
  }
  // Stash a set under an owner, merging with anything already stashed for them (never overwrite games).
  function stashInto(owner, snap) {
    if (isEmpty(snap)) return true;
    const prev = readStash(owner);
    const next = prev ? merge(prev, snap, owner === UNOWNED ? null : owner, false) : (owner === UNOWNED ? snap : tag(Object.assign({}, snap), owner));
    return writeStash(owner, next);
  }
  // Who owns the live keys when there is no marker yet (first run after this update)?
  function inferOwner(live) {
    const c = cacheOf(live);
    if (c && c.userId) return String(c.userId);
    const tagged = sessionsOf(live).map((s) => s.ownerId).filter(Boolean);
    return tagged.length ? String(tagged[0]) : null;
  }

  function prepareOwner(uid) {
    uid = String(uid || '');
    if (!uid) return { legacy: null };
    const marker = get(OWNER_KEY);
    const live = readLive();
    let next = null;
    if (marker === uid) {
      next = live;
    } else {
      const prevOwner = marker || (isEmpty(live) ? null : (inferOwner(live) || UNOWNED));
      if (prevOwner === uid) next = live; // this account's own games from before the gate
      else {
        if (prevOwner && !stashInto(prevOwner, live)) { activeOwner = null; return { legacy: null, error: 'stash_failed' }; } // keep live keys untouched if the stash could not be written
        const mine = readStash(uid);
        next = mine || {};
        del(STASH_PREFIX + uid);
      }
    }
    writeLive(tag(next, uid));
    set(OWNER_KEY, uid);
    activeOwner = uid;
    return { legacy: pendingLegacy(uid) };
  }
  function pendingLegacy(uid) {
    if (!uid || get(DISMISS_PREFIX + uid)) return null;
    const s = readStash(UNOWNED);
    if (!s) return null;
    const n = counts(s);
    return n.total > 0 ? n : null;
  }
  function keepLegacy(uid) {
    const s = readStash(UNOWNED);
    if (!s || !uid) return false;
    const live = merge(readLive(), s, uid, true);
    writeLive(tag(live, uid));
    del(STASH_PREFIX + UNOWNED);
    return true;
  }
  function dismissLegacy(uid) { if (uid) set(DISMISS_PREFIX + uid, new Date().toISOString()); }

  // ---------- Server-verified marker (offline grace) ----------
  function markVerified(uid) { if (uid) set(VERIFIED_KEY, JSON.stringify({ userId: String(uid), at: Date.now() })); }
  function clearVerified() { del(VERIFIED_KEY); }
  function lastVerified() { const v = parse(get(VERIFIED_KEY), null); return v && v.userId && Number(v.at) ? v : null; }
  function withinGrace(uid) { const v = lastVerified(); return !!(v && uid && v.userId === String(uid) && Date.now() - Number(v.at) >= 0 && Date.now() - Number(v.at) < GRACE_MS); }

  // ---------- Keep-games card ----------
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  function keepCopy(n) {
    const parts = [];
    if (n.inProgress) parts.push(plural(n.inProgress, 'game in progress', 'games in progress'));
    if (n.finished) parts.push(plural(n.finished, 'finished game', 'finished games'));
    return {
      title: 'Keep ' + (n.total === 1 ? 'this game' : 'these ' + n.total + ' games') + '?',
      body: 'This device has ' + parts.join(' and ') + ' scored without an account. Add ' + (n.total === 1 ? 'it' : 'them') + ' to your History?',
      keep: n.total === 1 ? 'Keep game' : 'Keep ' + n.total + ' games',
      fine: 'Not mine leaves ' + (n.total === 1 ? 'it' : 'them') + ' on this device, out of your account.'
    };
  }
  const CREST = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="6" y1="5" x2="6" y2="19"/><line x1="11" y1="5" x2="11" y2="19"/><line x1="16" y1="5" x2="16" y2="19"/><line x1="4" y1="17" x2="20" y2="7"/></svg>';
  let pendingAsk = null;
  function closeKeep() { const el = global.document && global.document.getElementById('ag-keep'); if (el) el.remove(); pendingAsk = null; }
  function askKeep(n) {
    const doc = global.document;
    closeKeep();
    return new Promise((resolve) => {
      const c = keepCopy(n);
      const el = doc.createElement('section');
      el.id = 'ag-keep';
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ag-keep-title'); el.setAttribute('aria-describedby', 'ag-keep-body');
      el.innerHTML = '<div class="auth-card ag-card"><div class="auth-crest" aria-hidden="true">' + CREST + '</div>' +
        '<h1 class="ag-title" id="ag-keep-title" tabindex="-1"></h1><p class="ag-body" id="ag-keep-body"></p>' +
        '<div class="ag-actions"><button type="button" class="auth-btn ag-btn-secondary" data-ag="dismiss">Not mine</button>' +
        '<button type="button" class="auth-btn auth-btn-primary ag-btn-primary" data-ag="keep"></button></div><p class="ag-fine"></p></div>';
      el.querySelector('.ag-title').textContent = c.title;
      el.querySelector('.ag-body').textContent = c.body;
      el.querySelector('[data-ag="keep"]').textContent = c.keep;
      el.querySelector('.ag-fine').textContent = c.fine;
      const done = (v) => { if (!pendingAsk) return; pendingAsk = null; el.remove(); resolve(v); };
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-ag]'); if (b) done(b.getAttribute('data-ag')); });
      pendingAsk = { resolve: done };
      doc.body.appendChild(el);
      try { el.querySelector('.ag-title').focus({ preventScroll: true }); } catch (_) {}
    });
  }
  function cancelAsk() { if (pendingAsk) pendingAsk.resolve('cancel'); closeKeep(); }

  // Narrow guest exception: ?join=<code> opens the read-only Live Table scoreboard with no sign-in.
  // Every other route stays gated. Detection lives here so auth.html can skip the card.
  function liveJoinCode(href) {
    try {
      const u = new URL(String(href || (global.location && global.location.href) || ''), 'https://tallyit.fun/');
      if (!u.searchParams.has('join')) return null;
      return String(u.searchParams.get('join') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    } catch (_) { return null; }
  }
  function hasLiveJoin(href) {
    try {
      const u = new URL(String(href || (global.location && global.location.href) || ''), 'https://tallyit.fun/');
      return u.searchParams.has('join');
    } catch (_) {
      return /[?&]join=/i.test(String(href || ''));
    }
  }

  global.TallyItAuthGate = {
    ownerId: () => activeOwner,
    prepareOwner, keepLegacy, dismissLegacy, pendingLegacy, askKeep, cancelAsk,
    signedOut: () => { activeOwner = null; cancelAsk(); },
    markVerified, clearVerified, withinGrace, lastVerified,
    liveJoinCode, hasLiveJoin,
    GRACE_MS, LIVE_KEYS: LIVE_KEYS.slice(), OWNER_KEY, STASH_PREFIX, VERIFIED_KEY,
    _counts: counts, _keepCopy: keepCopy
  };
})(typeof window !== 'undefined' ? window : globalThis);

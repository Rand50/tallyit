/* Sign-in guard. App views stay closed until UI's auth gate calls setVerified(true).
   Browser: window.TallyAuthGuard. Node: module.exports (same object).
   Contract: v3/auth_guard/CONTRACT.md */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TallyAuthGuard = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const SIGN_IN = 'login-view';
  const GUARDED = ['new', 'active', 'history', 'social', 'admin'];
  const ALLOWED = ['login-view', 'callback', 'recovery'];
  const GUARDED_SET = new Set(GUARDED);
  const ALLOWED_SET = new Set(ALLOWED);
  // showView names and deep-link names that mean one canonical view.
  const ALIAS = {
    home: 'new', play: 'new', setup: 'new', picker: 'new', games: 'new',
    tracker: 'active', scoring: 'active', game: 'active',
    friends: 'social', feed: 'social',
    login: 'login-view', signin: 'login-view', 'sign-in': 'login-view', auth: 'login-view',
    'magic-link': 'callback', magiclink: 'callback', oauth: 'callback',
    'password-reset': 'recovery', reset: 'recovery', 'reset-password': 'recovery'
  };
  const AUTH_URL = /access_token|refresh_token|error_description|error_code|provider_token|token_type|expires_in|expires_at|[?&#](code|error)=|type=(magiclink|recovery|signup)/i;

  let verified = false;
  let pendingView = null;
  let last = null;
  let router = null;
  let busy = false;
  const listeners = [];

  function canonical(name) {
    const n = String(name == null ? '' : name).trim().toLowerCase();
    if (!n) return '';
    return ALIAS[n] || n;
  }
  function isGuarded(name) { return GUARDED_SET.has(name); }
  function isAllowed(name) { return ALLOWED_SET.has(name); }

  function gate(view) {
    const c = canonical(view);
    if (isAllowed(c)) {
      last = SIGN_IN;
      return { allow: true, auth: true, view: SIGN_IN, unknown: false, stay: false };
    }
    if (isGuarded(c)) {
      if (!verified) {
        pendingView = c;
        last = SIGN_IN;
        return { allow: false, auth: false, view: SIGN_IN, unknown: false, stay: false, pending: c };
      }
      pendingView = null;
      last = c;
      return { allow: true, auth: false, view: c, unknown: false, stay: false };
    }
    if (!verified) {
      last = SIGN_IN;
      return { allow: false, auth: false, view: SIGN_IN, unknown: true, stay: false };
    }
    return { allow: false, auth: false, view: c, unknown: true, stay: true };
  }

  function permit(view) {
    const c = canonical(view);
    if (isAllowed(c)) return true;
    if (!verified) return false;
    return isGuarded(c);
  }

  function emit() {
    const list = listeners.slice();
    for (let i = 0; i < list.length; i++) {
      try { list[i](verified); } catch (_) {}
    }
  }

  function setVerified(value) {
    const next = !!value;
    const changed = next !== verified;
    verified = next;
    if (changed) emit();
    if (!router || busy) return verified;
    busy = true;
    try {
      if (!verified) {
        if (last && last !== SIGN_IN && isGuarded(last)) pendingView = null;
        router(SIGN_IN);
      } else if (changed && last === SIGN_IN && pendingView) {
        const nextView = pendingView;
        pendingView = null;
        router(nextView);
      }
    } finally {
      busy = false;
    }
    return verified;
  }

  function isVerified() { return verified === true; }

  function onChange(fn) {
    if (typeof fn !== 'function') return function () {};
    listeners.push(fn);
    return function () {
      const i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    };
  }

  function pending() { return pendingView; }
  function takePending() { const p = pendingView; pendingView = null; return p; }
  function bind(fn) { router = typeof fn === 'function' ? fn : null; }

  function hashName(hash) {
    const h = String(hash || '');
    if (!h || h.charAt(0) !== '#') return '';
    const body = h.slice(1);
    if (!body || /[=&]/.test(body)) return '';
    const name = body.replace(/^\/+|\/+$/g, '');
    if (!/^[A-Za-z0-9_-]+$/.test(name)) return '';
    return name;
  }

  function viewFromLocation(loc) {
    if (!loc) return null;
    const search = String(loc.search || '');
    const hash = String(loc.hash || '');
    if (AUTH_URL.test(search + hash)) return null;
    let qname = '';
    try {
      const q = new URLSearchParams(search.replace(/^\?/, ''));
      qname = q.get('view') || q.get('screen') || '';
    } catch (_) { qname = ''; }
    function named(raw) {
      const c = canonical(raw);
      return isGuarded(c) ? c : null;
    }
    return named(qname) || named(hashName(hash));
  }

  function boot(loc) {
    const v = viewFromLocation(loc);
    if (v && router) router(v);
    return v;
  }

  return {
    setVerified: setVerified,
    isVerified: isVerified,
    onChange: onChange,
    gate: gate,
    permit: permit,
    pending: pending,
    takePending: takePending,
    bind: bind,
    boot: boot,
    viewFromLocation: viewFromLocation,
    SIGN_IN: SIGN_IN,
    GUARDED: GUARDED.slice(),
    ALLOWED: ALLOWED.slice()
  };
});

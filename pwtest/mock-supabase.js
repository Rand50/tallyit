(function(){
  const listeners = [];
  window.__upserts = JSON.parse(sessionStorage.getItem('__ups') || '[]');
  window.__remoteRow = JSON.parse(sessionStorage.getItem('__row') || 'null');
  function sess(){ try { return JSON.parse(sessionStorage.getItem('__mock_session')); } catch(_) { return null; } }
  function setSess(s){ if (s) sessionStorage.setItem('__mock_session', JSON.stringify(s)); else sessionStorage.removeItem('__mock_session'); }
  // Test harness: opt the page into the sign-in guard. See mock-social.js.
  function tallyTestAuth(on) {
    try { if (window.TallyAuthGuard && typeof window.TallyAuthGuard.setVerified === 'function') window.TallyAuthGuard.setVerified(!!on); } catch (_) {}
  }
  window.__fireAuth = function(evt, s){
    tallyTestAuth(!(evt === 'SIGNED_OUT' || !s));
    setSess(s);
    listeners.forEach(cb => cb(evt, s));
  };
  (function armGuard() {
    var n = 0, t = setInterval(function () {
      n++;
      if (window.TallyAuthGuard && window.TallyAuthGuard.setVerified) {
        if (!window.TallyAuthGuard.__testArmed) { window.TallyAuthGuard.__testArmed = 1; window.TallyAuthGuard.setVerified(true); }
        clearInterval(t);
      } else if (n > 200) clearInterval(t);
    }, 0);
  })();
  window.supabase = { createClient: function(){
    return {
      auth: {
        getSession: async () => ({ data: { session: sess() }, error: null }),
        getUser: async () => ({ data: { user: sess() ? sess().user : null }, error: null }),
        onAuthStateChange: (cb) => { listeners.push(cb); return { data: { subscription: { unsubscribe(){} } } }; },
        signOut: async () => { setSess(null); listeners.forEach(cb => cb('SIGNED_OUT', null)); return { error: null }; },
        signInWithOAuth: async () => ({ error: null }),
        signInWithOtp: async () => ({ error: null })
      },
      from: (table) => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: window.__remoteRow, error: null }) }) }),
        upsert: async (payload) => { window.__upserts.push(JSON.parse(JSON.stringify(payload))); window.__remoteRow = payload; sessionStorage.setItem('__ups', JSON.stringify(window.__upserts)); sessionStorage.setItem('__row', JSON.stringify(payload)); return { error: null }; }
      })
    };
  }};
})();

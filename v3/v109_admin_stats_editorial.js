/* TallyIt v109 Admin Stats: Warm Editorial Tabletop chrome.
   Turns on only while #admin-screen is visible. Game Setup and Scoring stay untouched. */
(function (global) {
  'use strict';
  const doc = global.document;
  if (!doc) return;

  const $ = (id) => doc.getElementById(id);

  function adminOn() {
    const scr = $('admin-screen');
    return !!(scr && !scr.hidden && scr.classList.contains('active'));
  }

  function ensureSkeleton() {
    const scr = $('admin-screen');
    if (!scr || $('admin-skel')) return;
    const sk = doc.createElement('div');
    sk.id = 'admin-skel';
    sk.className = 'v109-admin-skel';
    sk.setAttribute('aria-hidden', 'true');
    sk.innerHTML = '<div class="v109-skel-kpis">' +
      '<div class="v109-skel-card"><div class="v109-skel-line is-sm"></div><div class="v109-skel-line is-lg"></div></div>'.repeat(6) +
      '</div><div class="v109-skel-block"></div><div class="v109-skel-block"></div><div class="v109-skel-block"></div>';
    const banner = $('admin-status-banner');
    if (banner && banner.parentNode === scr) banner.insertAdjacentElement('afterend', sk);
    else scr.appendChild(sk);
  }

  function syncChrome() {
    const on = adminOn();
    doc.body.classList.toggle('v109-admin-editorial', on);
    const meta = doc.querySelector('meta[name="theme-color"]');
    if (on && meta) meta.setAttribute('content', '#F6F2EA');
    if (on) ensureSkeleton();
  }

  function hook() {
    ['openAdminScreen', 'closeAdminScreen', 'showView'].forEach((name) => {
      const wrap = global[name];
      if (typeof wrap === 'function' && !wrap._v109) {
        const next = function () { const r = wrap.apply(this, arguments); try { syncChrome(); } catch (_) {} return r; };
        next._v109 = true;
        global[name] = next;
      }
    });
  }

  function boot() {
    hook();
    ensureSkeleton();
    syncChrome();
    const scr = $('admin-screen');
    if (scr && global.MutationObserver) {
      new MutationObserver(() => { try { syncChrome(); } catch (_) {} }).observe(scr, { attributes: true, attributeFilter: ['class', 'hidden'] });
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
  global.TallyItV109Admin = { sync: syncChrome, on: adminOn };
})(window);

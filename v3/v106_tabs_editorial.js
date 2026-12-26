/* TallyIt v106 shared tabs: Warm Editorial Tabletop on Play, Tracker, Friends, History.
   Removed on every game Setup and Scoring screen so those keep their own themes. */
(function (global) {
  'use strict';
  const doc = global.document;
  if (!doc) return;

  const $ = (id) => doc.getElementById(id);

  function state() {
    try { return (global.ScoreTracker && ScoreTracker.getState && ScoreTracker.getState()) || {}; }
    catch (_) { return {}; }
  }
  function setup() {
    try { return (global.ScoreTracker && ScoreTracker.getSetup && ScoreTracker.getSetup()) || {}; }
    catch (_) { return {}; }
  }

  function playChooseOn() {
    const view = $('view-new');
    const setupEl = $('setup-screen');
    const step = (view && view.dataset && view.dataset.v21Step) || setup().step || '';
    const onNew = !!(view && view.classList.contains('active'));
    const setupVisible = !!(setupEl && $('v21-setup-step') && !$('v21-setup-step').hidden);
    return onNew && step !== 'setup' && !setupVisible;
  }

  function editorialOn() {
    const st = state();
    const view = st.currentView || '';
    if (view === 'history' || view === 'social') return true;
    if (view === 'new') return playChooseOn();
    if (view === 'active') return !st.currentGame;
    return false;
  }

  function ensureTitle(viewId, text) {
    const view = $(viewId);
    if (!view) return;
    let h = view.querySelector(':scope > .v106-tab-title');
    if (!h) {
      h = doc.createElement('h1');
      h.className = 'v106-tab-title';
      view.insertBefore(h, view.firstChild);
    }
    if (h.textContent !== text) h.textContent = text;
    h.hidden = false;
    if (h.style) h.style.display = '';
  }

  function clearTrackerTitle() {
    const view = $('view-active');
    if (!view) return;
    const titles = view.querySelectorAll ? view.querySelectorAll(':scope > .v106-tab-title') : [];
    Array.prototype.forEach.call(titles, (h) => {
      h.hidden = true;
      if (h.style) h.style.display = 'none';
      if (h.parentNode) h.parentNode.removeChild(h);
      else if (typeof h.remove === 'function') h.remove();
    });
  }

  function hideNativeTitles() {
    const friends = doc.querySelector('#view-social .soc-top-title');
    if (friends) friends.setAttribute('data-v106-native-title', '1');
    const hist = doc.querySelector('#view-history h2');
    if (hist) hist.setAttribute('data-v106-native-title', '1');
  }

  function syncChrome() {
    const on = editorialOn();
    doc.body.classList.toggle('v106-editorial-tab', on);
    const meta = doc.querySelector('meta[name="theme-color"]');
    if (on && meta) meta.setAttribute('content', '#F6F2EA');
    const st = state();
    const trackerEmpty = st.currentView === 'active' && !st.currentGame;
    if (!trackerEmpty) clearTrackerTitle();
    if (!on) return;
    hideNativeTitles();
    if (trackerEmpty) ensureTitle('view-active', 'Tracker');
    if (st.currentView === 'social') ensureTitle('view-social', 'Friends');
    if (st.currentView === 'history') ensureTitle('view-history', 'History');
  }

  function hook() {
    ['showView', 'selectGame', 'v21BackToGames', 'startGame', 'resumeGame'].forEach((name) => {
      const wrap = global[name];
      if (typeof wrap === 'function' && !wrap._v106) {
        const next = function () { const r = wrap.apply(this, arguments); try { syncChrome(); } catch (_) {} return r; };
        next._v106 = true;
        global[name] = next;
      }
    });
  }

  function boot() {
    hook();
    syncChrome();
    const viewNew = $('view-new');
    if (viewNew && global.MutationObserver) {
      new MutationObserver(() => { try { syncChrome(); } catch (_) {} }).observe(viewNew, { attributes: true, attributeFilter: ['data-v21-step', 'class'] });
    }
    const setupStep = $('v21-setup-step');
    if (setupStep && global.MutationObserver) {
      new MutationObserver(() => { try { syncChrome(); } catch (_) {} }).observe(setupStep, { attributes: true, attributeFilter: ['hidden', 'class'] });
    }
    ['view-active', 'view-social', 'view-history'].forEach((id) => {
      const el = $(id);
      if (el && global.MutationObserver) {
        new MutationObserver(() => { try { syncChrome(); } catch (_) {} }).observe(el, { attributes: true, attributeFilter: ['class', 'hidden'] });
      }
    });
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
  global.TallyItV106Tabs = { sync: syncChrome, on: editorialOn };
})(window);

/* TallyIt v110: stamp Setup chrome classes for light-canvas icon contrast.
   Never applied on game Scoring screens. */
(function (global) {
  'use strict';
  const doc = global.document;
  if (!doc) return;

  const $ = (id) => doc.getElementById(id);

  function setupOn() {
    const view = $('view-new');
    const step = $('v21-setup-step');
    return !!(view && view.classList.contains('active') && step && !step.hidden);
  }

  function parseRgb(str) {
    const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?/);
    if (!m) return null;
    const a = m[4] == null ? 1 : Number(m[4]);
    if (!(a >= 0.2)) return null;
    return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) };
  }

  function luminance(rgb) {
    const lin = [rgb.r, rgb.g, rgb.b].map((v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }

  function canvasRgb() {
    const nodes = [doc.body, $('view-new'), doc.querySelector('.app-header'), doc.documentElement];
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (!el) continue;
      const rgb = parseRgb(getComputedStyle(el).backgroundColor);
      if (rgb) return rgb;
    }
    return { r: 12, g: 13, b: 16 };
  }

  function lightCanvas() {
    return luminance(canvasRgb()) >= 0.45;
  }

  function setupTone() {
    const screen = $('setup-screen');
    if (!screen) return 'light';
    const raw = (getComputedStyle(screen).getPropertyValue('--st-card') || '').trim();
    let r = 245, g = 241, b = 228;
    const rgb = String(raw).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    const hex = String(raw).match(/#([0-9a-f]{6})/i);
    if (rgb) { r = Number(rgb[1]); g = Number(rgb[2]); b = Number(rgb[3]); }
    else if (hex) { r = parseInt(hex[1].slice(0, 2), 16); g = parseInt(hex[1].slice(2, 4), 16); b = parseInt(hex[1].slice(4, 6), 16); }
    const y = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return y < 0.45 ? 'dark' : 'light';
  }

  function syncChrome() {
    const on = setupOn();
    doc.body.classList.toggle('v110-setup', on);
    doc.body.classList.toggle('v110-light-setup', on && lightCanvas());
    const screen = $('setup-screen');
    if (on && screen) screen.setAttribute('data-tt-setup-tone', setupTone());
  }

  function hook() {
    ['showView', 'selectGame', 'v21BackToGames', 'startGame', 'resumeGame'].forEach((name) => {
      const wrap = global[name];
      if (typeof wrap === 'function' && !wrap._v110) {
        const next = function () { const r = wrap.apply(this, arguments); try { syncChrome(); } catch (_) {} return r; };
        next._v110 = true;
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
    const setup = $('setup-screen');
    if (setup && global.MutationObserver) {
      new MutationObserver(() => { try { syncChrome(); } catch (_) {} }).observe(setup, { attributes: true, attributeFilter: ['class'] });
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
  global.TallyItV110Contrast = { sync: syncChrome, setupOn: setupOn, lightCanvas: lightCanvas };
})(window);

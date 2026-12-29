/* v113 QA polish sweep: scoring header blur, tighter header pills,
   leftover Tracker title, Favorites hint copy, Play tile titles, Setup feedback chip.
   Run: node v3/tests/v113_qa_polish_sweep_tests.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

const BUILD = 'v117-nertz-counter-team-edit-2026-12-28';

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
  assert.match(read('game_tracker.html'), new RegExp('Build ' + BUILD));
});

t('scoring overlay header uses --tt-sat-c so buttons start below the iOS blur band', () => {
  const css = read('v3/extras_menu.css');
  const overlay = css.match(/body\.tt-extras-header-overlay \.app-header \{[\s\S]*?\n\}/);
  assert.ok(overlay, 'overlay header rule');
  assert.match(overlay[0], /padding:\s*calc\(6px \+ var\(--tt-sat-c, var\(--tt-sat, 0px\)\)\) 12px 0/);
  assert.doesNotMatch(overlay[0], /padding:\s*calc\(6px \+ var\(--tt-sat, 0px\)\)/);
  const view = css.match(/body\.tt-extras-header-overlay #view-active\.view\.active \{[\s\S]*?\n\}/);
  assert.ok(view, 'overlay view-active rule');
  assert.match(view[0], /padding-top:\s*calc\(52px \+ var\(--tt-sat-c, var\(--tt-sat, 0px\)\)\)/);
});

t('non-overlay panorama scoring headers use --tt-sat-c while artwork still bleeds with --tt-sat', () => {
  const games = [
    ['betweentwocastles.css', 'body.theme-betweentwocastles .app-header', 'btc-panorama'],
    ['yahtzee.css', 'body.theme-yahtzee .app-header', 'yz-panorama'],
    ['betweentwocities.css', 'body.theme-betweentwocities .app-header', 'b2c-panorama'],
    ['azul.css', 'body.theme-azul .app-header', 'az-panorama'],
    ['cascadia.css', 'body.theme-cascadia .app-header', 'ca-panorama'],
    ['liars_dice.css', 'body.theme-liars-dice .app-header', 'liars-dice-panorama'],
    ['viticulture.css', 'body.theme-viticulture .app-header', 'vt-panorama'],
    ['libertalia.css', 'body.theme-libertalia .app-header', 'lb-panorama'],
    ['wyrmspan.css', 'body.theme-wyrmspan .app-header', 'wy-panorama']
  ];
  for (const [file, sel, pano] of games) {
    const css = read('v3/' + file);
    const header = css.match(new RegExp(sel.replace(/\./g, '\\.') + ' \\{[\\s\\S]*?\\n\\}'));
    assert.ok(header, file + ' header rule');
    assert.match(header[0], /padding:\s*calc\(6px \+ var\(--tt-sat-c, var\(--tt-sat, 0px\)\)\)/, file + ' header uses --tt-sat-c');
    assert.doesNotMatch(header[0], /padding:\s*calc\(6px \+ var\(--tt-sat, 0px\)\)/, file + ' header must not stay on --tt-sat');
    assert.match(css, /var\(--tt-sat, 0px\)/, file + ' panorama/hero still uses --tt-sat');
    const panoRule = css.match(new RegExp('\\.' + pano + ' \\{[\\s\\S]*?\\n\\}'));
    if (panoRule) {
      assert.match(panoRule[0], /top:\s*0/, file + ' panorama bleeds to y=0');
      assert.doesNotMatch(panoRule[0], /--tt-sat-c/, file + ' panorama must not use --tt-sat-c');
    }
  }
  const polish = read('v3/v113_qa_polish.css');
  assert.match(polish, /body\.tt-extras-scoring \.app-header \{[\s\S]*padding-top:\s*calc\(6px \+ var\(--tt-sat-c, var\(--tt-sat, 0px\)\)\)/);
  assert.match(polish, /body\.theme-yahtzee \.yz-hero \{[\s\S]*--tt-sat-c/);
  assert.match(polish, /body\.theme-azul \.az-hero \{[\s\S]*--tt-sat-c/);
  assert.match(polish, /#btn-dice::before/);
  const catan = read('v3/catan.css');
  assert.match(catan, /body\.theme-catan #catan-board \{[^}]*padding: calc\(12px \+ var\(--tt-sat-c\)\)/);
});

t('cream Dice pills use dark ink for the icon and Dice label', () => {
  const polish = read('v3/v113_qa_polish.css');
  const dice = read('v3/dice.css');
  assert.match(polish, /#btn-dice[\s\S]*color:\s*#1A1816/);
  for (const sel of ['body.theme-yahtzee .app-header #btn-dice', 'body.theme-liars-dice .app-header #btn-dice', 'body.tt-extras-header-overlay .app-header #btn-dice']) {
    assert.ok(polish.includes(sel), sel);
  }
  assert.match(polish, /#btn-dice svg[\s\S]*#1A1816|#1A1816[\s\S]*#btn-dice svg/);
  assert.match(dice, /#btn-dice/);
});

t('header pills keep a 44px tap target and draw a tighter 36px visual face', () => {
  const css = read('v3/extras_menu.css') + '\n' + read('v3/v28_sweep.css') + '\n' + (fs.existsSync(path.join(ROOT, 'v3/v113_qa_polish.css')) ? read('v3/v113_qa_polish.css') : '');
  assert.match(css, /#btn-fullscreen-toggle, #btn-header-menu, #btn-activity[\s\S]{0,80}width:\s*44px/);
  for (const sel of ['.tt-extras-btn', '#btn-dice', '#btn-activity', '#btn-header-menu', '#btn-fullscreen-toggle']) {
    assert.ok(css.includes(sel), sel + ' is covered');
  }
  assert.match(css, /::before/);
  assert.match(css, /height:\s*36px/);
  assert.match(css, /min-height:\s*44px|height:\s*44px/);
});

t('Play Favorites hint asks to press and hold, desktop copy unchanged', () => {
  const js = read('v3/v26_favorites.js');
  assert.match(js, /Press and hold a game to favorite/);
  assert.doesNotMatch(js, />Hold a game to favorite</);
  assert.match(js, /Right-click a game to favorite/);
  const html = read('game_tracker.html');
  assert.match(html, /Press and hold a game to favorite/);
  assert.match(html, /Right-click a game to favorite/);
});

t('Play tile titles wrap to two lines so Between Two Castles and Between Two Cities stay distinct', () => {
  const css = read('v3/v102_play_editorial.css');
  const block = css.match(/body\.v102-play \.game-card \.overlay,[\s\S]*?body\.v20-tab-play #game-grid \.game-card\[data-game="flip7"\] \.overlay \{[\s\S]*?\n\}/);
  assert.ok(block, 'Play tile title rule');
  assert.match(block[0], /-webkit-line-clamp:\s*2/);
  assert.match(block[0], /-webkit-box-orient:\s*vertical/);
  assert.doesNotMatch(block[0], /white-space:\s*nowrap/);
});

t('Setup feedback chip clears Recent Players chips above the sticky Start footer', () => {
  const css = read('v3/v38_feedback.css');
  assert.match(css, /html\.tt-fb-setup #setup-recent-wrap/);
  assert.match(css, /html\.tt-fb-on\.tt-fb-setup #v21-setup-spacer/);
  const spacer = css.match(/html\.tt-fb-on(?:\.tt-fb-setup)? #v21-setup-spacer \{[^}]+\}/g) || [];
  assert.ok(spacer.some((rule) => /52px|56px|60px/.test(rule) || /tt-fb-pad/.test(rule)));
});

function fakeEl(tag, id) {
  const el = {
    tagName: String(tag || 'div').toUpperCase(),
    id: id || '',
    className: '',
    textContent: '',
    hidden: false,
    children: [],
    parentNode: null,
    dataset: {},
    style: {},
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); el.className = [...this._s].join(' '); },
      remove(c) { this._s.delete(c); el.className = [...this._s].join(' '); },
      contains(c) { return this._s.has(c); },
      toggle(c, on) { if (on === false || (on == null && this._s.has(c))) this.remove(c); else this.add(c); }
    },
    querySelector(sel) { return query(el, sel, false); },
    querySelectorAll(sel) { return query(el, sel, true); },
    removeChild(node) {
      const i = el.children.indexOf(node);
      if (i >= 0) el.children.splice(i, 1);
      node.parentNode = null;
      return node;
    },
    insertBefore(node, ref) {
      node.parentNode = el;
      const i = ref ? el.children.indexOf(ref) : -1;
      if (i >= 0) el.children.splice(i, 0, node);
      else el.children.unshift(node);
      return node;
    },
    appendChild(node) { node.parentNode = el; el.children.push(node); return node; },
    remove() {
      if (!el.parentNode) return;
      const i = el.parentNode.children.indexOf(el);
      if (i >= 0) el.parentNode.children.splice(i, 1);
      el.parentNode = null;
    },
    setAttribute() {},
    getAttribute() { return null; },
    firstChild: null
  };
  Object.defineProperty(el, 'firstChild', { get() { return el.children[0] || null; } });
  return el;
}

function matches(el, sel) {
  if (sel === ':scope > .v106-tab-title') return false;
  if (sel.startsWith('#')) return el.id === sel.slice(1);
  if (sel.startsWith('.')) return String(el.className).split(/\s+/).includes(sel.slice(1));
  if (sel.includes(' ')) {
    const parts = sel.split(/\s+/);
    return matches(el, parts[parts.length - 1]);
  }
  return el.tagName === sel.toUpperCase();
}

function walk(el, out) {
  (el.children || []).forEach((c) => { out.push(c); walk(c, out); });
  return out;
}

function query(root, sel, all) {
  const hits = [];
  if (sel === ':scope > .v106-tab-title') {
    (root.children || []).forEach((c) => { if (String(c.className).split(/\s+/).includes('v106-tab-title')) hits.push(c); });
  } else {
    walk(root, []).forEach((c) => { if (matches(c, sel)) hits.push(c); });
    if (matches(root, sel)) hits.unshift(root);
  }
  return all ? hits : (hits[0] || null);
}

function loadV106(state) {
  const body = fakeEl('body');
  body.classList.add = body.classList.add.bind(body.classList);
  const views = {
    'view-active': fakeEl('div', 'view-active'),
    'view-social': fakeEl('div', 'view-social'),
    'view-history': fakeEl('div', 'view-history'),
    'view-new': fakeEl('div', 'view-new'),
    'setup-screen': fakeEl('div', 'setup-screen'),
    'v21-setup-step': fakeEl('div', 'v21-setup-step')
  };
  views['view-active'].classList.add('view');
  views['v21-setup-step'].hidden = true;
  Object.values(views).forEach((v) => body.appendChild(v));
  const doc = {
    body,
    readyState: 'complete',
    documentElement: fakeEl('html'),
    getElementById: (id) => views[id] || walk(body, []).find((n) => n.id === id) || null,
    querySelector: (sel) => doc.getElementById(sel.replace('#', '')) || query(body, sel, false),
    createElement: (tag) => fakeEl(tag),
    addEventListener() {}
  };
  const st = state;
  const win = {
    document: doc,
    ScoreTracker: {
      getState: () => st,
      getSetup: () => ({ step: 'choose' })
    },
    MutationObserver: function () { this.observe = function () {}; },
    addEventListener() {}
  };
  win.window = win;
  const ctx = vm.createContext(win);
  vm.runInContext(read('v3/v106_tabs_editorial.js'), ctx);
  return { win, doc, views, st };
}

t('empty Tracker shows the Tracker title, then starting a game leaves none visible in #view-active', () => {
  const st = { currentView: 'active', currentGame: null };
  const env = loadV106(st);
  env.win.TallyItV106Tabs.sync();
  const titlesAfterTracker = env.views['view-active'].querySelectorAll(':scope > .v106-tab-title');
  assert.strictEqual(titlesAfterTracker.length, 1);
  assert.strictEqual(titlesAfterTracker[0].textContent, 'Tracker');

  st.currentGame = { type: 'yahtzee' };
  env.win.TallyItV106Tabs.sync();
  const leftover = env.views['view-active'].children.filter((n) => String(n.className).split(/\s+/).includes('v106-tab-title'));
  const visible = leftover.filter((n) => n.hidden !== true && n.style.display !== 'none');
  assert.strictEqual(visible.length, 0, 'starting a game must leave zero visible .v106-tab-title in #view-active');
});

t('v106 CSS hides .v106-tab-title unless the shared Tracker tab is on', () => {
  const css = read('v3/v106_tabs_editorial.css');
  assert.match(css, /\.v106-tab-title\s*\{[^}]*display:\s*none/);
  assert.match(css, /body\.v106-editorial-tab \.v106-tab-title/);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

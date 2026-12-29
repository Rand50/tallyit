// v112: Between Two Castles row-to-row focus keeps the same input nodes,
// and iOS keyboard clearance does not yank, snap back, or double-pad scroll.
// Run: node v3/tests/v112_btc_scroll_kb_fix_tests.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BTC = require('../betweentwocastles_logic.js');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e.message); }
}

const BUILD = 'v117-nertz-counter-team-edit-2026-12-28';

t('BUILD, CACHE_NAME, and the built page stamp are ' + BUILD, () => {
  assert.match(read('v3/build.py'), new RegExp("^BUILD = '" + BUILD + "'", 'm'));
  assert.match(read('sw.js'), new RegExp("const CACHE_NAME = '" + BUILD + "'"));
  assert.match(read('game_tracker.html'), new RegExp('content="' + BUILD + '"'));
  assert.match(read('game_tracker.html'), new RegExp('Build ' + BUILD));
});

function makeClassList(el) {
  const set = new Set();
  return {
    add(c) { set.add(c); el._className = Array.from(set).join(' '); },
    remove(c) { set.delete(c); el._className = Array.from(set).join(' '); },
    contains(c) { return set.has(c); },
    toggle(c, on) {
      if (on === undefined) on = !set.has(c);
      if (on) set.add(c); else set.delete(c);
      el._className = Array.from(set).join(' ');
      return !!on;
    },
    _set: set
  };
}

function matchesSel(el, sel) {
  if (!el || el.nodeType !== 1) return false;
  sel = String(sel || '').trim();
  if (!sel) return false;
  if (sel.indexOf(',') >= 0) return sel.split(',').some((part) => matchesSel(el, part.trim()));
  if (sel[0] === '#') return el.id === sel.slice(1);
  const attr = /^\[([^=\]]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]+)))?\]$/.exec(sel);
  if (attr) {
    const val = el.getAttribute(attr[1]);
    if (attr[2] == null && attr[3] == null && attr[4] == null) return val != null;
    return val === (attr[2] != null ? attr[2] : attr[3] != null ? attr[3] : attr[4]);
  }
  const cls = /^\.([A-Za-z0-9_-]+)$/.exec(sel);
  if (cls) return el.classList.contains(cls[1]);
  const tagCls = /^([A-Za-z0-9]+)((?:\.[A-Za-z0-9_-]+)+)$/.exec(sel);
  if (tagCls) {
    if (String(el.tagName).toUpperCase() !== tagCls[1].toUpperCase()) return false;
    return tagCls[2].split('.').filter(Boolean).every((c) => el.classList.contains(c));
  }
  if (/^[A-Za-z0-9]+$/.test(sel)) return String(el.tagName).toUpperCase() === sel.toUpperCase();
  const compound = sel.split(/(?=[.#\[])/).filter(Boolean);
  if (compound.length > 1) return compound.every((part) => matchesSel(el, part));
  return false;
}

function walk(el, fn) {
  (el.childNodes || []).forEach((child) => {
    if (child.nodeType === 1) {
      fn(child);
      walk(child, fn);
    }
  });
}

function makeEl(doc, tag) {
  const el = {
    nodeType: 1,
    tagName: String(tag || 'div').toUpperCase(),
    ownerDocument: doc,
    parentElement: null,
    childNodes: [],
    attributes: {},
    dataset: {},
    style: {
      paddingBottom: '',
      setProperty() {},
      removeProperty(k) { if (k === 'padding-bottom') this.paddingBottom = ''; },
      getPropertyValue() { return ''; }
    },
    hidden: false,
    value: '',
    type: '',
    inputMode: '',
    scrollTop: 0,
    scrollLeft: 0,
    scrollHeight: 100,
    clientHeight: 100,
    _className: '',
    _html: '',
    _text: '',
    _listeners: {},
    classList: null,
    get className() { return this._className; },
    set className(v) {
      this._className = String(v || '');
      this.classList._set.clear();
      this._className.split(/\s+/).filter(Boolean).forEach((c) => this.classList._set.add(c));
    },
    get id() { return this.attributes.id || ''; },
    set id(v) { this.setAttribute('id', v); },
    get children() { return this.childNodes.filter((c) => c.nodeType === 1); },
    get textContent() {
      if (this.childNodes.length) return this.childNodes.map((c) => c.textContent).join('');
      return this._text;
    },
    set textContent(v) {
      this.childNodes.forEach((c) => { c.parentElement = null; });
      this.childNodes = [];
      this._text = String(v == null ? '' : v);
      this._html = this._text;
    },
    get innerHTML() { return this._html; },
    set innerHTML(v) {
      this._html = String(v == null ? '' : v);
      this.childNodes.forEach((c) => { c.parentElement = null; });
      this.childNodes = [];
      this._text = this._html.replace(/<[^>]+>/g, '');
    },
    setAttribute(k, v) {
      this.attributes[k] = String(v);
      if (k === 'id') {
        this.attributes.id = String(v);
        doc._ids[String(v)] = this;
      }
      if (k.indexOf('data-') === 0) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        this.dataset[camel] = String(v);
      }
    },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; },
    removeAttribute(k) {
      delete this.attributes[k];
      if (k.indexOf('data-') === 0) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        delete this.dataset[camel];
      }
    },
    appendChild(child) {
      if (child.parentElement) child.parentElement.removeChild(child);
      child.parentElement = this;
      this.childNodes.push(child);
      this._text = '';
      return child;
    },
    removeChild(child) {
      this.childNodes = this.childNodes.filter((c) => c !== child);
      child.parentElement = null;
      return child;
    },
    contains(other) {
      let n = other;
      while (n) { if (n === this) return true; n = n.parentElement; }
      return false;
    },
    closest(sel) {
      let n = this;
      while (n) { if (matchesSel(n, sel)) return n; n = n.parentElement; }
      return null;
    },
    querySelector(sel) {
      const parts = String(sel).trim().split(/\s+/);
      let found = null;
      const last = parts[parts.length - 1];
      walk(this, (node) => {
        if (found) return;
        if (!matchesSel(node, last) && !(last.indexOf('[') >= 0 && matchAttrSel(node, last))) return;
        if (parts.length === 1) { found = node; return; }
        let p = node.parentElement;
        for (let i = parts.length - 2; i >= 0 && p; i--) {
          while (p && !matchesSel(p, parts[i]) && !matchAttrSel(p, parts[i])) p = p.parentElement;
          if (!p) return;
          p = p.parentElement;
        }
        found = node;
      });
      return found;
    },
    querySelectorAll(sel) {
      const out = [];
      const parts = String(sel).trim().split(/\s+/);
      const last = parts[parts.length - 1];
      walk(this, (node) => {
        if (!matchesSel(node, last) && !matchAttrSel(node, last)) return;
        if (parts.length > 1) {
          let p = node.parentElement;
          let ok = true;
          for (let i = parts.length - 2; i >= 0; i--) {
            while (p && !matchesSel(p, parts[i]) && !matchAttrSel(p, parts[i])) p = p.parentElement;
            if (!p) { ok = false; break; }
            p = p.parentElement;
          }
          if (!ok) return;
        }
        out.push(node);
      });
      return out;
    },
    addEventListener(type, fn) { (this._listeners[type] || (this._listeners[type] = [])).push(fn); },
    dispatchEvent(ev) {
      ev.target = ev.target || this;
      (this._listeners[ev.type] || []).forEach((fn) => fn(ev));
      return true;
    },
    focus() {
      const prev = doc.activeElement;
      if (prev && prev !== this) {
        doc.activeElement = doc.body;
        prev.dispatchEvent({ type: 'focusout', target: prev, bubbles: true });
        let n = prev.parentElement;
        while (n) { n.dispatchEvent({ type: 'focusout', target: prev, bubbles: true }); n = n.parentElement; }
      }
      doc.activeElement = this;
      this.dispatchEvent({ type: 'focusin', target: this, bubbles: true });
      let n = this.parentElement;
      while (n) { n.dispatchEvent({ type: 'focusin', target: this, bubbles: true }); n = n.parentElement; }
    },
    select() {},
    setSelectionRange() {},
    getBoundingClientRect() {
      return { top: 400, bottom: 444, left: 0, right: 300, width: 300, height: 44 };
    }
  };
  el.classList = makeClassList(el);
  return el;
}

function matchAttrSel(el, sel) {
  const m = /^\.([A-Za-z0-9_-]+)\[([^=\]]+)="([^"]*)"\]$/.exec(sel);
  if (!m) return false;
  return el.classList.contains(m[1]) && el.getAttribute(m[2]) === m[3];
}

function makeDoc() {
  const doc = {
    _ids: {},
    readyState: 'complete',
    activeElement: null,
    _listeners: {},
    createElement(tag) { return makeEl(doc, tag); },
    getElementById(id) { return doc._ids[id] || null; },
    addEventListener(type, fn, opts) {
      (doc._listeners[type] || (doc._listeners[type] = [])).push({ fn, opts });
    },
    querySelector(sel) { return doc.documentElement.querySelector(sel); },
    querySelectorAll(sel) { return doc.documentElement.querySelectorAll(sel); }
  };
  doc.documentElement = makeEl(doc, 'html');
  doc.body = makeEl(doc, 'body');
  doc.documentElement.appendChild(doc.body);
  doc.scrollingElement = doc.documentElement;
  doc.activeElement = doc.body;
  doc.documentElement.style = {
    paddingBottom: '',
    setProperty() {},
    removeProperty() {},
    getPropertyValue() { return ''; }
  };
  return doc;
}

function add(doc, parent, tag, id, cls) {
  const el = doc.createElement(tag);
  if (id) el.setAttribute('id', id);
  if (cls) el.className = cls;
  parent.appendChild(el);
  return el;
}

function bootCastles() {
  const doc = makeDoc();
  const view = add(doc, doc.body, 'div', 'view-active', 'view active');
  const shell = add(doc, view, 'div', 'btc-shell', 'btc-shell');
  const body = add(doc, shell, 'div', null, 'btc-body');
  add(doc, body, 'div', 'btc-castle-tabs', 'btc-tabs');
  add(doc, body, 'h2', 'btc-castle-title');
  add(doc, body, 'p', 'btc-builders');
  add(doc, body, 'strong', 'btc-castle-score');
  add(doc, body, 'strong', 'btc-castle-total');
  add(doc, body, 'p', 'btc-msg');
  add(doc, body, 'div', 'btc-rows', 'btc-rows');
  add(doc, body, 'ol', 'btc-standings');
  add(doc, body, 'div', 'btc-scan-auth');
  add(doc, body, 'div', 'btc-scan-sheet');
  add(doc, body, 'input', 'btc-scan-file');
  add(doc, body, 'button', 'btc-scan-btn');
  add(doc, body, 'button', 'btc-scan-apply');
  add(doc, body, 'button', 'btc-scan-cancel');
  add(doc, body, 'div', 'btc-scan-scrim');
  add(doc, body, 'div', 'btc-scan-rows');
  add(doc, body, 'div', 'btc-scan-tiles');
  add(doc, body, 'div', 'btc-scan-counts');
  add(doc, body, 'img', 'btc-scan-thumb');
  add(doc, body, 'div', 'btc-scan-conf');
  add(doc, body, 'div', 'btc-scan-total');
  add(doc, body, 'div', 'btc-scan-status');
  add(doc, body, 'div', 'btc-scan-warn');

  let game = BTC.createGame(['Rand', 'Audrey', 'Sam', 'Mia']).state;
  const win = {
    document: doc,
    BetweenTwoCastlesLogic: BTC,
    ScoreTracker: {
      getState() {
        return { currentGame: { type: 'betweentwocastles', btc: game } };
      }
    },
    BetweenTwoCastlesEngineSync(next) { game = next; }
  };
  win.window = win;
  vm.runInNewContext(read('v3/betweentwocastles.js'), win);
  win.BetweenTwoCastlesUI.render();
  return { doc, win, getGame: () => game, setGame: (s) => { game = s; } };
}

t('Between Two Castles renderRows reuses input nodes when row keys still match', () => {
  const ui = read('v3/betweentwocastles.js');
  assert.match(ui, /function renderRows\(/);
  assert.match(ui, /paintRowValues\(s, A\)/);
  assert.ok(!/if \(typingDirect\(\) && host\.querySelector\('\.btc-row'\)\)/.test(ui),
    'renderRows must reuse nodes whenever the active row keys match, including the focusout gap');
});

t('tapping from Row 1 into Row 2 keeps the same input nodes and focus', () => {
  const env = bootCastles();
  const host = env.doc.getElementById('btc-rows');
  const rows = host.querySelectorAll('.btc-row');
  assert.ok(rows.length >= 2, 'expected castle rows');
  const first = rows[0].querySelector('.btc-val');
  const second = rows[1].querySelector('.btc-val');
  const firstNode = first;
  const secondNode = second;
  first.focus();
  first.value = '7';
  host.dispatchEvent({ type: 'input', target: first });
  second.focus();
  assert.ok(host.querySelectorAll('.btc-row')[0].querySelector('.btc-val') === firstNode,
    'Row 1 input was replaced during the row-to-row tap');
  assert.ok(host.querySelectorAll('.btc-row')[1].querySelector('.btc-val') === secondNode,
    'Row 2 input was replaced during the row-to-row tap');
  assert.ok(env.doc.activeElement === secondNode, 'focus dropped off Row 2 after the tap');
  env.win.BetweenTwoCastlesUI.render();
  const kept = host.querySelectorAll('.btc-val')[1];
  assert.ok(kept === secondNode, 'Row 2 input was replaced by a later render');
  assert.ok(env.doc.activeElement === secondNode, 'focus dropped off Row 2 after render');
});

t('render during the focusout gap does not wipe castle score inputs', () => {
  const env = bootCastles();
  const host = env.doc.getElementById('btc-rows');
  const inputs = host.querySelectorAll('.btc-val');
  const snapshot = inputs.slice();
  inputs[0].focus();
  inputs[0].value = '4';
  env.doc.activeElement = env.doc.body;
  host.dispatchEvent({ type: 'focusout', target: inputs[0] });
  env.win.BetweenTwoCastlesUI.render();
  const after = host.querySelectorAll('.btc-val');
  assert.strictEqual(after.length, snapshot.length);
  after.forEach((input, i) => {
    assert.ok(input === snapshot[i], 'input ' + i + ' was destroyed while no score field was focused');
  });
});

t('castle row list rebuilds only when the active row keys change', () => {
  const env = bootCastles();
  const host = env.doc.getElementById('btc-rows');
  const before = host.querySelectorAll('.btc-row').map((r) => r.dataset.key).join(',');
  const first = host.querySelector('.btc-val');
  const game = env.getGame();
  env.setGame(Object.assign({}, game, { includeSecrets: false, selectedCastle: 0 }));
  env.win.BetweenTwoCastlesUI.render();
  const afterKeys = host.querySelectorAll('.btc-row').map((r) => r.dataset.key).join(',');
  assert.notStrictEqual(afterKeys, before, 'secrets-off edition should change the active row list');
  assert.ok(host.querySelector('.btc-val') !== first, 'row list change should rebuild inputs');
});

t('ios_kb_clearance.js has no 120ms setInterval yank-back', () => {
  const js = read('v3/ios_kb_clearance.js');
  assert.ok(!/setInterval\s*\(/.test(js), 'keyboard clearance must not poll with setInterval');
  assert.ok(!/startWatch/.test(js) && !/stopWatch/.test(js), 'startWatch/stopWatch polling must be removed');
});

t('ios_kb_clearance.js never restores a stale scroll position', () => {
  const js = read('v3/ios_kb_clearance.js');
  assert.ok(!/function restoreScroll\(/.test(js), 'restoreScroll snap-back must be removed');
  assert.ok(!/scrollTo\(\s*0\s*,\s*snap\.win/.test(js), 'endSession must not jump window.scrollTo back to a snapshot');
  assert.ok(!/item\.el\.scrollTop\s*=\s*item\.top/.test(js), 'endSession must not restore stale element scrollTop');
});

t('visualViewport.scroll does not call reveal or apply', () => {
  const js = read('v3/ios_kb_clearance.js');
  assert.ok(!/visualViewport\.addEventListener\(\s*['"]scroll['"]\s*,\s*apply\s*\)/.test(js),
    'visualViewport.scroll must not run apply/reveal');
  assert.ok(!/visualViewport\.addEventListener\(\s*['"]scroll['"]/.test(js) ||
    /visualViewport\.addEventListener\(\s*['"]scroll['"]\s*,\s*function[^{]*\{[^}]*setVars/.test(js),
    'if visualViewport.scroll is observed, it may update CSS vars only');
});

t('inner-scroll games pad only the focused field scroll parent', () => {
  const js = read('v3/ios_kb_clearance.js');
  assert.match(js, /scrollParent\(\s*field\s*\)/);
  assert.match(js, /padScroller\(\s*scroller\s*,\s*vp\.inset\s*\)/);
  assert.ok(!/padScroller\(\s*doc\.getElementById\(\s*['"]view-active['"]\s*\)/.test(js),
    'must not also pad #view-active when an inner scroller is handling the field');
  assert.ok(!/padScroller\(\s*doc\.scrollingElement/.test(js),
    'must not also pad document.scrollingElement on top of the inner scroller');
});

t('keyboard CSS does not blanket-pad #view-active over an inner scroller', () => {
  const css = read('v3/ios_kb_clearance.css');
  const block = css.match(/html\.tt-vv-kb #view-social,\s*html\.tt-vv-kb #view-history,\s*html\.tt-vv-kb #setup-screen\s*\{[^}]+\}/);
  assert.ok(block, 'shared view keyboard padding rule missing');
  assert.ok(!/#view-active/.test(block[0]), '#view-active must not get blanket keyboard padding');
  assert.ok(!/html\.tt-vv-kb #view-active\.view\.active\s*\{[^}]*padding-bottom/.test(css),
    '#view-active.view.active must not receive blanket padding-bottom');
});

function bootClearance(opts) {
  opts = opts || {};
  const doc = makeDoc();
  const view = add(doc, doc.body, 'div', 'view-active', 'view active');
  view.style.paddingBottom = '';
  const inner = add(doc, view, 'div', null, 'btc-body');
  inner.scrollHeight = 900;
  inner.clientHeight = 400;
  const field = add(doc, inner, 'input', 'btc-score');
  field.type = 'text';
  field.className = 'btc-val';
  const join = add(doc, doc.body, 'div', 'v102-join-sheet');
  join.setAttribute('role', 'dialog');
  join.getBoundingClientRect = () => ({ top: 200, bottom: 800, left: 0, right: 402, width: 402, height: 600 });
  const joinField = add(doc, join, 'input', 'v102-join-code');
  joinField.type = 'text';
  add(doc, join, 'button', 'v102-join-go');

  const intervals = [];
  const timeouts = [];
  const scrolls = [];
  const vvListeners = { resize: [], scroll: [] };
  let vvHeight = opts.vvHeight == null ? 874 : opts.vvHeight;
  const win = {
    document: doc,
    innerHeight: 874,
    innerWidth: 402,
    scrollY: opts.scrollY || 120,
    scrollTo(x, y) { scrolls.push({ x, y }); win.scrollY = y; },
    getComputedStyle(el) {
      const overflowY = (el && el.classList && el.classList.contains('btc-body')) ? 'auto'
        : (el && el.id === 'view-active') ? 'hidden' : 'visible';
      const position = (el && el.id === 'v102-join-sheet') ? 'fixed' : 'static';
      return {
        overflowY,
        overflow: overflowY,
        position,
        getPropertyValue() { return '0px'; }
      };
    },
    setInterval(fn, ms) { const id = { fn, ms }; intervals.push(id); return id; },
    clearInterval(id) {
      const i = intervals.indexOf(id);
      if (i >= 0) intervals.splice(i, 1);
    },
    setTimeout(fn, ms) { const id = { fn, ms }; timeouts.push(id); return id; },
    clearTimeout(id) {
      const i = timeouts.indexOf(id);
      if (i >= 0) timeouts.splice(i, 1);
    },
    requestAnimationFrame(fn) { fn(); return 1; },
    addEventListener() {},
    visualViewport: {
      height: vvHeight,
      offsetTop: 0,
      addEventListener(type, fn) { (vvListeners[type] || (vvListeners[type] = [])).push(fn); },
      fire(type) { (vvListeners[type] || []).forEach((fn) => fn()); }
    },
    showView(v) { win._shown = v; }
  };
  win.window = win;
  doc.defaultView = win;
  vm.runInNewContext(read('v3/ios_kb_clearance.js'), win);
  return { doc, win, field, inner, view, join, joinField, intervals, timeouts, scrolls, vvListeners };
}

t('focusing a field does not start a 120ms apply interval', () => {
  const env = bootClearance({ vvHeight: 500 });
  env.doc.activeElement = env.field;
  env.doc._listeners.focusin.forEach((h) => h.fn({ type: 'focusin', target: env.field }));
  env.win.TallyItKbClearance.apply();
  assert.strictEqual(env.intervals.length, 0, 'setInterval watch started');
});

t('ending a keyboard session does not snap scroll back', () => {
  const env = bootClearance({ vvHeight: 500, scrollY: 80 });
  env.inner.scrollTop = 40;
  env.doc.activeElement = env.field;
  env.win.TallyItKbClearance.apply();
  env.win.scrollY = 220;
  env.inner.scrollTop = 180;
  env.doc.activeElement = env.doc.body;
  env.win.visualViewport.height = 874;
  env.win.TallyItKbClearance.apply();
  assert.ok(!env.scrolls.some((s) => s.y === 80), 'window jumped back to the stale snapshot');
  assert.strictEqual(env.inner.scrollTop, 180, 'inner scroller snapped back to the stale snapshot');
});

t('visualViewport.scroll does not re-reveal or yank the focused field', () => {
  const env = bootClearance({ vvHeight: 500 });
  env.doc.activeElement = env.field;
  env.win.TallyItKbClearance.apply();
  const before = env.inner.scrollTop;
  env.inner.scrollTop = before + 60;
  env.win.visualViewport.fire('scroll');
  assert.strictEqual(env.inner.scrollTop, before + 60, 'visualViewport.scroll yanked the inner scroller');
});

t('inner .btc-body scroller is padded without padding #view-active', () => {
  const env = bootClearance({ vvHeight: 500 });
  env.doc.activeElement = env.field;
  env.win.TallyItKbClearance.apply();
  assert.strictEqual(env.inner.getAttribute('data-tt-kb-pad'), '1', 'inner scroller was not padded');
  assert.ok(!env.view.getAttribute('data-tt-kb-pad'), '#view-active was padded as a second scroll track');
  assert.ok(!env.doc.documentElement.getAttribute('data-tt-kb-pad'), 'documentElement was padded as a second scroll track');
});

t('Join a Live Table sheet still lifts above the keyboard', () => {
  const env = bootClearance({ vvHeight: 500 });
  env.doc.activeElement = env.joinField;
  env.win.TallyItKbClearance.apply();
  assert.strictEqual(env.join.getAttribute('data-tt-kb-lift'), '1', 'join sheet was not lifted');
  assert.ok(env.doc.documentElement.classList.contains('tt-vv-kb'));
});

t('showView ends the keyboard session so stale timers cannot fire after navigation', () => {
  const js = read('v3/ios_kb_clearance.js');
  assert.match(js, /showView/);
  const env = bootClearance({ vvHeight: 500 });
  env.doc.activeElement = env.field;
  env.doc._listeners.focusin.forEach((h) => h.fn({ type: 'focusin', target: env.field }));
  env.win.TallyItKbClearance.apply();
  assert.ok(env.doc.documentElement.classList.contains('tt-vv-kb'));
  env.win.showView('new');
  assert.ok(!env.doc.documentElement.classList.contains('tt-vv-kb'), 'keyboard session stayed open after showView');
});

t('built page ships the row-reuse and clearance fixes', () => {
  const html = read('game_tracker.html');
  assert.ok(!/setInterval\(apply, 120\)/.test(html), 'built page still polls keyboard clearance');
  assert.ok(!/function restoreScroll\(/.test(html), 'built page still restores stale scroll');
  assert.match(html, /function sameActiveRows\(/);
  assert.match(html, /padScroller\(\s*scroller\s*,\s*vp\.inset\s*\)/);
});

t('phone keyboard-open CSS does not clamp padded .btc-body to 12px', () => {
  const css = read('v3/ios_keyboard.css');
  const html = read('game_tracker.html');
  for (const src of [css, html]) {
    assert.ok(!/html body\.tt-kb-open \.btc-body,\s*html body\.tt-kb-open \.az-body/.test(src),
      'unconditional .btc-body 12px !important override still present');
    assert.match(src, /\.btc-body:not\(\[data-tt-kb-pad\]\)/);
  }
  const pad = read('v3/ios_kb_clearance.css');
  assert.match(pad, /html\.tt-vv-kb \[data-tt-kb-pad="1"\][\s\S]*padding-bottom:\s*calc\(var\(--tt-kb-inset\) \+ 24px\)\s*!important/);
});

t('keyboard pad uses important inline padding so fill-space CSS cannot win', () => {
  const js = read('v3/ios_kb_clearance.js');
  assert.match(js, /setProperty\(\s*['"]padding-bottom['"][\s\S]*['"]important['"]\s*\)/);
});

t('browser focus scroll is not treated as a manual user scroll', () => {
  const js = read('v3/ios_kb_clearance.js');
  assert.ok(!/addEventListener\(\s*['"]scroll['"]\s*,\s*markUserMoved/.test(js),
    'generic scroll events still mark a manual user scroll');
  assert.match(js, /touchmove/);
  assert.match(js, /wheel/);
  assert.match(js, /pointerdown|pointermove/);
  assert.match(js, /350/);
});

t('focusin still reveals after a browser-initiated scroll-into-view', () => {
  const env = bootClearance({ vvHeight: 504 });
  env.field.getBoundingClientRect = () => ({ top: 500, bottom: 544, left: 0, right: 300, width: 300, height: 44 });
  env.doc.activeElement = env.field;
  env.doc._listeners.focusin.forEach((h) => h.fn({ type: 'focusin', target: env.field }));
  if (env.doc._listeners.scroll) {
    env.doc._listeners.scroll.forEach((h) => h.fn({ type: 'scroll', target: env.inner }));
  }
  const before = env.inner.scrollTop;
  env.win.TallyItKbClearance.apply();
  assert.ok(env.inner.scrollTop > before, 'reveal skipped after the browser focus scroll');
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

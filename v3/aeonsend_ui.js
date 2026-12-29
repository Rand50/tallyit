/* Aeon's End UI (window.AeonsEndUI). D1 "Gravehold Siege", approved by Rand on Dec 5, 2026 (mockups: /workspace/aeons-end-mockups/round2).
   Renders the Setup steps (#ae-step1 + #ae-setup inside #setup-screen.setup-theme-aeonsend) and the score screen (#ae-board inside #view-active).
   Logic: Scoring's window.AeonsEndLogic (v3/aeonsend/CONTRACT.md). The open game IS the contract state: the engine creates it at Start,
   finishes it on Log and owns dock Undo. The UI calls contract functions only, writes each result back into the open game and saves it
   the way the engine does (TallyItSessions.saveCurrentSession). Setup cards read createGame previews, so no catalog is copied here.
   Start: the engine reads AeonsEndUI.pending() ({ mages: { [player]: mageId }, nemesis: nemesisId, difficulty }) and calls createGame(picks) (cb46e85);
   Start stays disabled until every pick is made. Turn flow: End turn = endTurn (strike, reshuffle, deck cleared; state.phase 'ended'), then Draw.
   Once an outcome is set every tracker locks (Undo reopens it) and a line under the banner points to Log in the dock.
   The win/lose row is declareOutcome; the automatic outcomes carry their reason code (aeonsend.outcomeReason).
   Engine contact points (all public): ScoreTracker.getState(), window.TallyItSessions, window.TallyDockUndo.notify.
   Animations: transform and opacity only, finite, all off under prefers-reduced-motion (aeonsend.css). Zero emoji. */
(function (global) {
  'use strict';
  var doc = global.document;
  var KEY = 'aeonsend';
  var ART = 'assets/aeonsend/';
  var M = '\u2212', ROM = ['I', 'II', 'III', 'IV'];
  function api() { return global.AeonsEndLogic || null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel, root) { return (root || doc).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }
  function list(c) { return Array.isArray(c) ? c : c ? Object.keys(c).map(function (k) { return c[k]; }) : []; }

  // Presentation only (D1): art key, accent, portrait focus, ambient particles, counter wording. Numbers come from the logic module.
  var LOOK = {
    'Rageborne':          { key: 'rageborne', accent: '#ff6a3d', fx: 'ember', pos: '50% 30%' },
    'Carapace Queen':     { key: 'carapace',  accent: '#e9b44c', fx: 'spore', pos: '50% 22%' },
    'Crooked Mask':       { key: 'mask',      accent: '#b48cff', fx: 'mist',  pos: '50% 22%' },
    'Prince of Gluttons': { key: 'gluttons',  accent: '#9be36a', fx: 'mote',  pos: '50% 30%' },
    'Umbra Titan':        { key: 'umbra',     accent: '#5fe0e6', fx: 'star',  pos: '50% 30%' },
    'Maggoth':            { key: 'maggoth',   accent: '#6fd6c2', fx: 'spore', pos: '45% 30%' }
  };
  // the one P0 counter per nemesis (key in state.aeonsend.counters; Maggoth's nest is the contract's nest mat, placeNest / damageNest)
  var CTR = {
    'Rageborne':          { key: 'fury',           label: 'Fury',       note: 'Strikes at 4' },
    'Carapace Queen':     { key: 'husks',          label: 'Husks',      note: 'Lose at 13+', max: 15 },
    'Crooked Mask':       { key: 'corruptionDeck', label: 'Corruption', note: 'of 11 left', max: 11 },
    'Prince of Gluttons': { key: 'devoured',       label: 'Devoured',   note: 'Cards eaten' },
    'Umbra Titan':        { key: 'tokens',         label: 'Tokens',     note: 'Lose at 0' },
    'Maggoth':            { key: 'nest',           label: 'Nest',       note: 'Top row full = lose', nest: true }
  };
  var MAGE_ART = ['adelheim', 'brama', 'jian', 'kadir', 'lash', 'mist', 'phaedraxa', 'xaxos'];
  function artKey(name) { return String(name || '').toLowerCase().replace(/[^a-z]/g, ''); }
  function nemLook(name) { return LOOK[name] || LOOK.Rageborne; }
  var I = {
    wall: '<svg class="ae-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20V9h3V6h3v3h2V6h3v3h2V6h3v3h3v11z"/><path d="M10 20v-4a2 2 0 0 1 4 0v4"/></svg>',
    heart: '<svg class="ae-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
    plus: '<svg class="ae-ico" viewBox="0 0 24 24" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    minus: '<svg class="ae-ico" viewBox="0 0 24 24" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    draw: '<svg class="ae-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="3" width="12" height="16" rx="2"/><path d="M9 21h8a2 2 0 0 0 2-2V7"/></svg>',
    check: '<svg class="ae-ico" viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>'
  };
  var ROT = { R: 0, D: 90, L: 180, U: 270 };
  // outcome copy by reason code (CONTRACT: meta.aeonsend.outcomeReason). Unknown codes fall back to the result.
  var REASON = {
    nemesis_hp_zero: function (N) { return N + ' falls. Gravehold stands.'; },
    nemesis_deck_cleared: function (N) { return N + '\u2019s deck is spent. Gravehold stands.'; },
    nemesis_special_win: function (N) { return 'Mages win against ' + N + '.'; },
    gravehold_zero: function () { return 'Gravehold has fallen.'; },
    all_exhausted: function () { return 'Every mage is exhausted. Gravehold has fallen.'; },
    carapace_swarm: function () { return 'The swarm overruns Gravehold.'; },
    maggoth_top_row: function () { return 'The nest fills its top row. Gravehold has fallen.'; },
    umbra_tokens: function () { return 'The last token is gone. Gravehold has fallen.'; },
    fenrix_claw_deck: function () { return 'Fenrix\u2019s claw deck is empty, so the mages lose.'; },
    bladius_cannot_draw: function () { return 'Bladius cannot draw a card, so the mages lose.'; },
    manual_players: function (N) { return 'Mages win against ' + N + '.'; },
    manual_nemesis: function (N) { return N + ' wins.'; },
    players: function (N) { return 'Mages win against ' + N + '.'; },
    nemesis: function (N) { return N + ' wins.'; }
  };
  function reasonText(res, N) {
    var f = REASON[res.code] || (res.code === 'manual' ? REASON['manual_' + res.result] : null) || REASON[res.result];
    return f(N);
  }


  // ---------------- catalog previews (contract only: createGame on a scratch seat) ----------------
  var cache = { mages: null, nems: null };
  function mageCards() {
    if (cache.mages) return cache.mages; var A = api(); if (!A) return [];
    var nem0 = (list(A.NEMESES)[0] || {}).name;
    cache.mages = list(A.MAGES).map(function (m) { return m && m.name; }).filter(function (n) { return MAGE_ART.indexOf(artKey(n)) >= 0; }).map(function (n) {
      var r = A.createGame([{ name: 'Seat', mage: n }], { mages: [n], nemesis: nem0 }); var x = r && r.ok && r.state.aeonsend.mages[0];
      var src = list(A.MAGES).filter(function (m) { return m && m.name === n; })[0] || {};
      return x ? { key: artKey(n), id: src.id || n, name: n, ability: x.ability, charges: x.chargesMax, breaches: x.breaches } : null;
    }).filter(Boolean);
    return cache.mages;
  }
  function nemCards() {
    if (cache.nems) return cache.nems; var A = api(); if (!A) return []; var mg = (mageCards()[0] || {}).name;
    cache.nems = list(A.NEMESES).map(function (n) { return n && n.name; }).filter(function (n) { return !!LOOK[n]; }).map(function (n) {
      var r = A.createGame([{ name: 'Seat', mage: mg }], { mages: [mg], nemesis: n }); var x = r && r.ok && r.state.aeonsend;
      var src = list(A.NEMESES).filter(function (q) { return q && q.name === n; })[0] || {};
      return x ? { key: LOOK[n].key, id: src.id || n, name: n, set: x.nemesis.set, hp: x.nemesis.hpStart } : null;
    }).filter(Boolean);
    return cache.nems;
  }
  function mageByKey(k) { return mageCards().filter(function (m) { return m.key === k; })[0] || null; }
  function nemByKey(k) { return nemCards().filter(function (n) { return n.key === k; })[0] || null; }

  // ---------------- state <-> open game ----------------
  // S: the open game (contract state, engine-owned object). X: S.aeonsend.
  // doom: seat whose next hit exhausts them; the table picks the breach to destroy (damageMage opts.destroySlot).
  var S = null, X = null, doom = null, gameId = null, fx = null;
  function openGame() { var st = global.ScoreTracker && global.ScoreTracker.getState ? global.ScoreTracker.getState() : null; return st && st.currentGame && st.currentGame.type === KEY ? st.currentGame : null; }
  function result() { var o = api().outcome(S); return o.over ? { result: o.result, reason: o.reason, code: (S.aeonsend && S.aeonsend.outcomeReason) || o.detail || o.reason } : null; }
  function save(g) {
    try { var T = global.TallyItSessions; if (T && T.saveCurrentSession) T.saveCurrentSession(g); else global.localStorage.setItem('gst_active', JSON.stringify(g)); } catch (_) {}
  }
  // write a contract result back into the engine's open game object (same in-place swap as the engine's own dock Undo)
  function adopt(next) {
    var g = openGame(); if (!g || !next) return null;
    Object.keys(g).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(next, k)) delete g[k]; });
    Object.assign(g, next); save(g);
    S = g; X = g.aeonsend; return g;
  }
  var note = null; // one-line notice after End turn (strike, reshuffle); cleared by the next action
  function commit(r, effect, msg) {
    if (!r || !r.ok || !r.state) return false;
    var was = !!result(); if (!adopt(r.state)) return false;
    fx = effect || null; doom = null; note = msg || null;
    if (!was && result()) fx = 'result';
    render();
    if (global.TallyDockUndo) global.TallyDockUndo.notify(KEY);
    return true;
  }
  function ensure(g) {
    var A = api(); if (!A || !g || !g.aeonsend) return null;
    if (gameId !== g.id) {
      gameId = g.id; doom = null;
      resetSetup();
    }
    var cur = openGame() || g; S = cur; X = cur.aeonsend;
    return S;
  }

  // ---------------- pieces ----------------
  function btn(t, aria, cls, act, extra) { return '<button type="button" class="ae-b ' + (cls || '') + '" aria-label="' + esc(aria) + '" data-act="' + act + '"' + (extra || '') + '>' + t + '</button>'; }
  function breach(b, i, who, small) {
    var n = ROM[i];
    if (b.status === 'none') return '<span class="ae-br is-none"' + (small ? ' aria-hidden="true"' : ' role="img" aria-label="' + esc(who) + ' has no breach ' + n + '"') + '><svg viewBox="0 0 44 44" aria-hidden="true"><circle class="br-none" cx="22" cy="22" r="13"/></svg></span>';
    var open = b.status === 'open', des = b.status === 'destroyed', foc = !!b.focusedThisTurn;
    var svg = '<svg viewBox="0 0 44 44" aria-hidden="true">' +
      (open ? '<circle class="br-halo" cx="22" cy="22" r="20"/><g class="br-spin"><circle class="br-dash" cx="22" cy="22" r="18"/></g><circle class="br-open" cx="22" cy="22" r="14"/><circle class="br-core" cx="22" cy="22" r="8"/>'
        : des ? '<circle class="br-des" cx="22" cy="22" r="14"/><path class="br-x" d="M15 15l14 14M29 15 15 29"/>'
        : (foc ? '<circle class="br-foc" cx="22" cy="22" r="20"/>' : '') + '<circle class="br-shut" cx="22" cy="22" r="15"/><g class="br-q" style="transform:rotate(' + ROT[b.orient] + 'deg)"><path d="M22 22 L31.83 12.17 A13.9 13.9 0 0 1 31.83 31.83 Z"/></g>') +
      '<text x="22" y="26.5" class="br-n">' + n + '</text></svg>';
    if (small) return '<span class="ae-br is-' + (open ? 'open' : 'closed') + '" aria-hidden="true">' + svg + '</span>';
    return { svg: svg, open: open, des: des, foc: foc };
  }
  function isLive(b) { return b.status === 'open' || b.status === 'closed'; }
  function breachBtn(m, b, i) {
    var r = breach(b, i, m.name, false);
    if (typeof r === 'string') return r;
    var dm = doom === m.seat;
    var side = { R: 'right', D: 'down', L: 'left', U: 'up' }[b.orient];
    var lab = m.name + ' breach ' + ROM[i] + (r.open ? ', open' : r.des ? ', destroyed' : ', closed, yellow side ' + side + (r.foc ? ', focused this turn' : ''));
    if (dm && isLive(b)) lab += '. Tap to destroy it.';
    else if (b.status === 'closed' && !result()) lab += '. Tap to focus, hold to open.';
    var live = result() ? false : dm ? isLive(b) : b.status === 'closed';
    return '<button type="button" class="ae-br is-' + (r.open ? 'open' : r.des ? 'destroyed' : 'closed') + (r.foc ? ' is-focused' : '') + (dm && live ? ' is-doomed' : '') + '"' +
      ' data-act="breach" data-seat="' + m.seat + '" data-slot="' + i + '" aria-label="' + esc(lab) + '"' + (live ? '' : ' aria-disabled="true"') + '>' + r.svg + '</button>';
  }
  function pips(n, max) { var s = ''; for (var i = 0; i < max; i++) s += '<i class="' + (i < n ? 'on' : '') + '"></i>'; return '<span class="ae-pips" aria-hidden="true">' + s + '</span>'; }
  function particles(kind, n) {
    var s = ''; for (var i = 0; i < n; i++) {
      var x = (i * 37 + 11) % 100, d = 4.5 + (i * 7 % 6) * 0.8, dl = -((i * 13) % 9) * 0.55, sz = 2 + (i % 3);
      s += '<i class="ae-p" style="left:' + x + '%;bottom:' + ((i * 17) % 45) + '%;width:' + sz + 'px;height:' + sz + 'px;--d:' + d.toFixed(1) + 's;--dl:' + dl.toFixed(2) + 's"></i>';
    } return '<div class="ae-fx fx-' + kind + '" aria-hidden="true">' + s + '</div>';
  }
  function seatName(k) { var m = X.mages[k - 1]; return m ? m.name : ''; }
  var chooser = false, chooserErr = '';
  // correction card for a seat (or the nemesis): the card id from the contract's deck that would have given this turn
  function cardFor(seat) {
    var n = X.mages.length, top = X.discard[X.discard.length - 1] || '';
    if (!seat) return [/^N/.test(top) ? top : 'N1', 'N2'].map(function (id) { return { id: id }; });
    if (n <= 1) return [{ id: 'P1' }];
    if (n <= 3) return [{ id: 'P' + seat }, { id: 'W' }];
    var pre = seat <= 2 ? '12' : '34'; return [{ id: pre + 'a', seat: seat }, { id: pre + 'b', seat: seat }];
  }
  function turnRow() {
    var N = X.nemesis.name, pend = X.pending || (X.current && X.current.kind === 'pending' ? X.current : null);
    if (pend || chooser) {
      var seats = pend ? pend.options : X.mages.map(function (m) { return m.seat; });
      var t = pend ? (/^12/.test(pend.card) ? '1/2' : '3/4') + ' card: who goes?' : chooserErr || 'Set whose turn it is';
      var chips = seats.map(function (k) { return '<button type="button" class="ae-chip" data-act="' + (pend ? 'choose' : 'override') + '" data-seat="' + k + '"' + (result() ? ' disabled' : '') + '>' + esc(seatName(k)) + '</button>'; }).join('') +
        (pend ? '' : '<button type="button" class="ae-chip is-nem" data-act="override" data-seat="0">Nemesis</button><button type="button" class="ae-chip is-ghost" data-act="override-cancel">Cancel</button>');
      return '<section class="ae-turn ae-turn-pick" aria-label="' + esc(t) + '"><p class="ae-tq">' + esc(t) + '</p><div class="ae-chips" role="group" aria-label="' + esc(t) + '">' + chips + '</div></section>';
    }
    var total = X.deck.length + X.discard.length, slots = '';
    for (var i = 0; i < total; i++) slots += '<i class="' + (i < X.discard.length ? 'used' : '') + '"></i>';
    var cur = X.current, card;
    if (!cur) card = '<span class="tc-k">Turn order</span><b>Draw to start</b>';
    else if (cur.kind === 'nemesis') card = '<span class="tc-k">Turn ' + X.turns.total + '</span><b>' + esc(N.length > 12 ? 'Nemesis' : N) + '</b>';
    else { var m = X.mages[cur.seat - 1]; card = '<span class="tc-k">Turn ' + X.turns.total + (cur.card === 'W' ? ' \u00b7 Wild' : '') + '</span><b>' + esc(m.name) + '</b><span class="tc-s">' + esc(m.player) + '</span>'; }
    var cls = 'ae-tcard' + (cur && cur.kind === 'nemesis' ? ' is-nem' : '') + (cur ? '' : ' is-idle');
    var left = X.deck.length ? X.deck.length + ' left' : 'Reshuffle next', over = !!result(), ending = needsEnd();
    return '<section class="ae-turn ae-turn-deck" aria-label="Turn order deck">' +
      '<button type="button" class="' + cls + '" data-act="chooser" aria-live="polite"' + (over ? ' disabled' : '') + ' aria-label="' + esc(cur ? 'Turn ' + X.turns.total + ': ' + (cur.kind === 'nemesis' ? 'the nemesis' : X.mages[cur.seat - 1].name) + (over ? '' : '. Tap to correct whose turn it is.') : 'No turn drawn yet') + '">' + card + '</button>' +
      '<div class="ae-tdeck"><span class="ae-tslots" aria-hidden="true">' + slots + '</span><span class="ae-tmeta"><span>Rd ' + (X.turnRound || 1) + ' \u00b7 ' + left + '</span><span>' + X.turns.nemesis + ' nem. turn' + (X.turns.nemesis === 1 ? '' : 's') + '</span></span></div>' +
      // phase goes back to 'turn' on any action after End turn (CONTRACT), so Draw stays offered next to End turn
      (over ? '' : (ending ? '<button type="button" class="ae-b ae-b-draw ae-b-end" data-act="endturn" aria-label="End turn ' + X.turns.total + '">' + I.check + 'End turn</button>' : '') +
        '<button type="button" class="ae-b ae-b-ic' + (ending ? ' ae-b-next' : ' ae-b-draw') + '" data-act="draw" aria-label="Draw the next turn order card">' + I.draw + '</button>') + '</section>' + (over ? '' : noteHTML());
  }
  // the turn on the table is over once End turn ran for it: state.phase 'ended' (CONTRACT; undo and resume keep it)
  function needsEnd() { return !!X.current && X.current.kind !== 'pending' && S.phase !== 'ended'; }
  function noteHTML() { return note ? '<p class="ae-note' + (note.strike ? ' is-strike' : '') + '" role="status">' + esc(note.text) + '</p>' : ''; }
  // nemesis deck: draws, what is in play, and the empty-deck rule. Clearing it with nothing in play ends the game (endTurn / drawNemesisCard).
  function ndeckHTML() {
    var D = X.nemesisDeck || { remaining: 0, start: 0 }, P = X.inPlay || { minions: 0, powers: 0 }, over = !!result(), empty = D.remaining <= 0;
    var kinds = [['attack', 'Attack'], ['minion', 'Minion'], ['power', 'Power']].map(function (k) {
      return '<button type="button" class="ae-chip" data-act="ndraw" data-kind="' + k[0] + '" aria-label="Draw a nemesis ' + k[0] + ' card"' + (over ? ' disabled' : '') + '>' + k[1] + '</button>'; }).join('');
    function inp(k, label, n) { return '<button type="button" class="ae-chip ae-chip-in" data-act="inplay" data-k="' + k + '" aria-label="' + label + ', ' + n + ' in play"' + (n <= 0 || over ? ' disabled' : '') + '><b>' + n + '</b>' + I.minus + '<span>' + label + '</span></button>'; }
    return '<section class="ae-nd" aria-label="Nemesis deck"><div class="ae-nd-h"><b>Nemesis deck</b><span>' + (empty ? 'Empty: the next draw unleashes' : D.remaining + ' of ' + D.start + ' left') + '</span></div><div class="ae-nd-d" role="group" aria-label="Draw a nemesis card">' + kinds + '</div>' +
      '<div class="ae-nd-p' + (P.minions || P.powers ? '' : ' is-empty') + '" role="group" aria-label="In play">' + inp('minions', 'Minion defeated', P.minions) + inp('powers', 'Power discarded', P.powers) +
      (X.nemesis.name === 'Carapace Queen' ? '<button type="button" class="ae-chip ae-chip-in ae-chip-sw" data-act="swarm" aria-label="Swarm: the husks act, at 13 or more Gravehold falls"' + (over ? ' disabled' : '') + '><span>Swarm</span></button>' : '') + '</div></section>';
  }
  function ctrDef() { return CTR[X.nemesis.name] || null; }
  function ctrVal(c) { if (!c) return 0; if (c.nest) return (X.nest || []).reduce(function (a, r) { return a + r.minions.length; }, 0); return +X.counters[c.key] || 0; }
  function heroUI() {
    var c = ctrDef(), k = c && c.key, v = ctrVal(c), N = X.nemesis.name, hp = X.nemesis.hp, max = X.nemesis.hpMax || X.nemesis.hpStart, res = result();
    var banner = res ? '<p class="ae-banner ' + (res.result === 'players' ? 'ae-win' : 'ae-lose') + '" role="status"><b>' + (res.result === 'players' ? 'Victory' : 'Defeat') + '</b><span>' + esc(reasonText(res, N)) + '</span></p><p class="ae-hint">Tap Finish and save below to record it. Undo reopens the game.</p>' : '';
    c = c || {};
    var ctr = k ? '<div class="ae-ctr" role="group" aria-label="' + esc(c.label) + '"><p><b>' + esc(c.label) + '</b><span>' + esc(c.note) + '</span></p><div class="ae-ctr-row">' +
          btn(I.minus, c.label + ' minus 1', 'ae-b-ic', 'ctr', ' data-d="-1"' + (v <= 0 || res ? ' disabled' : '')) + '<output class="ae-ctr-n" aria-live="polite">' + v + '</output>' +
          btn(I.plus, c.label + ' plus 1', 'ae-b-ic', 'ctr', ' data-d="1"' + ((typeof c.max === 'number' && v >= c.max) || res ? ' disabled' : '')) + '</div></div>' : '';
    return '<div class="ae-hero-top"><div class="ae-hero-txt"><p class="ae-kicker">' + esc(X.nemesis.set + ' \u00b7 ' + X.difficulty) + '</p><h1 class="ae-nem-name' + (N.length > 14 ? ' is-long' : '') + '">' + esc(N) + '</h1>' +
        '<p class="ae-hp"><span class="ae-hp-n">' + hp + '</span><span class="ae-hp-of">/ ' + X.nemesis.hpStart + '</span></p></div>' + ctr + '</div>' +
      '<div class="ae-hpbar" aria-hidden="true"><b style="transform:scaleX(' + (max ? hp / max : 0).toFixed(3) + ')"></b></div>' +
      (res ? banner : '<div class="ae-steps">' + btn(M + '5', 'Deal 5 damage to ' + N, 'is-n', 'hit', ' data-n="5"') + btn(M + '3', 'Deal 3 damage to ' + N, 'is-n', 'hit', ' data-n="3"') +
        btn(M + '1', 'Deal 1 damage to ' + N, 'is-n', 'hit', ' data-n="1"') + btn('+1', N + ' gains 1 life', 'is-q', 'hit', ' data-n="-1"' + (hp >= max ? ' disabled' : '')) + '</div>');
  }
  function ghUI() {
    var G = X.gravehold, res = result();
    return '<div class="ae-gh-l">' + I.wall + '<span>Gravehold</span></div><p class="ae-gh-n"><b>' + G.life + '</b><span>/ ' + G.start + '</span></p>' +
      '<div class="ae-gh-steps">' + btn(M + '1', 'Gravehold loses 1 life', 'is-g', 'gh', ' data-d="-1"' + (G.life <= 0 || res ? ' disabled' : '')) + btn('+1', 'Gravehold gains 1 life', 'is-q', 'gh', ' data-d="1"' + (G.life >= (G.max || G.start) || res ? ' disabled' : '')) + '</div>';
  }
  function magesUI() {
    var res = result();
    return X.mages.map(function (m) {
      var rd = !m.exhausted && m.charges >= m.chargesMax, now = X.current && X.current.kind === 'mage' && X.current.seat === m.seat, dm = doom === m.seat;
      var sub = dm ? 'Destroy which breach?' : m.exhausted ? m.player + ' \u00b7 Exhausted' : m.player + ' \u00b7 ' + (m.ability || '');
      return '<div class="ae-mage' + (m.exhausted ? ' is-ex' : '') + (dm ? ' is-destroy' : '') + (now ? ' is-now' : '') + '" data-seat="' + m.seat + '">' +
        '<div class="ae-m1"><img class="ae-av" src="' + ART + 'mage_' + artKey(m.name) + '.svg" alt="" decoding="async" />' +
          '<div class="ae-mn"><b>' + esc(m.name) + '</b><span>' + esc(sub) + '</span></div>' +
          '<div class="ae-life" role="group" aria-label="' + esc(m.name + ' life') + '">' + btn(I.minus, dm ? 'Cancel: ' + m.name + ' keeps 1 life' : m.name + ' loses 1 life', 'ae-b-ic' + (dm ? ' is-on' : ''), 'life', ' data-seat="' + m.seat + '" data-d="-1"' + (m.life <= 0 || res ? ' disabled' : '')) +
            '<output aria-live="polite">' + I.heart + '<b>' + m.life + '</b></output>' + btn(I.plus, m.name + ' gains 1 life', 'ae-b-ic', 'life', ' data-seat="' + m.seat + '" data-d="1"' + (m.exhausted || m.life >= m.lifeMax || res ? ' disabled' : '')) + '</div></div>' +
        '<div class="ae-m2"><div class="ae-brs">' + m.breaches.map(function (b, i) { return breachBtn(m, b, i); }).join('') + '</div>' +
          '<div class="ae-ch' + (rd ? ' is-ready' : '') + '">' + pips(m.charges, m.chargesMax) +
            (rd ? '<button type="button" class="ae-b ae-b-use" data-act="use" data-seat="' + m.seat + '" aria-label="Use ' + esc(m.ability || 'ability') + ', removes all charges"' + (res ? ' disabled' : '') + '>Use</button>'
                : btn(I.plus, m.name + ' gains a charge, ' + m.charges + ' of ' + m.chargesMax, 'ae-b-ic', 'charge', ' data-seat="' + m.seat + '"' + (m.exhausted || res ? ' disabled' : ''))) + '</div></div>' +
      '</div>';
    }).join('');
  }
  // the D1 win/lose row: the table calls it (declareOutcome); the automatic outcomes need no tap
  function resHTML() {
    if (result()) return '';
    return '<p class="ae-res-l">End the game</p><div class="ae-res-b"><button type="button" class="ae-rb" data-act="declare" data-r="players">' + I.check + 'Mages win</button>' +
      '<button type="button" class="ae-rb ae-rb-l" data-act="declare" data-r="nemesis">Mages lose</button></div>';
  }
  // ---------------- score screen ----------------
  var mountedNem = null;
  function shell() {
    var host = doc.getElementById('ae-shell'); if (!host) return null;
    var L = nemLook(X.nemesis.name), key = L.key;
    if (mountedNem !== key || !host.firstChild) {
      host.innerHTML = '<div id="ae-board" class="ae2" data-nem="' + key + '" style="--nem:' + L.accent + ';--nem-pos:' + L.pos + '">' +
        '<div class="ae-bg" aria-hidden="true"></div>' +
        '<section class="ae-hero" aria-label="Nemesis"><div class="ae-art" aria-hidden="true"><img class="ae-portrait" src="' + ART + 'nem_' + key + '.svg" alt="" decoding="async" /></div><div class="ae-scrim" aria-hidden="true"></div>' +
          particles(L.fx, 12) + '<div class="ae-flash" aria-hidden="true"></div><div class="ae-burst" aria-hidden="true"></div><div class="ae-hero-ui"></div></section>' +
        '<section class="ae-gh" aria-label="Gravehold"><div class="ae-gh-art" aria-hidden="true"></div><div class="ae-crack" aria-hidden="true"><svg viewBox="0 0 374 56" preserveAspectRatio="none"><path d="M120 0l14 18-9 10 18 12-6 16M240 56l-10-16 12-9-16-14 8-17"/></svg></div><div class="ae-gh-ui"></div></section>' +
        '<div class="ae-turn-slot"></div><div class="ae-nd-slot"></div><section class="ae-mages" aria-label="Mages"></section><section class="ae-res" aria-label="End the game"></section></div>';
      mountedNem = key;
    }
    return doc.getElementById('ae-board');
  }
  function render() {
    if (!S) return;
    var b = shell(); if (!b) return;
    var prevQ = {}; // breach rotations before this render, to animate the quarter turn
    $$('.ae-br .br-q', b).forEach(function (q) { var el = q.closest('.ae-br'); prevQ[el.dataset.seat + ':' + el.dataset.slot] = q.style.transform; });
    var res = result();
    b.classList.toggle('is-win', !!res && res.result === 'players'); b.classList.toggle('is-lose', !!res && res.result === 'nemesis');
    var hero = $('.ae-hero', b); hero.setAttribute('aria-label', X.nemesis.name + ', ' + X.nemesis.hp + ' of ' + X.nemesis.hpStart + ' life');
    $('.ae-hero-ui', b).innerHTML = heroUI();
    var gh = $('.ae-gh', b); gh.setAttribute('aria-label', 'Gravehold, ' + X.gravehold.life + ' of ' + X.gravehold.start + ' life');
    $('.ae-gh-ui', b).innerHTML = ghUI();
    $('.ae-turn-slot', b).innerHTML = turnRow();
    $('.ae-nd-slot', b).innerHTML = ndeckHTML();
    $('.ae-mages', b).innerHTML = magesUI();
    $('.ae-res', b).innerHTML = resHTML();
    play(b, prevQ);
  }
  function re(el, c) { if (!el) return; el.classList.remove(c); void el.offsetWidth; el.classList.add(c); }
  function play(b, prevQ) {
    var e = fx; fx = null; if (!e) return;
    if (e.indexOf('+') > 0) { e.split('+').forEach(function (x) { fx = x; play(b, prevQ); }); return; }
    if (e === 'strike') { re($('.ae-hero', b), 'is-strike'); re($('.ae-ctr-n', b), 'is-pop'); }
    else if (e === 'shuffle') re($('.ae-tdeck', b), 'is-shuffle');
    else if (e === 'result') { var h = $('.ae-hero', b); if (h && h.scrollIntoView) h.scrollIntoView({ block: 'nearest' }); }
    else if (e === 'hit') re($('.ae-hero', b), 'is-hit');
    else if (e === 'gh') re($('.ae-gh', b), 'is-hit');
    else if (e === 'reveal') re($('.ae-tcard', b), 'is-reveal');
    else if (e.indexOf('pop:') === 0) { var p = $$('.ae-mage[data-seat="' + e.slice(4) + '"] .ae-pips i.on', b).pop(); re(p, 'is-pop'); }
    else if (e.indexOf('br:') === 0) {
      var k = e.slice(3), el = $('.ae-br[data-seat="' + k.split(':')[0] + '"][data-slot="' + k.split(':')[1] + '"]', b); if (!el) return;
      var q = $('.br-q', el);
      if (q && prevQ[k]) { var to = q.style.transform; q.style.transition = 'none'; q.style.transform = prevQ[k]; void q.offsetWidth; q.style.transition = ''; q.style.transform = to; re(el, 'is-focus'); }
      else if (el.classList.contains('is-open')) re(el, 'is-opening');
    }
  }
  // tap and long-press handling (long-press a closed breach = open it now, RULES §3.3)
  var press = null;
  function onDown(ev) {
    var t = ev.target.closest && ev.target.closest('#ae-board .ae-br[data-act="breach"]'); if (!t || !S) return;
    var seat = +t.dataset.seat, slot = +t.dataset.slot, m = X.mages[seat - 1];
    if (result() || !m || doom === seat || m.breaches[slot].status !== 'closed') return;
    press = { el: t, fired: false, timer: global.setTimeout(function () { press.fired = true; commit(api().openBreach(S, seat, ROM[slot]), 'br:' + seat + ':' + slot); }, 550) };
  }
  function onUp() { if (press) { global.clearTimeout(press.timer); } }
  function onClick(ev) {
    var t = ev.target.closest && ev.target.closest('#ae-board [data-act]'); if (!t || !S || t.disabled || t.getAttribute('aria-disabled') === 'true') return;
    var A = api(), act = t.dataset.act, seat = +t.dataset.seat, n;
    if (act === 'breach' && press && press.el === t && press.fired) { press = null; return; }
    press = null;
    if (act !== 'breach' && act !== 'life' && doom) { doom = null; }
    if (act === 'hit') { n = +t.dataset.n; return commit(n > 0 ? A.damageNemesis(S, n) : A.healNemesis(S, -n), n > 0 ? 'hit' : null); }
    if (act === 'gh') return commit(+t.dataset.d < 0 ? A.damageGravehold(S, 1) : A.healGravehold(S, 1), +t.dataset.d < 0 ? 'gh' : null);
    if (act === 'ctr') {
      var cd = ctrDef(), d = +t.dataset.d; if (!cd) return;
      if (cd.nest) return commit(d > 0 ? A.placeNest(S, 'maggot') : A.damageNest(S, 1));
      return commit(A.setCounter(S, cd.key, ctrVal(cd) + d));
    }
    if (act === 'life') {
      var m = X.mages[seat - 1];
      if (+t.dataset.d > 0) return commit(A.healMage(S, seat, 1));
      if (doom === seat) { doom = null; return render(); }
      // the hit that exhausts: the table picks which breach is destroyed (CONTRACT damageMage opts.destroySlot)
      if (m.life === 1 && !m.exhausted && m.breaches.some(isLive)) { doom = seat; return render(); }
      return commit(A.damageMage(S, seat, 1));
    }
    if (act === 'charge') return commit(A.gainCharge(S, seat, 1), 'pop:' + seat);
    if (act === 'use') return commit(A.activateAbility(S, seat));
    if (act === 'breach') {
      var slot = ROM[+t.dataset.slot];
      if (doom === seat) return commit(A.damageMage(S, seat, 1, { destroySlot: slot }));
      return commit(A.focusBreach(S, seat, slot), 'br:' + seat + ':' + t.dataset.slot);
    }
    if (act === 'draw') { chooser = false; var d = A.drawTurnCard(S); return commit(d, d && d.reshuffled ? 'reveal+shuffle' : 'reveal', d && d.reshuffled ? { text: 'Turn deck reshuffled. Round ' + d.state.aeonsend.turnRound + '.' } : null); }
    if (act === 'endturn') return endTurn();
    if (act === 'swarm') return commit(A.swarm(S), 'gh');
    if (act === 'ndraw') return commit(A.drawNemesisCard(S, { kind: t.dataset.kind }));
    if (act === 'inplay') { var P = X.inPlay || {}, c = {}; c[t.dataset.k] = Math.max(0, (P[t.dataset.k] || 0) - 1); return commit(A.setInPlay(S, c)); }
    if (act === 'declare') { var o; try { o = A.declareOutcome(S, t.dataset.r, 'manual'); } catch (_) { return; } return commit(o, 'result'); }
    if (act === 'choose') return commit(A.chooseTurnPlayer(S, seat), 'reveal');
    if (act === 'chooser') { if (!X.current || X.current.kind === 'pending' || result()) return; chooser = true; chooserErr = ''; return render(); }
    if (act === 'override-cancel') { chooser = false; return render(); }
    if (act === 'override') {
      var r = null; cardFor(seat).some(function (c) { r = A.correctTurnCard(S, c.id, c.seat ? { seat: c.seat } : {}); return r && r.ok; });
      if (!r || !r.ok) { chooserErr = 'No card left in the deck gives that turn.'; return render(); }
      chooser = false; return commit(r, 'reveal');
    }
  }

  // End turn: endTurn closes the turn (Rageborne strikes at 4+ Fury, the deck reshuffles at round end, an empty nemesis deck with nothing in play wins)
  function endTurn() {
    var A = api(), pre = X, nem = pre.current && pre.current.kind === 'nemesis', fury = +(pre.counters && pre.counters.fury) || 0;
    var r = A.endTurn(S); if (!r || !r.ok || !r.state) return false;
    var ae = r.state.aeonsend, strike = nem && pre.nemesis.name === 'Rageborne' && (+ae.counters.fury || 0) < fury, shuf = (ae.turnRound || 1) > (pre.turnRound || 1), eff = [], msg = null;
    if (strike) { eff.push('strike'); msg = { strike: true, text: pre.nemesis.name + ' strikes. Fury ' + fury + ' to ' + ae.counters.fury + '. Resolve the strike.' }; }
    if (shuf) { eff.push('shuffle'); msg = msg ? { strike: true, text: msg.text + ' Turn deck reshuffled: round ' + ae.turnRound + '.' } : { text: 'Turn deck reshuffled. Round ' + ae.turnRound + '.' }; }
    return commit(r, eff.join('+') || null, msg);
  }
  function mount(g) {
    hook(); if (!api() || !g) return false;
    var view = doc.getElementById('view-active'); if (!view) return false;
    if (!doc.getElementById('ae-shell')) { var h = doc.createElement('div'); h.id = 'ae-shell'; view.appendChild(h); }
    if (gameId !== g.id) { mountedNem = null; chooser = false; }
    if (!ensure(g)) return false;
    render(); return true;
  }
  function unmount() { var h = doc.getElementById('ae-shell'); if (h) h.innerHTML = ''; mountedNem = null; chooser = false; doom = null; note = null; }

  // ---------------- Setup (RULES §1 UI order: players -> each player picks a mage -> nemesis + difficulty -> Start) ----------------
  var pending = { mages: {}, nemesis: null, difficulty: 'Normal', error: '' };
  function setupNames() {
    var out = [], chips = doc.getElementById('player-chips'); if (!chips) return out;
    $$('.player-chip', chips).forEach(function (c) {
      var inp = $('input[type="checkbox"]', c); if (inp && !inp.checked) return;
      var t = c.cloneNode(true); $$('button, .soc-you-badge, input', t).forEach(function (x) { x.remove(); });
      var n = t.textContent.replace(/\s+/g, ' ').trim(); if (n) out.push(n);
    });
    return out;
  }
  function mini(m) { return '<span class="ae-mini">' + m.breaches.map(function (b, j) { return breach(b, j, m.name, true); }).join('') + '</span>'; }
  function setupHTML() {
    var A = api(), names = setupNames(), cards = mageCards();
    Object.keys(pending.mages).forEach(function (n) { if (names.indexOf(n) < 0) delete pending.mages[n]; });
    var taken = names.map(function (n) { return pending.mages[n]; });
    var firstOpen = names.findIndex(function (n) { return !pending.mages[n]; });
    var seats = names.slice(0, 4).map(function (n, i) {
      var m = mageByKey(pending.mages[n]);
      if (m) return '<div class="ae-seat is-set"><img class="ae-sav" src="' + ART + 'mage_' + m.key + '.svg" alt="" decoding="async" />' +
          '<div class="ae-sinfo"><p class="ae-sp">Player ' + (i + 1) + ' \u00b7 ' + esc(n) + '</p><b>' + esc(m.name) + '</b><span>' + esc(m.ability) + ' \u00b7 ' + m.charges + ' charges</span>' + mini(m) + '</div>' +
          '<button type="button" class="ae-b-txt" data-sact="change" data-name="' + esc(n) + '" aria-label="Change ' + esc(n) + '\u2019s mage">Change</button></div>';
      if (i !== firstOpen) return '<div class="ae-seat is-wait"><p class="ae-sp">Player ' + (i + 1) + ' \u00b7 ' + esc(n) + '</p><p class="ae-wait">Picks after Player ' + (firstOpen + 1) + '</p></div>';
      var grid = cards.map(function (c) { var t = taken.indexOf(c.key) >= 0;
        return '<button type="button" class="ae-mcard' + (t ? ' is-taken' : '') + '"' + (t ? ' disabled aria-disabled="true"' : '') + ' data-sact="mage" data-name="' + esc(n) + '" data-key="' + c.key + '" aria-label="' + esc(c.name + (t ? ', taken' : ', ' + c.ability + ', ' + c.charges + ' charges')) + '">' +
          '<img src="' + ART + 'mage_' + c.key + '.svg" alt="" decoding="async" /><b>' + esc(c.name) + '</b>' + mini(c) + (t ? '<em>Taken</em>' : '') + '</button>'; }).join('');
      return '<div class="ae-seat is-pick"><p class="ae-sp">Player ' + (i + 1) + ' \u00b7 ' + esc(n) + '</p><h3>Pick a mage</h3><div class="ae-mgrid">' + grid + '</div></div>';
    }).join('');
    if (!names.length) seats = '<p class="ae-help">Add players above. Each one then picks a mage.</p>';
    if (names.length > 4) seats += '<p class="ae-err" role="alert">Aeon\u2019s End seats 1 to 4 mages. Remove ' + (names.length - 4) + ' player' + (names.length - 4 > 1 ? 's' : '') + ' above.</p>';
    var nems = nemCards().map(function (N) { var L = nemLook(N.name), on = N.key === pending.nemesis, c = CTR[N.name] || { label: '' };
      return '<button type="button" class="ae-ncard' + (on ? ' is-on' : '') + '" data-sact="nem" data-key="' + N.key + '" aria-pressed="' + on + '" style="--nem:' + L.accent + '"><img src="' + ART + 'nem_' + N.key + '.svg" alt="" decoding="async" style="object-position:' + L.pos + '" />' +
        '<span class="ae-nc-t"><b>' + esc(N.name) + '</b><span>' + N.hp + ' life' + (c.label ? ' \u00b7 ' + esc(c.label) : '') + '</span></span></button>'; }).join('');
    var diffs = ['Beginner', 'Normal', 'Expert', 'Extinction'].filter(function (d) { return A.DIFFICULTIES.indexOf(d) >= 0; }).map(function (d) { return '<button type="button" class="ae-seg-b' + (d === pending.difficulty ? ' is-on' : '') + '" data-sact="diff" data-key="' + d + '" aria-pressed="' + (d === pending.difficulty) + '">' + d + '</button>'; }).join('');
    return '<section class="ae-ss"><h2><span class="ae-stepn">2</span>Mages</h2><p class="ae-help">Each player takes a mage mat. It sets their breaches and charges.</p>' + seats + '</section>' +
      '<section class="ae-ss"><h2><span class="ae-stepn">3</span>Nemesis</h2><div class="ae-ngrid">' + nems + '</div>' +
        '<h3 class="ae-h3">Difficulty</h3><div class="ae-seg ae-seg-4" role="group" aria-label="Difficulty">' + diffs + '</div></section>' +
      (pending.error ? '<p class="ae-err" role="alert">' + esc(pending.error) + '</p>' : '');
  }
  function missing() {
    var names = setupNames();
    if (!names.length) return 'Add at least one player.';
    if (names.length > 4) return 'Aeon\u2019s End seats 1 to 4 mages.';
    var n = names.find(function (x) { return !pending.mages[x]; }); if (n) return 'Pick a mage for ' + n + '.';
    if (!pending.nemesis) return 'Pick a nemesis.';
    return '';
  }
  function ctaMeta() {
    var el = doc.getElementById('v21-cta-meta'); if (!el) return;
    var names = setupNames(), open = names.filter(function (x) { return !pending.mages[x]; }).length;
    el.textContent = !names.length ? 'Add players' : open ? names.length + ' player' + (names.length > 1 ? 's' : '') + ' \u00b7 ' + open + ' mage' + (open > 1 ? 's' : '') + ' to pick'
      : !pending.nemesis ? 'Pick a nemesis' : names.length + ' mage' + (names.length > 1 ? 's' : '') + ' vs ' + (nemByKey(pending.nemesis) || {}).name;
  }
  function renderSetup() {
    var step = doc.getElementById('v21-setup-step'), players = doc.getElementById('setup-players-section'); if (!step || !players || !api()) return;
    if (!doc.getElementById('ae-step1')) players.insertAdjacentHTML('beforebegin', '<div id="ae-step1" class="ae-ss ae-step1"><div class="ae-sbanner" aria-hidden="true"></div><h2><span class="ae-stepn">1</span>Players</h2><p class="ae-help">1 to 4 players. Each one plays a mage against the nemesis.</p></div>');
    var host = doc.getElementById('ae-setup');
    if (!host) { players.insertAdjacentHTML('afterend', '<div id="ae-setup"></div>'); host = doc.getElementById('ae-setup'); }
    host.innerHTML = setupHTML(); ctaMeta(); gateStart();
  }
  function syncVersion() {
    var sel = doc.getElementById('version-select'); if (!sel || sel.value === pending.difficulty) return;
    sel.value = pending.difficulty; sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function onSetupClick(ev) {
    var t = ev.target.closest && ev.target.closest('#ae-setup [data-sact]'); if (!t || t.disabled) return;
    var a = t.dataset.sact;
    if (a === 'mage') pending.mages[t.dataset.name] = t.dataset.key;
    else if (a === 'change') delete pending.mages[t.dataset.name];
    else if (a === 'nem') pending.nemesis = t.dataset.key;
    else if (a === 'diff') { pending.difficulty = t.dataset.key; syncVersion(); }
    pending.error = ''; renderSetup();
  }
  function guardStart(ev) {
    var b = ev.target.closest && ev.target.closest('#btn-v21-start-scoring'); if (!b || !setupOn()) return;
    var why = missing(); if (!why) { syncVersion(); return; }
    ev.preventDefault(); ev.stopImmediatePropagation(); pending.error = why; renderSetup();
    var e = $('#ae-setup .ae-err') || $('#ae-setup .ae-seat.is-pick'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'center' });
  }
  function setupOn() { var s = doc.getElementById('setup-screen'); return !!(s && s.classList.contains('setup-theme-aeonsend')); }
  function clearSetup() { ['ae-step1', 'ae-setup'].forEach(function (id) { var e = doc.getElementById(id); if (e) e.remove(); }); ungateStart(); }
  // what the engine's Start reads (CONTRACT: { mages: { [playerName]: mageId }, nemesis: nemesisId, difficulty })
  function picks() {
    var mages = {}; Object.keys(pending.mages).forEach(function (n) { var m = mageByKey(pending.mages[n]); if (m) mages[n] = m.id; });
    var nem = nemByKey(pending.nemesis);
    return { mages: mages, nemesis: nem ? nem.id : null, difficulty: pending.difficulty };
  }
  // Start is disabled until every player has a mage and a nemesis is picked; the line beside it says what is missing
  function gateStart() {
    var b = doc.getElementById('btn-v21-start-scoring'); if (!b) return;
    var off = !!missing(); if (b.disabled !== off) b.disabled = off; b.dataset.aeGate = '1';
    if (off) b.setAttribute('aria-describedby', 'v21-cta-meta'); else b.removeAttribute('aria-describedby');
  }
  function ungateStart() { var b = doc.getElementById('btn-v21-start-scoring'); if (b && b.dataset.aeGate) { b.disabled = false; b.removeAttribute('aria-describedby'); delete b.dataset.aeGate; } }
  function resetSetup() { pending = { mages: {}, nemesis: null, difficulty: 'Normal', error: '' }; }

  if (doc) {
    doc.addEventListener('click', onClick);
    doc.addEventListener('click', onSetupClick);
    doc.addEventListener('click', guardStart, true);
    doc.addEventListener('pointerdown', onDown);
    doc.addEventListener('pointerup', onUp); doc.addEventListener('pointercancel', onUp); doc.addEventListener('pointerleave', onUp, true);
    doc.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('#ae-board .ae-br')) e.preventDefault(); });
  }
  // dock Undo is the engine's (reg 'aeonsend'): it swaps the open game in place, then the board re-renders from it
  var hooked = false;
  function hook() {
    var A = api(); if (hooked || !A || !A.on) return; hooked = true;
    A.on(function (ev) { if (ev && ev.type === 'undo') global.setTimeout(function () { var g = openGame(); if (g && S && g.id === gameId && doc.getElementById('ae-board')) { S = g; X = g.aeonsend; doom = null; chooser = false; note = null; render(); } }, 0); });
  }
  hook();

  global.AeonsEndUI = { KEY: KEY, mount: mount, unmount: unmount, render: render, renderSetup: renderSetup, clearSetup: clearSetup, resetSetup: resetSetup,
    setupOn: setupOn, state: function () { return S; }, pending: picks, missing: missing, reasonText: reasonText,
    _forget: function (id) { if (gameId === id) { gameId = null; S = null; X = null; } } };
})(typeof window !== 'undefined' ? window : globalThis);

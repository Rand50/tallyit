/* TallyIt v117 — edit teams in Setup and during a team game.
   Pure helpers export for Node tests; the browser UI is window.TallyItV117Teams. */
(function (global) {
  'use strict';

  const TEAM_GAMES = [
    { id: 'euchre', name: 'Euchre', always: true },
    { id: 'nertz', name: 'Nertz', always: false },
    { id: 'tickettoride', name: 'Ticket to Ride', always: false },
    { id: 'backgammon', name: 'Backgammon', always: false }
  ];

  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function lc(v) { return String(v == null ? '' : v).trim().toLowerCase(); }
  function nameOf(p) { return typeof p === 'string' ? p : String((p && (p.name || p.display_name)) || ''); }
  function fail(game, error) { return { ok: false, game: game, error: error }; }
  function ok(game) { return { ok: true, game: game, error: null }; }

  function listTeamGames() { return TEAM_GAMES.map((g) => Object.assign({}, g)); }

  function gameType(game) {
    return String((game && (game.type || game.gameKey || game.id)) || '').toLowerCase();
  }

  function nested(game) {
    const t = gameType(game);
    if (t === 'euchre') return game.eu || game;
    if (t === 'tickettoride') return game.ttr || game;
    if (t === 'backgammon') return game.bg || game;
    return game;
  }

  function supportsTeamEdit(game) {
    if (!game) return false;
    const t = gameType(game);
    if (t === 'euchre') return true;
    if (t === 'nertz') return game.nertzMode === 'teams' || (game.setupTeams === true);
    if (t === 'tickettoride') {
      const st = game.ttr || game;
      return st.mode === 'teams' || game.setupTeams === true;
    }
    if (t === 'backgammon') {
      const st = game.bg || game;
      return st.mode === 'teams' || game.setupTeams === true;
    }
    return false;
  }

  function memberList(team) {
    if (!team) return [];
    if (Array.isArray(team.partners) && team.partners.length) return team.partners;
    if (Array.isArray(team.members) && team.members.length) return team.members;
    if (Array.isArray(team.players)) return team.players;
    return [];
  }

  function getTeams(game) {
    if (!game) return [];
    const t = gameType(game);
    if (t === 'euchre') {
      const st = nested(game);
      const players = Array.isArray(st.players) ? st.players : [];
      return [0, 1].map((team) => ({
        index: team,
        name: 'Team ' + (team + 1),
        rename: false,
        players: players.filter((p, i) => (p.team === 0 || p.team === 1 ? p.team : (i < 2 ? 0 : 1)) === team)
          .map((p) => ({ name: nameOf(p), userId: p.userId || null, isSelf: !!p.isSelf }))
      }));
    }
    if (t === 'nertz') {
      return (game.players || []).map((p, i) => ({
        index: i,
        name: p.name || ('Team ' + (i + 1)),
        rename: true,
        score: Number(p.score) || 0,
        players: memberList(p).map((m) => ({ name: nameOf(m), userId: m.userId || null, isSelf: !!m.isSelf }))
      }));
    }
    const st = nested(game);
    return (st.players || []).map((p, i) => ({
      index: i,
      name: p.name || ('Team ' + (i + 1)),
      rename: true,
      score: Number(p.score) || 0,
      players: memberList(p).map((m) => ({ name: nameOf(m), userId: m.userId || null, isSelf: !!m.isSelf }))
    }));
  }

  function findMember(teams, spec) {
    const want = lc(spec && (spec.name || spec.player));
    const teamHint = spec && (spec.teamIndex != null ? spec.teamIndex : spec.team);
    for (let ti = 0; ti < teams.length; ti++) {
      if (teamHint != null && Number(teamHint) !== ti) continue;
      const players = teams[ti].players || [];
      for (let pi = 0; pi < players.length; pi++) {
        if (lc(players[pi].name) === want) return { teamIndex: ti, playerIndex: pi, player: players[pi] };
      }
    }
    if (teamHint != null) {
      for (let ti = 0; ti < teams.length; ti++) {
        const players = teams[ti].players || [];
        for (let pi = 0; pi < players.length; pi++) {
          if (lc(players[pi].name) === want) return { teamIndex: ti, playerIndex: pi, player: players[pi] };
        }
      }
    }
    return null;
  }

  function euchreTeamOf(p, i) {
    if (p && (p.team === 0 || p.team === 1)) return p.team;
    return i < 2 ? 0 : 1;
  }

  function reorderEuchre(players) {
    const t0 = [];
    const t1 = [];
    players.forEach((p, i) => {
      const row = Object.assign({}, p, { team: euchreTeamOf(p, i) });
      (row.team === 1 ? t1 : t0).push(row);
    });
    return t0.concat(t1).map((p, i) => Object.assign({}, p, { team: i < 2 ? 0 : 1 }));
  }

  function validateTeams(game, teams) {
    const t = gameType(game);
    if (t === 'euchre') {
      if (teams.length !== 2) return 'Euchre needs exactly 2 teams of 2.';
      if (teams.some((tm) => (tm.players || []).length !== 2)) return 'Euchre is exactly 2 teams of 2. Each partnership needs two players.';
      const names = teams.flatMap((tm) => tm.players.map((p) => lc(p.name)));
      if (names.length !== 4) return 'Euchre needs exactly 4 players.';
      if (new Set(names).size !== 4) return 'Each Euchre player can only sit on one team.';
      return null;
    }
    if (t === 'nertz') {
      if (teams.length < 2) return 'Nertz teams need at least 2 teams.';
      if (teams.some((tm) => !(tm.players || []).length)) return 'Each Nertz team needs at least one partner. A team cannot be empty.';
      return null;
    }
    if (t === 'tickettoride') {
      if (teams.length < 2 || teams.length > 3) return 'Ticket to Ride teams need 2 or 3 teams.';
      if (teams.some((tm) => !(tm.players || []).length)) return 'Each Ticket to Ride team needs at least one player. A team cannot be empty.';
      return null;
    }
    if (t === 'backgammon') {
      if (teams.length !== 2) return 'Backgammon teams need Ivory and Obsidian.';
      if (teams.some((tm) => !(tm.players || []).length)) return 'Each Backgammon side needs at least one player. A team cannot be empty.';
      const n = teams.reduce((a, tm) => a + tm.players.length, 0);
      if (n < 3) return 'Team play needs a teammate on at least one side.';
      return null;
    }
    return 'This game does not use teams.';
  }

  function snapshotForUndo(game) {
    const t = gameType(game);
    if (t === 'euchre') {
      const st = nested(game);
      return { type: 'euchre', eu: clone(st), players: clone(game.players || st.players) };
    }
    if (t === 'nertz') {
      return {
        type: 'nertz',
        players: clone(game.players),
        nertzMode: game.nertzMode,
        nzRoster: clone(game.nzRoster || null)
      };
    }
    if (t === 'tickettoride') return { type: 'tickettoride', ttr: clone(nested(game)), players: clone(game.players || nested(game).players) };
    if (t === 'backgammon') return { type: 'backgammon', bg: clone(nested(game)), players: clone(game.players || nested(game).players) };
    return clone(game);
  }

  function restoreSnapshot(game, snap) {
    const next = clone(game);
    if (!snap) return next;
    if (snap.type === 'euchre') {
      next.eu = clone(snap.eu);
      next.players = clone(snap.players || (snap.eu && snap.eu.players) || []);
    } else if (snap.type === 'nertz') {
      next.players = clone(snap.players);
      next.nertzMode = snap.nertzMode;
      if (snap.nzRoster) next.nzRoster = clone(snap.nzRoster);
    } else if (snap.type === 'tickettoride') {
      next.ttr = clone(snap.ttr);
      next.players = clone(snap.players || (snap.ttr && snap.ttr.players) || []);
    } else if (snap.type === 'backgammon') {
      next.bg = clone(snap.bg);
      next.players = clone(snap.players || (snap.bg && snap.bg.players) || []);
    }
    return next;
  }

  function pushUndo(game, snap) {
    const next = game;
    const t = gameType(next);
    if (t === 'euchre' && next.eu) {
      next.eu.undoStack = Array.isArray(next.eu.undoStack) ? next.eu.undoStack : [];
      next.eu.undoStack.push({
        scores: next.eu.scores.slice(),
        hand: next.eu.hand,
        winnerTeam: next.eu.winnerTeam,
        historyLen: (next.eu.history || []).length,
        players: clone(snap.eu ? snap.eu.players : next.eu.players)
      });
    } else if (t === 'tickettoride' && next.ttr) {
      const shot = clone(snap.ttr || next.ttr);
      delete shot.undoStack;
      next.ttr.undoStack = (next.ttr.undoStack || []).concat([shot]);
    } else if (t === 'backgammon' && next.bg) {
      const shot = clone(snap.bg || next.bg);
      delete shot.undoStack;
      next.bg.undoStack = (next.bg.undoStack || []).concat([shot]);
    } else if (t === 'nertz') {
      next.nertzSideUndo = Array.isArray(next.nertzSideUndo) ? next.nertzSideUndo : [];
      next.nertzSideUndo.push({ kind: 'teams', snapshot: { players: snap.players, nertzMode: snap.nertzMode, nzRoster: snap.nzRoster } });
    }
    next.v117TeamUndo = Array.isArray(next.v117TeamUndo) ? next.v117TeamUndo : [];
    next.v117TeamUndo.push(snap);
    return next;
  }

  function applyEuchrePlayers(game, players) {
    const ordered = reorderEuchre(players);
    if (ordered.length !== 4) return fail(game, 'Euchre is exactly 2 teams of 2.');
    const t0 = ordered.filter((p) => p.team === 0);
    const t1 = ordered.filter((p) => p.team === 1);
    if (t0.length !== 2 || t1.length !== 2) return fail(game, 'Euchre is exactly 2 teams of 2. Each partnership needs two players.');
    const next = clone(game);
    const scores = (next.eu && next.eu.scores) ? next.eu.scores.slice() : [0, 0];
    ordered.forEach((p) => { p.score = scores[p.team] || 0; });
    if (next.eu) next.eu.players = ordered.map((p) => Object.assign({}, p));
    next.players = ordered.map((p) => Object.assign({}, p));
    return ok(next);
  }

  function writeMembers(game, teams) {
    const err = validateTeams(game, teams);
    if (err) return fail(game, err);
    const t = gameType(game);
    const next = clone(game);
    if (t === 'euchre') {
      const flat = [];
      teams.forEach((tm, ti) => {
        tm.players.forEach((p) => flat.push(Object.assign({}, p, { team: ti })));
      });
      return applyEuchrePlayers(next, flat);
    }
    if (t === 'nertz') {
      teams.forEach((tm, i) => {
        if (!next.players[i]) return;
        next.players[i].name = tm.name || next.players[i].name;
        next.players[i].partners = tm.players.map((p) => ({ name: p.name, userId: p.userId || null, isSelf: !!p.isSelf }));
      });
      next.nzRoster = next.players.flatMap((p) => p.partners || []);
      return ok(next);
    }
    const key = t === 'tickettoride' ? 'ttr' : 'bg';
    const st = next[key] || next;
    teams.forEach((tm, i) => {
      if (!st.players[i]) return;
      st.players[i].name = tm.name || st.players[i].name;
      st.players[i].members = tm.players.map((p) => ({ name: p.name, userId: p.userId || null, isSelf: !!p.isSelf }));
    });
    if (next[key]) next[key] = st;
    next.players = (st.players || []).map((p) => Object.assign({}, p));
    return ok(next);
  }

  function movePlayer(game, fromSpec, toTeamIndex) {
    if (!supportsTeamEdit(game) && gameType(game) !== 'euchre') return fail(game, 'This game does not use teams.');
    const teams = getTeams(game);
    const found = findMember(teams, fromSpec || {});
    if (!found) return fail(game, 'Pick a player to move.');
    const dest = Number(toTeamIndex);
    if (!Number.isInteger(dest) || dest < 0 || dest >= teams.length) return fail(game, 'Pick a team to move to.');
    if (found.teamIndex === dest) return fail(game, 'That player is already on this team.');
    const nextTeams = clone(teams);
    const [moved] = nextTeams[found.teamIndex].players.splice(found.playerIndex, 1);
    nextTeams[dest].players.push(moved);
    const snap = snapshotForUndo(game);
    const written = writeMembers(game, nextTeams);
    if (!written.ok) return written;
    pushUndo(written.game, snap);
    return written;
  }

  function swapPlayers(game, aSpec, bSpec) {
    if (!supportsTeamEdit(game) && gameType(game) !== 'euchre') return fail(game, 'This game does not use teams.');
    const teams = getTeams(game);
    const a = findMember(teams, typeof aSpec === 'string' ? { name: aSpec } : (aSpec || {}));
    const b = findMember(teams, typeof bSpec === 'string' ? { name: bSpec } : (bSpec || {}));
    if (!a || !b) return fail(game, 'Pick two players to swap.');
    if (a.teamIndex === b.teamIndex && a.playerIndex === b.playerIndex) return fail(game, 'Pick two different players.');
    const nextTeams = clone(teams);
    const tmp = nextTeams[a.teamIndex].players[a.playerIndex];
    nextTeams[a.teamIndex].players[a.playerIndex] = nextTeams[b.teamIndex].players[b.playerIndex];
    nextTeams[b.teamIndex].players[b.playerIndex] = tmp;
    const snap = snapshotForUndo(game);
    const written = writeMembers(game, nextTeams);
    if (!written.ok) return written;
    pushUndo(written.game, snap);
    return written;
  }

  function renameTeam(game, teamIndex, newName) {
    const teams = getTeams(game);
    const idx = Number(teamIndex);
    if (!teams[idx]) return fail(game, 'Pick a team to rename.');
    if (gameType(game) === 'euchre') return fail(game, 'Euchre partnerships are named by their players.');
    const clean = String(newName == null ? '' : newName).trim();
    if (!clean) return fail(game, 'Team name cannot be empty.');
    const nextTeams = clone(teams);
    nextTeams[idx].name = clean;
    const snap = snapshotForUndo(game);
    const written = writeMembers(game, nextTeams);
    if (!written.ok) return written;
    pushUndo(written.game, snap);
    return written;
  }

  function canUndoTeamEdit(game) {
    if (!game) return false;
    if (Array.isArray(game.v117TeamUndo) && game.v117TeamUndo.length) return true;
    const t = gameType(game);
    if (t === 'nertz' && Array.isArray(game.nertzSideUndo) && game.nertzSideUndo.some((e) => e && e.kind === 'teams')) return true;
    if (t === 'euchre' && game.eu && Array.isArray(game.eu.undoStack) && game.eu.undoStack.length) return true;
    if (t === 'tickettoride' && game.ttr && Array.isArray(game.ttr.undoStack) && game.ttr.undoStack.length) return true;
    if (t === 'backgammon' && game.bg && Array.isArray(game.bg.undoStack) && game.bg.undoStack.length) return true;
    return false;
  }

  function undoTeamEdit(game) {
    if (!game) return fail(game, 'Nothing to undo.');
    if (Array.isArray(game.v117TeamUndo) && game.v117TeamUndo.length) {
      const snap = game.v117TeamUndo[game.v117TeamUndo.length - 1];
      const next = restoreSnapshot(game, snap);
      next.v117TeamUndo = game.v117TeamUndo.slice(0, -1);
      if (next.eu && Array.isArray(game.eu && game.eu.undoStack)) next.eu.undoStack = game.eu.undoStack.slice(0, -1);
      if (next.ttr && Array.isArray(game.ttr && game.ttr.undoStack)) next.ttr.undoStack = game.ttr.undoStack.slice(0, -1);
      if (next.bg && Array.isArray(game.bg && game.bg.undoStack)) next.bg.undoStack = game.bg.undoStack.slice(0, -1);
      if (Array.isArray(game.nertzSideUndo)) next.nertzSideUndo = game.nertzSideUndo.slice(0, -1);
      return ok(next);
    }
    return fail(game, 'Nothing to undo.');
  }

  const PURE = {
    TEAM_GAMES, listTeamGames, supportsTeamEdit, getTeams, movePlayer, swapPlayers, renameTeam,
    validateTeams, canUndoTeamEdit, undoTeamEdit, snapshotForUndo
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PURE;

  const doc = global.document;
  if (!doc || !doc.createElement) {
    global.TallyItV117Teams = PURE;
    return;
  }

  function byId(id) { return doc.getElementById(id); }
  function engine() { return global.ScoreTracker || null; }
  function state() { const e = engine(); return e && e.getState ? e.getState() : null; }
  function current() { const s = state(); return s && s.currentGame ? s.currentGame : null; }

  let sheet = null;
  let setupOpen = false;
  let draftGame = null;
  let swapPick = null;
  let setupDraft = null;

  function viewportBox() {
    const vv = global.visualViewport;
    const height = vv ? Math.round(vv.height) : Math.round(global.innerHeight || 0);
    const offsetTop = vv ? Math.round(vv.offsetTop) : 0;
    const width = vv ? Math.round(vv.width) : Math.round(global.innerWidth || 0);
    return { height: height, offsetTop: offsetTop, width: width };
  }

  function placeSheet() {
    if (!sheet || sheet.hidden) return;
    const vp = viewportBox();
    sheet.style.setProperty('--v117-vv-top', vp.offsetTop + 'px');
    sheet.style.setProperty('--v117-vv-height', Math.max(240, vp.height) + 'px');
    sheet.style.top = vp.offsetTop + 'px';
    sheet.style.height = Math.max(240, vp.height) + 'px';
    sheet.style.bottom = 'auto';
    const active = doc.activeElement;
    if (active && sheet.contains(active) && typeof active.scrollIntoView === 'function') {
      try { active.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) {}
    }
    const done = sheet.querySelector('.v117-team-done');
    if (done && typeof done.scrollIntoView === 'function' && active && sheet.contains(active)) {
      try { done.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) {}
    }
  }

  function ensureSheet() {
    sheet = byId('v117-team-sheet');
    if (sheet) return sheet;
    sheet = doc.createElement('div');
    sheet.id = 'v117-team-sheet';
    sheet.className = 'v117-team-sheet';
    sheet.hidden = true;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'Edit teams');
    doc.body.appendChild(sheet);
    sheet.addEventListener('click', (e) => { if (e.target === sheet) close(); });
    sheet.addEventListener('focusin', () => { placeSheet(); });
    return sheet;
  }

  function liveGame() {
    if (setupOpen) return setupDraft;
    return draftGame || current();
  }

  function setLive(next) {
    if (setupOpen) setupDraft = next;
    else draftGame = next;
  }

  function applyToEngine(next) {
    const g = current();
    if (!g || !next) return;
    if (g.type === 'euchre' && next.eu && global.EuchreEngineSync) global.EuchreEngineSync(next.eu);
    else if (g.type === 'tickettoride' && next.ttr && global.TicketToRideEngineSync) global.TicketToRideEngineSync(next.ttr);
    else if (g.type === 'backgammon' && next.bg && global.BackgammonEngineSync) global.BackgammonEngineSync(next.bg);
    else {
      Object.keys(next).forEach((k) => { g[k] = next[k]; });
      if (engine() && engine().persistActive) engine().persistActive();
      try { if (typeof global.TallyItV117Refresh === 'function') global.TallyItV117Refresh(); } catch (_) {}
    }
  }

  function workingCopy(game) {
    const g = clone(game);
    if (g.type === 'euchre' && !g.eu && g.players) g.eu = g;
    return g;
  }

  function teamPageScrollY() {
    const vv = global.visualViewport;
    if (vv && Number.isFinite(vv.pageTop)) return vv.pageTop;
    return global.scrollY || doc.documentElement.scrollTop || 0;
  }

  function nertzTeamEditor() {
    const game = liveGame();
    return !!(game && gameType(game) === 'nertz');
  }

  function captureTeamView() {
    if (!nertzTeamEditor()) return null;
    const active = doc.activeElement;
    const scroller = sheet && sheet.querySelector('.v117-team-scroll');
    const cap = {
      y: teamPageScrollY(),
      sheet: scroller ? scroller.scrollTop : (sheet ? sheet.scrollTop : 0),
      focus: null
    };
    if (active && sheet && sheet.contains(active)) {
      cap.focus = {
        rename: active.getAttribute && active.getAttribute('data-rename'),
        start: typeof active.selectionStart === 'number' ? active.selectionStart : null,
        end: typeof active.selectionEnd === 'number' ? active.selectionEnd : null
      };
    }
    return cap;
  }

  function restoreTeamView(cap) {
    if (!cap || !nertzTeamEditor()) return;
    const apply = () => {
      try { global.scrollTo(0, cap.y); } catch (_) {}
      if (doc.documentElement) doc.documentElement.scrollTop = cap.y;
      if (doc.body) doc.body.scrollTop = cap.y;
      const scroller = sheet && sheet.querySelector('.v117-team-scroll');
      if (scroller) scroller.scrollTop = cap.sheet;
      if (cap.focus && cap.focus.rename != null && cap.focus.rename !== '') {
        const input = sheet && sheet.querySelector('[data-rename="' + cap.focus.rename + '"]');
        if (input && input.focus) {
          try { input.focus({ preventScroll: true }); } catch (_) { try { input.focus(); } catch (__) {} }
          if (cap.focus.start != null && input.setSelectionRange) {
            try { input.setSelectionRange(cap.focus.start, cap.focus.end == null ? cap.focus.start : cap.focus.end); } catch (_) {}
          }
        }
      }
    };
    apply();
    if (typeof global.requestAnimationFrame === 'function') global.requestAnimationFrame(apply);
  }

  function renderSheet() {
    ensureSheet();
    const game = liveGame();
    if (!game) return;
    const cap = captureTeamView();
    const teams = getTeams(game);
    const errId = 'v117-team-error';
    let html = '<div class="v117-team-card">' +
      '<div class="v117-team-head"><h3>Edit teams</h3></div>' +
      '<p class="v117-team-error" id="' + errId + '" hidden></p>' +
      '<div class="v117-team-scroll">';
    teams.forEach((tm) => {
      html += '<section class="v117-team-block" data-team="' + tm.index + '">';
      if (tm.rename) {
        html += '<label class="v117-team-rename">Team name <input class="v117-team-name" data-rename="' + tm.index + '" maxlength="40" value="' +
          String(tm.name || '').replace(/"/g, '&quot;') + '"></label>';
      } else {
        html += '<h4>' + String(tm.name || ('Team ' + (tm.index + 1))) + '</h4>';
      }
      html += '<ul class="v117-team-players">';
      (tm.players || []).forEach((p) => {
        const picked = swapPick && lc(swapPick.name) === lc(p.name) && Number(swapPick.team) === tm.index;
        html += '<li class="v117-team-player' + (picked ? ' is-picked' : '') + '">' +
          '<span>' + String(p.name || '') + '</span>' +
          '<span class="v117-team-acts">';
        teams.forEach((other) => {
          if (other.index === tm.index) return;
          html += '<button type="button" data-act="move" data-player="' + String(p.name).replace(/"/g, '&quot;') +
            '" data-from="' + tm.index + '" data-to="' + other.index + '">Move to ' + String(other.name || ('Team ' + (other.index + 1))) + '</button>';
        });
        html += '<button type="button" data-act="swap" data-player="' + String(p.name).replace(/"/g, '&quot;') +
          '" data-from="' + tm.index + '">' + (picked ? 'Picked' : 'Swap') + '</button>';
        html += '</span></li>';
      });
      html += '</ul></section>';
    });
    html += '</div><button type="button" class="v117-team-done" data-act="close">Done</button></div>';
    sheet.innerHTML = html;
    sheet.hidden = false;
    placeSheet();
    restoreTeamView(cap);
  }

  function showError(msg) {
    const el = byId('v117-team-error');
    if (!el) return;
    if (!msg) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = msg;
  }

  function commitResult(result) {
    if (!result || !result.ok) {
      showError((result && result.error) || 'That team change is not allowed.');
      return false;
    }
    const cap = captureTeamView();
    setLive(result.game);
    if (!setupOpen) applyToEngine(result.game);
    else applySetupDraft(result.game);
    swapPick = null;
    renderSheet();
    restoreTeamView(cap);
    return true;
  }

  function applySetupDraft(game) {
    const t = gameType(game);
    if (t === 'euchre' && global.EuchreSetup && typeof EuchreSetup.setTeams === 'function') {
      EuchreSetup.setTeams(getTeams(game));
    }
    if (t === 'nertz') {
      global.TallyItV117NertzSetup = { teams: getTeams(game), mode: 'teams' };
    }
    if (t === 'tickettoride' && global.TicketToRideSetup && typeof TicketToRideSetup.setTeams === 'function') {
      TicketToRideSetup.setTeams(getTeams(game));
    }
    if (t === 'backgammon' && global.BackgammonSetup && typeof BackgammonSetup.setTeams === 'function') {
      BackgammonSetup.setTeams(getTeams(game));
    }
  }

  function onSheetClick(e) {
    const btn = e.target.closest && e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-act');
    if (act === 'close') { close(); return; }
    const game = liveGame();
    if (!game) return;
    if (act === 'move') {
      commitResult(movePlayer(workingCopy(game), {
        name: btn.getAttribute('data-player'),
        teamIndex: Number(btn.getAttribute('data-from'))
      }, Number(btn.getAttribute('data-to'))));
      return;
    }
    if (act === 'swap') {
      const pick = { name: btn.getAttribute('data-player'), team: Number(btn.getAttribute('data-from')) };
      if (!swapPick) { swapPick = pick; renderSheet(); return; }
      if (lc(swapPick.name) === lc(pick.name) && swapPick.team === pick.team) { swapPick = null; renderSheet(); return; }
      commitResult(swapPlayers(workingCopy(game), swapPick, pick));
    }
  }

  function onSheetChange(e) {
    const input = e.target;
    if (!input || !input.getAttribute || input.getAttribute('data-rename') == null) return;
    const game = liveGame();
    if (!game) return;
    commitResult(renameTeam(workingCopy(game), Number(input.getAttribute('data-rename')), input.value));
  }

  function open(game) {
    setupOpen = false;
    draftGame = workingCopy(game || current());
    swapPick = null;
    ensureSheet();
    sheet.removeEventListener('click', onSheetClick);
    sheet.addEventListener('click', onSheetClick);
    sheet.removeEventListener('change', onSheetChange);
    sheet.addEventListener('change', onSheetChange);
    renderSheet();
  }

  function close() {
    if (sheet) { sheet.hidden = true; sheet.innerHTML = ''; }
    draftGame = null;
    setupOpen = false;
    swapPick = null;
  }

  function setupPlayersFromChips() {
    const names = [];
    doc.querySelectorAll('#player-chips .player-chip').forEach((c) => {
      const t = (c.textContent || '').replace(/You/g, '').replace(/×/g, '').trim();
      if (t) names.push(t);
    });
    return names;
  }

  function buildSetupGame(gameId) {
    const names = setupPlayersFromChips();
    if (gameId === 'euchre') {
      if (names.length !== 4) return { ok: false, error: 'Euchre needs exactly 4 players — two partnerships of two.' };
      const EU = global.EuchreLogic;
      const started = EU && EU.createGame ? EU.createGame(names) : null;
      if (!started || !started.ok) return { ok: false, error: (started && started.error) || 'Could not open Euchre teams.' };
      return { ok: true, game: { type: 'euchre', eu: started.state, players: started.state.players.slice(), setupTeams: true } };
    }
    if (gameId === 'nertz') {
      const NZ = global.NertzLogic;
      if (!NZ) return { ok: false, error: 'Nertz is not ready.' };
      const g = { type: 'nertz', nertzMode: 'solo', players: names.map((name) => ({ name })), setupTeams: true };
      NZ.nzNormalize(g);
      NZ.nzSetMode(g, 'teams', { force: true });
      return { ok: true, game: g };
    }
    if (gameId === 'tickettoride') {
      const TTR = global.TallyItTicketToRide;
      const pending = global.TicketToRideSetup && TicketToRideSetup.pending ? TicketToRideSetup.pending(names.map((name) => ({ name: name }))) : null;
      if (!pending || pending.mode !== 'teams') return { ok: false, error: 'Switch Ticket to Ride to Teams first.' };
      const started = TTR.createGame(pending.sides, { mode: 'teams' });
      if (!started.ok) return started;
      return { ok: true, game: { type: 'tickettoride', ttr: started.state, setupTeams: true } };
    }
    if (gameId === 'backgammon') {
      const BG = global.TallyItBackgammon;
      const pending = global.BackgammonSetup && BackgammonSetup.pending ? BackgammonSetup.pending(names.map((name) => ({ name: name }))) : null;
      if (!pending || pending.mode !== 'teams') return { ok: false, error: 'Switch Backgammon to Teams first.' };
      const started = BG.createGame(pending.sides, { mode: 'teams' });
      if (!started.ok) return started;
      return { ok: true, game: { type: 'backgammon', bg: started.state, setupTeams: true } };
    }
    return { ok: false, error: 'This game does not use teams.' };
  }

  function openSetup(gameId) {
    const built = buildSetupGame(gameId);
    if (!built.ok) {
      if (typeof global.alert === 'function') global.alert(built.error);
      return false;
    }
    setupOpen = true;
    setupDraft = built.game;
    swapPick = null;
    ensureSheet();
    sheet.addEventListener('click', onSheetClick);
    sheet.addEventListener('change', onSheetChange);
    renderSheet();
    return true;
  }

  function currentSetupGameId() {
    const scr = byId('setup-screen');
    if (!scr) return '';
    const cls = Array.from(scr.classList || []);
    const hit = cls.find((c) => c.indexOf('setup-theme-') === 0);
    return hit ? hit.replace('setup-theme-', '') : '';
  }

  function ensureSetupButton() {
    const host = byId('setup-players-section');
    if (!host) return;
    let btn = byId('v117-setup-edit-teams');
    const gid = currentSetupGameId();
    const show = gid === 'euchre' || gid === 'nertz' ||
      (gid === 'tickettoride' && global.TicketToRideSetup && TicketToRideSetup.mode && TicketToRideSetup.mode() === 'teams') ||
      (gid === 'backgammon' && global.BackgammonSetup && BackgammonSetup.mode && BackgammonSetup.mode() === 'teams');
    if (!show) { if (btn) btn.hidden = true; return; }
    if (!btn) {
      btn = doc.createElement('button');
      btn.type = 'button';
      btn.id = 'v117-setup-edit-teams';
      btn.className = 'v117-setup-edit-teams';
      btn.textContent = 'Edit teams';
      btn.addEventListener('click', () => openSetup(currentSetupGameId()));
      host.parentNode.insertBefore(btn, host.nextSibling);
    }
    btn.hidden = false;
  }

  function onViewport() { placeSheet(); }

  function init() {
    ensureSheet();
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', onViewport);
      global.visualViewport.addEventListener('scroll', onViewport);
    }
    global.addEventListener('resize', onViewport);
    const scr = byId('setup-screen');
    if (scr) {
      const mo = new MutationObserver(() => ensureSetupButton());
      mo.observe(scr, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
      const chips = byId('player-chips');
      if (chips) mo.observe(chips, { childList: true, subtree: true });
    }
    ensureSetupButton();
    global.setInterval(ensureSetupButton, 800);
  }

  const api = Object.assign({}, PURE, { open: open, close: close, openSetup: openSetup, render: renderSheet });
  global.TallyItV117Teams = api;
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);

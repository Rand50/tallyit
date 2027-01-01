/* TallyIt player stats + head-to-head (window.TallyItPlayerStats).
   Pure functions compute from logged games already in History (local + synced).
   No SQL. UI: History Matches | Stats | Rivals, Friends profile View Stats, friend W-L pill.
   Node tests: v3/tests/v56_player_stats_tests.js, v3/tests/v92_history_stats_tests.js */
(function (global) {
  'use strict';

  const GAME_NAMES = {
    flip7: 'Flip 7', '7wonders': '7 Wonders', carcassonne: 'Carcassonne', catan: 'Catan',
    ohhell: 'Oh Hell', hearts: 'Hearts', nertz: 'Nertz', rummikub: 'Rummikub', qwirkle: 'Qwirkle',
    spoons: 'Spoons', aeonsend: "Aeon's End", backgammon: 'Backgammon', tickettoride: 'Ticket to Ride',
    terraformingmars: 'Terraforming Mars', euchre: 'Euchre', wingspan: 'Wingspan', harmonies: 'Harmonies', cascadia: 'Cascadia', azul: 'Azul', yahtzee: 'Yahtzee', liarsdice: "Liar's Dice", betweentwocities: 'Between Two Cities', betweentwocastles: 'Between Two Castles', wyrmspan: 'Wyrmspan', viticulture: 'Viticulture', libertalia: 'Libertalia', skyjo: 'Skyjo', other: 'Custom'
  };
  const LOW_DEFAULT = { hearts: true, rummikub: true };
  const COOP_TYPES = { aeonsend: true };
  const VP_GAMES = { catan: true, '7wonders': true, terraformingmars: true, viticulture: true };
  const GAME_ART = {
    flip7: 'assets/games/flip7.svg', '7wonders': 'assets/games/7wonders.svg', carcassonne: 'assets/games/carcassonne.svg',
    catan: 'assets/games/catan.svg', ohhell: 'assets/games/ohhell.svg', hearts: 'assets/games/hearts.svg',
    nertz: 'assets/games/nertz.svg', rummikub: 'assets/games/rummikub.svg', qwirkle: 'assets/games/qwirkle.svg',
    spoons: 'assets/games/spoons.svg', aeonsend: 'assets/games/aeonsend.svg', backgammon: 'assets/games/backgammon.svg',
    tickettoride: 'assets/games/tickettoride.svg', terraformingmars: 'assets/games/terraformingmars.svg',
    euchre: 'assets/euchre/euchre_tile.webp', wingspan: 'assets/games/wingspan.svg',
    harmonies: 'assets/harmonies/harmonies-box-flat.webp', cascadia: 'assets/games/cascadia.svg',
    azul: 'assets/games/azul.svg', yahtzee: 'assets/games/yahtzee.webp', liarsdice: 'assets/games/liars-dice.jpg',
    betweentwocities: 'assets/games/betweentwocities.jpg', betweentwocastles: 'assets/games/betweentwocastles.jpg',
    wyrmspan: 'assets/games/wyrmspan.jpg', viticulture: 'assets/games/viticulture.jpg',
    libertalia: 'assets/games/libertalia.jpg', skyjo: 'assets/skyjo/skyjo-setup-thumb.svg', other: 'assets/games/custom.svg'
  };

  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function cleanName(v) { return String(v == null ? '' : v).trim().replace(/\s+/g, ' '); }
  function normName(v) {
    return cleanName(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, '').trim();
  }
  function userIdOf(p) {
    if (!p || typeof p !== 'object') return null;
    const v = p.user_id != null && p.user_id !== '' ? p.user_id : (p.userId != null && p.userId !== '' ? p.userId : null);
    return v == null || v === '' ? null : String(v);
  }
  function nameOf(p) {
    if (typeof p === 'string') return cleanName(p);
    if (!p || typeof p !== 'object') return '';
    return cleanName(p.display_name || p.displayName || p.name || '');
  }
  function gameKeyOf(rec) {
    const RT = recordTools();
    if (RT && RT.gameKeyOf) { try { return RT.gameKeyOf(rec); } catch (_) {} }
    const k = String((rec && (rec.game_key || rec.type || rec.game_type)) || 'other').trim().toLowerCase();
    return GAME_NAMES[k] ? k : 'other';
  }
  function gameNameOf(gk, rec) {
    if (rec && rec.gameName) return String(rec.gameName);
    return GAME_NAMES[gk] || gk || 'Custom';
  }
  function recordTools() {
    if (global.TallyItRecordTools) return global.TallyItRecordTools;
    try { if (typeof require === 'function') return require('./v26_record_tools.js'); } catch (_) {}
    return null;
  }
  function isLow(rec, gk) {
    if (!rec) return !!LOW_DEFAULT[gk];
    if (typeof rec.lowWins === 'boolean') return rec.lowWins;
    if (typeof rec.low === 'boolean') return rec.low;
    if (rec.meta && typeof rec.meta.low === 'boolean') return rec.meta.low;
    if (gk === 'rummikub') return rec.rkScoringMode === 'points_up';
    return !!LOW_DEFAULT[gk];
  }
  function isCoop(rec, gk) {
    if (COOP_TYPES[gk]) return true;
    const meta = rec && rec.meta;
    if (meta && (meta.coop === true || meta.cooperative === true || meta.mode === 'coop')) return true;
    return false;
  }
  function whenMs(rec) {
    const t = Date.parse((rec && (rec.endTime || rec.playedAt || rec.played_at || rec.ended_at || rec.startTime || rec.created_at)) || '');
    return Number.isFinite(t) ? t : 0;
  }
  function durationMsOf(rec) {
    if (!rec || typeof rec !== 'object') return 0;
    const msCands = [rec.durationMs, rec.duration_ms, rec.meta && rec.meta.durationMs, rec.meta && rec.meta.duration_ms];
    for (let i = 0; i < msCands.length; i++) {
      const n = Number(msCands[i]);
      if (Number.isFinite(n) && n > 0) return Math.round(n);
    }
    const secCands = [
      rec.duration_seconds, rec.durationSeconds,
      rec.meta && rec.meta.duration_seconds,
      rec.payload && rec.payload.duration_seconds,
      rec.payload && rec.payload.meta && rec.payload.meta.duration_seconds,
      rec.summary && rec.summary.duration_seconds
    ];
    for (let i = 0; i < secCands.length; i++) {
      const n = Number(secCands[i]);
      if (Number.isFinite(n) && n > 0) return Math.round(n * 1000);
    }
    return 0;
  }

  function isIncomplete(rec) {
    if (!rec || typeof rec !== 'object') return true;
    if (rec.inProgress || rec.in_progress || rec.draft || rec.open) return true;
    const st = String(rec.status || rec.state || '').toLowerCase();
    if (st === 'active' || st === 'draft' || st === 'in_progress' || st === 'open' || st === 'playing') return true;
    const players = seatList(rec);
    if (!players.length) return true;
    const hasEnd = !!(rec.endTime || rec.playedAt || rec.played_at || rec.ended_at);
    const hasWinner = !!(rec.winner || (Array.isArray(rec.winnerNames) && rec.winnerNames.length) || (Array.isArray(rec.winner_names) && rec.winner_names.length));
    const hasScore = players.some((p) => p && typeof p === 'object' && p.score != null && p.score !== '');
    const hasResult = !!(rec.meta && rec.meta.result);
    if (!hasEnd && !hasWinner && !hasScore && !hasResult) return true;
    return false;
  }

  function seatList(rec) {
    if (!rec) return [];
    if (Array.isArray(rec.players) && rec.players.length) return rec.players;
    if (Array.isArray(rec.participants) && rec.participants.length) return rec.participants;
    if (Array.isArray(rec.game_participants) && rec.game_participants.length) return rec.game_participants;
    return [];
  }

  function expandSeats(rec) {
    const seats = [];
    seatList(rec).forEach((raw, idx) => {
      const p = typeof raw === 'string' ? { name: raw } : (raw || {});
      const members = Array.isArray(p.members) ? p.members : [];
      if (members.length) {
        members.forEach((m, mi) => {
          seats.push({
            index: idx, memberIndex: mi, team: true,
            name: nameOf(m) || nameOf(p),
            userId: userIdOf(m),
            score: Number(p.score) || 0,
            isWinner: !!(p.isWinner ?? p.is_winner),
            raw: m, teamRaw: p
          });
        });
      } else {
        seats.push({
          index: idx, memberIndex: -1, team: false,
          teamNo: p.team === 0 || p.team === 1 ? p.team : (p.teamNo === 0 || p.teamNo === 1 ? p.teamNo : null),
          name: nameOf(p),
          userId: userIdOf(p),
          score: Number(p.score) || 0,
          isWinner: !!(p.isWinner ?? p.is_winner),
          raw: p, teamRaw: null
        });
      }
    });
    return seats;
  }

  function identityOf(user) {
    const u = user || {};
    return {
      id: u.id != null && u.id !== '' ? String(u.id) : (u.userId != null && u.userId !== '' ? String(u.userId) : null),
      name: cleanName(u.displayName || u.display_name || u.name || ''),
      norm: ''
    };
  }

  function findMe(rec, ident) {
    const seats = expandSeats(rec);
    if (ident.id) {
      const byId = seats.find((s) => s.userId && s.userId === ident.id);
      if (byId) return byId;
      if (ident.norm) {
        const unlinked = seats.find((s) => !s.userId && normName(s.name) === ident.norm);
        if (unlinked) return unlinked;
      }
      return null;
    }
    if (ident.norm) {
      const byName = seats.find((s) => normName(s.name) === ident.norm);
      if (byName) return byName;
    }
    return null;
  }

  function describe(rec) {
    const RT = recordTools();
    if (RT && RT.describeRecord) {
      try { return RT.describeRecord(rec); } catch (_) {}
    }
    return null;
  }

  function applyDescribe(rec, seats) {
    const d = describe(rec);
    if (!d || !Array.isArray(d.players)) return { seats, lowWins: isLow(rec, gameKeyOf(rec)), winnerNames: rec.winnerNames || [] };
    const next = seats.map((s) => {
      const row = d.players[s.index];
      if (!row) return s;
      let win = !!row.isWinner;
      if (s.team && Array.isArray(row.members) && s.userId) {
        const mem = row.members.find((m) => String(m.userId || '') === s.userId);
        if (mem && typeof row.isWinner === 'boolean') win = !!row.isWinner;
      }
      return Object.assign({}, s, {
        score: row.score != null ? Number(row.score) || 0 : s.score,
        isWinner: win,
        name: s.name || row.name,
        place: row.place != null && Number.isFinite(Number(row.place)) ? Number(row.place) : s.place
      });
    });
    return { seats: next, lowWins: !!d.lowWins, winnerNames: d.winnerNames || [], described: d };
  }

  function sideKey(seat) {
    return (seat && seat.team ? 't' : 'p') + String(seat && seat.index);
  }
  function winningSideCount(seats) {
    const keys = new Set();
    (seats || []).forEach((s) => { if (s && s.isWinner) keys.add(sideKey(s)); });
    return keys.size;
  }

  function outcomeFor(me, seats, coop) {
    if (!me) return null;
    if (coop) return me.isWinner ? 'win' : 'loss';
    const nWin = winningSideCount(seats);
    if (me.isWinner && nWin === 1) return 'win';
    if (me.isWinner && nWin > 1) return 'tie';
    if (!me.isWinner && nWin === 0) return 'tie';
    return 'loss';
  }

  function sameSide(a, b, coop) {
    if (!a || !b) return false;
    if (a === b) return true;
    if (coop) return true;
    if (a.team && b.team && a.index === b.index) return true;
    if (a.teamNo != null && b.teamNo != null && Number(a.teamNo) === Number(b.teamNo)) return true;
    return false;
  }

  function opponentKey(seat) {
    if (seat.userId) return 'id:' + seat.userId;
    const n = normName(seat.name);
    return n ? 'name:' + n : '';
  }

  function h2hResult(me, opp, lowWins) {
    const mePlace = me && me.place != null && Number.isFinite(Number(me.place)) ? Number(me.place) : null;
    const oppPlace = opp && opp.place != null && Number.isFinite(Number(opp.place)) ? Number(opp.place) : null;
    if (mePlace != null && oppPlace != null) {
      if (mePlace === oppPlace) return 'T';
      return mePlace < oppPlace ? 'W' : 'L';
    }
    const ms = Number(me && me.score) || 0;
    const os = Number(opp && opp.score) || 0;
    if (ms === os) return 'T';
    if (lowWins) return ms < os ? 'W' : 'L';
    return ms > os ? 'W' : 'L';
  }

  function formatPlayTime(ms) {
    const n = Math.max(0, Math.round(Number(ms) || 0));
    if (n <= 0) return '';
    const totalMin = Math.round(n / 60000);
    if (totalMin < 1) return '< 1m';
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h > 0) return m ? h + 'h ' + m + 'm' : h + 'h';
    return m + 'm';
  }

  function winRatePct(wins, played) {
    if (!played) return null;
    return Math.round((wins / played) * 100);
  }

  function gameArtOf(gk) {
    return GAME_ART[gk] || GAME_ART.other;
  }

  function bestMeta(gk, lowWins, coop) {
    if (coop) return { bestUnit: '', bestLabel: 'Co-op' };
    if (lowWins) return { bestUnit: 'pts', bestLabel: 'Best' };
    if (VP_GAMES[gk]) return { bestUnit: 'VP', bestLabel: 'Best VP' };
    return { bestUnit: 'pts', bestLabel: 'Best' };
  }

  function streakLabel(n) {
    const v = Math.max(0, Number(n) || 0);
    return v === 1 ? '1 win' : v + ' wins';
  }

  function initialOf(name) {
    const s = cleanName(name);
    return s ? s.charAt(0).toUpperCase() : '?';
  }

  function formatWL(w, l, t) {
    const parts = [String(w), String(l)];
    if (t) parts.push(String(t));
    return parts.join('\u2013');
  }

  function togetherLabel(played, ties) {
    const games = played + (played === 1 ? ' game together' : ' games together');
    if (!ties) return games;
    return games + ' \u00b7 ' + ties + (ties === 1 ? ' tie' : ' ties');
  }

  function betterScore(low, a, b) {
    if (a == null) return b;
    if (b == null) return a;
    return low ? Math.min(a, b) : Math.max(a, b);
  }

  function computePlayerStats(games, user, opts) {
    opts = opts || {};
    const ident = identityOf(user);
    ident.norm = normName(ident.name);
    const list = Array.isArray(games) ? games.filter((g) => !isIncomplete(g)) : [];
    const mine = [];
    list.forEach((rec) => {
      const me = findMe(rec, ident);
      if (!me) return;
      const gk = gameKeyOf(rec);
      const expanded = expandSeats(rec);
      const applied = applyDescribe(rec, expanded);
      const me2 = applied.seats.find((s) => (me.userId && s.userId === me.userId) || (s.index === me.index && s.memberIndex === me.memberIndex)) || applied.seats.find((s) => normName(s.name) === normName(me.name));
      if (!me2) return;
      const coop = isCoop(rec, gk);
      const outcome = outcomeFor(me2, applied.seats, coop);
      mine.push({
        rec, gk, gameName: gameNameOf(gk, rec), me: me2, seats: applied.seats,
        coop, lowWins: applied.lowWins, outcome, when: whenMs(rec), durationMs: durationMsOf(rec),
        id: rec.id || rec.sharedGameId || null
      });
    });
    mine.sort((a, b) => a.when - b.when);

    const played = mine.length;
    const wins = mine.filter((g) => g.outcome === 'win').length;
    const losses = mine.filter((g) => g.outcome === 'loss').length;
    const ties = mine.filter((g) => g.outcome === 'tie').length;
    let currentStreak = 0;
    for (let i = mine.length - 1; i >= 0; i--) {
      if (mine[i].outcome === 'win') currentStreak++;
      else break;
    }
    let bestStreak = 0, run = 0;
    mine.forEach((g) => {
      if (g.outcome === 'win') { run++; if (run > bestStreak) bestStreak = run; }
      else run = 0;
    });
    const playTimeMs = mine.reduce((s, g) => s + (g.durationMs || 0), 0);

    const byGameMap = new Map();
    mine.forEach((g) => {
      let row = byGameMap.get(g.gk);
      if (!row) {
        const meta = bestMeta(g.gk, g.lowWins, g.coop);
        row = { gameKey: g.gk, gameName: g.gameName, art: gameArtOf(g.gk), played: 0, wins: 0, losses: 0, ties: 0, bestScore: null, lowWins: g.lowWins, coop: g.coop, scoreLabel: g.coop ? 'Co-op' : (g.lowWins ? 'Best Score' : 'High Score'), bestUnit: meta.bestUnit, bestLabel: meta.bestLabel };
        byGameMap.set(g.gk, row);
      }
      row.played++;
      if (g.outcome === 'win') row.wins++;
      else if (g.outcome === 'loss') row.losses++;
      else row.ties++;
      row.lowWins = row.lowWins || g.lowWins;
      row.coop = row.coop || g.coop;
      row.scoreLabel = row.coop ? 'Co-op' : (row.lowWins ? 'Best Score' : 'High Score');
      const meta = bestMeta(g.gk, row.lowWins, row.coop);
      row.bestUnit = meta.bestUnit;
      row.bestLabel = meta.bestLabel;
      if (!row.coop) row.bestScore = betterScore(row.lowWins, row.bestScore, g.me.score);
    });
    const byGame = [...byGameMap.values()].map((r) => Object.assign(r, { winRate: winRatePct(r.wins, r.played) }))
      .sort((a, b) => b.played - a.played || b.wins - a.wins || a.gameName.localeCompare(b.gameName));

    const h2hMap = new Map();
    mine.forEach((g) => {
      if (g.coop) return;
      g.seats.forEach((opp) => {
        if (sameSide(g.me, opp, g.coop)) return;
        if (g.me.userId && opp.userId && g.me.userId === opp.userId) return;
        if (!opp.userId && ident.norm && normName(opp.name) === ident.norm) return;
        const key = opponentKey(opp);
        if (!key) return;
        let row = h2hMap.get(key);
        if (!row) {
          row = {
            key, userId: opp.userId, name: opp.name, wins: 0, losses: 0, ties: 0, played: 0,
            byGame: new Map(), recent: []
          };
          h2hMap.set(key, row);
        }
        if (opp.name && (!row.name || row.name === 'Player')) row.name = opp.name;
        if (opp.userId && !row.userId) row.userId = opp.userId;
        const res = h2hResult(g.me, opp, g.lowWins);
        row.played++;
        if (res === 'W') row.wins++;
        else if (res === 'L') row.losses++;
        else row.ties++;
        let bg = row.byGame.get(g.gk);
        if (!bg) { bg = { gameKey: g.gk, gameName: g.gameName, wins: 0, losses: 0, ties: 0, played: 0 }; row.byGame.set(g.gk, bg); }
        bg.played++;
        if (res === 'W') bg.wins++;
        else if (res === 'L') bg.losses++;
        else bg.ties++;
        row.recent.push({
          id: g.id, gameKey: g.gk, gameName: g.gameName, when: g.when, result: res,
          myScore: g.me.score, theirScore: opp.score, outcome: g.outcome
        });
      });
    });

    const headToHead = [...h2hMap.values()].map((r) => {
      r.recent.sort((a, b) => b.when - a.when);
      const byGameArr = [...r.byGame.values()].sort((a, b) => b.played - a.played || a.gameName.localeCompare(b.gameName));
      return {
        key: r.key, userId: r.userId, name: r.name,
        wins: r.wins, losses: r.losses, ties: r.ties, played: r.played,
        winRate: winRatePct(r.wins, r.played),
        recordLabel: formatRecord(r.wins, r.losses, r.ties),
        byGame: byGameArr, recent: r.recent.slice(0, opts.recentLimit || 8)
      };
    }).sort((a, b) => b.played - a.played || a.name.localeCompare(b.name));

    return {
      empty: played === 0,
      overview: {
        gamesPlayed: played,
        wins, losses, ties,
        winRate: winRatePct(wins, played),
        currentWinStreak: currentStreak,
        bestWinStreak: bestStreak,
        playTimeMs,
        playTimeLabel: formatPlayTime(playTimeMs)
      },
      byGame,
      headToHead,
      games: mine
    };
  }

  function formatRecord(w, l, t) {
    const parts = [String(w) + 'W', String(l) + 'L'];
    if (t) parts.push(String(t) + 'T');
    return parts.join(' \u2013 ');
  }

  function findHeadToHead(stats, friend) {
    if (!stats || !Array.isArray(stats.headToHead) || !friend) return null;
    const id = friend.userId || friend.user_id || friend.id;
    if (id) {
      const hit = stats.headToHead.find((r) => r.userId && String(r.userId) === String(id));
      if (hit) return hit;
    }
    const n = normName(friend.displayName || friend.display_name || friend.name || '');
    if (!n) return null;
    return stats.headToHead.find((r) => normName(r.name) === n) || null;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function renderEmptyHtml() {
    return '<div class="ps-empty" role="status">'
      + '<p class="ps-empty-t">No saved games yet</p>'
      + '<p class="ps-empty-s">Save your first game to unlock win streaks, Personal Bests, and Head-to-Head records</p>'
      + '<button type="button" class="ps-empty-go" data-ps="play">Play</button>'
      + '</div>';
  }

  function chevronSvg() {
    return '<svg class="ps-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  }

  function renderBestRow(r) {
    const wr = r.winRate == null ? '\u2014' : String(r.winRate) + '%';
    const best = r.bestScore == null ? '\u2014' : String(r.bestScore);
    const art = r.art || gameArtOf(r.gameKey);
    return '<div class="ps-best">'
      + '<img class="ps-best-art" src="' + esc(art) + '" alt="" width="44" height="44" decoding="async">'
      + '<div class="ps-best-main"><div class="ps-best-name">' + esc(r.gameName) + '</div>'
      + '<div class="ps-best-sub">' + r.played + ' played \u00b7 ' + r.wins + (r.wins === 1 ? ' win' : ' wins') + '</div></div>'
      + '<div class="ps-best-rate"><span class="ps-best-rate-v">' + esc(wr) + '</span>'
      + '<span class="ps-best-rate-k">Win rate</span></div>'
      + '<div class="ps-best-score"><span class="ps-best-v">' + esc(best) + '</span>'
      + '<span class="ps-best-k">' + esc(r.bestLabel || r.scoreLabel || 'Best') + '</span></div></div>';
  }

  function renderHighlightRow(r) {
    return '<button type="button" class="ps-hl" data-ps-rival="' + esc(r.key) + '">'
      + '<span class="ps-av" aria-hidden="true">' + esc(initialOf(r.name)) + '</span>'
      + '<span class="ps-hl-main"><span class="ps-hl-name">' + esc(r.name) + '</span>'
      + '<span class="ps-hl-sub">' + esc(togetherLabel(r.played, r.ties)) + '</span></span>'
      + '<span class="ps-hl-rec">' + esc(formatWL(r.wins, r.losses, r.ties)) + '</span>'
      + chevronSvg()
      + '</button>';
  }

  function renderStatsHtml(stats) {
    if (!stats || stats.empty) return renderEmptyHtml();
    const o = stats.overview;
    const rate = o.winRate == null ? '\u2014' : String(o.winRate) + '%';
    let html = '<div class="ps-streak" role="group" aria-label="Win streak">'
      + '<div class="ps-streak-now"><div class="ps-streak-v">' + esc(streakLabel(o.currentWinStreak)) + '</div>'
      + '<div class="ps-streak-l">Current win streak</div></div>'
      + '<div class="ps-streak-best"><div class="ps-streak-v">' + esc(String(o.bestWinStreak)) + '</div>'
      + '<div class="ps-streak-l">Best streak</div></div></div>';

    html += '<div class="ps-strip" role="group" aria-label="Summary">'
      + '<div class="ps-strip-c"><div class="ps-strip-v">' + esc(o.gamesPlayed) + '</div><div class="ps-strip-l">Games</div></div>'
      + '<div class="ps-strip-c"><div class="ps-strip-v">' + esc(o.wins) + '</div><div class="ps-strip-l">Wins</div></div>'
      + '<div class="ps-strip-c"><div class="ps-strip-v">' + esc(rate) + '</div><div class="ps-strip-l">Win %</div></div>'
      + '</div>';

    html += '<div class="ps-stats-grid">';
    html += '<div class="ps-block"><h3 id="ps-bests-h" class="ps-h">Personal Bests</h3>';
    html += '<section class="ps-card" aria-labelledby="ps-bests-h"><div class="ps-bests">';
    stats.byGame.forEach((r) => { html += renderBestRow(r); });
    html += '</div></section></div>';

    html += '<div class="ps-block"><h3 id="ps-h2h-h" class="ps-h">Head-to-Head</h3>';
    html += '<section class="ps-card" aria-labelledby="ps-h2h-h">';
    if (!stats.headToHead.length) {
      html += '<p class="ps-muted">No opponents in your logged games yet. Cooperative games count toward your wins, and they do not create a head-to-head record.</p>';
    } else {
      html += '<div class="ps-hl-list">';
      stats.headToHead.slice(0, 3).forEach((r) => { html += renderHighlightRow(r); });
      html += '</div>';
      html += '<button type="button" class="ps-see-rivals" data-ps="rivals"><span>See all rivals</span>' + chevronSvg() + '</button>';
    }
    html += '</section></div></div>';
    return html;
  }

  function sharedGamesFor(stats, rival) {
    if (!stats || !Array.isArray(stats.games) || !rival) return [];
    return stats.games.filter((g) => {
      if (!g || g.coop) return false;
      return (g.seats || []).some((opp) => {
        if (!opp || opp === g.me) return false;
        if (g.me && opp.userId && g.me.userId && opp.userId === g.me.userId) return false;
        if (rival.userId && opp.userId) return String(opp.userId) === String(rival.userId);
        return normName(opp.name) === normName(rival.name);
      });
    }).slice().sort((a, b) => b.when - a.when);
  }

  function renderRivalDetail(stats, r) {
    let html = '<div class="ps-rival-detail">';
    html += '<ul class="ps-h2h-games">';
    r.byGame.forEach((g) => {
      html += '<li><span>' + esc(g.gameName) + '</span><span>' + esc(formatWL(g.wins, g.losses, g.ties)) + '</span></li>';
    });
    html += '</ul>';
    const shared = sharedGamesFor(stats, r);
    if (shared.length) {
      html += '<p class="ps-rival-h">Shared matches</p><ul class="ps-shared">';
      shared.forEach((g) => {
        const when = g.when ? new Date(g.when).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
        const opp = (g.seats || []).find((seat) => {
          if (!seat || seat === g.me) return false;
          if (r.userId && seat.userId) return String(seat.userId) === String(r.userId);
          return normName(seat.name) === normName(r.name);
        });
        const res = opp ? h2hResult(g.me, opp, g.lowWins) : 'T';
        const tag = res === 'W' ? 'Win' : res === 'L' ? 'Loss' : 'Tie';
        html += '<li><button type="button" class="ps-shared-btn" data-ps-game="' + esc(g.id || '') + '">'
          + '<span class="ps-shared-g">' + esc(g.gameName) + '</span>'
          + '<span class="ps-shared-r">' + esc(tag) + '</span>'
          + '<span class="ps-shared-d">' + esc(when) + '</span></button></li>';
      });
      html += '</ul>';
    }
    html += '</div>';
    return html;
  }

  function renderRivalsHtml(stats, openKey) {
    if (!stats || stats.empty) return renderEmptyHtml();
    if (!stats.headToHead.length) {
      return '<div class="ps-empty" role="status"><p class="ps-empty-t">No rivals yet</p>'
        + '<p class="ps-empty-s">Log a competitive game with another player to start a Head-to-Head record.</p></div>';
    }
    let html = '<div class="ps-rivals" role="list">';
    stats.headToHead.forEach((r) => {
      const open = !!(openKey && r.key === openKey);
      const wr = r.winRate == null ? 0 : r.winRate;
      html += '<div class="ps-rival' + (open ? ' is-open' : '') + '" role="listitem">';
      html += '<button type="button" class="ps-rival-btn" data-ps-rival="' + esc(r.key) + '" aria-expanded="' + (open ? 'true' : 'false') + '">'
        + '<span class="ps-av" aria-hidden="true">' + esc(initialOf(r.name)) + '</span>'
        + '<span class="ps-rival-main"><span class="ps-rival-name">' + esc(r.name) + '</span>'
        + '<span class="ps-rival-sub">' + esc(togetherLabel(r.played, r.ties)) + '</span>'
        + '<span class="ps-bar" aria-hidden="true"><span class="ps-bar-fill" style="width:' + wr + '%"></span></span></span>'
        + '<span class="ps-rival-side"><span class="ps-rival-rec">' + esc(formatWL(r.wins, r.losses, r.ties)) + '</span>'
        + '<span class="ps-rival-pct">' + (r.winRate == null ? '\u2014' : r.winRate + '%') + '</span></span>'
        + chevronSvg()
        + '</button>';
      if (open) html += renderRivalDetail(stats, r);
      html += '</div>';
    });
    html += '</div>';
    return html;
  }

  function renderH2hHtml(row) {
    if (!row) {
      return '<p class="ps-muted">You have not logged a competitive game with this friend yet.</p>';
    }
    const wr = row.winRate == null ? '\u2014' : String(row.winRate) + '%';
    let html = '<div class="ps-h2h-hero"><div class="ps-h2h-hero-rec">' + esc(row.recordLabel) + '</div>'
      + '<div class="ps-h2h-hero-sub">' + row.played + (row.played === 1 ? ' game together' : ' games together') + ' \u00b7 ' + wr + ' win rate</div></div>';
    html += '<h3 class="ps-h">By Game</h3><ul class="ps-h2h-games">';
    row.byGame.forEach((g) => {
      html += '<li><span>' + esc(g.gameName) + '</span><span>' + esc(formatRecord(g.wins, g.losses, g.ties)) + '</span></li>';
    });
    html += '</ul>';
    html += '<h3 class="ps-h">Recent games</h3><ul class="ps-recent">';
    row.recent.forEach((g) => {
      const when = g.when ? new Date(g.when).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
      const tag = g.result === 'W' ? 'Win' : g.result === 'L' ? 'Loss' : 'Tie';
      html += '<li><span class="ps-recent-g">' + esc(g.gameName) + '</span><span class="ps-recent-r">' + esc(tag) + '</span>'
        + '<span class="ps-recent-s">' + esc(String(g.myScore)) + '\u2013' + esc(String(g.theirScore)) + '</span>'
        + '<span class="ps-recent-d">' + esc(when) + '</span></li>';
    });
    html += '</ul>';
    return html;
  }

  const PURE = {
    normName, isIncomplete, durationMsOf, formatPlayTime, formatRecord, winRatePct,
    computePlayerStats, findHeadToHead, renderStatsHtml, renderRivalsHtml, renderH2hHtml, renderEmptyHtml, gameKeyOf,
    streakLabel, formatWL, bestMeta
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PURE;

  const doc = global.document;
  if (!doc || !doc.createElement) {
    global.TallyItPlayerStats = PURE;
    return;
  }

  const SVG = {
    close: '<svg class="ps-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };

  let histMode = 'matches';
  let openRivalKey = null;
  let sheetFriend = null;
  let lastFocus = null;
  let refreshing = false;

  function normMode(mode) {
    if (mode === 'stats' || mode === 'rivals') return mode;
    return 'matches';
  }

  function byId(id) { return doc.getElementById(id); }
  function state() {
    try { return global.ScoreTracker && ScoreTracker.getState ? ScoreTracker.getState() : null; } catch (_) { return null; }
  }
  function currentUser() {
    const E = global.TallyItV26HistoryEngine;
    try { if (E && E.user) return E.user(); } catch (_) {}
    return null;
  }
  function displayName() {
    const st = state();
    const social = st && st.social;
    const prof = social && social.profile;
    if (prof && prof.display_name) return String(prof.display_name);
    if (st && st.selfPlayer && st.selfPlayer.name) return String(st.selfPlayer.name);
    const label = byId('soc-display-name-label');
    return label ? String(label.textContent || '').trim() : '';
  }
  function signedIn() { return !!currentUser(); }
  function historyGames() {
    const E = global.TallyItV26HistoryEngine;
    try { if (E && E.entries) return E.entries() || []; } catch (_) {}
    const st = state();
    return (st && Array.isArray(st.history)) ? st.history : [];
  }
  function meUser() {
    const u = currentUser() || {};
    return { id: u.id || null, displayName: displayName() };
  }
  function statsNow() {
    return computePlayerStats(historyGames(), meUser());
  }
  function friendsAccepted() {
    const st = state();
    const fr = st && st.social && st.social.friends;
    return (fr && Array.isArray(fr.accepted)) ? fr.accepted : [];
  }

  function ensureHistSeg() {
    const view = byId('view-history');
    if (!view) return null;
    let seg = byId('ps-hist-seg');
    const card = view.querySelector('.card') || view;
    const h2 = card.querySelector('h2');
    if (!seg) {
      seg = doc.createElement('div');
      seg.id = 'ps-hist-seg';
      seg.className = 'ps-seg';
      seg.setAttribute('role', 'tablist');
      seg.setAttribute('aria-label', 'History sections');
      if (h2 && h2.nextSibling) card.insertBefore(seg, h2.nextSibling);
      else card.insertBefore(seg, card.firstChild);
      seg.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ps-mode]');
        if (!b) return;
        setHistMode(b.getAttribute('data-ps-mode'));
      });
    }
    if (!seg.querySelector('[data-ps-mode="rivals"]')) {
      seg.innerHTML = '<button type="button" class="ps-seg-btn" role="tab" data-ps-mode="matches" aria-selected="true">Matches</button>'
        + '<button type="button" class="ps-seg-btn" role="tab" data-ps-mode="stats" aria-selected="false">Stats</button>'
        + '<button type="button" class="ps-seg-btn" role="tab" data-ps-mode="rivals" aria-selected="false">Rivals</button>';
    }
    return seg;
  }

  function ensureStatsPanel() {
    const view = byId('view-history');
    if (!view) return null;
    let panel = byId('ps-stats-panel');
    if (panel) return panel;
    const list = byId('history-list');
    panel = doc.createElement('div');
    panel.id = 'ps-stats-panel';
    panel.className = 'ps-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-label', 'My Stats');
    if (list && list.parentNode) list.parentNode.appendChild(panel);
    else (view.querySelector('.card') || view).appendChild(panel);
    panel.addEventListener('click', onPanelClick);
    return panel;
  }

  function ensureRivalsPanel() {
    const view = byId('view-history');
    if (!view) return null;
    let panel = byId('ps-rivals-panel');
    if (panel) return panel;
    const list = byId('history-list');
    panel = doc.createElement('div');
    panel.id = 'ps-rivals-panel';
    panel.className = 'ps-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-label', 'Rivals');
    if (list && list.parentNode) list.parentNode.appendChild(panel);
    else (view.querySelector('.card') || view).appendChild(panel);
    panel.addEventListener('click', onPanelClick);
    return panel;
  }

  function onPanelClick(e) {
    const go = e.target.closest('[data-ps="play"]');
    if (go && global.showView) { global.showView('new'); return; }
    const rivals = e.target.closest('[data-ps="rivals"]');
    if (rivals) { setHistMode('rivals'); return; }
    const gameBtn = e.target.closest('[data-ps-game]');
    if (gameBtn) {
      const id = gameBtn.getAttribute('data-ps-game');
      if (id && global.TallyItV26History && global.TallyItV26History.open) global.TallyItV26History.open(id);
      return;
    }
    const rivalBtn = e.target.closest('[data-ps-rival]');
    if (rivalBtn) {
      const key = rivalBtn.getAttribute('data-ps-rival');
      if (histMode !== 'rivals') {
        openRivalKey = key;
        setHistMode('rivals');
      } else {
        openRivalKey = openRivalKey === key ? null : key;
        paintRivals();
      }
    }
  }

  function setHistMode(mode) {
    histMode = normMode(mode);
    const view = byId('view-history');
    if (view) view.classList.toggle('ps-stats-on', histMode !== 'matches');
    const seg = ensureHistSeg();
    if (seg) {
      seg.hidden = !signedIn();
      [...seg.querySelectorAll('[data-ps-mode]')].forEach((b) => {
        const on = b.getAttribute('data-ps-mode') === histMode;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    const statsPanel = ensureStatsPanel();
    const rivalsPanel = ensureRivalsPanel();
    const tools = byId('v27-hl-tools');
    const list = byId('history-list');
    if (histMode === 'stats' || histMode === 'rivals') {
      if (tools) tools.hidden = true;
      if (list) list.hidden = true;
      if (statsPanel) statsPanel.hidden = histMode !== 'stats';
      if (rivalsPanel) rivalsPanel.hidden = histMode !== 'rivals';
      if (histMode === 'stats') paintStats();
      else paintRivals();
    } else {
      if (statsPanel) statsPanel.hidden = true;
      if (rivalsPanel) rivalsPanel.hidden = true;
      if (list) list.hidden = false;
      if (tools && list && list.getAttribute('data-v27-count') !== '0') tools.hidden = false;
    }
  }

  function setHtml(el, html) {
    if (!el) return;
    if (el.getAttribute('data-ps-html') === html) return;
    el.setAttribute('data-ps-html', html);
    el.innerHTML = html;
  }

  function paintStats() {
    const panel = ensureStatsPanel();
    if (!panel) return;
    if (!signedIn()) {
      setHtml(panel, '<div class="ps-empty" role="status"><p class="ps-empty-t">Sign in to see your stats</p><p class="ps-empty-s">Stats are counted from games logged to your account.</p></div>');
      return;
    }
    setHtml(panel, renderStatsHtml(statsNow()));
  }

  function paintRivals() {
    const panel = ensureRivalsPanel();
    if (!panel) return;
    if (!signedIn()) {
      setHtml(panel, '<div class="ps-empty" role="status"><p class="ps-empty-t">Sign in to see your rivals</p><p class="ps-empty-s">Head-to-Head records are counted from games logged to your account.</p></div>');
      return;
    }
    setHtml(panel, renderRivalsHtml(statsNow(), openRivalKey));
  }

  function ensureProfileBtn() {
    const card = doc.querySelector('#view-social .soc-profile-card');
    if (!card) return;
    let btn = byId('ps-view-stats');
    if (!btn) {
      btn = doc.createElement('button');
      btn.type = 'button';
      btn.id = 'ps-view-stats';
      btn.className = 'ps-view-stats';
      btn.textContent = 'View Stats';
      const msg = byId('soc-profile-msg');
      if (msg) card.insertBefore(btn, msg);
      else card.appendChild(btn);
      btn.addEventListener('click', openMyStats);
    }
    btn.hidden = !signedIn();
  }

  function scrollHistoryTop() {
    try { global.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }
    catch (_) { try { global.scrollTo(0, 0); } catch (__) {} }
  }

  function openMyStats() {
    if (global.showView) global.showView('history');
    setHistMode('stats');
    scrollHistoryTop();
  }

  function friendFromRow(row) {
    if (!row) return null;
    const inc = row.querySelector('[onclick*="includeFriendInNextGame"]');
    let id = null;
    if (inc) {
      const m = /includeFriendInNextGame\('([^']+)'\)/.exec(inc.getAttribute('onclick') || '');
      if (m) id = m[1];
    }
    const nameEl = row.querySelector('.soc-row-name');
    const name = nameEl ? nameEl.textContent.trim() : '';
    const friends = friendsAccepted();
    const hit = friends.find((f) => String(f.userId || f.id) === String(id)) || friends.find((f) => normName(f.displayName || f.name) === normName(name));
    return hit || { userId: id, displayName: name, name: name };
  }

  function paintFriendPills() {
    const list = byId('soc-friends-list');
    if (!list || !signedIn()) return;
    const stats = statsNow();
    [...list.querySelectorAll('.soc-row')].forEach((row) => {
      const friend = friendFromRow(row);
      const rec = findHeadToHead(stats, friend);
      let pill = row.querySelector('.ps-h2h-pill');
      if (!rec) { if (pill) pill.remove(); return; }
      if (!pill) {
        pill = doc.createElement('button');
        pill.type = 'button';
        pill.className = 'ps-h2h-pill';
        const info = row.querySelector('.soc-row-info') || row.querySelector('.soc-row-main');
        if (info) info.appendChild(pill);
        else row.appendChild(pill);
      }
      if (pill.textContent !== rec.recordLabel) pill.textContent = rec.recordLabel;
      const aria = 'Head-to-head vs ' + (friend.displayName || friend.name || rec.name) + ', ' + rec.recordLabel;
      if (pill.getAttribute('aria-label') !== aria) pill.setAttribute('aria-label', aria);
      pill.onclick = (e) => { e.preventDefault(); e.stopPropagation(); openRivalFromFriend(friend, rec); };
    });
  }

  function ensureSheet() {
    let sheet = byId('ps-h2h-sheet');
    if (sheet) return sheet;
    const scrim = doc.createElement('div');
    scrim.id = 'ps-h2h-scrim';
    scrim.className = 'ps-scrim';
    scrim.hidden = true;
    scrim.addEventListener('click', closeH2h);
    sheet = doc.createElement('div');
    sheet.id = 'ps-h2h-sheet';
    sheet.className = 'ps-sheet';
    sheet.hidden = true;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', 'ps-h2h-title');
    sheet.innerHTML = '<div class="ps-sheet-card">'
      + '<div class="ps-sheet-head"><h2 id="ps-h2h-title">Head-to-Head</h2>'
      + '<button type="button" class="ps-sheet-x" aria-label="Close">' + SVG.close + '</button></div>'
      + '<div id="ps-h2h-body" class="ps-sheet-body"></div></div>';
    sheet.querySelector('.ps-sheet-x').addEventListener('click', closeH2h);
    sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeH2h(); } });
    doc.body.appendChild(scrim);
    doc.body.appendChild(sheet);
    return sheet;
  }

  function openRivalFromFriend(friend, rec) {
    const row = rec || findHeadToHead(statsNow(), friend);
    openRivalKey = row && row.key ? row.key : null;
    if (global.showView) global.showView('history');
    setHistMode('rivals');
    scrollHistoryTop();
  }

  function openH2h(friend, rec) {
    const sheet = ensureSheet();
    const scrim = byId('ps-h2h-scrim');
    sheetFriend = friend;
    lastFocus = doc.activeElement;
    const name = (friend && (friend.displayName || friend.name)) || (rec && rec.name) || 'Friend';
    byId('ps-h2h-title').textContent = 'Head-to-Head vs ' + name;
    setHtml(byId('ps-h2h-body'), renderH2hHtml(rec || findHeadToHead(statsNow(), friend)));
    sheet.hidden = false;
    scrim.hidden = false;
    const x = sheet.querySelector('.ps-sheet-x');
    if (x) x.focus();
  }

  function closeH2h() {
    const sheet = byId('ps-h2h-sheet');
    const scrim = byId('ps-h2h-scrim');
    if (sheet) sheet.hidden = true;
    if (scrim) scrim.hidden = true;
    sheetFriend = null;
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (_) {}
  }

  let obs = null;
  let refreshTimer = null;

  function refresh() {
    if (refreshing) return;
    refreshing = true;
    if (obs) obs.disconnect();
    try { refreshNow(); } finally {
      refreshing = false;
      watch();
    }
  }

  function scheduleRefresh() {
    if (refreshTimer) return;
    refreshTimer = setTimeout(() => { refreshTimer = null; refresh(); }, 40);
  }

  function refreshNow() {
    if (!signedIn()) {
      const btn = byId('ps-view-stats');
      if (btn) btn.hidden = true;
      const seg = byId('ps-hist-seg');
      if (seg) seg.hidden = true;
      if (histMode !== 'matches') setHistMode('matches');
    }
    ensureHistSeg();
    ensureStatsPanel();
    ensureRivalsPanel();
    ensureProfileBtn();
    if (histMode === 'matches') setHistMode('matches');
    if (histMode === 'stats' || histMode === 'rivals') {
      const tools = byId('v27-hl-tools');
      const list = byId('history-list');
      if (tools && !tools.hidden) tools.hidden = true;
      if (list && !list.hidden) list.hidden = true;
      if (histMode === 'stats') paintStats();
      else paintRivals();
    }
    paintFriendPills();
    if (sheetFriend && byId('ps-h2h-sheet') && !byId('ps-h2h-sheet').hidden) {
      setHtml(byId('ps-h2h-body'), renderH2hHtml(findHeadToHead(statsNow(), sheetFriend)));
    }
  }

  function watch() {
    if (!obs) return;
    const hist = byId('view-history');
    const friends = byId('soc-friends-list');
    const social = byId('view-social');
    if (hist) obs.observe(hist, { childList: true, subtree: true });
    if (friends) obs.observe(friends, { childList: true, subtree: true });
    if (social) obs.observe(social, { childList: true, subtree: false });
  }

  function boot() {
    obs = new MutationObserver(() => { scheduleRefresh(); });
    refresh();
    doc.addEventListener('click', (e) => {
      const nav = e.target.closest && e.target.closest('.bottom-nav button, [data-view]');
      if (nav) setTimeout(refresh, 50);
    });
    global.addEventListener('tally:display-name', () => refresh());
  }

  const api = Object.assign({}, PURE, {
    refresh, openMyStats, openH2h, closeH2h, setHistMode, statsNow, openRivalFromFriend
  });
  global.TallyItPlayerStats = api;

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);

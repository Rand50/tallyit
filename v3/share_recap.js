/* TallyIt v93 - Option B Game-Themed Poster Recap (window.TallyItShareRecap)
   Client-side 1080x1350 PNG from the post-log celebration, History detail, and Feed detail.
   Original palettes and vector motifs only. No backend or SQL. Pure helpers export for Node tests. */
(function (global) {
  'use strict';

  const CARD_W = 1080, CARD_H = 1350;
  const SITE = 'tallyit.fun';
  const LOW_KEYS = { hearts: 1, rummikub: 1 };

  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
  function str(v) { return String(v == null ? '' : v).trim(); }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function isPlainStandard(v) { return /^\s*standard\s*$/i.test(String(v || '')); }

  function gameKeyOf(rec) {
    if (!rec) return 'other';
    try {
      if (global.TallyItRecordTools && TallyItRecordTools.gameKeyOf) return TallyItRecordTools.gameKeyOf(rec);
    } catch (_) {}
    return str(rec.type || rec.game_key || rec.gameKey || rec.game_type) || 'other';
  }

  function gameNameOf(rec, gk) {
    if (rec && rec.gameName) return str(rec.gameName);
    try {
      const list = (global.TallyItV26HistoryEngine && TallyItV26HistoryEngine.games && TallyItV26HistoryEngine.games()) || [];
      const hit = list.find((g) => g && g.id === gk);
      if (hit && (hit.name || hit.title)) return str(hit.name || hit.title);
    } catch (_) {}
    const names = {
      catan: 'Catan', flip7: 'Flip 7', carcassonne: 'Carcassonne', nertz: 'Nertz', rummikub: 'Rummikub',
      '7wonders': '7 Wonders', hearts: 'Hearts', ohhell: 'Oh Hell', qwirkle: 'Qwirkle', spoons: 'Spoons',
      aeonsend: "Aeon's End", backgammon: 'Backgammon', tickettoride: 'Ticket to Ride',
      terraformingmars: 'Terraforming Mars', euchre: 'Euchre', wingspan: 'Wingspan', harmonies: 'Harmonies', cascadia: 'Cascadia', azul: 'Azul', yahtzee: 'Yahtzee', liarsdice: "Liar's Dice", betweentwocities: 'Between Two Cities', betweentwocastles: 'Between Two Castles', wyrmspan: 'Wyrmspan', viticulture: 'Viticulture', libertalia: 'Libertalia', skyjo: 'Skyjo', other: 'Custom game'
    };
    return names[gk] || 'Game';
  }

  function variationOf(rec) {
    const v = str(rec && (rec.v22VariationName || rec.variation_name || rec.variationName
      || (rec.variation && (rec.variation.name || rec.variation)) || rec.version));
    return !v || isPlainStandard(v) ? '' : v;
  }

  function dateOf(rec) {
    return (rec && (rec.endTime || rec.ended_at || rec.date || rec.playedAt || rec.startTime || rec.started_at)) || '';
  }

  function formatDate(iso) {
    const t = Date.parse(iso || '');
    if (!t) {
      const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(iso || ''));
      return m ? m[1] : '';
    }
    try {
      return new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    } catch (_) {
      return new Date(t).toISOString().slice(0, 10);
    }
  }

  function isoDate(iso) {
    const s = String(iso || '');
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(s);
    if (m) return m[1];
    const t = Date.parse(s);
    if (!t) return '';
    const d = new Date(t);
    const y = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const da = String(d.getDate()).padStart(2, '0');
    return y + '-' + mo + '-' + da;
  }

  function durationSeconds(rec) {
    if (!rec || typeof rec !== 'object') return 0;
    const ms = num(rec.durationMs || rec.duration_ms || (rec.meta && rec.meta.durationMs));
    if (ms > 0) return Math.floor(ms / 1000);
    const cands = [
      rec.duration_seconds, rec.durationSeconds,
      rec.meta && rec.meta.duration_seconds,
      rec.payload && rec.payload.duration_seconds,
      rec.payload && rec.payload.meta && rec.payload.meta.duration_seconds
    ];
    for (let i = 0; i < cands.length; i++) {
      const n = Math.floor(num(cands[i]));
      if (n > 0) return n;
    }
    try {
      if (global.TallyItGameTimer && TallyItGameTimer.lookupDuration) return num(TallyItGameTimer.lookupDuration(rec));
    } catch (_) {}
    return 0;
  }

  function formatDuration(seconds) {
    const s = Math.max(0, Math.floor(num(seconds)));
    if (s <= 0) return '';
    if (s < 60) return '< 1m';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return m ? h + 'h ' + m + 'm' : h + 'h';
    return m + 'm';
  }

  function noteOf(rec) {
    if (!rec) return '';
    const cands = [
      rec.note, rec.gameNote, rec.game_note,
      rec.meta && rec.meta.note,
      rec.payload && rec.payload.note,
      rec.payload && rec.payload.meta && rec.payload.meta.note
    ];
    for (let i = 0; i < cands.length; i++) {
      const t = str(cands[i]);
      if (t) return t;
    }
    try {
      const V30 = global.TallyItV30;
      const sid = rec.sharedGameId || rec.id;
      if (V30 && V30._notes && sid && V30._notes.get) {
        const n = V30._notes.get(String(sid));
        if (n && n.note) return str(n.note);
      }
    } catch (_) {}
    return '';
  }

  function noteSnippet(note) {
    const t = str(note).replace(/\s+/g, ' ');
    if (!t) return '';
    if (t.length <= 140) return t;
    return t.slice(0, 137).replace(/\s+\S*$/, '') + '...';
  }

  function playerName(p, i) {
    if (!p) return 'Player ' + (i + 1);
    if (p.name) return str(p.name);
    if (Array.isArray(p.members) && p.members.length) return p.members.map((m) => str(m.name)).filter(Boolean).join(' / ') || ('Team ' + (i + 1));
    return 'Player ' + (i + 1);
  }

  function rosterOf(p) {
    const src = (p && Array.isArray(p.members) && p.members.length) ? p.members
      : (p && Array.isArray(p.partners) && p.partners.length) ? p.partners
      : (p && Array.isArray(p.roster) && p.roster.length) ? p.roster
      : [];
    return src.map((m) => str(m && (m.name || m.display_name || m))).filter(Boolean);
  }

  function nertzCallsOf(p) {
    if (!p) return 0;
    const meta = (p.meta && typeof p.meta === 'object') ? p.meta : {};
    return Math.max(0, num(p.nertzCalls != null ? p.nertzCalls : (p.nertz_calls != null ? p.nertz_calls : meta.nertz_calls)));
  }

  function decorateStanding(row, src, gk) {
    const roster = rosterOf(src);
    if (roster.length) row.roster = roster;
    if (gk === 'nertz') row.nertzCalls = nertzCallsOf(src);
    if (src && (src.team === 0 || src.team === 1)) row.team = src.team;
    return row;
  }

  function groupEuchreStandings(rows) {
    if (!rows || !rows.some((r) => r.team === 0 || r.team === 1)) return rows;
    const groups = { 0: [], 1: [] };
    rows.forEach((r) => {
      const team = r.team === 1 ? 1 : 0;
      groups[team].push(r);
    });
    const out = [0, 1].map((team) => {
      const members = groups[team];
      const first = members[0] || {};
      const roster = members.map((m) => str(m.name)).filter(Boolean);
      return {
        name: 'Team ' + (team + 1),
        score: first.score,
        place: first.place,
        isWinner: members.some((m) => m.isWinner),
        index: team,
        roster: roster,
        team: team
      };
    }).filter((r) => r.roster.length);
    out.sort((a, b) => a.place - b.place || a.index - b.index);
    return out.length ? out : rows;
  }

  function lowWinsOf(rec, gk) {
    if (rec && rec.lowWins === true) return true;
    if (rec && rec.lowWins === false) return false;
    if (gk === 'spoons') return false;
    if (LOW_KEYS[gk]) {
      if (gk === 'rummikub') {
        const v = str(rec && (rec.version || rec.mode || rec.rummikubMode)).toLowerCase();
        if (/classic|\+\/-|plus/.test(v)) return false;
      }
      return true;
    }
    return false;
  }

  function coopOf(rec) {
    const meta = (rec && rec.meta) || (rec && rec.payload && rec.payload.meta) || {};
    const a = meta.aeonsend;
    if (!a || (meta.result !== 'players' && meta.result !== 'nemesis')) return null;
    const mages = (a.mages || []).map((m) => ({ player: str(m.player), mage: str(m.name) }));
    return { win: meta.result === 'players', nemesis: str(a.nemesis && a.nemesis.name) || 'The nemesis', mages: mages };
  }

  function describePlayers(rec) {
    try {
      if (global.TallyItRecordTools && TallyItRecordTools.describeRecord) {
        const model = TallyItRecordTools.describeRecord(rec);
        if (model && Array.isArray(model.players) && model.players.length) {
          const gk = gameKeyOf(rec);
          return {
            model: model,
            rows: model.players.map((p, i) => decorateStanding({
              name: str(p.name),
              score: p.score,
              place: num(p.place) || 0,
              isWinner: !!p.isWinner,
              index: p.index
            }, Object.assign({}, (rec.players && rec.players[p.index != null ? p.index : i]) || {}, p), gk))
          };
        }
      }
    } catch (_) {}
    return null;
  }

  function rankedStandings(rec) {
    rec = rec || {};
    const gk = gameKeyOf(rec);
    const coop = coopOf(rec);
    if (coop) {
      const rows = [];
      if (coop.win) {
        coop.mages.forEach((m, i) => rows.push({ name: m.player || m.mage, score: '', place: 1, isWinner: true, index: i, sub: m.player ? m.mage : '' }));
        rows.push({ name: coop.nemesis, score: '', place: 2, isWinner: false, index: coop.mages.length, sub: 'Nemesis' });
      } else {
        rows.push({ name: coop.nemesis, score: '', place: 1, isWinner: true, index: 0, sub: 'Nemesis' });
        coop.mages.forEach((m, i) => rows.push({ name: m.player || m.mage, score: '', place: 2, isWinner: false, index: i + 1, sub: m.player ? m.mage : '' }));
      }
      return rows;
    }
    const described = describePlayers(rec);
    if (described) {
      const rows = described.rows.slice().sort((a, b) => a.place - b.place || a.index - b.index);
      return gk === 'euchre' ? groupEuchreStandings(rows) : rows;
    }
    const players = Array.isArray(rec.players) ? rec.players : [];
    const low = lowWinsOf(rec, gk);
    const rows = players.map((p, i) => decorateStanding({
      name: playerName(p, i),
      score: gk === 'spoons' ? (p.eliminatedRound != null ? p.eliminatedRound : '') : num(p.score),
      raw: num(p.score),
      index: i,
      eliminatedRound: p.eliminatedRound
    }, p, gk));
    if (gk === 'spoons') {
      const winner = str(rec.winner);
      rows.sort((a, b) => {
        const aw = a.name === winner || a.eliminatedRound == null ? 0 : 1;
        const bw = b.name === winner || b.eliminatedRound == null ? 0 : 1;
        if (aw !== bw) return aw - bw;
        return (b.eliminatedRound || 99) - (a.eliminatedRound || 99);
      });
    } else {
      rows.sort((a, b) => (low ? a.raw - b.raw : b.raw - a.raw) || a.index - b.index);
    }
    let place = 1;
    rows.forEach((r, i) => {
      if (i > 0) {
        const prev = rows[i - 1];
        const same = gk === 'spoons' ? false : r.raw === prev.raw;
        place = same ? prev.place : i + 1;
      }
      r.place = place;
      r.isWinner = place === 1;
    });
    rows.forEach((r) => { delete r.raw; });
    return gk === 'euchre' ? groupEuchreStandings(rows) : rows;
  }

  function diceCounts(stats) {
    const counts = {};
    const src = (stats && stats.counts) || {};
    for (let n = 2; n <= 12; n++) counts[n] = num(src[n] != null ? src[n] : src[String(n)]);
    return counts;
  }

  function mostRolledOf(counts) {
    let max = 0;
    for (let n = 2; n <= 12; n++) max = Math.max(max, num(counts[n]));
    if (max <= 0) return [];
    const tops = [];
    for (let n = 2; n <= 12; n++) if (num(counts[n]) === max) tops.push(n);
    return tops;
  }

  function diceSummary(stats) {
    if (!stats || typeof stats !== 'object') return null;
    const total = num(stats.totalRolls);
    if (total <= 0) return null;
    const counts = diceCounts(stats);
    const most = Array.isArray(stats.mostRolled) && stats.mostRolled.length ? stats.mostRolled.map(num) : mostRolledOf(counts);
    let max = 1;
    for (let n = 2; n <= 12; n++) max = Math.max(max, counts[n]);
    const bars = [];
    for (let n = 2; n <= 12; n++) bars.push({ pip: n, count: counts[n], hot: n === 6 || n === 8, max: max });
    return { totalRolls: total, counts: counts, mostRolled: most, bars: bars };
  }

  function diceStatsOf(rec) {
    if (!rec) return null;
    return (rec.meta && rec.meta.diceStats)
      || (rec.payload && rec.payload.meta && rec.payload.meta.diceStats)
      || rec.diceStats
      || null;
  }

  function normalizeRecap(rec) {
    rec = rec || {};
    const gk = gameKeyOf(rec);
    const standings = rankedStandings(rec);
    const coop = coopOf(rec);
    const winners = standings.filter((r) => r.isWinner);
    const winnerNames = winners.map((r) => r.name);
    const tied = !coop && winners.length > 1;
    let winnerLabel = 'Winner';
    let winnerDetail = winnerNames.join(', ');
    let winnerScore = winners.length ? winners[0].score : '';
    if (coop) {
      winnerLabel = coop.win ? 'Victory' : 'Defeat';
      winnerDetail = coop.win
        ? 'The mages defeated ' + coop.nemesis
        : coop.nemesis + ' defeated the mages';
      winnerScore = '';
    } else if (tied) {
      winnerLabel = 'Winners (tied)';
    } else if (!winnerNames.length) {
      winnerLabel = 'Result';
      winnerDetail = 'No winner recorded';
    }
    const dateRaw = dateOf(rec);
    const note = noteSnippet(noteOf(rec));
    const lowWins = lowWinsOf(rec, gk);
    return {
      gameKey: gk,
      gameName: gameNameOf(rec, gk),
      variation: variationOf(rec),
      dateRaw: dateRaw,
      dateLabel: formatDate(dateRaw),
      dateIso: isoDate(dateRaw),
      durationSeconds: durationSeconds(rec),
      durationLabel: formatDuration(durationSeconds(rec)),
      lowWins: lowWins,
      standings: standings,
      players: standings,
      winnerNames: winnerNames,
      winnerLabel: winnerLabel,
      winnerDetail: winnerDetail,
      winnerScore: winnerScore,
      tied: tied,
      margin: winningMargin(standings, lowWins, tied, coop),
      coop: coop,
      dice: diceSummary(diceStatsOf(rec)),
      note: note,
      raw: rec
    };
  }

  const VP_KEYS = {
    catan: 1, '7wonders': 1, wingspan: 1, wyrmspan: 1, viticulture: 1,
    terraformingmars: 1, harmonies: 1, cascadia: 1, betweentwocastles: 1,
    betweentwocities: 1, libertalia: 1
  };

  function scoreUnit(gk) {
    return VP_KEYS[gk] ? 'VP' : 'POINTS';
  }

  function winningMargin(standings, lowWins, tied, coop) {
    if (coop || tied || !standings || standings.length < 2) return null;
    const win = standings.find((r) => r.isWinner);
    const next = standings.find((r) => !r.isWinner);
    if (!win || !next) return null;
    const a = Number(win.score), b = Number(next.score);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    const gap = lowWins ? b - a : a - b;
    return gap >= 0 ? gap : null;
  }

  function spotlightOf(recap) {
    const r = recap && recap.standings ? recap : normalizeRecap(recap);
    const unit = scoreUnit(r.gameKey);
    if (r.coop) {
      return {
        eyebrow: r.winnerLabel || 'Result',
        name: String(r.winnerDetail || '').toUpperCase(),
        marginLabel: r.coop.win ? 'The table held' : 'The nemesis won',
        score: '',
        unit: '',
        tied: false
      };
    }
    const names = (r.winnerNames || []).map((n) => String(n || '').toUpperCase()).filter(Boolean);
    let marginLabel = '';
    if (r.tied) marginLabel = 'Tied for 1st';
    else if (r.margin != null) {
      marginLabel = unit === 'VP'
        ? 'Won by ' + r.margin + ' VP'
        : 'Won by ' + r.margin + (r.margin === 1 ? ' point' : ' points');
    }
    const winners = (r.standings || []).filter((row) => row.isWinner);
    const roster = (!r.tied && winners[0] && Array.isArray(winners[0].roster)) ? winners[0].roster.slice() : [];
    const nertzCalls = (!r.tied && winners[0] && r.gameKey === 'nertz') ? Math.max(0, num(winners[0].nertzCalls)) : 0;
    return {
      eyebrow: names.length ? 'Winner' : 'Result',
      name: names.join(' & ') || 'NO WINNER RECORDED',
      marginLabel: marginLabel,
      score: r.winnerScore,
      unit: unit,
      tied: !!r.tied,
      roster: roster,
      nertzCalls: nertzCalls
    };
  }

  function ordinal(n) {
    const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  function standingsLayout(recap) {
    const r = recap && recap.standings ? recap : normalizeRecap(recap);
    const rows = (r.standings || []).map((row) => ({
      place: row.place,
      placeLabel: ordinal(row.place),
      name: row.name,
      score: row.score,
      isWinner: !!row.isWinner,
      roster: Array.isArray(row.roster) ? row.roster.slice() : [],
      nertzCalls: Math.max(0, num(row.nertzCalls))
    }));
    const mode = rows.length >= 5 ? 'grid' : 'columns';
    return { mode: mode, columns: mode === 'grid' ? 2 : Math.max(rows.length, 1), rows: rows };
  }

  function hexLum(hex) {
    const n = parseInt(String(hex || '').replace('#', ''), 16);
    if (!Number.isFinite(n)) return 0;
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  }

  function contrastRatio(a, b) {
    const l1 = hexLum(a), l2 = hexLum(b);
    const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
    return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
  }

  const THEMES = {
    flip7: { banner: '#2fb3ac', wave: '#1f8f8a', ink: '#152238', muted: '#1c3a48', accent: '#f5e6b8', score: '#1d4ed8', scrim: '#113b3c', motif: 'cards' },
    '7wonders': { banner: '#e08a3c', wave: '#c46e28', ink: '#152238', muted: '#3a2a18', accent: '#f5e6b8', score: '#1d4ed8', scrim: '#3a2414', motif: 'columns' },
    carcassonne: { banner: '#6fbf4a', wave: '#4e9a32', ink: '#152238', muted: '#1e3a18', accent: '#f5e6b8', score: '#1d4ed8', scrim: '#1c3320', motif: 'meeples' },
    catan: { banner: '#e08a42', wave: '#c46a28', ink: '#152238', muted: '#3a2414', accent: '#f5e6b8', score: '#1d4ed8', scrim: '#3d2416', motif: 'hexes' },
    ohhell: { banner: '#2f9a68', wave: '#1f7a50', ink: '#152238', muted: '#152238', accent: '#f5e6b8', score: '#1d4ed8', scrim: '#143328', motif: 'tricks' },
    hearts: { banner: '#bf3f4b', wave: '#9a303a', ink: '#faf6ee', muted: '#faf6ee', accent: '#f5e6b8', score: '#f5b800', scrim: '#3a141c', motif: 'hearts' },
    nertz: { banner: '#071222', wave: '#0c1d36', ink: '#faf6ee', muted: '#d8cba8', accent: '#e6c677', score: '#f5b800', scrim: '#0c1d36', motif: 'parlor' },
    rummikub: { banner: '#3268be', wave: '#2458b0', ink: '#faf6ee', muted: '#f3ead8', accent: '#f5e6b8', score: '#f5b800', scrim: '#142848', motif: 'tiles' },
    qwirkle: { banner: '#765abe', wave: '#5a4298', ink: '#faf6ee', muted: '#faf6ee', accent: '#f5e6b8', score: '#f5b800', scrim: '#241848', motif: 'tiles' },
    spoons: { banner: '#c4783a', wave: '#9a5424', ink: '#152238', muted: '#152238', accent: '#f5e6b8', score: '#1d4ed8', scrim: '#2a1810', motif: 'spoons' },
    aeonsend: { banner: '#3a2e24', wave: '#241e18', ink: '#faf6ee', muted: '#d8c4a8', accent: '#ffc45c', score: '#f5b800', scrim: '#1b1713', motif: 'rift' },
    backgammon: { banner: '#c4a15a', wave: '#9a7840', ink: '#152238', muted: '#3a2a18', accent: '#f5e6b8', score: '#1d4ed8', scrim: '#2a1810', motif: 'points' },
    tickettoride: { banner: '#347553', wave: '#24583c', ink: '#faf6ee', muted: '#f3ead8', accent: '#f5e6b8', score: '#8a5a12', scrim: '#143328', motif: 'rails' },
    terraformingmars: { banner: '#e07a3c', wave: '#c45a24', ink: '#152238', muted: '#3a2014', accent: '#f5e6b8', score: '#1d4ed8', scrim: '#2a1810', motif: 'hexes' },
    euchre: { banner: '#2b7f4b', wave: '#1f6a3c', ink: '#faf6ee', muted: '#faf6ee', accent: '#f5e6b8', score: '#8a5a12', scrim: '#143322', motif: 'tricks' },
    wingspan: { banner: '#4aa3b0', wave: '#2f7d8a', ink: '#152238', muted: '#152238', accent: '#f5e6b8', score: '#1d4ed8', scrim: '#1a3338', motif: 'wings' },
    harmonies: { banner: '#3aa0ae', wave: '#247888', ink: '#152238', muted: '#152238', accent: '#f5e6b8', score: '#1d4ed8', scrim: '#163840', motif: 'habitats' },
    cascadia: { banner: '#4caf6a', wave: '#2f8a4c', ink: '#152238', muted: '#1a3320', accent: '#f5e6b8', score: '#1d4ed8', scrim: '#1a3320', motif: 'habitats' },
    azul: { banner: '#e06a32', wave: '#c44e1c', ink: '#152238', muted: '#152238', accent: '#f5e6b8', score: '#1d4ed8', scrim: '#3a2014', motif: 'tiles' },
    yahtzee: { banner: '#ca3f45', wave: '#a33238', ink: '#faf6ee', muted: '#faf6ee', accent: '#f5e6b8', score: '#f5b800', scrim: '#3a1418', motif: 'dice' },
    liarsdice: { banner: '#2a4a6e', wave: '#172a40', ink: '#faf6ee', muted: '#d8cbb4', accent: '#d4a05a', score: '#f5b800', scrim: '#172a40', motif: 'dice' },
    betweentwocastles: { banner: '#31425c', wave: '#243044', ink: '#faf6ee', muted: '#d8cba8', accent: '#d4b06a', score: '#f5b800', scrim: '#1c2838', motif: 'arches' },
    betweentwocities: { banner: '#40754b', wave: '#2f5a38', ink: '#faf6ee', muted: '#f3ead8', accent: '#f5e6b8', score: '#f5b800', scrim: '#1a3320', motif: 'blocks' },
    wyrmspan: { banner: '#d4a04a', wave: '#b07e2e', ink: '#152238', muted: '#3a2a14', accent: '#f5e6b8', score: '#1d4ed8', scrim: '#3a2a14', motif: 'wings' },
    viticulture: { banner: '#b43f51', wave: '#8a2e3c', ink: '#faf6ee', muted: '#f3ead8', accent: '#f5e6b8', score: '#f5b800', scrim: '#3a1820', motif: 'vines' },
    libertalia: { banner: '#d4a84a', wave: '#b0862e', ink: '#152238', muted: '#3a2a14', accent: '#f5e6b8', score: '#1d4ed8', scrim: '#3a2a14', motif: 'sails' },
    skyjo: { banner: '#7ec4ef', wave: '#3e9fdc', ink: '#12324a', muted: '#1b4a6b', accent: '#fffdf8', score: '#1e6fa8', scrim: '#12324a', motif: 'sky' },
    other: { banner: '#3d5a8a', wave: '#2a4068', ink: '#faf6ee', muted: '#d0d8e8', accent: '#f5b800', score: '#8a5a12', scrim: '#1a2744', motif: 'marks' }
  };

  function themeOf(gk) {
    return THEMES[gk] || THEMES.other;
  }

  function formatSummary(recap) {
    const r = recap && recap.standings ? recap : normalizeRecap(recap);
    const lines = [];
    lines.push(r.gameName + (r.variation ? ' · ' + r.variation : ''));
    const when = [r.dateLabel, r.durationLabel].filter(Boolean).join(' · ');
    if (when) lines.push(when);
    lines.push('');
    if (r.coop) {
      lines.push(r.winnerLabel + ': ' + r.winnerDetail);
    } else if (r.tied) {
      lines.push('Tied: ' + r.winnerNames.join(', ') + (r.winnerScore !== '' && r.winnerScore != null ? ' (' + r.winnerScore + ')' : ''));
    } else if (r.winnerNames.length) {
      lines.push('Winner: ' + r.winnerNames[0] + (r.winnerScore !== '' && r.winnerScore != null ? ' (' + r.winnerScore + ')' : ''));
    }
    lines.push('');
    r.standings.forEach((row) => {
      const score = row.score === '' || row.score == null ? '' : '  ' + row.score;
      lines.push(row.place + '. ' + row.name + score + (row.isWinner && r.tied ? ' (tie)' : ''));
    });
    if (r.dice) {
      lines.push('');
      lines.push(r.dice.totalRolls + ' rolls' + (r.dice.mostRolled.length ? ' · most rolled ' + r.dice.mostRolled.join(', ') : ''));
    }
    if (r.note) {
      lines.push('');
      lines.push('"' + r.note + '"');
    }
    lines.push('');
    lines.push(SITE);
    return lines.join('\n');
  }

  function slug(s) {
    return str(s).toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'game';
  }

  function sanitizeFilename(gameName, date) {
    const d = isoDate(date) || slug(date) || 'undated';
    return 'tallyit-' + slug(gameName) + '-' + d + '.png';
  }

  function filenameFor(recap) {
    const r = recap && recap.gameName ? recap : normalizeRecap(recap);
    return sanitizeFilename(r.gameName, r.dateIso || r.dateRaw || r.dateLabel);
  }

  const PURE = {
    CARD_W, CARD_H, SITE,
    normalizeRecap, rankedStandings, diceSummary, formatSummary,
    sanitizeFilename, filenameFor, noteSnippet, formatDuration, formatDate, gameKeyOf,
    spotlightOf, standingsLayout, scoreUnit, themeOf, contrastRatio, rosterOf, nertzCallsOf
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = PURE;

  const doc = global.document;
  if (!doc || !doc.createElement) return;

  const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, system-ui, sans-serif';
  const INK = '#1c1914';
  const MUTED = '#5c5346';
  const GOLD = '#a67c2d';
  const GOLD_SOFT = '#c4a15a';
  const NAVY = '#1a2744';
  const PARCHMENT = '#f3ead4';
  const PARCHMENT2 = '#e8dcc0';
  const CHARCOAL = '#12141a';
  const ROW = '#efe4cc';
  const HOT = '#9a3412';

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawCrown(ctx, x, y, s, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 24, s / 24);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.75;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(3, 8); ctx.lineTo(7.5, 12); ctx.lineTo(12, 5); ctx.lineTo(16.5, 12); ctx.lineTo(21, 8); ctx.lineTo(19, 19); ctx.lineTo(5, 19); ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function drawDice(ctx, x, y, s, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 24, s / 24);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.75;
    ctx.lineJoin = 'round';
    roundRect(ctx, 4, 4, 16, 16, 3);
    ctx.stroke();
    [[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]].forEach((p) => {
      ctx.beginPath(); ctx.arc(p[0], p[1], 1.15, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }

  function drawClock(ctx, x, y, s, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 24, s / 24);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.75;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(12, 12, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, 12); ctx.lineTo(12, 8); ctx.moveTo(12, 12); ctx.lineTo(15.5, 13.5); ctx.stroke();
    ctx.restore();
  }

  function fitText(ctx, text, maxW) {
    let t = String(text || '');
    if (ctx.measureText(t).width <= maxW) return t;
    while (t.length > 1 && ctx.measureText(t + '...').width > maxW) t = t.slice(0, -1);
    return t + '...';
  }

  function wrapLines(ctx, text, maxW, maxLines) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    words.forEach((w) => {
      const piece = ctx.measureText(w).width <= maxW ? w : fitText(ctx, w, maxW);
      const next = cur ? cur + ' ' + piece : piece;
      if (ctx.measureText(next).width <= maxW) cur = next;
      else {
        if (cur) lines.push(cur);
        cur = piece;
      }
    });
    if (cur) lines.push(cur);
    if (lines.length > maxLines) {
      const kept = lines.slice(0, maxLines);
      kept[maxLines - 1] = fitText(ctx, kept[maxLines - 1], maxW);
      return kept;
    }
    return lines;
  }

  function hexPath(ctx, cx, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + i * Math.PI / 3;
      const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function fillCondensed(ctx, text, x, y, align) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(0.86, 1);
    ctx.textAlign = align || 'left';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function measureCondensed(ctx, text) {
    return ctx.measureText(text).width * 0.86;
  }

  function fitCondensed(ctx, text, maxW) {
    let t = String(text || '');
    if (measureCondensed(ctx, t) <= maxW) return t;
    while (t.length > 1 && measureCondensed(ctx, t + '...') > maxW) t = t.slice(0, -1);
    return t + '...';
  }

  function drawTallyMark(ctx, x, y, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 8, y);
      ctx.lineTo(x + i * 8, y + 26);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x - 4, y + 22);
    ctx.lineTo(x + 30, y + 4);
    ctx.stroke();
    ctx.restore();
  }

  function drawMotif(ctx, motif, theme) {
    ctx.save();
    const ink = '#152238', acc = theme.accent;
    const cx = 540, cy = 390;
    if (motif === 'sky') {
      ctx.fillStyle = '#f7fcff';
      [[210, 250, 120, 36], [300, 228, 70, 28], [820, 236, 140, 38], [910, 214, 78, 30], [540, 268, 96, 26]].forEach((c) => {
        ctx.beginPath();
        ctx.ellipse(c[0], c[1], c[2], c[3], 0, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#f0c94a';
      ctx.beginPath();
      ctx.arc(150, 300, 28, 0, Math.PI * 2);
      ctx.fill();
      const balloons = [
        { x: 250, y: 300, n: '-2', fill: '#1e4e8c', num: '#f4fbff' },
        { x: 390, y: 322, n: '0', fill: '#b9ddf3', num: '#12324a' },
        { x: 530, y: 292, n: '3', fill: '#3e9a4a', num: '#f4fbff' },
        { x: 670, y: 324, n: '7', fill: '#e2b325', num: '#12324a' },
        { x: 810, y: 304, n: '11', fill: '#c93a32', num: '#fff6f4' }
      ];
      balloons.forEach((c) => {
        ctx.strokeStyle = '#1b4a6b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(c.x + 36, c.y + 92);
        ctx.quadraticCurveTo(c.x + 44, c.y + 128, c.x + 36, c.y + 158);
        ctx.stroke();
        roundRect(ctx, c.x, c.y, 72, 96, 12);
        ctx.fillStyle = c.fill;
        ctx.fill();
        ctx.strokeStyle = '#12324a';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = c.num;
        ctx.font = '800 36px ' + FONT;
        ctx.fillText(c.n, c.x + 36 - ctx.measureText(c.n).width / 2, c.y + 60);
      });
    } else if (motif === 'cards') {
      const cards = [
        { x: 86, y: 228, rot: -0.28, n: '3', fill: '#f97316', num: '#ffffff' },
        { x: 410, y: 188, rot: -0.02, n: '7', fill: '#faf7ef', num: '#1d4ed8' },
        { x: 734, y: 228, rot: 0.28, n: '5', fill: '#ec4899', num: '#ffffff' }
      ];
      cards.forEach((c) => {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        roundRect(ctx, 0, 0, 260, 340, 28);
        ctx.fillStyle = c.fill;
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 8;
        ctx.stroke();
        roundRect(ctx, 14, 14, 232, 312, 20);
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = c.num;
        ctx.font = '800 108px ' + FONT;
        ctx.fillText(c.n, 130 - ctx.measureText(c.n).width / 2, 198);
        ctx.restore();
      });
    } else if (motif === 'hexes') {
      [[cx - 70, cy + 10, 78], [cx + 50, cy - 40, 64], [cx + 70, cy + 70, 56], [cx - 130, cy + 70, 50], [cx + 10, cy + 90, 42]].forEach((h, i) => {
        hexPath(ctx, h[0], h[1], h[2]);
        ctx.fillStyle = i % 2 ? '#f5e6b8' : '#c45c26';
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 4;
        ctx.stroke();
      });
    } else if (motif === 'arches') {
      ctx.strokeStyle = acc;
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      [cx - 150, cx - 40, cx + 70].forEach((x, i) => {
        ctx.beginPath();
        ctx.moveTo(x, cy + 110);
        ctx.lineTo(x, cy - 10 - i * 8);
        ctx.quadraticCurveTo(x + 50, cy - 90 - i * 6, x + 100, cy - 10 - i * 8);
        ctx.lineTo(x + 100, cy + 110);
        ctx.stroke();
      });
      ctx.fillStyle = acc;
      ctx.fillRect(cx - 168, cy + 104, 356, 14);
    } else if (motif === 'columns') {
      ctx.fillStyle = acc;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      [cx - 90, cx - 10, cx + 70].forEach((x) => {
        ctx.fillRect(x, cy - 70, 28, 170);
        ctx.strokeRect(x, cy - 70, 28, 170);
        ctx.fillRect(x - 14, cy - 88, 56, 18);
        ctx.fillRect(x - 14, cy + 98, 56, 18);
      });
    } else if (motif === 'hearts') {
      ctx.fillStyle = '#fff4f2';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      [[cx - 70, cy], [cx + 40, cy + 30], [cx - 10, cy + 70]].forEach((p) => {
        ctx.beginPath();
        ctx.moveTo(p[0], p[1] + 28);
        ctx.bezierCurveTo(p[0] - 42, p[1] - 8, p[0] - 24, p[1] - 42, p[0], p[1] - 16);
        ctx.bezierCurveTo(p[0] + 24, p[1] - 42, p[0] + 42, p[1] - 8, p[0], p[1] + 28);
        ctx.fill();
        ctx.stroke();
      });
    } else if (motif === 'dice') {
      [[cx - 90, cy - 40], [cx + 20, cy + 10]].forEach((p) => {
        roundRect(ctx, p[0], p[1], 108, 108, 16);
        ctx.fillStyle = '#faf7ef';
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.fillStyle = ink;
        [[28, 28], [80, 28], [54, 54], [28, 80], [80, 80]].forEach((d) => {
          ctx.beginPath(); ctx.arc(p[0] + d[0], p[1] + d[1], 8, 0, Math.PI * 2); ctx.fill();
        });
      });
    } else if (motif === 'wings') {
      ctx.fillStyle = acc;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx - 150, cy + 40);
      ctx.quadraticCurveTo(cx - 40, cy - 120, cx + 40, cy - 10);
      ctx.quadraticCurveTo(cx - 20, cy + 20, cx - 70, cy + 80);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 20, cy - 10);
      ctx.quadraticCurveTo(cx + 130, cy - 90, cx + 170, cy + 20);
      ctx.quadraticCurveTo(cx + 90, cy + 10, cx + 40, cy + 50);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (motif === 'rails') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(cx - 180, cy + 70); ctx.lineTo(cx + 180, cy - 50); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 180, cy + 110); ctx.lineTo(cx + 180, cy - 10); ctx.stroke();
      ctx.fillStyle = acc;
      [cx - 90, cx - 10, cx + 70].forEach((x) => { ctx.fillRect(x, cy - 10, 14, 46); });
    } else if (motif === 'tiles') {
      const cols = ['#f97316', '#1d4ed8', '#faf7ef', '#ec4899'];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        roundRect(ctx, cx - 120 + c * 84, cy - 90 + r * 68, 72, 56, 10);
        ctx.fillStyle = cols[(r + c) % 4];
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    } else if (motif === 'sails') {
      ctx.fillStyle = acc;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(cx - 20, cy + 110); ctx.lineTo(cx - 20, cy - 110); ctx.lineTo(cx + 140, cy + 40); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ink;
      ctx.fillRect(cx - 30, cy - 114, 12, 230);
    } else if (motif === 'vines') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(cx - 140, cy + 110);
      ctx.bezierCurveTo(cx - 60, cy - 20, cx + 20, cy + 80, cx + 80, cy - 60);
      ctx.bezierCurveTo(cx + 130, cy - 120, cx + 170, cy - 20, cx + 190, cy - 70);
      ctx.stroke();
      ctx.fillStyle = acc;
      [[cx - 20, cy + 20], [cx + 70, cy - 50], [cx + 140, cy - 20]].forEach((p) => { ctx.beginPath(); ctx.arc(p[0], p[1], 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
    } else if (motif === 'blocks') {
      ctx.fillStyle = acc;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      [[cx - 140, cy + 10, 100, 90], [cx - 20, cy - 40, 110, 140], [cx + 110, cy + 20, 80, 80]].forEach((b) => {
        ctx.fillRect(b[0], b[1], b[2], b[3]);
        ctx.strokeRect(b[0], b[1], b[2], b[3]);
      });
    } else if (motif === 'piles') {
      ctx.fillStyle = acc;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      [[cx - 80, cy + 40], [cx - 56, cy], [cx - 32, cy - 40]].forEach((p) => {
        roundRect(ctx, p[0], p[1], 130, 78, 10);
        ctx.fill();
        ctx.stroke();
      });
    } else if (motif === 'points') {
      ctx.fillStyle = acc;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(cx - 150 + i * 52, cy + 110);
        ctx.lineTo(cx - 124 + i * 52, cy - 70 + (i % 2) * 24);
        ctx.lineTo(cx - 98 + i * 52, cy + 110);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (motif === 'tricks') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(cx - 30, cy + 10, 88, 0.2, Math.PI * 1.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + 40, cy + 10, 88, Math.PI * 1.1, Math.PI * 0.5); ctx.stroke();
    } else if (motif === 'habitats') {
      ctx.fillStyle = acc;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(cx - 50, cy + 10, 90, 56, -0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx + 70, cy - 20, 74, 46, 0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (motif === 'meeples') {
      ctx.fillStyle = acc;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      [[cx - 110, cy - 20], [cx, cy - 40], [cx + 110, cy - 10]].forEach((p) => {
        ctx.beginPath(); ctx.arc(p[0], p[1], 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        roundRect(ctx, p[0] - 26, p[1] + 24, 52, 74, 12); ctx.fill(); ctx.stroke();
      });
    } else if (motif === 'spoons') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      [[cx - 90, cy - 70], [cx, cy - 58], [cx + 90, cy - 74]].forEach((p) => {
        ctx.beginPath(); ctx.ellipse(p[0], p[1], 24, 34, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p[0], p[1] + 34); ctx.lineTo(p[0], p[1] + 170); ctx.stroke();
      });
    } else if (motif === 'rift') {
      ctx.strokeStyle = acc;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(cx - 160, cy + 80);
      ctx.lineTo(cx - 60, cy - 80);
      ctx.lineTo(cx + 10, cy + 40);
      ctx.lineTo(cx + 90, cy - 100);
      ctx.lineTo(cx + 170, cy + 20);
      ctx.stroke();
    } else {
      ctx.strokeStyle = acc;
      ctx.lineWidth = 8;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(cx - 40 + i * 22, cy - 50); ctx.lineTo(cx - 40 + i * 22, cy + 50); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(cx - 52, cy + 40); ctx.lineTo(cx + 56, cy - 40); ctx.stroke();
    }
    ctx.restore();
  }

  function drawSpade(ctx, x, y, s, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 24, s / 24);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(12, 3);
    ctx.bezierCurveTo(12, 3, 4, 11, 4, 15.2);
    ctx.bezierCurveTo(4, 18.2, 6.4, 20, 9, 20);
    ctx.bezierCurveTo(10.4, 20, 11.4, 19.3, 12, 18.4);
    ctx.bezierCurveTo(12.6, 19.3, 13.6, 20, 15, 20);
    ctx.bezierCurveTo(17.6, 20, 20, 18.2, 20, 15.2);
    ctx.bezierCurveTo(20, 11, 12, 3, 12, 3);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(12, 17.6);
    ctx.lineTo(9.2, 22.2);
    ctx.lineTo(14.8, 22.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function nertzBadgeWidth(ctx, n) {
    ctx.save();
    ctx.font = '700 18px ' + FONT;
    const w = 16 + 16 + ctx.measureText(String(n)).width + 14;
    ctx.restore();
    return Math.max(52, w);
  }

  function drawNertzCountBadge(ctx, x, y, n, align) {
    const count = Math.max(0, Math.floor(num(n)));
    if (!count) return 0;
    const w = nertzBadgeWidth(ctx, count);
    const h = 28;
    const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    const top = y;
    ctx.save();
    roundRect(ctx, left, top, w, h, 14);
    const g = ctx.createLinearGradient(left, top, left, top + h);
    g.addColorStop(0, '#efd282');
    g.addColorStop(1, '#c89c42');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#9c7224';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawSpade(ctx, left + 8, top + 4, 18, '#091426');
    ctx.fillStyle = '#091426';
    ctx.font = '700 18px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(String(count), left + 28, top + 20);
    ctx.restore();
    return w;
  }

  const NZ_IVORY = '#faf3e1';
  const NZ_GOLD = '#e6c677';
  const NZ_MUTED = '#d8cba8';

  function drawNertzParlorBanner(ctx, bannerH) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, CARD_W, CARD_H);
    ctx.clip();
    ctx.fillStyle = '#071222';
    ctx.fillRect(0, 0, CARD_W, CARD_H);

    const topGlow = ctx.createRadialGradient(CARD_W / 2, CARD_H * 0.08, 20, CARD_W / 2, CARD_H * 0.08, CARD_W * 0.62);
    topGlow.addColorStop(0, 'rgba(30, 62, 112, 0.48)');
    topGlow.addColorStop(1, 'rgba(30, 62, 112, 0)');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, CARD_W, CARD_H);

    const botGlow = ctx.createRadialGradient(CARD_W / 2, CARD_H, 20, CARD_W / 2, CARD_H, CARD_W * 0.7);
    botGlow.addColorStop(0, 'rgba(16, 36, 68, 0.52)');
    botGlow.addColorStop(1, 'rgba(16, 36, 68, 0)');
    ctx.fillStyle = botGlow;
    ctx.fillRect(0, 0, CARD_W, CARD_H);

    // Same damask lattice as the Nertz scoring header (--nz-damask).
    ctx.strokeStyle = 'rgba(214, 179, 101, 0.10)';
    ctx.lineWidth = 1.4;
    const step = 64;
    for (let y = -step; y < CARD_H + step; y += step) {
      for (let x = -step; x < CARD_W + step; x += step) {
        ctx.beginPath();
        ctx.moveTo(x + 32, y + 4);
        ctx.lineTo(x + 56, y + 32);
        ctx.lineTo(x + 32, y + 60);
        ctx.lineTo(x + 8, y + 32);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + 32, y + 32, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // nertzBodyWash: keep the parlor pattern, calm the text bands.
    ctx.fillStyle = 'rgba(7, 18, 34, 0.62)';
    ctx.fillRect(0, bannerH, CARD_W, CARD_H - bannerH);

    ctx.strokeStyle = 'rgba(214, 179, 101, 0.62)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, CARD_W - 36, CARD_H - 36);
    ctx.strokeStyle = 'rgba(214, 179, 101, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(26, 26, CARD_W - 52, CARD_H - 52);

    const fanY = Math.round(bannerH * 0.58);
    const cards = [
      { x: 250, rot: -0.42 },
      { x: 355, rot: -0.21 },
      { x: 460, rot: 0 },
      { x: 565, rot: 0.21 },
      { x: 670, rot: 0.42 }
    ];
    cards.forEach((c) => {
      ctx.save();
      ctx.translate(c.x + 80, fanY + 110);
      ctx.rotate(c.rot);
      roundRect(ctx, -80, -110, 160, 220, 16);
      ctx.fillStyle = '#0d2242';
      ctx.fill();
      ctx.strokeStyle = '#e6c677';
      ctx.lineWidth = 4;
      ctx.stroke();
      roundRect(ctx, -64, -94, 128, 188, 10);
      ctx.strokeStyle = 'rgba(230, 198, 119, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    });
    drawSpade(ctx, CARD_W / 2 - 36, fanY + 28, 72, '#e6c677');
    ctx.restore();
  }

  function rosterText(roster) {
    return (roster || []).filter(Boolean).join(' · ');
  }

  function renderCard(recap, canvas) {
    const r = recap && recap.standings ? recap : normalizeRecap(recap);
    const theme = themeOf(r.gameKey);
    const spot = spotlightOf(r);
    const layout = standingsLayout(r);
    const c = canvas || doc.createElement('canvas');
    c.width = CARD_W;
    c.height = CARD_H;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;

    const CREAM = '#faf6ee';
    const NAVY_INK = '#152238';
    const nertz = r.gameKey === 'nertz';
    const SCORE = nertz ? NZ_GOLD : (theme.score || '#1d4ed8');
    const BODY_INK = nertz ? NZ_IVORY : NAVY_INK;
    const BODY_MUTED = nertz ? NZ_MUTED : '#5c5346';
    const BODY_LINE = nertz ? 'rgba(214,179,101,0.28)' : 'rgba(21,34,56,0.12)';
    const BODY_LINE_SOFT = nertz ? 'rgba(214,179,101,0.18)' : 'rgba(21,34,56,0.10)';
    const bannerH = Math.round(CARD_H * 0.48);
    const spotH = Math.round(CARD_H * 0.28);
    const standH = CARD_H - bannerH - spotH;

    ctx.fillStyle = nertz ? '#071222' : CREAM;
    ctx.fillRect(0, 0, CARD_W, CARD_H);

    if (r.gameKey === 'nertz') {
      drawNertzParlorBanner(ctx, bannerH);
    } else {
      ctx.fillStyle = theme.banner;
      ctx.fillRect(0, 0, CARD_W, bannerH);
      ctx.fillStyle = theme.wave || theme.banner;
      ctx.beginPath();
      ctx.moveTo(0, bannerH - 54);
      ctx.quadraticCurveTo(CARD_W * 0.28, bannerH - 92, CARD_W * 0.55, bannerH - 48);
      ctx.quadraticCurveTo(CARD_W * 0.8, bannerH - 8, CARD_W, bannerH - 42);
      ctx.lineTo(CARD_W, bannerH);
      ctx.lineTo(0, bannerH);
      ctx.closePath();
      ctx.fill();
      drawMotif(ctx, theme.motif, theme);
    }

    ctx.fillStyle = theme.ink;
    ctx.font = '800 80px ' + FONT;
    const title = String(r.gameName || 'Game').toUpperCase();
    if (r.gameKey === 'skyjo') {
      ctx.save();
      ctx.letterSpacing = '0.06em';
      ctx.fillText(title, 56, 100);
      ctx.restore();
    } else {
      fillCondensed(ctx, fitCondensed(ctx, title, 760), 56, 100, 'left');
    }
    ctx.font = '600 28px ' + FONT;
    ctx.fillStyle = theme.muted;
    const meta = [r.dateLabel, r.variation].filter(Boolean).join('  ·  ');
    if (meta) ctx.fillText(fitText(ctx, meta, 760), 56, 146);

    ctx.font = '700 22px ' + FONT;
    ctx.fillStyle = theme.ink;
    const stamp = SITE;
    const stampW = ctx.measureText(stamp).width;
    const stampX = CARD_W - 56 - stampW;
    drawTallyMark(ctx, stampX - 44, 48, theme.ink);
    ctx.fillText(stamp, stampX, 70);

    const spotTop = bannerH;
    const medalX = 118, medalY = spotTop + Math.round(spotH / 2);
    ctx.beginPath();
    ctx.arc(medalX, medalY, 52, 0, Math.PI * 2);
    ctx.fillStyle = '#f5e6b8';
    ctx.fill();
    ctx.strokeStyle = '#d9b54a';
    ctx.lineWidth = 4;
    ctx.stroke();
    drawCrown(ctx, medalX - 22, medalY - 22, 44, '#b8860b');

    const textX = 196;
    ctx.fillStyle = nertz ? NZ_GOLD : '#8a5a12';
    ctx.font = '700 22px ' + FONT;
    ctx.fillText(spot.eyebrow || 'Winner', textX, medalY - 46);
    ctx.fillStyle = BODY_INK;
    const nameMax = 480;
    ctx.font = '800 70px ' + FONT;
    const nameFits = measureCondensed(ctx, spot.name) <= nameMax;
    let nameBottom = medalY + 14;
    if (nameFits) {
      fillCondensed(ctx, spot.name, textX, medalY + 14, 'left');
    } else {
      ctx.font = '800 34px ' + FONT;
      const nameLines = wrapLines(ctx, spot.name, nameMax, 2);
      nameLines.forEach((line, i) => ctx.fillText(fitText(ctx, line, nameMax), textX, medalY - 16 + i * 32));
      nameBottom = medalY - 16 + (nameLines.length - 1) * 32;
    }
    ctx.fillStyle = BODY_MUTED;
    const rosterSpot = rosterText(spot.roster);
    let spotLineY = nameBottom + 36;
    if (rosterSpot) {
      ctx.font = '600 22px ' + FONT;
      const rosterLines = wrapLines(ctx, rosterSpot, nameMax, 2);
      rosterLines.forEach((line, i) => ctx.fillText(fitText(ctx, line, nameMax), textX, nameBottom + 28 + i * 24));
      spotLineY = nameBottom + 28 + rosterLines.length * 24 + 10;
    }
    ctx.font = '600 26px ' + FONT;
    if (spot.marginLabel) ctx.fillText(spot.marginLabel, textX, spotLineY);
    if (r.gameKey === 'nertz' && spot.nertzCalls) {
      drawNertzCountBadge(ctx, textX, spotLineY + 12, spot.nertzCalls, 'left');
    }

    if (spot.score !== '' && spot.score != null) {
      ctx.fillStyle = SCORE;
      ctx.font = '800 108px ' + FONT;
      const sc = String(spot.score);
      fillCondensed(ctx, sc, CARD_W - 64, medalY + 12, 'right');
      ctx.fillStyle = BODY_MUTED;
      ctx.font = '700 22px ' + FONT;
      const unit = spot.unit || 'POINTS';
      ctx.fillText(unit, CARD_W - 64 - ctx.measureText(unit).width, medalY + 48);
    }

    const standTop = bannerH + spotH;
    ctx.strokeStyle = BODY_LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(48, standTop);
    ctx.lineTo(CARD_W - 48, standTop);
    ctx.stroke();

    const diceH = r.dice ? 118 : 0;
    const rows = layout.rows;
    const padX = 48;
    const innerW = CARD_W - padX * 2;
    const bodyTop = standTop + 16;
    const bodyH = standH - 28 - diceH;

    if (layout.mode === 'columns') {
      const cols = Math.max(layout.columns, 1);
      const colW = innerW / cols;
      rows.forEach((row, i) => {
        const x = padX + i * colW;
        if (i > 0) {
          ctx.strokeStyle = BODY_LINE_SOFT;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, bodyTop + 8);
          ctx.lineTo(x, bodyTop + bodyH - 8);
          ctx.stroke();
        }
        const win = !!row.isWinner;
        if (r.gameKey === 'nertz') {
          const badgeScoreGap = 14;
          ctx.font = '700 30px ' + FONT;
          const nameLines = wrapLines(ctx, row.name, colW - 16, 2);
          const roster = rosterText(row.roster);
          ctx.font = '600 20px ' + FONT;
          const rLines = roster ? wrapLines(ctx, roster, colW - 16, 2) : [];
          const showBadge = row.nertzCalls;
          const hasScore = row.score !== '' && row.score != null;
          const rankH = 24;
          const nameH = nameLines.length * 28;
          const rosterH = rLines.length ? 8 + rLines.length * 22 : 0;
          const badgeH = showBadge ? 6 + 28 : 0;
          const scoreH = hasScore ? 46 : 0;
          const scoreLead = hasScore ? (showBadge ? badgeScoreGap : 10) : 0;
          const stackH = rankH + 10 + nameH + rosterH + badgeH + scoreLead + scoreH;
          let y = bodyTop + Math.max(8, Math.round((bodyH - stackH) / 2));
          if (showBadge || rLines.length > 1) y = Math.max(bodyTop + 6, y - 8);
          ctx.fillStyle = win ? SCORE : BODY_MUTED;
          ctx.font = '700 24px ' + FONT;
          const rank = row.placeLabel;
          ctx.fillText(rank, x + colW / 2 - ctx.measureText(rank).width / 2, y + 20);
          y += rankH + 10;
          ctx.fillStyle = win ? SCORE : BODY_INK;
          ctx.font = '700 30px ' + FONT;
          nameLines.forEach((line) => {
            const nm = fitText(ctx, line, colW - 16);
            ctx.fillText(nm, x + colW / 2 - ctx.measureText(nm).width / 2, y + 24);
            y += 28;
          });
          if (rLines.length) {
            ctx.fillStyle = BODY_MUTED;
            ctx.font = '600 20px ' + FONT;
            y += 8;
            rLines.forEach((line) => {
              const txt = fitText(ctx, line, colW - 16);
              ctx.fillText(txt, x + colW / 2 - ctx.measureText(txt).width / 2, y + 16);
              y += 22;
            });
          }
          if (showBadge) {
            y += 6;
            drawNertzCountBadge(ctx, x + colW / 2, y, row.nertzCalls, 'center');
            y += 28;
          }
          if (hasScore) {
            y += scoreLead;
            ctx.fillStyle = win ? SCORE : BODY_INK;
            ctx.font = '800 46px ' + FONT;
            const sc = String(row.score);
            ctx.fillText(sc, x + colW / 2 - ctx.measureText(sc).width / 2, y + 38);
          }
        } else {
          const mid = bodyTop + bodyH / 2;
          ctx.fillStyle = win ? SCORE : '#5c5346';
          ctx.font = '700 24px ' + FONT;
          const rank = row.placeLabel;
          ctx.fillText(rank, x + colW / 2 - ctx.measureText(rank).width / 2, mid - 42);
          ctx.fillStyle = win ? SCORE : NAVY_INK;
          ctx.font = '700 30px ' + FONT;
          const nameLines = wrapLines(ctx, row.name, colW - 16, 2);
          nameLines.forEach((line, li) => {
            const nm = fitText(ctx, line, colW - 16);
            ctx.fillText(nm, x + colW / 2 - ctx.measureText(nm).width / 2, mid - 8 + li * 28);
          });
          const roster = rosterText(row.roster);
          let afterName = mid - 8 + nameLines.length * 28;
          if (roster) {
            ctx.fillStyle = '#5c5346';
            ctx.font = '600 20px ' + FONT;
            const rLines = wrapLines(ctx, roster, colW - 16, 2);
            rLines.forEach((line, li) => {
              const txt = fitText(ctx, line, colW - 16);
              ctx.fillText(txt, x + colW / 2 - ctx.measureText(txt).width / 2, afterName + 8 + li * 22);
            });
            afterName += 8 + rLines.length * 22;
          }
          if (row.score !== '' && row.score != null) {
            ctx.fillStyle = win ? SCORE : NAVY_INK;
            ctx.font = '800 46px ' + FONT;
            const sc = String(row.score);
            ctx.fillText(sc, x + colW / 2 - ctx.measureText(sc).width / 2, Math.min(bodyTop + bodyH - 8, afterName + 42));
          }
        }
      });
    } else {
      const colW = innerW / 2;
      const lineCount = Math.ceil(rows.length / 2);
      const rowH = Math.max(44, Math.floor(bodyH / Math.max(lineCount, 1)));
      rows.forEach((row, i) => {
        const col = i % 2, line = Math.floor(i / 2);
        const x = padX + col * colW;
        const ry = bodyTop + line * rowH;
        if (col === 1) {
          ctx.strokeStyle = BODY_LINE_SOFT;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, ry + 6);
          ctx.lineTo(x, ry + rowH - 6);
          ctx.stroke();
        }
        if (line > 0 && col === 0) {
          ctx.strokeStyle = BODY_LINE_SOFT;
          ctx.beginPath();
          ctx.moveTo(padX, ry);
          ctx.lineTo(CARD_W - padX, ry);
          ctx.stroke();
        }
        const win = !!row.isWinner;
        ctx.fillStyle = win ? SCORE : BODY_MUTED;
        ctx.font = '700 22px ' + FONT;
        ctx.fillText(row.placeLabel, x + 16, ry + rowH / 2 + 8);
        ctx.fillStyle = win ? SCORE : BODY_INK;
        ctx.font = '700 24px ' + FONT;
        const scoreReserve = 78;
        const badgeReserve = (r.gameKey === 'nertz' && row.nertzCalls) ? 62 : 0;
        const nameMax = Math.max(80, colW - 72 - 18 - scoreReserve - badgeReserve);
        const roster = rosterText(row.roster);
        const nameLines = wrapLines(ctx, row.name, nameMax, 2);
        const blockH = (nameLines.length + (roster ? 1 : 0)) * 22;
        let ty = ry + Math.max(20, rowH / 2 - blockH / 2 + 16);
        nameLines.forEach((line) => {
          ctx.fillText(fitText(ctx, line, nameMax), x + 72, ty);
          ty += 22;
        });
        if (roster) {
          ctx.fillStyle = BODY_MUTED;
          ctx.font = '600 16px ' + FONT;
          ctx.fillText(fitText(ctx, roster, nameMax), x + 72, ty);
        }
        if (r.gameKey === 'nertz' && row.nertzCalls) {
          drawNertzCountBadge(ctx, x + colW - scoreReserve - 8, ry + rowH / 2 - 14, row.nertzCalls, 'right');
        }
        if (row.score !== '' && row.score != null) {
          ctx.fillStyle = win ? SCORE : BODY_INK;
          ctx.font = '800 32px ' + FONT;
          const sc = String(row.score);
          ctx.fillText(sc, x + colW - 16 - ctx.measureText(sc).width, ry + rowH / 2 + 10);
        }
      });
    }

    if (r.dice) {
      const y = CARD_H - diceH + 8;
      drawDice(ctx, 56, y, 20, NAVY_INK);
      ctx.fillStyle = '#5c5346';
      ctx.font = '700 16px ' + FONT;
      ctx.fillText('ROLL STATS', 84, y + 16);
      ctx.font = '600 15px ' + FONT;
      const most = r.dice.mostRolled.length ? 'Most rolled: ' + r.dice.mostRolled.join(', ') : '';
      ctx.fillText(r.dice.totalRolls + ' rolls' + (most ? '   ' + most : ''), 210, y + 16);
      const base = CARD_H - 28;
      const slot = 84;
      const startX = 70;
      ctx.strokeStyle = 'rgba(21,34,56,0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(56, base + 1);
      ctx.lineTo(CARD_W - 56, base + 1);
      ctx.stroke();
      r.dice.bars.forEach((b, i) => {
        const x = startX + i * slot;
        const bh = b.count > 0 ? Math.max(8, Math.round((b.count / b.max) * 52)) : 0;
        if (bh) {
          ctx.fillStyle = b.hot ? '#9a3412' : '#5c5346';
          ctx.fillRect(x + 22, base - bh, 32, bh);
        }
        ctx.fillStyle = b.hot ? '#9a3412' : '#5c5346';
        ctx.font = '700 15px ' + FONT;
        const pip = String(b.pip);
        ctx.fillText(pip, x + 38 - ctx.measureText(pip).width / 2, base + 18);
      });
    }
    return c;
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve, reject) => {
      if (canvas.toBlob) canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png');
      else {
        try {
          const data = canvas.toDataURL('image/png');
          const bin = atob(data.split(',')[1]);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          resolve(new Blob([arr], { type: 'image/png' }));
        } catch (e) { reject(e); }
      }
    });
  }

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = doc.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    doc.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 800);
  }

  const S_ICON = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
  const IC_SHARE = '<svg class="v58-ic" ' + S_ICON + '><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
  const IC_SAVE = '<svg class="v58-ic" ' + S_ICON + '><path d="M12 4v12"/><path d="M8 12l4 4 4-4"/><path d="M5 20h14"/></svg>';
  const IC_CLOSE = '<svg class="v58-ic" ' + S_ICON + '><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const IC_CHECK = '<svg class="v58-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';

  let sheet = null;
  let current = null;
  let pendingRecord = null;
  let recapReturn = null;

  function recordFromSheet() {
    try {
      const H = global.TallyItV26History;
      const st = H && H._state && H._state();
      if (st && st.data && st.data.record) return st.data.record;
    } catch (_) {}
    return null;
  }

  function liveNote(rec) {
    const fromRec = noteOf(rec);
    if (fromRec) return fromRec;
    const el = doc.querySelector('#v26-hist-sheet .v30-text');
    return el ? str(el.textContent) : '';
  }

  function recapFromOpenSheet() {
    const rec = clone(pendingRecord || recordFromSheet()) || {};
    const note = liveNote(rec);
    if (note) {
      rec.meta = Object.assign({}, rec.meta && typeof rec.meta === 'object' ? rec.meta : {}, { note: note });
    }
    return normalizeRecap(rec);
  }

  function ensureSheet() {
    if (sheet && doc.body.contains(sheet)) return sheet;
    sheet = doc.createElement('div');
    sheet.id = 'v58-recap-sheet';
    sheet.className = 'v58-recap-sheet';
    sheet.hidden = true;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', 'v58-recap-title');
    sheet.innerHTML = '<div class="v58-recap-scrim" data-v58="close"></div>'
      + '<div class="v58-recap-panel">'
      + '<div class="v58-recap-bar">'
      + '<span class="v58-recap-check" aria-hidden="true">' + IC_CHECK + '</span>'
      + '<h2 id="v58-recap-title" class="v58-recap-title" tabindex="-1">Share Recap</h2>'
      + '<button type="button" class="v58-recap-x" data-v58="close" aria-label="Close recap">' + IC_CLOSE + '</button>'
      + '</div>'
      + '<div class="v58-recap-body">'
      + '<div class="v58-recap-frame">'
      + '<img class="v58-recap-preview" alt="Game recap card preview" width="1080" height="1350">'
      + '</div>'
      + '</div>'
      + '<div class="v58-recap-actions">'
      + '<button type="button" class="v58-recap-btn v58-recap-btn-primary" data-v58="share">' + IC_SHARE + '<span>Share Image</span></button>'
      + '<div class="v58-recap-row">'
      + '<button type="button" class="v58-recap-btn v58-recap-btn-cream" data-v58="save">' + IC_SAVE + '<span>Save Photo</span></button>'
      + '<button type="button" class="v58-recap-btn v58-recap-btn-outline" data-v58="done"><span>Done</span></button>'
      + '</div>'
      + '<button type="button" class="v58-recap-btn v58-recap-btn-outline v58-recap-again" data-v58="play-again"><span>Play again with this crew</span></button>'
      + '</div></div></div>';
    doc.body.appendChild(sheet);
    sheet.addEventListener('click', onSheetClick);
    sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeSheet(); } });
    return sheet;
  }

  function histSheetOpen() {
    const hist = doc.getElementById('v26-hist-sheet');
    return !!(hist && !hist.hidden);
  }

  function closeHistoryForRecap() {
    const H = global.TallyItV26History;
    if (!histSheetOpen() || !H || typeof H.close !== 'function') return null;
    let id = null;
    try { const st = H._state && H._state(); id = st && st.id ? String(st.id) : null; } catch (_) {}
    try { H.close(); } catch (_) {}
    return id;
  }

  function restoreHistoryAfterRecap() {
    const back = recapReturn;
    recapReturn = null;
    if (!back || !back.id) return;
    const H = global.TallyItV26History;
    if (H && typeof H.open === 'function') {
      try { H.open(back.id); } catch (_) {}
    }
  }

  function closeSheet() {
    if (!sheet) return;
    sheet.hidden = true;
    current = null;
    pendingRecord = null;
    restoreHistoryAfterRecap();
  }

  async function presentSheet(recap, titleText) {
    const canvas = renderCard(recap);
    const blob = await canvasToBlob(canvas);
    const url = URL.createObjectURL(blob);
    current = { recap: recap, canvas: canvas, blob: blob, url: url, name: filenameFor(recap) };
    const root = ensureSheet();
    const img = root.querySelector('.v58-recap-preview');
    if (img._url) URL.revokeObjectURL(img._url);
    img._url = url;
    img.src = url;
    const title = root.querySelector('#v58-recap-title');
    if (title) title.textContent = titleText || 'Share Recap';
    const theme = themeOf(recap.gameKey);
    root.style.setProperty('--v58-scrim', theme.scrim || '#113b3c');
    root.setAttribute('data-game', recap.gameKey || 'other');
    root.classList.toggle('is-logged', titleText === 'Game saved' || titleText === 'Game logged');
    root.hidden = false;
    if (title) { try { title.focus({ preventScroll: true }); } catch (_) { title.focus(); } }
  }

  async function openSheet() {
    pendingRecord = recapFromOpenSheet();
    const histId = closeHistoryForRecap();
    recapReturn = histId ? { id: histId } : null;
    await presentSheet(pendingRecord || recapFromOpenSheet(), 'Share Recap');
  }

  async function openLoggedSheet(rec) {
    pendingRecord = clone(rec) || rec || null;
    await presentSheet(normalizeRecap(pendingRecord || {}), 'Game saved');
  }

  async function shareImage() {
    if (!current) return;
    const file = new File([current.blob], current.name, { type: 'image/png' });
    const payload = { files: [file], title: current.recap.gameName + ' recap', text: formatSummary(current.recap) };
    try {
      if (global.navigator && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        await navigator.share(payload);
        return;
      }
    } catch (e) {
      if (e && (e.name === 'AbortError' || e.name === 'NotAllowedError')) return;
    }
    downloadBlob(current.blob, current.name);
  }

  function saveImage() {
    if (!current) return;
    downloadBlob(current.blob, current.name);
  }

  function onSheetClick(e) {
    const btn = e.target.closest('[data-v58]');
    if (!btn) return;
    const k = btn.getAttribute('data-v58');
    if (k === 'close' || k === 'done') closeSheet();
    else if (k === 'share') shareImage();
    else if (k === 'save') saveImage();
    else if (k === 'play-again') playAgainWithCrew();
  }

  function playAgainWithCrew() {
    const rec = clone(pendingRecord || current && current.recap) || null;
    recapReturn = null;
    closeSheet();
    if (!rec) return;
    try {
      if (global.TallyItRematch && typeof TallyItRematch.start === 'function') TallyItRematch.start(rec);
    } catch (_) {}
  }

  function hookLoggedGames() {
    if (typeof global.endGame === 'function' && !global.endGame.__v93recap) {
      const orig = global.endGame;
      const wrapped = function () {
        const rec = orig.apply(this, arguments);
        if (rec) {
          try { openLoggedSheet(rec); } catch (_) {}
        }
        return rec;
      };
      wrapped.__v93recap = true;
      global.endGame = wrapped;
    }
  }

  function buttonHtml() {
    return '<button type="button" class="v58-share-btn" data-v58-open="1">' + IC_SHARE + '<span>Share Recap</span></button>';
  }

  function decorateDetail(root) {
    const host = root || doc.getElementById('v26-hist-sheet');
    if (!host || host.hidden) return;
    if (host.getAttribute('data-mode') && host.getAttribute('data-mode') !== 'view') return;
    if (!host.querySelector('.v26-hist-head')) return;
    if (host.querySelector('.v58-share-btn')) return;
    const head = host.querySelector('.v26-hist-head');
    head.insertAdjacentHTML('afterend', buttonHtml());
    const btn = host.querySelector('.v58-share-btn');
    if (btn) btn.addEventListener('click', (e) => { e.preventDefault(); openSheet(); });
  }

  function init() {
    const kick = () => { try { decorateDetail(); hookLoggedGames(); } catch (_) {} };
    if (global.MutationObserver) {
      const obs = new MutationObserver(kick);
      obs.observe(doc.body, { childList: true, subtree: true });
    }
    kick();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();

  global.TallyItShareRecap = {
    normalizeRecap, rankedStandings, diceSummary, formatSummary, sanitizeFilename, filenameFor,
    spotlightOf, standingsLayout, scoreUnit, themeOf, contrastRatio,
    renderCard, openSheet, openLoggedSheet, closeSheet, decorateDetail, CARD_W, CARD_H
  };
})(typeof window !== 'undefined' ? window : globalThis);

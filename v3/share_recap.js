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
      terraformingmars: 'Terraforming Mars', euchre: 'Euchre', wingspan: 'Wingspan', harmonies: 'Harmonies', cascadia: 'Cascadia', azul: 'Azul', yahtzee: 'Yahtzee', liarsdice: "Liar's Dice", betweentwocities: 'Between Two Cities', betweentwocastles: 'Between Two Castles', wyrmspan: 'Wyrmspan', viticulture: 'Viticulture', libertalia: 'Libertalia', other: 'Custom game'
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
          return {
            model: model,
            rows: model.players.map((p) => ({
              name: str(p.name),
              score: p.score,
              place: num(p.place) || 0,
              isWinner: !!p.isWinner,
              index: p.index
            }))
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
      return described.rows.slice().sort((a, b) => a.place - b.place || a.index - b.index);
    }
    const players = Array.isArray(rec.players) ? rec.players : [];
    const low = lowWinsOf(rec, gk);
    const rows = players.map((p, i) => ({
      name: playerName(p, i),
      score: gk === 'spoons' ? (p.eliminatedRound != null ? p.eliminatedRound : '') : num(p.score),
      raw: num(p.score),
      index: i,
      eliminatedRound: p.eliminatedRound
    }));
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
    return rows;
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
    return {
      eyebrow: names.length ? 'Winner' : 'Result',
      name: names.join(' & ') || 'NO WINNER RECORDED',
      marginLabel: marginLabel,
      score: r.winnerScore,
      unit: unit,
      tied: !!r.tied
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
      isWinner: !!row.isWinner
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
    flip7: { banner: '#0f6f78', banner2: '#148a86', ink: '#f4fffd', muted: '#d5f4f1', accent: '#f2d36b', motif: 'cards' },
    '7wonders': { banner: '#8a3d1c', banner2: '#a34b22', ink: '#fff6ea', muted: '#f0d3b8', accent: '#e8c36a', motif: 'columns' },
    carcassonne: { banner: '#3f6b32', banner2: '#4d7d3c', ink: '#f7fbe8', muted: '#dce8c4', accent: '#e2c15a', motif: 'meeples' },
    catan: { banner: '#9a3f1e', banner2: '#b4532a', ink: '#fff6ea', muted: '#ffe8d2', accent: '#f0d48a', motif: 'hexes' },
    ohhell: { banner: '#1d4d38', banner2: '#246348', ink: '#f4fbf6', muted: '#cfe6d8', accent: '#d4b45a', motif: 'tricks' },
    hearts: { banner: '#8f1d28', banner2: '#a32632', ink: '#fff5f4', muted: '#f3cfd0', accent: '#f0d48a', motif: 'hearts' },
    nertz: { banner: '#0c1d36', banner2: '#163056', ink: '#faf3e1', muted: '#d8cba8', accent: '#e6c677', motif: 'piles' },
    rummikub: { banner: '#13469e', banner2: '#1b57b8', ink: '#f4f8ff', muted: '#c9d8f5', accent: '#f0b15a', motif: 'tiles' },
    qwirkle: { banner: '#5b3aa8', banner2: '#6d48c0', ink: '#f8f4ff', muted: '#ddd0f5', accent: '#f0b15a', motif: 'tiles' },
    spoons: { banner: '#3a2418', banner2: '#523222', ink: '#f6efe4', muted: '#e0cbb4', accent: '#d4924e', motif: 'spoons' },
    aeonsend: { banner: '#2a221c', banner2: '#3a2e24', ink: '#f6ead8', muted: '#d8c4a8', accent: '#ffc45c', motif: 'rift' },
    backgammon: { banner: '#3b2216', banner2: '#52301e', ink: '#f6ead4', muted: '#e0c8a4', accent: '#c4a15a', motif: 'points' },
    tickettoride: { banner: '#1f4a36', banner2: '#286048', ink: '#f6efe0', muted: '#d4e4d8', accent: '#d4b06a', motif: 'rails' },
    terraformingmars: { banner: '#6b2e18', banner2: '#84381c', ink: '#fff4ea', muted: '#f0d0b8', accent: '#e0b15a', motif: 'hexes' },
    euchre: { banner: '#143322', banner2: '#1c4630', ink: '#f7f1e4', muted: '#d4e0d4', accent: '#e8d48a', motif: 'tricks' },
    wingspan: { banner: '#2f5c66', banner2: '#3b6d78', ink: '#f4fbfc', muted: '#d0e4e8', accent: '#e8d48a', motif: 'wings' },
    harmonies: { banner: '#1c5c68', banner2: '#247484', ink: '#f4fbfc', muted: '#cfe6ea', accent: '#e8c36a', motif: 'habitats' },
    cascadia: { banner: '#2f6b45', banner2: '#3a8054', ink: '#f4fbf6', muted: '#d0e8d8', accent: '#e8c36a', motif: 'habitats' },
    azul: { banner: '#a33c16', banner2: '#c04a1c', ink: '#fff6ea', muted: '#f3d4bc', accent: '#f0d48a', motif: 'tiles' },
    yahtzee: { banner: '#9a1c22', banner2: '#b4242a', ink: '#fff6f4', muted: '#f3d0cc', accent: '#f0d48a', motif: 'dice' },
    liarsdice: { banner: '#172a40', banner2: '#223a56', ink: '#f7efe1', muted: '#d8cbb4', accent: '#d4a05a', motif: 'dice' },
    betweentwocastles: { banner: '#243044', banner2: '#31425c', ink: '#f6efe0', muted: '#d8cba8', accent: '#d4b06a', motif: 'arches' },
    betweentwocities: { banner: '#2f5a38', banner2: '#3a6c44', ink: '#f7f1e4', muted: '#d4e4d4', accent: '#d4b06a', motif: 'blocks' },
    wyrmspan: { banner: '#6a4510', banner2: '#825616', ink: '#fff8ea', muted: '#f0dcb4', accent: '#e8c36a', motif: 'wings' },
    viticulture: { banner: '#7a1f2b', banner2: '#922838', ink: '#fff6ea', muted: '#f0d0c8', accent: '#e8c36a', motif: 'vines' },
    libertalia: { banner: '#6a4a14', banner2: '#825c1a', ink: '#fffaf0', muted: '#f0e0b8', accent: '#e8c36a', motif: 'sails' },
    other: { banner: '#1a2744', banner2: '#243656', ink: '#f4f1ea', muted: '#c9d0dc', accent: '#d4a853', motif: 'marks' }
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
    spotlightOf, standingsLayout, scoreUnit, themeOf, contrastRatio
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
      const next = cur ? cur + ' ' + w : w;
      if (ctx.measureText(next).width <= maxW) cur = next;
      else {
        if (cur) lines.push(cur);
        cur = w;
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

  function drawMotif(ctx, motif, theme) {
    ctx.save();
    ctx.globalAlpha = 0.92;
    const ink = theme.ink, acc = theme.accent;
    if (motif === 'cards') {
      const cards = [
        { x: 760, y: 118, rot: -0.28, n: '3' },
        { x: 830, y: 96, rot: -0.08, n: '7' },
        { x: 900, y: 112, rot: 0.16, n: '12' }
      ];
      cards.forEach((c) => {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        roundRect(ctx, 0, 0, 78, 112, 10);
        ctx.fillStyle = '#f7fffd';
        ctx.fill();
        ctx.strokeStyle = acc;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = theme.banner;
        ctx.font = '700 28px ' + FONT;
        ctx.fillText(c.n, 39 - ctx.measureText(c.n).width / 2, 66);
        ctx.restore();
      });
    } else if (motif === 'hexes') {
      [[820, 150, 46], [890, 118, 38], [900, 188, 34], [760, 188, 30]].forEach((h, i) => {
        hexPath(ctx, h[0], h[1], h[2]);
        ctx.fillStyle = i % 2 ? acc : 'rgba(255,246,234,.22)';
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      });
    } else if (motif === 'arches') {
      ctx.strokeStyle = acc;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      [760, 840, 920].forEach((x, i) => {
        ctx.beginPath();
        ctx.moveTo(x, 230);
        ctx.lineTo(x, 150 - i * 6);
        ctx.quadraticCurveTo(x + 36, 96 - i * 4, x + 72, 150 - i * 6);
        ctx.lineTo(x + 72, 230);
        ctx.stroke();
      });
      ctx.fillStyle = acc;
      ctx.fillRect(748, 226, 256, 10);
    } else if (motif === 'columns') {
      ctx.fillStyle = acc;
      [770, 840, 910].forEach((x) => {
        ctx.fillRect(x, 118, 18, 110);
        ctx.fillRect(x - 10, 108, 38, 12);
        ctx.fillRect(x - 10, 226, 38, 12);
      });
    } else if (motif === 'hearts') {
      ctx.fillStyle = acc;
      [[820, 150], [890, 176], [780, 196]].forEach((p) => {
        ctx.beginPath();
        ctx.moveTo(p[0], p[1] + 18);
        ctx.bezierCurveTo(p[0] - 28, p[1] - 6, p[0] - 16, p[1] - 28, p[0], p[1] - 10);
        ctx.bezierCurveTo(p[0] + 16, p[1] - 28, p[0] + 28, p[1] - 6, p[0], p[1] + 18);
        ctx.fill();
      });
    } else if (motif === 'dice') {
      [[790, 130], [870, 168]].forEach((p) => {
        roundRect(ctx, p[0], p[1], 72, 72, 12);
        ctx.fillStyle = '#fffaf0';
        ctx.fill();
        ctx.fillStyle = theme.banner;
        [[18, 18], [54, 18], [36, 36], [18, 54], [54, 54]].forEach((d) => {
          ctx.beginPath(); ctx.arc(p[0] + d[0], p[1] + d[1], 5, 0, Math.PI * 2); ctx.fill();
        });
      });
    } else if (motif === 'wings') {
      ctx.strokeStyle = acc;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(760, 190);
      ctx.quadraticCurveTo(820, 90, 900, 150);
      ctx.quadraticCurveTo(860, 170, 820, 210);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(900, 150);
      ctx.quadraticCurveTo(960, 120, 990, 176);
      ctx.stroke();
    } else if (motif === 'rails') {
      ctx.strokeStyle = acc;
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(750, 210); ctx.lineTo(980, 120); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(750, 236); ctx.lineTo(980, 146); ctx.stroke();
      ctx.fillStyle = ink;
      [790, 860, 930].forEach((x) => { ctx.fillRect(x, 168, 10, 28); });
    } else if (motif === 'tiles') {
      const cols = [acc, ink, '#fffaf0'];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        roundRect(ctx, 790 + c * 52, 112 + r * 42, 44, 34, 6);
        ctx.fillStyle = cols[(r + c) % 3];
        ctx.fill();
      }
    } else if (motif === 'sails') {
      ctx.fillStyle = acc;
      ctx.beginPath(); ctx.moveTo(820, 230); ctx.lineTo(820, 110); ctx.lineTo(930, 190); ctx.closePath(); ctx.fill();
      ctx.fillStyle = ink;
      ctx.fillRect(812, 108, 8, 126);
    } else if (motif === 'vines') {
      ctx.strokeStyle = acc;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(780, 230);
      ctx.bezierCurveTo(820, 160, 860, 210, 900, 130);
      ctx.bezierCurveTo(930, 90, 960, 150, 980, 120);
      ctx.stroke();
      ctx.fillStyle = acc;
      [[860, 168], [910, 128], [950, 148]].forEach((p) => { ctx.beginPath(); ctx.arc(p[0], p[1], 10, 0, Math.PI * 2); ctx.fill(); });
    } else if (motif === 'blocks') {
      ctx.fillStyle = acc;
      ctx.fillRect(780, 168, 70, 62);
      ctx.fillRect(858, 138, 70, 92);
      ctx.fillRect(936, 176, 54, 54);
    } else if (motif === 'piles') {
      ctx.fillStyle = acc;
      ctx.fillRect(790, 176, 86, 54);
      ctx.fillRect(804, 150, 86, 54);
      ctx.fillRect(818, 124, 86, 54);
    } else if (motif === 'points') {
      ctx.fillStyle = acc;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(770 + i * 34, 230);
        ctx.lineTo(787 + i * 34, 130 + (i % 2) * 18);
        ctx.lineTo(804 + i * 34, 230);
        ctx.closePath();
        ctx.fill();
      }
    } else if (motif === 'tricks') {
      ctx.strokeStyle = acc;
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(860, 168, 58, 0.2, Math.PI * 1.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(900, 168, 58, Math.PI * 1.1, Math.PI * 0.5); ctx.stroke();
    } else if (motif === 'habitats') {
      ctx.fillStyle = acc;
      ctx.beginPath(); ctx.ellipse(820, 176, 54, 34, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(900, 156, 46, 28, 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.arc(848, 168, 8, 0, Math.PI * 2); ctx.fill();
    } else if (motif === 'meeples') {
      ctx.fillStyle = acc;
      [[800, 150], [870, 138], [940, 156]].forEach((p) => {
        ctx.beginPath(); ctx.arc(p[0], p[1], 14, 0, Math.PI * 2); ctx.fill();
        roundRect(ctx, p[0] - 16, p[1] + 16, 32, 46, 8); ctx.fill();
      });
    } else if (motif === 'spoons') {
      ctx.strokeStyle = acc;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      [[800, 120], [860, 128], [920, 118]].forEach((p) => {
        ctx.beginPath(); ctx.ellipse(p[0], p[1], 16, 22, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p[0], p[1] + 22); ctx.lineTo(p[0], p[1] + 110); ctx.stroke();
      });
    } else if (motif === 'rift') {
      ctx.strokeStyle = acc;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(770, 210);
      ctx.lineTo(830, 120);
      ctx.lineTo(880, 188);
      ctx.lineTo(940, 108);
      ctx.lineTo(990, 176);
      ctx.stroke();
    } else {
      ctx.strokeStyle = acc;
      ctx.lineWidth = 6;
      ctx.strokeRect(800, 120, 160, 110);
      ctx.beginPath(); ctx.moveTo(800, 175); ctx.lineTo(960, 175); ctx.stroke();
    }
    ctx.restore();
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

    ctx.fillStyle = '#f6efe0';
    ctx.fillRect(0, 0, CARD_W, CARD_H);

    const bannerH = 292;
    ctx.fillStyle = theme.banner;
    ctx.fillRect(0, 0, CARD_W, bannerH);
    ctx.fillStyle = theme.banner2;
    ctx.fillRect(0, bannerH - 18, CARD_W, 18);
    drawMotif(ctx, theme.motif, theme);

    ctx.fillStyle = theme.muted;
    ctx.font = '600 22px ' + FONT;
    const stamp = SITE;
    ctx.fillText(stamp, CARD_W - 56 - ctx.measureText(stamp).width, 52);

    ctx.fillStyle = theme.ink;
    ctx.font = '700 58px ' + FONT;
    ctx.fillText(fitText(ctx, r.gameName, 680), 56, 128);
    ctx.font = '600 26px ' + FONT;
    ctx.fillStyle = theme.muted;
    const meta = [r.dateLabel, r.variation, r.durationLabel].filter(Boolean).join('  ·  ');
    if (meta) ctx.fillText(fitText(ctx, meta, 680), 56, 176);

    let y = bannerH + 36;
    const spotH = 248;
    roundRect(ctx, 48, y, CARD_W - 96, spotH, 22);
    ctx.fillStyle = '#fffaf0';
    ctx.fill();
    ctx.strokeStyle = '#e4d3b0';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(112, y + 58, 28, 0, Math.PI * 2);
    ctx.fillStyle = '#f3e2b0';
    ctx.fill();
    drawCrown(ctx, 94, y + 40, 36, '#8a6414');

    ctx.fillStyle = '#8a6414';
    ctx.font = '700 20px ' + FONT;
    ctx.fillText(String(spot.eyebrow || 'Winner').toUpperCase(), 156, y + 66);

    ctx.fillStyle = INK;
    ctx.font = '700 52px ' + FONT;
    ctx.fillText(fitText(ctx, spot.name, 620), 72, y + 142);

    ctx.fillStyle = MUTED;
    ctx.font = '600 24px ' + FONT;
    if (spot.marginLabel) ctx.fillText(spot.marginLabel, 72, y + 186);

    if (spot.score !== '' && spot.score != null) {
      ctx.fillStyle = INK;
      ctx.font = '700 72px ' + FONT;
      const sc = String(spot.score);
      ctx.fillText(sc, CARD_W - 72 - ctx.measureText(sc).width, y + 148);
      ctx.fillStyle = MUTED;
      ctx.font = '700 20px ' + FONT;
      const unit = spot.unit || 'POINTS';
      ctx.fillText(unit, CARD_W - 72 - ctx.measureText(unit).width, y + 182);
    }
    y += spotH + 28;

    ctx.fillStyle = MUTED;
    ctx.font = '700 18px ' + FONT;
    ctx.fillText(r.coop ? 'RESULT' : 'STANDINGS', 56, y);
    if (r.lowWins && !r.coop) {
      ctx.font = '600 16px ' + FONT;
      ctx.fillText('Lowest score wins', 820, y);
    }
    y += 18;

    const diceH = r.dice ? 196 : 0;
    const footerH = 48;
    const avail = CARD_H - y - diceH - footerH - 24;
    const rows = layout.rows;

    if (layout.mode === 'columns') {
      const cols = Math.max(layout.columns, 1);
      const gap = 12;
      const colW = Math.floor((CARD_W - 96 - gap * (cols - 1)) / cols);
      const colH = Math.min(168, Math.max(120, avail));
      rows.forEach((row, i) => {
        const x = 48 + i * (colW + gap);
        roundRect(ctx, x, y, colW, colH, 16);
        ctx.fillStyle = row.isWinner ? '#f3e2b0' : '#fffaf0';
        ctx.fill();
        ctx.fillStyle = row.isWinner ? '#8a6414' : MUTED;
        ctx.font = '700 20px ' + FONT;
        ctx.fillText(row.placeLabel, x + 16, y + 36);
        ctx.fillStyle = INK;
        ctx.font = '700 24px ' + FONT;
        ctx.fillText(fitText(ctx, row.name, colW - 32), x + 16, y + 78);
        if (row.score !== '' && row.score != null) {
          ctx.font = '700 32px ' + FONT;
          ctx.fillText(String(row.score), x + 16, y + 124);
        }
      });
      y += colH + 20;
    } else {
      const gapX = 12, gapY = 10;
      const colW = Math.floor((CARD_W - 96 - gapX) / 2);
      const lineCount = Math.ceil(rows.length / 2);
      const rowH = Math.max(52, Math.min(72, Math.floor((avail - gapY * (lineCount - 1)) / Math.max(lineCount, 1))));
      rows.forEach((row, i) => {
        const col = i % 2, line = Math.floor(i / 2);
        const x = 48 + col * (colW + gapX);
        const ry = y + line * (rowH + gapY);
        roundRect(ctx, x, ry, colW, rowH, 14);
        ctx.fillStyle = row.isWinner ? '#f3e2b0' : '#fffaf0';
        ctx.fill();
        ctx.fillStyle = row.isWinner ? '#8a6414' : MUTED;
        ctx.font = '700 18px ' + FONT;
        ctx.fillText(row.placeLabel, x + 16, ry + rowH / 2 + 6);
        ctx.fillStyle = INK;
        ctx.font = '700 22px ' + FONT;
        ctx.fillText(fitText(ctx, row.name, colW - 150), x + 64, ry + rowH / 2 + 7);
        if (row.score !== '' && row.score != null) {
          ctx.font = '700 24px ' + FONT;
          const sc = String(row.score);
          ctx.fillText(sc, x + colW - 16 - ctx.measureText(sc).width, ry + rowH / 2 + 7);
        }
      });
      y += lineCount * (rowH + gapY) + 8;
    }

    if (r.dice) {
      drawDice(ctx, 56, y - 2, 22, NAVY);
      ctx.fillStyle = MUTED;
      ctx.font = '700 18px ' + FONT;
      ctx.fillText('ROLL STATS', 86, y + 16);
      ctx.font = '600 16px ' + FONT;
      const most = r.dice.mostRolled.length ? 'Most rolled: ' + r.dice.mostRolled.join(', ') : '';
      ctx.fillText(r.dice.totalRolls + ' rolls' + (most ? '   ' + most : ''), 230, y + 16);
      const base = y + 148;
      const slot = 84;
      const startX = 70;
      ctx.strokeStyle = '#d4c6a6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(56, base + 1);
      ctx.lineTo(CARD_W - 56, base + 1);
      ctx.stroke();
      r.dice.bars.forEach((b, i) => {
        const x = startX + i * slot;
        const bh = b.count > 0 ? Math.max(10, Math.round((b.count / b.max) * 88)) : 0;
        if (bh) {
          ctx.fillStyle = b.hot ? HOT : '#6b6256';
          ctx.fillRect(x + 22, base - bh, 36, bh);
        }
        ctx.fillStyle = b.hot ? HOT : MUTED;
        ctx.font = '700 18px ' + FONT;
        const pip = String(b.pip);
        ctx.fillText(pip, x + 40 - ctx.measureText(pip).width / 2, base + 24);
        if (b.count > 0) {
          ctx.font = '600 16px ' + FONT;
          const ct = String(b.count);
          ctx.fillText(ct, x + 40 - ctx.measureText(ct).width / 2, base - bh - 8);
        }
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

  let sheet = null;
  let current = null;
  let pendingRecord = null;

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
      + '<h2 id="v58-recap-title" class="v58-recap-title" tabindex="-1">Share Recap</h2>'
      + '<button type="button" class="v58-recap-x" data-v58="close" aria-label="Close recap">' + IC_CLOSE + '</button>'
      + '</div>'
      + '<div class="v58-recap-body">'
      + '<img class="v58-recap-preview" alt="Game recap card preview" width="1080" height="1350">'
      + '</div>'
      + '<div class="v58-recap-actions">'
      + '<button type="button" class="v58-recap-btn v58-recap-btn-primary" data-v58="share">' + IC_SHARE + '<span>Share Image</span></button>'
      + '<button type="button" class="v58-recap-btn" data-v58="save">' + IC_SAVE + '<span>Save Photo</span></button>'
      + '<button type="button" class="v58-recap-btn" data-v58="done"><span>Done</span></button>'
      + '</div></div>';
    doc.body.appendChild(sheet);
    sheet.addEventListener('click', onSheetClick);
    sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeSheet(); } });
    return sheet;
  }

  function closeSheet() {
    if (!sheet) return;
    sheet.hidden = true;
    current = null;
    pendingRecord = null;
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
    root.hidden = false;
    if (title) { try { title.focus({ preventScroll: true }); } catch (_) { title.focus(); } }
  }

  async function openSheet() {
    pendingRecord = null;
    await presentSheet(recapFromOpenSheet(), 'Share Recap');
  }

  async function openLoggedSheet(rec) {
    pendingRecord = clone(rec) || rec || null;
    await presentSheet(normalizeRecap(pendingRecord || {}), 'Game logged');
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

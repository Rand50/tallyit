/* TallyIt v58 - Shareable Game Recap Card (window.TallyItShareRecap)
   Client-side 1080x1350 PNG from History detail and Feed detail.
   No backend or SQL. Pure helpers export for Node tests. */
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
    return {
      gameKey: gk,
      gameName: gameNameOf(rec, gk),
      variation: variationOf(rec),
      dateRaw: dateRaw,
      dateLabel: formatDate(dateRaw),
      dateIso: isoDate(dateRaw),
      durationSeconds: durationSeconds(rec),
      durationLabel: formatDuration(durationSeconds(rec)),
      lowWins: lowWinsOf(rec, gk),
      standings: standings,
      players: standings,
      winnerNames: winnerNames,
      winnerLabel: winnerLabel,
      winnerDetail: winnerDetail,
      winnerScore: winnerScore,
      tied: tied,
      coop: coop,
      dice: diceSummary(diceStatsOf(rec)),
      note: note,
      raw: rec
    };
  }

  function ordinal(n) {
    const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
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
    sanitizeFilename, filenameFor, noteSnippet, formatDuration, formatDate, gameKeyOf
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

  function renderCard(recap, canvas) {
    const r = recap && recap.standings ? recap : normalizeRecap(recap);
    const c = canvas || doc.createElement('canvas');
    c.width = CARD_W;
    c.height = CARD_H;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = CHARCOAL;
    ctx.fillRect(0, 0, CARD_W, CARD_H);

    roundRect(ctx, 36, 36, CARD_W - 72, CARD_H - 72, 28);
    ctx.fillStyle = PARCHMENT;
    ctx.fill();
    ctx.strokeStyle = GOLD_SOFT;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = GOLD;
    ctx.font = '700 22px ' + FONT;
    ctx.fillText('TALLYIT', 80, 96);
    ctx.fillStyle = MUTED;
    ctx.font = '600 18px ' + FONT;
    ctx.fillText('GAME RECAP', 80, 124);

    ctx.fillStyle = INK;
    ctx.font = '700 56px ' + FONT;
    ctx.fillText(fitText(ctx, r.gameName, 900), 80, 196);

    let y = 228;
    if (r.variation) {
      ctx.font = '600 22px ' + FONT;
      const label = r.variation;
      const tw = Math.min(520, ctx.measureText(label).width + 28);
      const pillTop = y - 24;
      const pillH = 36;
      roundRect(ctx, 80, pillTop, tw, pillH, 10);
      ctx.fillStyle = PARCHMENT2;
      ctx.fill();
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = NAVY;
      ctx.fillText(fitText(ctx, label, tw - 24), 94, y);
      // 16px gap between the pill bottom and the date/duration line.
      y = pillTop + pillH + 16 + 20;
    }

    ctx.fillStyle = MUTED;
    ctx.font = '600 24px ' + FONT;
    let metaX = 80;
    if (r.dateLabel) {
      ctx.fillText(r.dateLabel, metaX, y);
      metaX += ctx.measureText(r.dateLabel).width + 22;
    }
    if (r.durationLabel) {
      drawClock(ctx, metaX, y - 20, 22, MUTED);
      ctx.fillText(r.durationLabel, metaX + 28, y);
    }
    y += 36;

    const winH = 168;
    roundRect(ctx, 72, y, CARD_W - 144, winH, 18);
    ctx.fillStyle = NAVY;
    ctx.fill();
    drawCrown(ctx, 100, y + 28, 36, GOLD_SOFT);
    ctx.fillStyle = GOLD_SOFT;
    ctx.font = '700 20px ' + FONT;
    ctx.fillText(String(r.winnerLabel || 'Winner').toUpperCase(), 150, y + 52);
    ctx.fillStyle = '#f8f1de';
    ctx.font = '700 40px ' + FONT;
    const winName = r.coop ? r.winnerDetail : (r.winnerNames.join(', ') || 'No winner recorded');
    ctx.fillText(fitText(ctx, winName, r.coop ? 860 : 640), 100, y + 112);
    if (!r.coop && r.winnerScore !== '' && r.winnerScore != null) {
      ctx.font = '700 48px ' + FONT;
      ctx.fillStyle = GOLD_SOFT;
      const sc = String(r.winnerScore);
      ctx.fillText(sc, CARD_W - 100 - ctx.measureText(sc).width, y + 112);
    }
    y += winH + 36;

    ctx.fillStyle = MUTED;
    ctx.font = '700 18px ' + FONT;
    ctx.fillText(r.coop ? 'RESULT' : 'FINAL STANDINGS', 80, y);
    if (r.lowWins && !r.coop) {
      ctx.font = '600 16px ' + FONT;
      ctx.fillText('Lowest score wins', 780, y);
    }
    y += 16;

    const rows = r.standings.slice(0, 8);
    const diceH = r.dice ? 210 : 0;
    let noteLines = [];
    if (r.note) {
      ctx.font = 'italic 22px ' + FONT;
      noteLines = wrapLines(ctx, '"' + r.note + '"', 880, 2);
    }
    const noteBoxH = noteLines.length ? (noteLines.length === 1 ? 56 : 84) : 0;
    const noteH = noteBoxH ? noteBoxH + 16 : 0;
    const footerH = 64;
    const avail = CARD_H - 72 - y - diceH - noteH - footerH;
    const rowH = Math.max(48, Math.min(72, Math.floor(avail / Math.max(rows.length, 1))));

    rows.forEach((row, i) => {
      const ry = y + i * rowH;
      roundRect(ctx, 72, ry, CARD_W - 144, rowH - 8, 12);
      ctx.fillStyle = row.isWinner ? '#e7d7a8' : ROW;
      ctx.fill();
      ctx.fillStyle = row.isWinner ? GOLD : MUTED;
      ctx.font = '700 22px ' + FONT;
      ctx.fillText(String(row.place), 96, ry + rowH / 2 + 4);
      ctx.fillStyle = INK;
      ctx.font = (row.isWinner ? '700 ' : '600 ') + '26px ' + FONT;
      ctx.fillText(fitText(ctx, row.name, 620), 140, ry + rowH / 2 + 6);
      if (row.score !== '' && row.score != null) {
        ctx.font = '700 28px ' + FONT;
        const sc = String(row.score);
        ctx.fillText(sc, CARD_W - 104 - ctx.measureText(sc).width, ry + rowH / 2 + 6);
      }
    });
    y += rows.length * rowH + 12;

    if (r.dice) {
      drawDice(ctx, 80, y - 4, 22, NAVY);
      ctx.fillStyle = MUTED;
      ctx.font = '700 18px ' + FONT;
      ctx.fillText('ROLL STATS', 110, y + 14);
      ctx.font = '600 16px ' + FONT;
      const most = r.dice.mostRolled.length ? 'Most rolled: ' + r.dice.mostRolled.join(', ') : '';
      ctx.fillText(r.dice.totalRolls + ' rolls' + (most ? '   ' + most : ''), 280, y + 14);
      const base = y + 168;
      const slot = 80;
      const startX = 78;
      ctx.strokeStyle = '#d4c6a6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(76, base + 1);
      ctx.lineTo(CARD_W - 76, base + 1);
      ctx.stroke();
      r.dice.bars.forEach((b, i) => {
        const x = startX + i * slot;
        const bh = b.count > 0 ? Math.max(10, Math.round((b.count / b.max) * 108)) : 0;
        if (bh) {
          ctx.fillStyle = b.hot ? HOT : '#6b6256';
          ctx.fillRect(x + 22, base - bh, 36, bh);
        }
        ctx.fillStyle = b.hot ? HOT : MUTED;
        ctx.font = '700 18px ' + FONT;
        const pip = String(b.pip);
        ctx.fillText(pip, x + 40 - ctx.measureText(pip).width / 2, base + 26);
        if (b.count > 0) {
          ctx.font = '600 16px ' + FONT;
          const ct = String(b.count);
          ctx.fillText(ct, x + 40 - ctx.measureText(ct).width / 2, base - bh - 8);
        }
      });
      y += diceH;
    }

    if (noteLines.length) {
      ctx.fillStyle = PARCHMENT2;
      roundRect(ctx, 72, y, CARD_W - 144, noteBoxH, 12);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.font = 'italic 22px ' + FONT;
      const lineH = 26;
      const textH = noteLines.length * lineH;
      const firstBaseline = y + Math.round((noteBoxH - textH) / 2) + 20;
      noteLines.forEach((ln, i) => ctx.fillText(ln, 96, firstBaseline + i * lineH));
      y += noteBoxH + 16;
    }

    ctx.fillStyle = MUTED;
    ctx.font = '600 18px ' + FONT;
    ctx.fillText(SITE, 80, CARD_H - 64);
    ctx.font = '600 16px ' + FONT;
    const mark = 'TallyIt';
    ctx.fillText(mark, CARD_W - 80 - ctx.measureText(mark).width, CARD_H - 64);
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
  const IC_COPY = '<svg class="v58-ic" ' + S_ICON + '><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/></svg>';
  const IC_CLOSE = '<svg class="v58-ic" ' + S_ICON + '><path d="M6 6l12 12M18 6L6 18"/></svg>';

  let sheet = null;
  let current = null;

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
    const rec = clone(recordFromSheet()) || {};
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
      + '<button type="button" class="v58-recap-x" data-v58="close" aria-label="Close Share Recap">' + IC_CLOSE + '</button>'
      + '</div>'
      + '<div class="v58-recap-body">'
      + '<img class="v58-recap-preview" alt="Game recap card preview" width="1080" height="1350">'
      + '</div>'
      + '<div class="v58-recap-actions">'
      + '<button type="button" class="v58-recap-btn v58-recap-btn-primary" data-v58="share">' + IC_SHARE + '<span>Share Image</span></button>'
      + '<button type="button" class="v58-recap-btn" data-v58="save">' + IC_SAVE + '<span>Save Image</span></button>'
      + '<button type="button" class="v58-recap-btn" data-v58="copy">' + IC_COPY + '<span class="v58-copy-label">Copy Summary</span></button>'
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
  }

  async function openSheet() {
    const recap = recapFromOpenSheet();
    const canvas = renderCard(recap);
    const blob = await canvasToBlob(canvas);
    const url = URL.createObjectURL(blob);
    current = { recap: recap, canvas: canvas, blob: blob, url: url, name: filenameFor(recap) };
    const root = ensureSheet();
    const img = root.querySelector('.v58-recap-preview');
    if (img._url) URL.revokeObjectURL(img._url);
    img._url = url;
    img.src = url;
    const copy = root.querySelector('.v58-copy-label');
    if (copy) copy.textContent = 'Copy Summary';
    root.hidden = false;
    const title = root.querySelector('#v58-recap-title');
    if (title) { try { title.focus({ preventScroll: true }); } catch (_) { title.focus(); } }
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

  async function copySummary() {
    if (!current) return;
    const text = formatSummary(current.recap);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(text);
      else {
        const ta = doc.createElement('textarea');
        ta.value = text; doc.body.appendChild(ta); ta.select(); doc.execCommand('copy'); ta.remove();
      }
      const lab = sheet && sheet.querySelector('.v58-copy-label');
      if (lab) {
        lab.textContent = 'Copied';
        setTimeout(() => { if (lab.textContent === 'Copied') lab.textContent = 'Copy Summary'; }, 1600);
      }
    } catch (_) {}
  }

  function onSheetClick(e) {
    const btn = e.target.closest('[data-v58]');
    if (!btn) return;
    const k = btn.getAttribute('data-v58');
    if (k === 'close') closeSheet();
    else if (k === 'share') shareImage();
    else if (k === 'save') saveImage();
    else if (k === 'copy') copySummary();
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
    const kick = () => { try { decorateDetail(); } catch (_) {} };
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
    renderCard, openSheet, closeSheet, decorateDetail, CARD_W, CARD_H
  };
})(typeof window !== 'undefined' ? window : globalThis);

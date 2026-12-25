/* Between Two Castles deterministic scorer.
   Vision supplies a structured grid. This module does all arithmetic. */
(function (global) {
  'use strict';

  const ALL_KEYS = [
    'food', 'living', 'utility', 'outdoor', 'activity', 'corridor', 'downstairs',
    'sleeping', 'ballrooms', 'towers', 'fountains', 'grandFoyers', 'bonusCards',
    'royalAttendants', 'throneRoom'
  ];
  const REGULAR = ['food', 'living', 'utility', 'outdoor', 'activity', 'corridor', 'downstairs', 'sleeping'];
  const SLEEP_NEED = ['activity', 'corridor', 'downstairs', 'food', 'living', 'outdoor', 'utility'];
  const SPECIALTY = { throneRoom: 1, towers: 1, fountains: 1, grandFoyers: 1, ballrooms: 1 };
  const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const AROUND = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const ATTENDANT_HANGING = {
    painter: 'painting',
    knight: 'sword',
    'fire juggler': 'torch',
    firejuggler: 'torch',
    beautician: 'mirror'
  };
  const CATALOG = {
    'wine room': { category: 'food', wants: 'sleeping', axis: 'vertical', pointsEach: 2 },
    'chocolate room': { category: 'food', wants: 'downstairs', axis: 'below2', pointsEach: 2, hanging: 'painting' },
    'spice room': { category: 'food', wants: 'downstairs', axis: 'below2', pointsEach: 2 },
    'scullery': { category: 'food', wants: 'utility', axis: 'horizontal', pointsEach: 2 },
    'map room': { category: 'living', wants: 'sleeping', pointsEach: 1 },
    'drawing room': { category: 'living', wants: 'utility', pointsEach: 1 },
    'salon': { category: 'living', wants: 'food', pointsEach: 1 },
    'taxidermy showroom': { category: 'living', wants: 'utility', pointsEach: 2 },
    'trophy hall': { category: 'living', wants: 'specialty', pointsEach: 1 },
    'garden room': { category: 'living', wants: 'outdoor', pointsEach: 1 },
    'game storage': { category: 'utility', wants: 'living' },
    'schoolhouse': { category: 'utility', wants: 'living' },
    'fireplace': { category: 'utility', wants: 'food' },
    'firewood storage': { category: 'utility', wants: 'food' },
    'grand balcony': { category: 'outdoor', wants: 'sleeping' },
    'aviary': { category: 'outdoor', wants: 'living' },
    'echo chamber': { category: 'corridor', wantsHanging: 'torch' },
    'laboratory': { category: 'downstairs', wants: 'utility', pointsEach: 1 },
    'wine cellar': { category: 'downstairs', wants: 'food', pointsEach: 1 },
    'painting room': { category: 'activity', avoids: 'utility' },
    "singer's chamber": { category: 'activity', avoids: 'sleeping' },
    'tower': { category: 'towers' },
    'fountain': { category: 'fountains' },
    'grand foyer': { category: 'grandFoyers' },
    'throne room': { category: 'throneRoom' }
  };

  function emptyScores() {
    const scores = {};
    ALL_KEYS.forEach((k) => { scores[k] = 0; });
    return scores;
  }
  function lc(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
  function keyOf(row, col) { return row + ',' + col; }
  function int(v) { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? n : 0; }
  function clamp(v) { return Math.max(0, Math.min(99, int(v))); }

  function normCategory(v) {
    const s = lc(v).replace(/[\s_-]+/g, '');
    const map = {
      food: 'food', living: 'living', utility: 'utility', outdoor: 'outdoor',
      activity: 'activity', corridor: 'corridor', downstairs: 'downstairs',
      sleeping: 'sleeping', ballroom: 'ballrooms', ballrooms: 'ballrooms',
      tower: 'towers', towers: 'towers', fountain: 'fountains', fountains: 'fountains',
      grandfoyer: 'grandFoyers', grandfoyers: 'grandFoyers',
      throne: 'throneRoom', throneroom: 'throneRoom',
      secret: 'secret', bonus: 'bonusCards', attendant: 'royalAttendants'
    };
    return map[s] || (ALL_KEYS.indexOf(v) >= 0 ? v : null);
  }

  function catalogFor(name) {
    return CATALOG[lc(name)] || null;
  }

  function sanitizeTile(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const row = int(raw.row);
    const col = int(raw.col);
    const name = String(raw.name || '').trim();
    const cat = catalogFor(name);
    const category = normCategory(raw.category) || (cat && cat.category) || null;
    if (!category) return null;
    const wantsRaw = raw.wants != null ? raw.wants : (cat && cat.wants);
    const wants = Array.isArray(wantsRaw)
      ? wantsRaw.map(normCategory).filter(Boolean)
      : (normCategory(wantsRaw) || (typeof wantsRaw === 'string' ? lc(wantsRaw) : null));
    const tile = {
      row: row,
      col: col,
      name: name || (cat && name) || category,
      category: category,
      wants: wants,
      axis: lc(raw.axis || (cat && cat.axis) || ''),
      pointsEach: raw.pointsEach != null ? Math.max(1, int(raw.pointsEach)) : ((cat && cat.pointsEach) || 1),
      hanging: lc(raw.hanging || (cat && cat.hanging) || '') || null,
      wantsHanging: lc(raw.wantsHanging || raw.hangingWanted || (cat && cat.wantsHanging) || '') || null,
      avoids: normCategory(raw.avoids || (cat && cat.avoids)) || null,
      confidence: lc(raw.confidence) === 'low' || lc(raw.confidence) === 'medium' ? lc(raw.confidence) : 'high',
      thronePart: raw.thronePart || null,
      spots: Array.isArray(raw.spots) ? raw.spots : null,
      arrow: raw.arrow && typeof raw.arrow === 'object' ? { row: int(raw.arrow.row), col: int(raw.arrow.col) } : null
    };
    if (category === 'throneRoom' && !tile.wants) tile.wants = ['food', 'living'];
    return tile;
  }

  function sanitizeGrid(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const tilesIn = Array.isArray(src.tiles) ? src.tiles : (Array.isArray(src.grid) ? src.grid : []);
    const tiles = [];
    tilesIn.forEach((t) => { const clean = sanitizeTile(t); if (clean) tiles.push(clean); });
    const attendants = [];
    (Array.isArray(src.attendants) ? src.attendants : []).forEach((a) => {
      const name = lc(typeof a === 'string' ? a : (a && (a.name || a.kind)));
      if (name) attendants.push(name);
    });
    return {
      tiles: tiles,
      attendants: attendants,
      bonusCard: src.bonusCard && typeof src.bonusCard === 'object' ? src.bonusCard : (src.bonusCard ? { text: String(src.bonusCard) } : null),
      adjacentCastles: Array.isArray(src.adjacentCastles) ? src.adjacentCastles : null,
      includeSecrets: src.includeSecrets !== false,
      confidence: lc(src.confidence) === 'high' || lc(src.confidence) === 'medium' ? lc(src.confidence) : (tiles.length ? 'medium' : 'low')
    };
  }

  function buildIndex(tiles) {
    const byPos = {};
    tiles.forEach((t) => { byPos[keyOf(t.row, t.col)] = t; });
    return byPos;
  }

  function at(byPos, row, col) { return byPos[keyOf(row, col)] || null; }

  function effective(tile, byPos, seen) {
    if (!tile) return null;
    if (tile.category !== 'secret') return tile;
    const mark = seen || {};
    const id = keyOf(tile.row, tile.col);
    if (mark[id]) return null;
    mark[id] = 1;
    if (!tile.arrow) return null;
    const target = at(byPos, tile.arrow.row, tile.arrow.col);
    const resolved = effective(target, byPos, mark);
    if (!resolved || resolved.category === 'secret' || SPECIALTY[resolved.category]) return null;
    return {
      row: tile.row,
      col: tile.col,
      name: tile.name,
      category: resolved.category,
      wants: resolved.wants,
      axis: resolved.axis,
      pointsEach: resolved.pointsEach,
      hanging: resolved.hanging,
      wantsHanging: resolved.wantsHanging,
      avoids: resolved.avoids,
      confidence: tile.confidence === 'high' ? resolved.confidence : tile.confidence,
      secret: true
    };
  }

  function resolvedMap(tiles) {
    const byPos = buildIndex(tiles);
    const resolved = {};
    tiles.forEach((t) => {
      const eff = effective(t, byPos);
      if (eff) resolved[keyOf(t.row, t.col)] = eff;
      else if (t.category !== 'secret') resolved[keyOf(t.row, t.col)] = t;
    });
    return { byPos: byPos, resolved: resolved };
  }

  function typeAt(resolved, row, col) {
    const t = resolved[keyOf(row, col)];
    return t ? t.category : null;
  }

  function isSpecialty(cat) { return !!SPECIALTY[cat]; }

  function matchesWant(cat, want) {
    if (!cat || !want) return false;
    if (want === 'specialty') return isSpecialty(cat);
    return cat === want;
  }

  function surrounding(resolved, tile) {
    return AROUND.map(([dr, dc]) => resolved[keyOf(tile.row + dr, tile.col + dc)]).filter(Boolean);
  }

  function uniqueRooms(list) {
    const seen = {};
    const out = [];
    list.forEach((t) => {
      const id = t.category === 'throneRoom' ? 'throne' : keyOf(t.row, t.col);
      if (seen[id]) return;
      seen[id] = 1;
      out.push(t);
    });
    return out;
  }

  function scoreFood(tile, resolved) {
    const want = tile.wants;
    const each = tile.pointsEach || 2;
    let n = 0;
    if (tile.axis === 'below2') {
      if (matchesWant(typeAt(resolved, tile.row - 1, tile.col), want || 'downstairs')) n++;
      if (matchesWant(typeAt(resolved, tile.row - 2, tile.col), want || 'downstairs')) n++;
    } else if (tile.axis === 'horizontal') {
      if (matchesWant(typeAt(resolved, tile.row, tile.col - 1), want)) n++;
      if (matchesWant(typeAt(resolved, tile.row, tile.col + 1), want)) n++;
    } else {
      if (matchesWant(typeAt(resolved, tile.row + 1, tile.col), want)) n++;
      if (matchesWant(typeAt(resolved, tile.row - 1, tile.col), want)) n++;
    }
    return Math.min(4, n * each);
  }

  function scoreLiving(tile, resolved) {
    const want = tile.wants;
    const each = tile.pointsEach || 1;
    const hits = uniqueRooms(surrounding(resolved, tile)).filter((n) => matchesWant(n.category, want)).length;
    const cap = (want === 'outdoor' || want === 'downstairs') ? 6 : 8;
    return Math.min(cap, hits * each);
  }

  function scoreUtility(tile, resolved) {
    const want = tile.wants;
    if (!want) return 0;
    const seen = {};
    const q = [[tile.row, tile.col]];
    seen[keyOf(tile.row, tile.col)] = 1;
    let n = 0;
    while (q.length) {
      const cur = q.shift();
      ORTHO.forEach(([dr, dc]) => {
        const r = cur[0] + dr, c = cur[1] + dc, id = keyOf(r, c);
        if (seen[id]) return;
        const other = resolved[id];
        if (!other || !matchesWant(other.category, want)) return;
        seen[id] = 1;
        n++;
        q.push([r, c]);
      });
    }
    return n;
  }

  function scoreOutdoor(tile, resolved) {
    const want = tile.wants;
    let n = 0;
    Object.keys(resolved).forEach((id) => {
      if (matchesWant(resolved[id].category, want)) n++;
    });
    return n;
  }

  function sleepingReady(resolved) {
    const have = {};
    Object.keys(resolved).forEach((id) => {
      const cat = resolved[id].category;
      if (SLEEP_NEED.indexOf(cat) >= 0) have[cat] = 1;
    });
    return SLEEP_NEED.filter((k) => have[k]).length >= 6;
  }

  function scoreCorridor(tile, resolved) {
    const want = tile.wantsHanging;
    if (!want) return 0;
    const hits = uniqueRooms(surrounding(resolved, tile)).filter((n) => n.hanging === want).length;
    return Math.min(8, hits);
  }

  function scoreDownstairs(tile, resolved) {
    const want = tile.wants;
    const each = tile.pointsEach || 1;
    let n = 0;
    Object.keys(resolved).forEach((id) => {
      const other = resolved[id];
      if (other.col === tile.col && other.row > tile.row && matchesWant(other.category, want)) n++;
    });
    return n * each;
  }

  function scoreActivity(tile, resolved) {
    let adj = 0;
    ORTHO.forEach(([dr, dc]) => { if (resolved[keyOf(tile.row + dr, tile.col + dc)]) adj++; });
    const spoiled = tile.avoids && uniqueRooms(surrounding(resolved, tile)).some((n) => n.category === tile.avoids);
    if (spoiled) return adj ? 1 : 0;
    return Math.min(4, adj);
  }

  function throneTiles(tiles) {
    return tiles.filter((t) => t.category === 'throneRoom');
  }

  function scoreThrone(tiles, resolved) {
    const thrones = throneTiles(tiles);
    if (!thrones.length) return { points: 0, note: 'No throne room' };
    const meta = thrones[0];
    const wants = Array.isArray(meta.wants) ? meta.wants : [];
    let spots = meta.spots;
    if (!spots || !spots.length) {
      const cols = thrones.map((t) => t.col).sort((a, b) => a - b);
      const row = thrones[0].row;
      spots = [{ row: row, col: cols[0] - 1 }, { row: row, col: cols[cols.length - 1] + 1 }];
    }
    let points = 0;
    spots.slice(0, 2).forEach((spot) => {
      const cat = typeAt(resolved, int(spot.row), int(spot.col));
      if (wants.some((w) => matchesWant(cat, w))) points += 2;
    });
    return { points: Math.min(4, points), note: points + ' pts from marked adjacent spots' };
  }

  function scoreTower(tile, resolved) {
    let n = 0;
    Object.keys(resolved).forEach((id) => {
      const other = resolved[id];
      if (other.col === tile.col && other.row < tile.row) n++;
    });
    return n;
  }

  function scoreFoyer(tile, resolved) {
    return Math.min(8, uniqueRooms(surrounding(resolved, tile)).length);
  }

  function hangingCount(resolved, hanging) {
    const seenThrone = {};
    let n = 0;
    Object.keys(resolved).forEach((id) => {
      const t = resolved[id];
      if (t.hanging !== hanging) return;
      if (t.category === 'throneRoom') {
        if (seenThrone.throne) return;
        seenThrone.throne = 1;
      }
      n++;
    });
    return n;
  }

  function scoreAttendants(attendants, resolved) {
    let total = 0;
    const notes = [];
    attendants.forEach((name) => {
      const hanging = ATTENDANT_HANGING[name] || ATTENDANT_HANGING[name.replace(/\s+/g, '')] || null;
      if (!hanging) return;
      const n = hangingCount(resolved, hanging);
      total += n;
      notes.push(name + ' × ' + hanging + ' (' + n + ')');
    });
    return { points: total, note: notes.join('; ') };
  }

  function typeCounts(resolved) {
    const counts = emptyScores();
    const seenThrone = {};
    Object.keys(resolved).forEach((id) => {
      const cat = resolved[id].category;
      if (cat === 'throneRoom') {
        if (seenThrone.throne) return;
        seenThrone.throne = 1;
      }
      if (counts[cat] != null) counts[cat] += 1;
    });
    return counts;
  }

  function scoreBonus(card, resolved, attendants) {
    if (!card) return { points: 0, note: '' };
    const counts = typeCounts(resolved);
    if (card.kind === 'perType' && card.type && counts[card.type] != null) {
      const each = card.each != null ? int(card.each) : 1;
      return { points: counts[card.type] * each, note: each + ' per ' + card.type };
    }
    if (card.kind === 'perAttendant') {
      const each = card.each != null ? int(card.each) : 4;
      return { points: attendants.length * each, note: each + ' per royal attendant' };
    }
    const text = lc(card.text || card.name || '');
    const m = text.match(/(\d+)\s*points?\s*per\s*(food|living|utility|outdoor|sleeping|corridor|downstairs|activity|secret)/);
    if (m) {
      const each = int(m[1]);
      const type = m[2] === 'secret' ? null : m[2];
      if (type) return { points: counts[type] * each, note: each + ' per ' + type };
    }
    return { points: clamp(card.points), note: card.text || 'Bonus card' };
  }

  function scoreBallroom(tile, grid, warnings) {
    const want = tile.wants;
    const adj = grid.adjacentCastles;
    if (!adj || !adj.length) {
      warnings.push('Ballroom needs adjacent castle counts. Adjust Ballrooms by hand.');
      return 0;
    }
    let n = 0;
    adj.forEach((castle) => {
      const counts = castle && castle.counts ? castle.counts : castle;
      n += int(counts && counts[want]);
    });
    return n;
  }

  function scoreOne(tile, resolved, grid, warnings, sleepOk) {
    switch (tile.category) {
      case 'food': return { points: scoreFood(tile, resolved), note: 'Food adjacency' };
      case 'living': return { points: scoreLiving(tile, resolved), note: 'Living surroundings' };
      case 'utility': return { points: scoreUtility(tile, resolved), note: 'Connected ' + (tile.wants || 'rooms') };
      case 'outdoor': return { points: scoreOutdoor(tile, resolved), note: 'Wanted rooms anywhere' };
      case 'sleeping': return { points: sleepOk ? 4 : 1, note: sleepOk ? '6 other regular types present' : 'Missing regular types' };
      case 'corridor': return { points: scoreCorridor(tile, resolved), note: 'Surrounding wall hangings' };
      case 'downstairs': return { points: scoreDownstairs(tile, resolved), note: 'Wanted rooms in this column' };
      case 'activity': return { points: scoreActivity(tile, resolved), note: 'Adjacent tiles' };
      case 'towers': return { points: scoreTower(tile, resolved), note: 'Rooms below the tower' };
      case 'fountains': return { points: 5, note: 'Fountain' };
      case 'grandFoyers': return { points: scoreFoyer(tile, resolved), note: 'Surrounding rooms' };
      case 'ballrooms': return { points: scoreBallroom(tile, grid, warnings), note: 'Adjacent castles' };
      default: return { points: 0, note: '' };
    }
  }

  function scoreCastle(raw) {
    const grid = sanitizeGrid(raw);
    const categories = emptyScores();
    const rooms = [];
    const warnings = [];
    const counts = emptyScores();
    if (!grid.tiles.length) {
      return { confidence: 'low', categories: categories, rooms: rooms, warnings: ['No rooms detected'], total: 0, counts: counts, grid: grid };
    }
    const maps = resolvedMap(grid.tiles);
    const resolved = maps.resolved;
    const sleepOk = sleepingReady(resolved);
    const seenThrone = {};
    grid.tiles.forEach((tile) => {
      if (tile.category === 'throneRoom') {
        if (seenThrone.throne) return;
        seenThrone.throne = 1;
        const scored = scoreThrone(grid.tiles, resolved);
        categories.throneRoom += scored.points;
        counts.throneRoom = 1;
        rooms.push({ row: tile.row, col: tile.col, name: tile.name || 'Throne Room', category: 'throneRoom', points: scored.points, note: scored.note });
        return;
      }
      const eff = resolved[keyOf(tile.row, tile.col)];
      if (!eff) {
        rooms.push({ row: tile.row, col: tile.col, name: tile.name, category: tile.category, points: 0, note: 'Could not resolve this room' });
        warnings.push((tile.name || 'A room') + ' could not be scored');
        return;
      }
      const scored = scoreOne(eff, resolved, grid, warnings, sleepOk);
      if (categories[eff.category] != null) categories[eff.category] += scored.points;
      if (counts[eff.category] != null) counts[eff.category] += 1;
      rooms.push({
        row: tile.row,
        col: tile.col,
        name: tile.name,
        category: eff.category,
        points: scored.points,
        note: scored.note,
        detectedCategory: tile.category
      });
    });
    const att = scoreAttendants(grid.attendants, resolved);
    categories.royalAttendants = att.points;
    if (att.note) rooms.push({ name: 'Royal Attendants', category: 'royalAttendants', points: att.points, note: att.note });
    const bonus = scoreBonus(grid.bonusCard, resolved, grid.attendants);
    categories.bonusCards = bonus.points;
    if (bonus.note) rooms.push({ name: 'Bonus Card', category: 'bonusCards', points: bonus.points, note: bonus.note });
    ALL_KEYS.forEach((k) => { categories[k] = clamp(categories[k]); });
    const total = ALL_KEYS.reduce((s, k) => s + categories[k], 0);
    let confidence = grid.confidence;
    if (grid.tiles.some((t) => t.confidence !== 'high')) confidence = confidence === 'high' ? 'medium' : confidence;
    if (!grid.tiles.length || total === 0) confidence = 'low';
    return {
      confidence: confidence,
      categories: categories,
      rooms: rooms,
      warnings: warnings,
      total: total,
      counts: typeCounts(resolved),
      grid: grid
    };
  }

  const api = {
    ALL_KEYS, REGULAR, CATALOG,
    sanitizeTile, sanitizeGrid, scoreCastle
  };
  global.BetweenTwoCastlesScorer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

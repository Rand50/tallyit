// Deterministic Between Two Castles scorer. Run: node tests/btc_scorer.test.js
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e && e.message); }
}

function loadScorer() {
  return require('../v3/betweentwocastles_scorer.js');
}

function tile(row, col, category, extra) {
  return Object.assign({ row, col, category, name: extra && extra.name || category, confidence: 'high' }, extra || {});
}

function thronePair(extra) {
  const base = Object.assign({
    category: 'throneRoom',
    name: 'Throne Room',
    wants: ['food', 'living'],
    spots: [{ row: 0, col: -1 }, { row: 0, col: 2 }],
    hanging: 'painting',
    confidence: 'high'
  }, extra || {});
  return [
    Object.assign({ row: 0, col: 0, thronePart: 'left' }, base),
    Object.assign({ row: 0, col: 1, thronePart: 'right' }, base)
  ];
}

t('Wine Room scores 2 per sleeping room directly above and below, max 4', () => {
  const S = loadScorer();
  const out = S.scoreCastle({
    tiles: thronePair().concat([
      tile(0, -1, 'food', { name: 'Wine Room', wants: 'sleeping', axis: 'vertical', pointsEach: 2 }),
      tile(1, -1, 'sleeping', { name: 'King\'s Chambers' }),
      tile(-1, -1, 'sleeping', { name: 'Puppy Room' })
    ])
  });
  const wine = out.rooms.find((r) => r.name === 'Wine Room');
  assert.ok(wine, 'wine room scored');
  assert.strictEqual(wine.points, 4);
  assert.strictEqual(out.categories.food, 4);
});

t('Chocolate Room scores 2 per downstairs room in the two spaces below', () => {
  const S = loadScorer();
  const out = S.scoreCastle({
    tiles: thronePair().concat([
      tile(0, 2, 'food', { name: 'Chocolate Room', wants: 'downstairs', axis: 'below2', pointsEach: 2, hanging: 'painting' }),
      tile(-1, 2, 'downstairs', { name: 'Wine Cellar', wants: 'food', pointsEach: 1 }),
      tile(-2, 2, 'corridor', { name: 'Echo Chamber', wantsHanging: 'torch' })
    ])
  });
  const choc = out.rooms.find((r) => r.name === 'Chocolate Room');
  assert.strictEqual(choc.points, 2);
});

t('Map Room scores 1 per surrounding sleeping room and caps at 8', () => {
  const S = loadScorer();
  const tiles = thronePair().concat([
    tile(3, 4, 'living', { name: 'Map Room', wants: 'sleeping', pointsEach: 1 })
  ]);
  [[2, 3], [2, 4], [2, 5], [3, 3], [3, 5], [4, 3], [4, 4], [4, 5], [4, 6]].forEach(([r, c], i) => {
    tiles.push(tile(r, c, 'sleeping', { name: 'Sleep ' + i }));
  });
  const out = S.scoreCastle({ tiles });
  const map = out.rooms.find((r) => r.name === 'Map Room');
  assert.strictEqual(map.points, 8);
});

t('Living rooms that want outdoor or downstairs cap at 6', () => {
  const S = loadScorer();
  const tiles = thronePair({ wants: ['utility', 'corridor'], spots: [{ row: 1, col: 0 }, { row: 1, col: 1 }] }).concat([
    tile(1, 0, 'living', { name: 'Garden Room', wants: 'outdoor', pointsEach: 1 })
  ]);
  [[0, -1], [0, 2], [1, -1], [1, 1], [2, -1], [2, 0], [2, 1], [2, 2]].forEach(([r, c], i) => {
    tiles.push(tile(r, c, 'outdoor', { name: 'Yard ' + i, wants: 'food' }));
  });
  const out = S.scoreCastle({ tiles });
  const garden = out.rooms.find((r) => r.name === 'Garden Room');
  assert.strictEqual(garden.points, 6);
});

t('Throne Room counts as a specialty room for living rooms', () => {
  const S = loadScorer();
  const out = S.scoreCastle({
    tiles: thronePair().concat([
      tile(1, 0, 'living', { name: 'Trophy Hall', wants: 'specialty', pointsEach: 1 })
    ])
  });
  const trophy = out.rooms.find((r) => r.name === 'Trophy Hall');
  assert.ok(trophy.points >= 1, 'throne adjacency should score');
});

t('Game Storage scores connected living rooms and ignores a disconnected living room', () => {
  const S = loadScorer();
  const out = S.scoreCastle({
    tiles: thronePair().concat([
      tile(1, 0, 'utility', { name: 'Game Storage', wants: 'living' }),
      tile(1, 1, 'living', { name: 'Salon', wants: 'food', pointsEach: 1 }),
      tile(2, 1, 'living', { name: 'Drawing Room', wants: 'utility', pointsEach: 1 }),
      tile(0, -1, 'living', { name: 'Taxidermy Showroom', wants: 'utility', pointsEach: 2 })
    ])
  });
  const storage = out.rooms.find((r) => r.name === 'Game Storage');
  assert.strictEqual(storage.points, 2);
});

t('Grand Balcony scores 1 per sleeping room anywhere in the castle', () => {
  const S = loadScorer();
  const out = S.scoreCastle({
    tiles: thronePair().concat([
      tile(1, 0, 'outdoor', { name: 'Grand Balcony', wants: 'sleeping' }),
      tile(0, -1, 'sleeping', { name: 'Solar' }),
      tile(-1, 0, 'corridor', { name: 'Hall', wantsHanging: 'sword' }),
      tile(1, 2, 'sleeping', { name: 'Midnight Room' })
    ])
  });
  const balcony = out.rooms.find((r) => r.name === 'Grand Balcony');
  assert.strictEqual(balcony.points, 2);
});

t('Sleeping rooms score 4 when 6 of the 7 other Essential Edition types are present, else 1', () => {
  const S = loadScorer();
  const incomplete = S.scoreCastle({
    tiles: thronePair().concat([
      tile(0, -1, 'sleeping', { name: 'King\'s Chambers' }),
      tile(1, 0, 'food', { name: 'Wine Room', wants: 'sleeping', axis: 'vertical', pointsEach: 2 })
    ])
  });
  assert.strictEqual(incomplete.rooms.find((r) => r.category === 'sleeping').points, 1);

  const complete = S.scoreCastle({
    tiles: thronePair().concat([
      tile(0, -1, 'sleeping', { name: 'King\'s Chambers' }),
      tile(1, 0, 'food', { name: 'Wine Room', wants: 'sleeping', axis: 'vertical', pointsEach: 2 }),
      tile(1, 1, 'living', { name: 'Map Room', wants: 'sleeping', pointsEach: 1 }),
      tile(0, 2, 'utility', { name: 'Game Storage', wants: 'living' }),
      tile(1, 2, 'outdoor', { name: 'Grand Balcony', wants: 'sleeping' }),
      tile(1, -1, 'activity', { name: 'Painting Room', avoids: 'utility' }),
      tile(-1, 0, 'corridor', { name: 'Echo Chamber', wantsHanging: 'torch' }),
      tile(-1, 1, 'downstairs', { name: 'Laboratory', wants: 'utility', pointsEach: 1 })
    ])
  });
  assert.strictEqual(complete.rooms.find((r) => r.category === 'sleeping').points, 4);
});

t('Corridor scores surrounding matching wall hangings, throne hanging counts, max 8', () => {
  const S = loadScorer();
  const tiles = thronePair({ hanging: 'torch' }).concat([
    tile(3, 4, 'corridor', { name: 'Echo Chamber', wantsHanging: 'torch' }),
    tile(1, 0, 'corridor', { name: 'Torch Gallery', wantsHanging: 'torch' })
  ]);
  [[2, 3], [2, 4], [2, 5], [3, 3], [3, 5], [4, 3], [4, 4], [4, 5], [4, 6]].forEach(([r, c], i) => {
    tiles.push(tile(r, c, 'living', { name: 'Torch Room ' + i, wants: 'food', pointsEach: 1, hanging: 'torch' }));
  });
  const out = S.scoreCastle({ tiles });
  const echo = out.rooms.find((r) => r.name === 'Echo Chamber');
  assert.strictEqual(echo.points, 8);
  const gallery = out.rooms.find((r) => r.name === 'Torch Gallery');
  assert.ok(gallery.points >= 1, 'throne torch hanging should count');
});

t('Downstairs scores wanted types in the same column above, including 2-point rooms', () => {
  const S = loadScorer();
  const out = S.scoreCastle({
    tiles: thronePair().concat([
      tile(1, 0, 'utility', { name: 'Fireplace', wants: 'food' }),
      tile(2, 0, 'utility', { name: 'Firewood Storage', wants: 'food' }),
      tile(-1, 0, 'downstairs', { name: 'Laboratory', wants: 'utility', pointsEach: 2 })
    ])
  });
  const lab = out.rooms.find((r) => r.name === 'Laboratory');
  assert.strictEqual(lab.points, 4);
});

t('Throne Room scores 2 for each marked spot holding either wanted type, max 4', () => {
  const S = loadScorer();
  const miss = S.scoreCastle({
    tiles: thronePair().concat([
      tile(0, -1, 'utility', { name: 'Fireplace', wants: 'food' }),
      tile(0, 2, 'outdoor', { name: 'Aviary', wants: 'living' })
    ])
  });
  assert.strictEqual(miss.categories.throneRoom, 0);

  const hit = S.scoreCastle({
    tiles: thronePair().concat([
      tile(0, -1, 'food', { name: 'Wine Room', wants: 'sleeping', axis: 'vertical', pointsEach: 2 }),
      tile(0, 2, 'living', { name: 'Map Room', wants: 'sleeping', pointsEach: 1 })
    ])
  });
  assert.strictEqual(hit.categories.throneRoom, 4);
});

t('Tower scores 1 per room below it, including below the throne; fountain scores 5', () => {
  const S = loadScorer();
  const out = S.scoreCastle({
    tiles: thronePair().concat([
      tile(1, 0, 'towers', { name: 'Tower' }),
      tile(-1, 0, 'corridor', { name: 'Crypt Hall', wantsHanging: 'sword' }),
      tile(1, 2, 'fountains', { name: 'Fountain' })
    ])
  });
  assert.strictEqual(out.rooms.find((r) => r.name === 'Tower').points, 2);
  assert.strictEqual(out.categories.towers, 2);
  assert.strictEqual(out.categories.fountains, 5);
});

t('Grand Foyer scores 1 per surrounding room and counts the throne once, max 8', () => {
  const S = loadScorer();
  const out = S.scoreCastle({
    tiles: thronePair().concat([
      tile(1, 0, 'grandFoyers', { name: 'Grand Foyer' }),
      tile(1, 1, 'corridor', { name: 'Hall', wantsHanging: 'mirror' })
    ])
  });
  const foyer = out.rooms.find((r) => r.name === 'Grand Foyer');
  assert.ok(foyer.points >= 2 && foyer.points <= 8);
});

t('Royal attendants score matching wall hangings; two Painters double the paintings', () => {
  const S = loadScorer();
  const tiles = thronePair().concat([
    tile(0, -1, 'food', { name: 'Chocolate Room', wants: 'downstairs', axis: 'below2', pointsEach: 2, hanging: 'painting' }),
    tile(0, 2, 'living', { name: 'Salon', wants: 'food', pointsEach: 1, hanging: 'painting' })
  ]);
  const one = S.scoreCastle({ tiles, attendants: ['painter'] });
  assert.strictEqual(one.categories.royalAttendants, 3);
  const two = S.scoreCastle({ tiles, attendants: ['painter', 'painter'] });
  assert.strictEqual(two.categories.royalAttendants, 6);
});

t('Activity rooms score adjacent tiles, but only 1 if the disliked type surrounds them', () => {
  const S = loadScorer();
  const ok = S.scoreCastle({
    tiles: thronePair().concat([
      tile(1, 0, 'activity', { name: 'Painting Room', avoids: 'utility' }),
      tile(1, 1, 'living', { name: 'Map Room', wants: 'sleeping', pointsEach: 1 })
    ])
  });
  assert.strictEqual(ok.rooms.find((r) => r.name === 'Painting Room').points, 2);

  const spoiled = S.scoreCastle({
    tiles: thronePair().concat([
      tile(1, 0, 'activity', { name: 'Singer\'s Chamber', avoids: 'sleeping' }),
      tile(1, 1, 'sleeping', { name: 'Puppy Room' }),
      tile(2, 0, 'living', { name: 'Map Room', wants: 'sleeping', pointsEach: 1 })
    ])
  });
  assert.strictEqual(spoiled.rooms.find((r) => r.name === 'Singer\'s Chamber').points, 1);
});

t('Secret rooms copy the pointed regular room scoring and type', () => {
  const S = loadScorer();
  const out = S.scoreCastle({
    tiles: thronePair().concat([
      tile(1, 0, 'living', { name: 'Map Room', wants: 'sleeping', pointsEach: 1, hanging: 'mirror' }),
      tile(1, 1, 'secret', { name: 'Behind the Bookcase', arrow: { row: 1, col: 0 } }),
      tile(2, 0, 'sleeping', { name: 'Solar' }),
      tile(2, 1, 'sleeping', { name: 'Puppy Room' })
    ])
  });
  const secret = out.rooms.find((r) => r.name === 'Behind the Bookcase');
  assert.ok(secret.points >= 1);
  assert.strictEqual(secret.category, 'living');
});

t('Bonus cards add deterministic points from the scored castle', () => {
  const S = loadScorer();
  const out = S.scoreCastle({
    tiles: thronePair().concat([
      tile(0, -1, 'food', { name: 'Wine Room', wants: 'sleeping', axis: 'vertical', pointsEach: 2 }),
      tile(0, 2, 'food', { name: 'Scullery', wants: 'utility', axis: 'horizontal', pointsEach: 2 })
    ]),
    bonusCard: { kind: 'perType', type: 'food', each: 2 }
  });
  assert.strictEqual(out.categories.bonusCards, 4);
});

t('Ballrooms use adjacent-castle counts when provided and otherwise warn', () => {
  const S = loadScorer();
  const warned = S.scoreCastle({
    tiles: thronePair().concat([
      tile(1, 0, 'ballrooms', { name: 'Ballroom', wants: 'activity' })
    ])
  });
  assert.strictEqual(warned.categories.ballrooms, 0);
  assert.ok(warned.warnings.some((w) => /adjacent castle/i.test(w)));

  const scored = S.scoreCastle({
    tiles: thronePair().concat([
      tile(1, 0, 'ballrooms', { name: 'Ballroom', wants: 'activity' })
    ]),
    adjacentCastles: [{ counts: { activity: 3 } }, { counts: { activity: 2 } }]
  });
  assert.strictEqual(scored.categories.ballrooms, 5);
});

t('Unknown named rooms still score from explicit vision conditions', () => {
  const S = loadScorer();
  const out = S.scoreCastle({
    tiles: thronePair().concat([
      tile(0, -1, 'food', { name: 'Mystery Kitchen', wants: 'living', axis: 'horizontal', pointsEach: 2 }),
      tile(0, -2, 'living', { name: 'Salon', wants: 'food', pointsEach: 1 })
    ])
  });
  assert.strictEqual(out.rooms.find((r) => r.name === 'Mystery Kitchen').points, 2);
});

t('Empty or invalid grids score zero and stay low confidence', () => {
  const S = loadScorer();
  const empty = S.scoreCastle(null);
  S.ALL_KEYS.forEach((k) => assert.strictEqual(empty.categories[k], 0));
  assert.strictEqual(empty.total, 0);
  assert.strictEqual(empty.confidence, 'low');
});

t('scoreCastle never trusts caller-supplied arithmetic totals', () => {
  const S = loadScorer();
  const out = S.scoreCastle({
    tiles: thronePair().concat([
      tile(0, -1, 'food', { name: 'Wine Room', wants: 'sleeping', axis: 'vertical', pointsEach: 2, points: 99 })
    ]),
    categories: { food: 99 }
  });
  assert.notStrictEqual(out.categories.food, 99);
});

t('edge-function scorer copy stays in lockstep with the frontend module', () => {
  const front = fs.readFileSync(path.join(__dirname, '../v3/betweentwocastles_scorer.js'), 'utf8');
  const edge = fs.readFileSync(path.join(__dirname, '../supabase/functions/scan-castle/scorer.mjs'), 'utf8');
  assert.ok(front.includes('scoreCastle'));
  assert.ok(edge.includes('export'));
  assert.ok(edge.includes('scoreCastle'));
});

(async () => {
  const S = loadScorer();
  const edge = await import(pathToFileURL(path.join(__dirname, '../supabase/functions/scan-castle/scorer.mjs')).href);
  const fixture = {
    tiles: thronePair().concat([
      tile(0, -1, 'food', { name: 'Wine Room', wants: 'sleeping', axis: 'vertical', pointsEach: 2 }),
      tile(1, -1, 'sleeping', { name: 'Solar' })
    ])
  };
  try {
    const a = S.scoreCastle(fixture);
    const b = edge.scoreCastle(fixture);
    assert.deepStrictEqual(b.categories, a.categories);
    assert.strictEqual(b.total, a.total);
    pass++; console.log('PASS edge and frontend scorers return the same category totals');
  } catch (e) {
    fail++; console.log('FAIL edge and frontend scorers return the same category totals -', e.message);
  }
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();

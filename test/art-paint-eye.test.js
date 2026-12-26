'use strict';
// What Bob makes of the dots of a paint program.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { sheet, flood, breadth, Paper } = require('../src/main/art/paint-eye');
const { PretendPaint } = require('./pretend-paint');

test('the sheet is found to the dot, in both makes', () => {
  for (const make of ['ribbon', 'new']) {
    const p = new PretendPaint({ make }), room = { x: 0, y: 134, w: 1280, h: 600 }, found = sheet(p.look(room));
    assert.deepEqual([found.x + room.x, found.y + room.y, found.w, found.h], [p.place.x, p.place.y, p.place.w, p.place.h], make);
    assert.equal(found.ink, 0);
  }
  assert.ok(sheet(new PretendPaint({ dirty: true }).look({ x: 0, y: 134, w: 1280, h: 600 })).ink > 0.002, 'something is on it');
});

test('how far a fill would run', () => {
  const p = new Paper({ w: 200, h: 200 });
  const ring = (n) => Array.from({ length: n }, (_, i) => ({ x: 100 + 60 * Math.cos((i / 40) * 2 * Math.PI), y: 100 + 60 * Math.sin((i / 40) * 2 * Math.PI) }));
  p.stroke(ring(36), 6, [0, 0, 0]);
  assert.equal(flood(p, 100, 100).open, true, 'out through the gap');
  p.stroke(ring(41), 6, [0, 0, 0]);
  assert.equal(flood(p, 100, 100).open, false);
});

test('how broad a line is, how far off, and which are missing', () => {
  const p = new Paper({ w: 400, h: 300 }), q = new Paper({ w: 400, h: 300 }), lines = [];
  p.stroke([{ x: 50, y: 40 }, { x: 250, y: 40 }], 12, [0, 0, 0]);
  assert.ok(Math.abs(breadth(p, { x: 50, y: 40 }, { x: 250, y: 40 }) - 12) <= 1.2);
  for (let i = 0; i < 8; i++) lines.push({ points: [{ x: 60, y: 80 + i * 24 }, { x: 200 + i * 15, y: 85 + i * 24 }], size: 8, rgb: [200, 40, 40] });
  const seen = new Paper({ w: 400, h: 300 });
  seen.stroke([{ x: 57, y: 45 }, { x: 257, y: 45 }], 12, [0, 0, 0]);
  for (const l of lines) p.stroke(l.points, l.size, l.rgb), seen.stroke(l.points.map((a) => ({ x: a.x + 7, y: a.y + 5 })), l.size, l.rgb);
  const { dx, dy, sure } = p.shift(seen);
  assert.deepEqual([dx, dy, sure], [7, 5, true]);
  assert.equal(p.shift(p).sure, false);
  for (const [i, l] of lines.entries()) if (i !== 3) q.stroke(l.points, l.size, l.rgb);
  assert.deepEqual(p.missing(q, lines).map((l) => lines.indexOf(l)), [3]);
});

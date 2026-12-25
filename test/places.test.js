'use strict';
// Where the cards stand: the grid, the lines they snap to, no overlaps, tidy columns, and their size when pulled.
const test = require('node:test');
const assert = require('node:assert/strict');
const places = () => import('../src/renderer/widgets/places.js');
const ROOM = { width: 1920, height: 1032 }, BAR = { x: 690, y: 0, width: 540, height: 84 };
const box = (x, y, width = 276, height = 200) => ({ x, y, width, height });

test('a card snaps to the edges of the screen and of the others, and the line shows', async () => {
  const { snapped, EDGE, GAP } = await places(), other = box(1000, 300);
  assert.equal(snapped(box(21, 500), [], ROOM).x, EDGE);
  assert.equal(snapped(box(1634, 500), [], ROOM).x, ROOM.width - EDGE - 276);
  const under = snapped(box(1006, 517), [other], ROOM);
  assert.deepEqual([under.x, under.y], [1000, 300 + 200 + GAP], 'its left edge, and a gap below it');
  assert.deepEqual(under.guides, [{ axis: 'x', at: 1000, from: 300, to: 712 }], 'a line along the edge they share');
  const far = snapped(box(500, 700), [other], ROOM);
  assert.deepEqual([far.x, far.y, far.guides], [500, 700, []]);
});

test('what lines up with nothing lands on the grid, counted from the nearer edge', async () => {
  const { onGrid, EDGE, CELL } = await places();
  const left = onGrid(box(203, 411), ROOM), right = onGrid(box(1500, 700), ROOM);
  assert.equal((left.x - EDGE) % CELL, 0);
  assert.equal((ROOM.width - EDGE - right.x - 276) % CELL, 0);
  assert.equal((ROOM.height - EDGE - right.y - 200) % CELL, 0);
  assert.ok(Math.abs(left.x - 203) <= CELL / 2 && Math.abs(right.x - 1500) <= CELL / 2);
});

test('nothing is let go on top of another: the closest free place is taken', async () => {
  const { clear, meet, GAP } = await places();
  const others = [box(600, 300), box(600, 512), box(888, 300)];
  const at = clear(box(620, 380), others, ROOM);
  assert.ok(!others.some((o) => meet(at, o, GAP - 1)), JSON.stringify(at));
  assert.ok(Math.hypot(at.x - 620, at.y - 380) < 340, 'not at the other end of the screen');
  assert.deepEqual(clear(box(100, 100), others, ROOM), box(100, 100), 'a free one stays where it is');
  assert.equal(clear(box(10, 10, 276, 300), [box(0, 0, 400, 400)], { width: 400, height: 400 }), null, 'no room at all');
});

test('any number of cards let go anywhere never overlap while there is room', async () => {
  const { clear, onGrid, meet } = await places();
  let seed = 7;
  const roll = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 60; round++) {
    const all = [];
    for (let i = 0; i < 9; i++) {
      const b = box(roll(1600), roll(800), 276, 120 + roll(120)), at = clear(onGrid(b, ROOM), all, ROOM);
      if (!at) continue;
      assert.ok(!all.some((o) => meet(at, o)), `round ${round}`);
      assert.ok(at.x >= 4 && at.y >= 4 && at.x + at.width <= ROOM.width && at.y + at.height <= ROOM.height);
      all.push(at);
    }
    assert.ok(all.length >= 8);
  }
});

test('"line up my widgets" makes columns from the edge, around Bob’s bar, with nothing on anything', async () => {
  const { columns, meet, EDGE } = await places();
  const sizes = [340, 240, 180, 420, 300, 150, 260, 380, 200].map((height, i) => ({ width: i === 3 ? 540 : 276, height }));
  const spots = columns(sizes, [BAR], ROOM), all = spots.map((s, i) => ({ ...s, ...sizes[i] }));
  assert.ok(spots.every(Boolean));
  assert.equal(spots[0].x, ROOM.width - EDGE - 276);
  assert.deepEqual([spots[1].x, spots[1].y], [spots[0].x, EDGE + 340 + 12]);
  all.forEach((a, i) => (assert.ok(!meet(a, BAR)), all.slice(i + 1).forEach((b) => assert.ok(!meet(a, b)))));
  assert.equal(columns(sizes, [BAR], ROOM, 'left')[0].x, EDGE);
});

test('pulled at a corner, figures grow as a whole and lists get wider, onto the usual widths', async () => {
  const { pulled } = await places();
  assert.deepEqual(pulled({ width: 276, height: 340, scale: 1 }, 138, 20, { flows: false }), { scale: 1.5 });
  assert.deepEqual(pulled({ width: 276, height: 340, scale: 1 }, 2000, 0, { flows: false }), { scale: 2.6 });
  assert.deepEqual(pulled({ width: 276, height: 340, scale: 1 }, 6, 4, { flows: false }), { scale: 1 }, 'almost the usual size is the usual size');
  assert.deepEqual(pulled({ width: 276, height: 300, scale: 1 }, 283, 60, { flows: true, lines: [276, 564] }), { width: 564, height: 360 });
  assert.equal(pulled({ width: 276, height: 300, scale: 1 }, -400, 0, { flows: true }).width, 220);
});

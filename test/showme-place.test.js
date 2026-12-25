'use strict';
// Where the light, the card and the pointer of a guide stand on the screen.
const test = require('node:test');
const assert = require('node:assert/strict');
const load = () => import('../src/renderer/overlay-place.js');

test('the card is never on what is lit, off the screen or under his bar', async () => {
  const { lightOn, cardBeside } = await load();
  let inside = 0;
  for (const room of [{ w: 1280, h: 719 }, { w: 1920, h: 1079 }, { w: 1080, h: 1919 }]) for (const [w, h] of [[20, 20], [60, 24], [300, 30], [200, 560], [900, 60]]) for (const c of [{ w: 230, h: 72 }, { w: 420, h: 150 }]) {
    for (let x = 0; x <= room.w - w; x += Math.max(1, (room.w - w) / 9)) for (let y = 0; y <= room.h - h; y += Math.max(1, (room.h - h) / 9)) {
      const r = lightOn({ x, y, w, h }, room), at = cardBeside(r, c, room), what = JSON.stringify({ room, x, y, w, h, c, at });
      assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= room.w && r.y + r.h <= room.h, what);
      assert.ok(at.x >= 0 && at.y >= 0 && at.x + c.w <= room.w && at.y + c.h <= room.h, what);
      if (at.side === 'in') { inside++; continue; }
      assert.ok(at.x >= r.x + r.w || at.x + c.w <= r.x || at.y >= r.y + r.h || at.y + c.h <= r.y, `on it: ${what}`);
      assert.ok(!(at.y < 90 && at.x < room.w / 2 + 230 && at.x + c.w > room.w / 2 - 230), `under the bar: ${what}`);
      const long = at.side === 'below' || at.side === 'above' ? c.w : c.h;
      assert.ok(at.beak > 0 && at.beak < long, what);
    }
  }
  assert.ok(inside < 40, `${inside} without a side`);
});

test('an icon gets a round light, a button one of its own shape, and the pointer goes in a bow', async () => {
  const { lightOn, bow } = await load();
  assert.ok(lightOn({ x: 100, y: 100, w: 24, h: 26 }).round);
  const b = lightOn({ x: 100, y: 100, w: 200, h: 30 });
  assert.ok(!b.round && b.r <= b.h / 2 && b.x < 100 && b.x + b.w > 300);
  const way = bow({ x: 0, y: 0 }, { x: 400, y: 0 });
  assert.deepEqual([way[0], way.at(-1)], [{ x: 0, y: 0 }, { x: 400, y: 0 }]);
  assert.ok(Math.max(...way.map((p) => Math.abs(p.y))) > 20);
});

test('where no side has room, the card hides the least of what is lit and leaves its middle alone', async () => {
  const { lightOn, cardBeside } = await load(), room = { w: 1280, h: 719 }, c = { w: 360, h: 130 };
  const hidden = (at, r) => (Math.max(0, Math.min(at.x + c.w, r.x + r.w) - Math.max(at.x, r.x)) * Math.max(0, Math.min(at.y + c.h, r.y + r.h) - Math.max(at.y, r.y))) / (c.w * c.h);
  for (const t of [{ x: 230, y: 90, w: 820, h: 540 }, { x: 40, y: 110, w: 980, h: 520 }, { x: 0, y: 0, w: 1280, h: 719 }, { x: 320, y: 105, w: 940, h: 590 }]) {
    const r = lightOn(t, room), at = cardBeside(r, c, room), what = JSON.stringify({ t, at });
    assert.equal(at.side, 'in', what);
    assert.ok(at.x >= 0 && at.y >= 0 && at.x + c.w <= room.w && at.y + c.h <= room.h, what);
    const mid = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    assert.ok(mid.x < at.x || mid.x > at.x + c.w || mid.y < at.y || mid.y > at.y + c.h, `on the middle: ${what}`);
    if (t.w < 1000) assert.ok(hidden(at, r) < 0.55, `${hidden(at, r)} of the card lies on it: ${what}`);
  }
});

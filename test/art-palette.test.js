'use strict';
// Finding the colours of Paint by eye.
const test = require('node:test');
const assert = require('node:assert');
const { palette } = require('../src/main/art/palette');
const { SWATCHES } = require('../src/main/art/hand');
const { ribbon } = require('./paint-ribbon');

test('every colour of Paint is found where it is, at any size and in a slightly unclean picture', () => {
  for (const how of [{}, { shade: 7 }, { size: 27, step: 33, x: 480 }, { size: 36, step: 44, x: 420, y: 60, shade: 5 }, { size: 20, step: 30, round: true, shade: 4 }]) {
    const { px, at } = ribbon(how), found = palette(px);
    assert.equal(found.size, 20, JSON.stringify(how));
    SWATCHES.forEach((s, i) => {
      const p = found.get(s.name), [x, y] = at(i);
      assert.ok(Math.hypot(p.x - x, p.y - y) < (how.size || 18) / 3, `${s.name} at ${p.x}, ${p.y} and not ${x}, ${y}`);
    });
  }
});

test('nothing is taken for a palette that is none, and only the part above the canvas counts', () => {
  assert.equal(palette(ribbon({ rows: 0 }).px).size, 0);
  assert.equal(palette(ribbon().px, { x: 0, y: 160, w: 900, h: 100 }).size, 0);
  const one = palette(ribbon({ rows: 1 }).px);
  assert.deepEqual([...one.keys()], SWATCHES.slice(0, 10).map((s) => s.name));
  // A photograph: all kinds of colours, in no order.
  const width = 600, height = 300, data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([(x * 255) / width, (y * 255) / height, ((x * y) >> 5) & 255, 255], (y * width + x) * 4);
  assert.ok(palette({ width, height, data }).size < 4);
  assert.equal(palette({ width: 4, height: 4, data: new Uint8Array(64) }).size, 0);
});

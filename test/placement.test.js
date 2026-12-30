'use strict';
// Where a window at full size goes back to, on one screen and on several.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { usualPlace } = require('../src/main/input/placement');

const screenAt = (x, y, dx = 0, dy = 0) => ({ x, y, work: { x: x + dx, y: y + dy } });

test('a taskbar at the bottom changes nothing, and one at the left or the top moves the window by its size', () => {
  const rect = [100, 50, 914, 657];
  assert.deepEqual(usualPlace(rect, screenAt(0, 0)), { x: 107, y: 50, w: 800, h: 600 });
  assert.deepEqual(usualPlace(rect, screenAt(0, 0, 60, 0)), { x: 167, y: 50, w: 800, h: 600 });
  assert.deepEqual(usualPlace(rect, null), { x: 107, y: 50, w: 800, h: 600 });
  assert.deepEqual(usualPlace(rect, screenAt(0, 0), 1, false), { x: 100, y: 50, w: 814, h: 607 });
});

test('on a second screen its own taskbar and scale count, not those of the first', () => {
  const rect = [2020, 50, 2841, 661];
  assert.deepEqual(usualPlace(rect, screenAt(1920, 0, 0, 48), 1.5), { x: 2031, y: 98, w: 799, h: 600 });
  assert.deepEqual(usualPlace([-1800, 50, -986, 657], screenAt(-1920, -200)), { x: -1793, y: 50, w: 800, h: 600 });
});

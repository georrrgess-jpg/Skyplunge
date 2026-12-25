'use strict';
// Putting windows side by side without Windows' own picker getting in between.
const test = require('node:test');
const assert = require('node:assert');
const backend = require(process.platform === 'win32' ? '../src/main/input/win32' : '../src/main/input/linux');
const { Input } = require('../src/main/input');

/** A screen of 1920x1080 with a taskbar, starting at 100, and one window on it. */
function desk(t, window = {}) {
  const w = { x: 300, y: 200, w: 900, h: 600, least: 0, sizable: true, locked: false, title: 'Notes', ...window }, keys = [], moves = [];
  const fake = {
    foreground: () => 7, foregroundTitle: () => w.title, sizable: () => w.sizable, vkFor: (k) => k,
    workArea: () => ({ x: 100, y: 0, w: 1920, h: 1040 }), frame: () => ({ x: w.x, y: w.y, w: w.w, h: w.h }),
    unfold: () => w.full && !(w.full = false),
    setFrame: (_id, want) => !w.locked && (moves.push(want), Object.assign(w, want, { w: Math.max(want.w, w.least) }), true),
    keyEvent: (k, down) => down && keys.push(k), cursor: () => ({ x: 0, y: 0 }),
  };
  const real = Object.fromEntries(Object.keys(fake).map((k) => [k, backend[k]]));
  Object.assign(backend, fake);
  t.after(() => Object.assign(backend, real));
  return { w, keys, moves, input: new Input(), at: () => [w.x, w.y, w.w, w.h] };
}

test('a window goes to one half of its screen, above the taskbar, and stays there when asked again', async (t) => {
  const d = desk(t, { full: true });
  await d.input.combo(['win', 'left']);
  assert.deepEqual(d.at(), [100, 0, 960, 1040]);
  await d.input.combo(['win', 'left']);
  assert.deepEqual(d.at(), [100, 0, 960, 1040]);
  await d.input.combo(['win', 'right']);
  assert.deepEqual(d.at(), [1060, 0, 960, 1040]);
  assert.deepEqual(d.keys, [], 'no key that opens the picker of Windows');
});

test('a window that is still busy opening is waited for, and told again when it jumps back', async (t) => {
  const d = desk(t);
  backend.setFrame = (_id, want) => (d.moves.push(want), setTimeout(() => Object.assign(d.w, want), d.moves.length < 3 ? 700 : 0), true);
  d.input.placement = () => ({ state: 'normal' });
  await d.input.combo(['win', 'left']);
  assert.deepEqual(d.at(), [100, 0, 960, 1040]);
  await new Promise((go) => setTimeout(go, 100));
  Object.assign(d.w, { x: 300, y: 200, w: 900, h: 600 });
  await new Promise((go) => setTimeout(go, 700));
  assert.deepEqual(d.at(), [100, 0, 960, 1040]);
});

test('from a half it goes to a corner; up and down are for Windows otherwise', async (t) => {
  const d = desk(t);
  await d.input.combo(['win', 'up']);
  assert.deepEqual(d.keys, ['win', 'up']);
  await d.input.combo(['win', 'right']);
  await d.input.combo(['win', 'down']);
  assert.deepEqual(d.at(), [1060, 520, 960, 520]);
  await d.input.combo(['win', 'up']);
  assert.deepEqual(d.at(), [1060, 0, 960, 520]);
  Object.assign(d.w, { x: 400, y: 300 }); // moved by hand since
  d.keys.length = 0;
  await d.input.combo(['win', 'up']);
  assert.deepEqual(d.keys, ['win', 'up']);
});

test('a program that will not be that narrow ends at the edge of the screen, a box of a fixed size keeps it', async (t) => {
  const d = desk(t, { least: 1200 });
  await d.input.combo(['win', 'right']);
  assert.deepEqual(d.at(), [820, 0, 1200, 1040]);
  Object.assign(d.w, { least: 0, sizable: false, x: 300, y: 200, w: 400, h: 300 });
  await d.input.combo(['win', 'right']);
  assert.deepEqual(d.at(), [1620, 200, 400, 300]);
});

test('what Bob may not move is left to the keys, and so is every other shortcut', async (t) => {
  const d = desk(t, { locked: true });
  await d.input.combo(['win', 'left']);
  assert.deepEqual(d.keys, ['win', 'left']);
  d.w.locked = false;
  d.keys.length = 0;
  await d.input.combo(['win', 'e']);
  await d.input.combo(['win', 'shift', 'left']);
  assert.deepEqual(d.keys, ['win', 'e', 'win', 'shift', 'left']);
  assert.equal(d.moves.length, 0);
});

test('sent somewhere else while it is still on its way, a window ends where it was sent last', async (t) => {
  const d = desk(t);
  backend.setFrame = (_id, want) => (d.moves.push(want), setTimeout(() => Object.assign(d.w, want), 100), true); // a program that takes its time
  d.input.placement = () => ({ state: 'normal', x: d.w.x, y: d.w.y, w: d.w.w, h: d.w.h });
  const left = { x: 100, y: 0, w: 960, h: 1040 }, right = { ...left, x: 1060 };
  const first = d.input.putWindow(7, left);
  await new Promise((go) => setTimeout(go, 60));
  await Promise.all([first, d.input.putWindow(7, right)]);
  await new Promise((go) => setTimeout(go, 1500));
  assert.deepEqual(d.at(), [1060, 0, 960, 1040]);
  assert.equal(d.moves.filter((m) => m.x === left.x).length, 1, 'the first one is not said again');
});

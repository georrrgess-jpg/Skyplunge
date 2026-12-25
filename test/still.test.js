'use strict';
// When the screen has come to rest: on a pretend screen of 96 x 54 dots and a clock that runs as fast as it can.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const COLS = 96, ROWS = 54;
const load = () => import(pathToFileURL(path.join(__dirname, '../src/renderer/still.js')).href);
const inside = (r, x, y) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
const FILM = { x: 50, y: 5, w: 40, h: 22 };

/** A desktop: `things` are { x, y, w, h, from, to, shade(ms) }, drawn in this order at 30 pictures a second. */
async function scene(things = []) {
  const { Still, ...rest } = await load(), t = { now: 1000 };
  const copy = () => {
    const at = Math.floor(t.now / 33) * 33, out = new Uint8ClampedArray(COLS * ROWS * 4).fill(200);
    for (const o of things) {
      if (at < (o.from ?? 0) || at >= (o.to ?? Infinity)) continue;
      for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) out.fill(o.shade(at, x, y), (y * COLS + x) * 4, (y * COLS + x) * 4 + 3);
    }
    return out;
  };
  const still = new Still({ copy, now: () => t.now, pause: async (ms) => void (t.now += ms) });
  /** @returns how long that took, in ms, and what it said */
  const settle = async (how = {}) => {
    const from = t.now, moved = await still.settle(how);
    return { ms: t.now - from, moved };
  };
  return { still, t, things, settle, ...rest };
}
const film = (more = {}) => ({ ...FILM, shade: (at, x, y) => (at * 7 + x * 31 + y * 17) % 256, ...more });
/** A window that fades in within so many ms. */
const fades = (from, ms, r = { x: 5, y: 30, w: 30, h: 20 }) => ({ ...r, from, shade: (at) => 200 - Math.min(1, (at - from + 33) / ms) * 160 });

test('a click brings up a window: he looks once that stands still, and not before', async () => {
  const s = await scene();
  s.still.mark();
  s.things.push(fades(1060, 200));
  const { ms, moved } = await s.settle();
  assert.equal(moved, true);
  assert.ok(ms >= 60 + 200 && ms <= 60 + 200 + 170, `${ms}`);
});

test('nothing happens: a click gets a moment, a program that starts gets longer', async () => {
  const s = await scene();
  assert.ok((await s.settle()).ms <= 160);
  const { ms, moved } = await s.settle({ quiet: 160, max: 3500, expectChange: true });
  assert.ok(!moved && ms >= 2400 && ms < 2600, `${ms}`);
});

test('a film in a corner does not hold him up, once he has seen it move while he was thinking', async () => {
  const s = await scene([film()]);
  await s.still.watch();
  s.still.mark();
  s.things.push(fades(s.t.now + 60, 200));
  const { ms, moved } = await s.settle();
  assert.ok(moved && ms >= 260 && ms <= 450, `${ms} instead of 1100`);
  s.still.mark();
  const again = await s.settle(); // and a click that does nothing
  assert.ok(!again.moved && again.ms <= 260, `${again.ms}`);
});

test('a film that he did not know of is found out while he waits', async () => {
  const s = await scene([film()]);
  const { ms } = await s.settle({ quiet: 160, max: 3500 });
  assert.ok(ms >= 600 && ms <= 1000, `${ms} instead of 3500`);
});

test('a film is no answer to what he did: a program that starts is still waited for', async () => {
  const s = await scene([film()]);
  await s.still.watch();
  s.still.mark();
  s.things.push(fades(s.t.now + 1200, 150));
  const { ms, moved } = await s.settle({ quiet: 160, max: 3500, expectChange: true });
  assert.ok(moved && ms >= 1200 + 150 && ms <= 1200 + 150 + 250, `${ms}`);
});

test('a box that covers the film is a change, and so is a film that stops', async () => {
  const s = await scene([film()]);
  await s.still.watch();
  s.still.mark();
  s.things.push({ ...FILM, from: s.t.now + 60, shade: () => 40 });
  const { ms, moved } = await s.settle({ quiet: 160, max: 3500, expectChange: true });
  assert.ok(moved && ms <= 400, `${ms}`);
  assert.equal(s.still.restless, null, 'there is no film any more');
});

test('a film from long ago is not taken for one that has just stopped', async () => {
  const s = await scene([film({ to: 2500 })]);
  await s.still.watch();
  s.t.now = 9000;
  const { ms, moved } = await s.settle({ quiet: 160, max: 3500, expectChange: true });
  assert.ok(!moved && ms > 2400, 'nothing has come up yet');
});

test('what came up before he began to wait counts, once', async () => {
  const s = await scene();
  s.still.mark();
  s.things.push(fades(1033, 30));
  s.t.now += 400; // it took him that long to bring the window to the front
  const { ms, moved } = await s.settle({ quiet: 160, max: 3500, expectChange: true });
  assert.ok(moved && ms <= 200, `${ms} instead of 2450`);
  const next = await s.settle({ quiet: 160, max: 3500, expectChange: true });
  assert.ok(!next.moved && next.ms > 2400, 'whoever waits again waits for something else');
});

test('a page that shimmers while it loads is waited for as before', async () => {
  const s = await scene();
  s.still.mark();
  s.things.push({ x: 0, y: 10, w: 90, h: 40, from: 1060, to: 1560, shade: (at, x) => 120 + ((at + x * 9) % 120) }, { x: 0, y: 10, w: 90, h: 40, from: 1560, shade: () => 30 });
  const { ms, moved } = await s.settle();
  assert.ok(moved && ms >= 560 + 100, `the page itself is there at 560, he looked at ${ms}`);
});

test('looking while he thinks ends as soon as he does something, and says nothing when it was too short', async () => {
  const s = await scene([film()]);
  let looks = 0;
  const { pause } = s.still;
  s.still.pause = async (ms) => (await pause(ms), ++looks === 2 && s.still.mark());
  await s.still.watch();
  assert.equal(looks, 2);
  assert.equal(s.still.restless, null);
});

test('the picture that was got ready still holds when only the film has moved on', async () => {
  const s = await scene([film()]), W = 384, a = new Uint8Array(W * 216).fill(90), b = Uint8Array.from(a);
  const dot = (x, y) => y * 4 * W + x * 4;
  b[dot(60, 12)] = 200;
  assert.equal(s.still.alike(a, b, W), false, 'nobody knows of a film');
  await s.still.watch();
  assert.equal(s.still.alike(a, b, W), true);
  b[dot(5, 40)] = 200;
  assert.equal(s.still.alike(a, b, W), false, 'that is somewhere else');
});

test('it tells how much longer it will take, so that the next picture can be made meanwhile', async () => {
  const s = await scene(), told = [];
  s.still.mark();
  s.things.push(fades(1060, 90));
  await s.settle({ soon: (left) => told.push(left) });
  assert.ok(told.includes(-1) && told.at(-1) > 0 && told.at(-1) < 40, told.join());
  assert.ok(told.lastIndexOf(-1) < told.findLastIndex((x) => x > 50));
});

test('a cursor that blinks and a clock are no reason to wait', async () => {
  const s = await scene([{ x: 20, y: 20, w: 1, h: 2, shade: (at) => (at % 200 < 100 ? 0 : 200) }]);
  assert.ok((await s.settle()).ms <= 160);
});

test('whether a click did anything: the film beside it does not count, and the film itself does when that was clicked', async () => {
  const s = await scene([film()]), W = 384, old = new Uint8Array(W * 216).fill(90), now = Uint8Array.from(old);
  const dot = (x, y) => y * 4 * W + x * 4, same = () => Buffer.from(s.still.calmed(now, old, W)).equals(Buffer.from(old));
  now[dot(60, 12)] = 200;
  assert.equal(same(), false, 'nobody knows of a film');
  await s.still.watch();
  s.still.mark({ x: 0.1, y: 0.8 });
  assert.equal(same(), true);
  now[dot(5, 40)] = 200;
  assert.equal(same(), false, 'something came up beside it');
  now[dot(5, 40)] = 90;
  s.still.mark({ x: 0.7, y: 0.2 });
  assert.equal(same(), false, 'he clicked on the film');
  s.still.mark();
  s.still.restless = s.still.restless.map(() => 1);
  assert.equal(same(), false, 'a film that fills the screen hides nothing');
});

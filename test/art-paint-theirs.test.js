'use strict';
// What the user has drawn stays, however small it is and whenever they drew it, and no line goes into a window that lies over Paint.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bench } = require('./art-bench');
const { PretendPaint, install, plan } = require('./pretend-paint');

function scene(w = 240, h = 160) {
  const data = new Uint8Array(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(Math.hypot(x - 170, y - 45) < 24 ? [240, 176, 48] : y > 110 ? [80, 144, 64] : [144, 192, 224], (y * w + x) * 4);
  return { width: w, height: h, data };
}
async function ready(t, options = {}) {
  const b = await bench(t, { sources: { given: null, find: async () => ({ image: 'data:x', name: 'the photo', whose: 'theirs' }) } });
  b.paint = install(b, new PretendPaint(options), { there: true });
  b.b.pixels = scene();
  b.studio.planner = { plan: async (...a) => plan(...a), touchUp: null };
  b.draw = (more = {}) => b.studio.inPaint({ title: 'the photo', wish: 'the photo', style: null }, { ref: { image: 'data:x', name: 'the photo' }, ...more });
  return b;
}
const RED = [201, 3, 5];
const red = ({ sheet: { data } }) => { let n = 0; for (let i = 0; i < data.length; i += 3) if (data[i] === RED[0] && data[i + 1] === RED[1] && data[i + 2] === RED[2]) n++; return n; };

test('a sheet with nothing but a small thin line on it is somebody’s drawing too', async (t) => {
  const b = await ready(t, { sheet: { w: 1100, h: 570 } });
  b.paint.line([{ x: 300, y: 200 }, { x: 420, y: 230 }], 1, RED);
  assert.ok(red(b.paint) > 50);
  let kept = null;
  b.paint.renew = () => {
    kept = b.paint.sheet.data.slice();
    b.paint.paper(700, 420);
    b.paint.sheet.data.fill(255);
    const list = b.input.listWindows, { area, foreground } = b.input;
    b.input.listWindows = () => list().map((w) => (w.exe === 'mspaint' ? { ...w, id: 90 } : w)).concat({ id: 71, title: 'Untitled - Paint', exe: 'mspaint', front: false });
    b.input.foreground = () => (foreground() === 71 ? 90 : foreground());
    b.input.area = (x) => area(x === 90 ? 71 : x);
  };
  const r = await b.draw();
  assert.ok(r.ok, r.text || r.note);
  assert.equal(b.paint.opened, 1, 'a new Paint is opened for the picture');
});

/** The user takes the mouse at the `n`th line and draws something of their own in the middle of the sheet. */
function takes(b, n) {
  let done = false;
  b.paint.after = async (now) => {
    if (done || now < n) return;
    done = true;
    b.input.at = { x: 900, y: 500 };
    b.input.idle = 0;
    b.paint.keep();
    const { w, h } = b.paint.sheet; // further down than he has got by then
    b.paint.line([{ x: w * 0.4, y: h * 0.85 }, { x: w * 0.7, y: h * 0.95 }], 6, RED);
    setTimeout(() => (b.input.idle = 1e6), 150);
  };
}

test('what they draw while he tries out the brush is not cleared away', async (t) => {
  const b = await ready(t, {});
  takes(b, 1);
  const cleared = [];
  const { combo } = b.input;
  b.input.combo = async (keys) => (keys.join('+') === 'delete' && cleared.push(red(b.paint)), combo(keys));
  await b.draw();
  assert.deepEqual(cleared.filter((n) => n > 0), [], 'their line was on the sheet that he cleared');
});

test('what they draw in the middle of his first layer is not cleared either, when his lines land beside their place', async (t) => {
  for (const n of [8, 25]) {
    const b = await ready(t, { offset: [9, 6] });
    takes(b, n);
    const cleared = [];
    const { combo } = b.input;
    b.input.combo = async (keys) => (keys.join('+') === 'delete' && cleared.push(red(b.paint)), combo(keys));
    await b.draw();
    assert.deepEqual(cleared.filter((k) => k > 0), [], `at line ${n}`);
  }
});

test('fills that ran out are not taken back when the user has drawn in between: that would take back theirs', async (t) => {
  const b = await ready(t, {});
  const box = (x) => [{ x, y: 250 }, { x: x + 100, y: 250 }, { x: x + 100, y: 350 }, { x, y: 350 }, { x, y: 250 }];
  b.studio.planner.plan = async () => ({ expected: null, ms: 400, steps: [
    { tool: 'brush', size: 5, rgb: [0, 0, 0], strokes: [box(150), box(350)], ms: 200, layer: 0 },
    { tool: 'fill', size: 0, rgb: [80, 144, 64], strokes: [[{ x: 200, y: 300 }], [{ x: 400, y: 300 }]], ms: 200, layer: 1 }] });
  const { click } = b.input;
  let n = 0;
  b.input.click = async (x, y, o) => {
    await click(x, y, o);
    if (b.paint.seen.fills !== 1 || n++) return;
    b.paint.line([{ x: 400, y: 20 }, { x: 600, y: 20 }], 60, [80, 144, 64]); // it ran out
    b.paint.keep();
    b.paint.line([{ x: 300, y: 380 }, { x: 500, y: 400 }], 6, RED);
    b.input.at = { x: 900, y: 500 };
    b.input.idle = 0;
    setTimeout(() => (b.input.idle = 1e6), 150);
  };
  const r = await b.draw();
  assert.ok(r.ok, r.text);
  assert.ok(n, 'the fill was made');
  assert.ok(red(b.paint) > 100, 'their line is still there');
});

test('no line goes into a window that has come up over the sheet, and what lay under it is drawn when it has gone', async (t) => {
  const b = await ready(t, {});
  let toast = null, struck = 0, times = 0;
  const on = (p) => toast && p.x >= toast.x && p.x < toast.x + toast.w && p.y >= toast.y && p.y < toast.y + toast.h;
  b.input.windowAt = (x, y) => (on({ x, y }) ? 555 : 71);
  const { stroke } = b.input;
  b.input.stroke = async (points, ...more) => {
    if (on(points[0])) struck++;
    await stroke(points, ...more);
    if (b.paint.seen.lines > 30 && !times++) (toast = { x: 0, y: 300, w: 1280, h: 90 }), setTimeout(() => (toast = null), 400);
  };
  const r = await b.draw();
  assert.ok(r.ok, r.text);
  assert.ok(times, 'it came up');
  assert.equal(struck, 0, 'lines that went into the other window');
});

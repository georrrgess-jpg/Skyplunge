'use strict';
// Paint as it is on a small screen: a window that is not maximised, a sheet that reaches out of view, scrollbars. The
// numbers are those of a real Windows, where he once took a white spot in somebody's drawing for the empty sheet.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bench } = require('./art-bench');
const { PretendPaint, install, plan, PAINT } = require('./pretend-paint');
const { PaintApp } = require('../src/main/art/paint-app');
const { distance } = require('../src/main/art/paint-eye');

function scene(w = 240, h = 160) {
  const data = new Uint8Array(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(Math.hypot(x - 170, y - 45) < 24 ? [240, 176, 48] : y > 110 ? [80, 144, 64] : [144, 192, 224], (y * w + x) * 4);
  return { width: w, height: h, data };
}
async function ready(t, options = {}) {
  const b = await bench(t, { sources: { given: null, find: async () => ({ image: 'data:x', name: 'the photo', whose: 'theirs' }) } });
  b.paint = install(b, new PretendPaint({ real: true, ...options }), { there: true });
  b.b.pixels = scene();
  b.studio.planner = { plan: async (...a) => plan(...a), touchUp: null };
  b.draw = (more = {}) => b.studio.inPaint({ title: 'the photo', wish: 'the photo', style: null }, { ref: { image: 'data:x', name: 'the photo' }, ...more });
  b.app = async () => { const app = new PaintApp({ agent: b.agent, look: (a) => b.studio.dots(a), pause: async () => {} }); assert.ok(await app.recognise(PAINT)); return app; };
  return b;
}
/** A drawing all over the sheet that leaves one spot white, where it was on that machine: 118 by 144 at the left edge. */
function full(paint) {
  const { w, h, data } = paint.sheet;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!(x < 118 && y >= 96 && y < 240)) data.set([90 + (x % 100), 150, 200 - (y % 90)], (y * w + x) * 3);
}
/** A second Paint comes up beside the first, whose sheet is kept in `kept`. */
function second(b, { sheet = { w: 614, h: 460 } } = {}) {
  b.paint.renew = () => {
    b.kept = { w: b.paint.sheet.w, h: b.paint.sheet.h, data: b.paint.sheet.data.slice() };
    b.keys = b.paint.seen.keys.splice(0);
    b.paint.paper(sheet.w, sheet.h);
    b.paint.sheet.data.fill(255);
    b.paint.at = { ...b.paint.real.small };
    const list = b.input.listWindows, { area, foreground } = b.input;
    b.input.listWindows = () => list().map((w) => (w.exe === 'mspaint' ? { ...w, id: 90 } : w)).concat({ id: PAINT, title: 'Untitled - Paint', exe: 'mspaint', front: false });
    b.input.foreground = () => (foreground() === PAINT ? 90 : foreground());
    b.input.area = (x) => area(x === 90 ? PAINT : x);
  };
}

test('the arrow of the scrollbar is no tool: the sheet begins where the ribbon ends', async (t) => {
  const b = await ready(t), app = await b.app(), room = app.room(), paper = await app.paper(), { place, view } = b.paint;
  assert.ok(room.y <= place.y, `the room begins at ${room.y}, the sheet at ${place.y}`);
  assert.deepEqual([paper.x, paper.y, paper.w], [place.x, place.y, place.w]);
  assert.ok(Math.abs(paper.y + paper.h - view.y - view.h) <= 8, 'as far as it can be seen');
  assert.deepEqual(paper.cut, ['bottom']);
});

test('a white spot in a drawing is not an empty sheet: that drawing keeps its size and every dot, and a new Paint is opened', async (t) => {
  for (const status of [true, false]) {
    const b = await ready(t, { status });
    full(b.paint);
    const before = b.paint.sheet.data.slice();
    second(b);
    const r = await b.draw();
    assert.ok(r.ok, r.text || r.note);
    assert.equal(b.paint.opened, 1, 'a Paint of his own');
    assert.deepEqual([b.kept.w, b.kept.h], [614, 460], 'not made smaller');
    assert.ok(Buffer.from(b.kept.data).equals(Buffer.from(before)), 'not a dot was changed');
    assert.ok(!b.keys.includes('ctrl+e'), b.keys.join(' '));
    assert.equal(b.paint.at.w, 1024, 'his own is maximised');
    assert.ok(b.paint.sheet.w > 700, `${b.paint.sheet.w} x ${b.paint.sheet.h}`);
    assert.ok(distance(b.paint.picture, scene()) < 16, `${distance(b.paint.picture, scene()).toFixed(1)}`);
  }
});

test('the true edges of a sheet with a drawing all over it are found', async (t) => {
  const b = await ready(t);
  full(b.paint);
  const app = await b.app(), paper = await app.paper(), { place } = b.paint;
  assert.deepEqual([paper.x, paper.y, paper.w], [place.x, place.y, place.w]);
  assert.ok(paper.ink > 0.8 && paper.cut.includes('bottom'), JSON.stringify(paper));
  b.paint.maximise();
  assert.deepEqual(((p) => [p.x, p.y, p.w, p.h, p.cut])(await app.paper()), [b.paint.place.x, b.paint.place.y, 614, 460, []]);
});

test('at 125 and 150 percent, and without the bar that tells the size of the sheet', async (t) => {
  for (const o of [{ scale: 1.25 }, { scale: 1.5 }, { status: false }]) {
    const b = await ready(t, o), app = await b.app(), room = app.room(), paper = await app.paper(), { place } = b.paint;
    assert.ok(room.y <= place.y && !paper.doubt, JSON.stringify([o, room, paper]));
    assert.deepEqual([paper.x, paper.y, paper.w, paper.cut], [place.x, place.y, place.w, ['bottom']], JSON.stringify(o));
    const r = await b.draw();
    assert.ok(r.ok, `${JSON.stringify(o)}: ${r.text || r.note}`);
    assert.equal(b.paint.opened || 0, 0, JSON.stringify(o));
    assert.ok(distance(b.paint.picture, scene()) < 16, JSON.stringify(o));
  }
});

test('the newer Paint may show a dot as one and a half on a screen at 150 percent', () => {
  const app = new PaintApp({ agent: { input: {} } }), w = 1200, h = 800, px = { width: w, height: h, data: new Uint8Array(w * h * 4).fill(240) };
  const white = { x: 200, y: 100, w: 750, h: 450, ink: 0, cut: [] };
  assert.equal(app.whole(px, white, { w: 500, h: 300 }, 100, 1.5), white);
  assert.equal(app.whole(px, white, { w: 750, h: 450 }, 100, 1.5), white);
  assert.notEqual(app.whole(px, white, { w: 1500, h: 1100 }, 100, 1.5), white, 'a white spot in something larger');
  assert.deepEqual(app.dots([{ name: '40 × 30px' }, { name: '614 × 460px' }]), { w: 614, h: 460 }, 'not what is selected');
});

test('what somebody draws on the empty sheet while he makes his picture is neither cut off nor drawn over', async (t) => {
  const b = await ready(t), { toDraw } = b.studio;
  b.studio.toDraw = async function (...a) { const r = await toDraw.apply(this, a); b.paint.line([{ x: 500, y: 300 }, { x: 600, y: 430 }], 6, [200, 0, 0]); return r; };
  const r = await b.draw();
  assert.equal(r.ok, false);
  assert.deepEqual([b.paint.sheet.w, b.paint.seen.lines], [614, 0]);
});

test('an empty sheet that reaches out of a small window is drawn on after the window has been maximised', async (t) => {
  const b = await ready(t), r = await b.draw();
  assert.ok(r.ok, r.text || r.note);
  assert.equal(b.paint.opened || 0, 0, 'in the Paint that was open');
  assert.equal(b.paint.at.w, 1024);
  assert.ok(distance(b.paint.picture, scene()) < 16);
});

test('a window that can’t be maximised, and a sheet far larger than any window: he looks at all of it from further away first', async (t) => {
  const b = await ready(t, { fixed: true, sheet: { w: 1900, h: 1100 } }), r = await b.draw();
  assert.ok(r.ok, r.text || r.note);
  assert.equal(b.paint.opened || 0, 0);
  assert.equal(b.paint.zoom, 100);
  assert.ok(b.paint.sheet.w < 800 && b.paint.sheet.h < 440, `${b.paint.sheet.w} x ${b.paint.sheet.h}`);
  assert.ok(distance(b.paint.picture, scene()) < 16);
});

test('what somebody has drawn out of view is seen, and stays', async (t) => {
  const b = await ready(t, { fixed: true, sheet: { w: 1900, h: 1100 } });
  b.paint.line([{ x: 1500, y: 900 }, { x: 1700, y: 1000 }], 14, [200, 0, 0]);
  second(b);
  const r = await b.draw();
  assert.ok(r.ok, r.text || r.note);
  assert.equal(b.paint.opened, 1);
  assert.deepEqual([b.kept.w, b.kept.h], [1900, 1100]);
});

test('no room for his own brushes: he draws as in any other program instead of giving up', async (t) => {
  const b = await ready(t, { fixed: true, area: { x: 110, y: 76, w: 803, h: 316 }, sheet: { w: 400, h: 132 } }), old = [];
  b.studio.inside = async (c, box, o) => (old.push({ box, ref: o.ref }), { ok: true, text: 'There it is.', note: 'Drew it.' });
  const { click } = b.input;
  b.input.click = async (x, y, o) => { if (b.paint.dialog?.kind === 'size') b.paint.dialog = null; return click(x, y, o); }; // the size can't be changed
  const r = await b.draw();
  assert.equal(old.length, 1, r.text || r.note);
  assert.ok(r.ok && old[0].ref && old[0].box.w >= 120 && old[0].box.h >= 90, JSON.stringify(old));
});

test('a brush that leaves nothing on the sheet: the old way has its turn', async (t) => {
  const b = await ready(t), old = [];
  b.studio.inside = async (c, box) => (old.push(box), { ok: true, text: 'There it is.', note: 'Drew it.' });
  b.input.stroke = async () => {};
  assert.ok((await b.draw()).ok);
  assert.equal(old.length, 1);
});

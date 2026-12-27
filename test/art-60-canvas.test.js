'use strict';
// A real Studio and Paint hand on the simulated desktop. No native input.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { bench, PNG } = require('./art-bench');
const { PretendPaint, install } = require('./pretend-paint');
const { isNew } = require('../src/main/art/paint-app');

async function canvas(t, options = {}) {
  const b = await bench(t, { key: false });
  const paint = install(b, new PretendPaint(options));
  b.studio.planner = {
    plan: async (_image, { x, y }, { tools }) => {
      assert.equal(tools.fill, false, 'no flood fill on an existing sheet');
      const strokes = [[{ x: x + 50, y: y + 50 }, { x: x + 170, y: y + 50 }]];
      return { steps: [{ tool: 'brush', rgb: [0, 0, 0], size: 5, layer: 0, strokes, ms: 50 }], ms: 50 };
    },
  };
  const draw = (more) => b.studio.inPaint({ wish: 'a cat', title: 'Cat', free: true },
    { ref: { image: PNG, name: 'test picture' }, here: true, ...more });
  return { ...b, paint, draw };
}

test('only an unmodified untitled document can be a new sheet', () => {
  const blank = (title) => isNew({ title, exe: 'mspaint' });
  assert.ok(blank('Untitled - Paint'));
  for (const name of ['*Untitled - Paint', '● Untitled - Paint', 'Untitled 1.png - Paint', 'Untitled.png - Paint', '']) assert.ok(!blank(name), name);
});

test('an existing sheet keeps its size, with no test strokes, fill or undo', async (t) => {
  const { paint, draw } = await canvas(t);
  const r = await draw();
  assert.ok(r.ok, r.text);
  assert.deepEqual([paint.sheet.w, paint.sheet.h], [700, 420]);
  assert.deepEqual([paint.seen.lines, paint.seen.fills, paint.seen.undone], [1, 0, 0]);
  assert.ok(!paint.seen.keys.includes('delete'));
});

test('an odd-row, odd-column single dot needs consent, including on a pointed-out canvas', async (t) => {
  const { agent, paint, draw } = await canvas(t);
  const i = (117 * paint.sheet.w + 101) * 3;
  paint.sheet.data.fill(0, i, i + 3);
  let asked = 0;
  agent.askApproval = async () => (asked++, { yes: false });
  for (const options of [{}, { here: false, box: paint.place }]) {
    const r = await draw(options);
    assert.equal(r.refused, true, r.text);
    assert.equal(paint.sheet.data[i], 0);
  }
  assert.deepEqual([asked, paint.seen.lines, paint.seen.clicks, paint.seen.keys.length], [2, 0, 0, 0]);
});

test('a white visible area cannot authorize drawing on an already modified or named document', async (t) => {
  const { agent, paint, draw } = await canvas(t);
  let asked = 0;
  agent.askApproval = async () => (asked++, { yes: false });
  for (const title of ['*Untitled - Paint', 'Notes.png - Paint']) {
    paint.title = title;
    assert.ok((await draw()).refused);
  }
  assert.deepEqual([asked, paint.seen.lines, paint.seen.clicks, paint.seen.keys.length], [2, 0, 0, 0]);
});

test('consent for one picture is invalid after a tab switch in the same Paint window', async (t) => {
  const { agent, paint, draw } = await canvas(t, { dirty: true });
  agent.askApproval = async () => { paint.title = 'Different.png - Paint'; return { yes: true }; };
  const r = await draw();
  assert.ok(!r.ok);
  assert.match(r.text, /changed/);
  assert.deepEqual([paint.seen.lines, paint.seen.clicks, paint.seen.keys.length], [0, 0, 0]);
});

test('edits while planning invalidate a plan even when the title is unchanged', async (t) => {
  const { paint, studio, draw } = await canvas(t);
  const plan = studio.planner.plan;
  studio.planner.plan = (...args) => { paint.sheet.data[9000] = 4; return plan(...args); };
  const r = await draw();
  assert.ok(!r.ok);
  assert.match(r.text, /changed/);
  assert.equal(paint.sheet.data[9000], 4);
  assert.deepEqual([paint.seen.lines, paint.seen.clicks, paint.seen.keys.length], [0, 0, 0]);
});

test('a moved white canvas invalidates a pointed-out region even if every pixel still matches', async (t) => {
  const { paint, studio, draw } = await canvas(t);
  const source = studio.toDraw.bind(studio);
  studio.toDraw = (...args) => { paint.at.x += 5; return source(...args); };
  const { x, y } = paint.place;
  const r = await draw({ here: false, box: { x: x + 90, y: y + 90, w: 300, h: 220 } });
  assert.ok(!r.ok);
  assert.match(r.text, /changed/);
  assert.deepEqual([paint.seen.lines, paint.seen.clicks, paint.seen.keys.length], [0, 0, 0]);
});

test('this canvas never silently switches to a new Paint window', async (t) => {
  const { paint, draw } = await canvas(t);
  paint.shown = false;
  const r = await draw();
  assert.ok(!r.ok);
  assert.match(r.text, /canvas/);
  assert.equal(paint.opened, undefined);
});

test('a second Paint window covering the start of a stroke during the glide prevents mouse-down', async (t) => {
  const { paint, input, draw } = await canvas(t);
  const stroke = input.stroke;
  let glides = 0;
  input.programOf = () => ({ pid: 700 });
  input.windowAt = () => paint.front;
  input.stroke = (points, signal, pace) => {
    glides++;
    input.windowAt = () => 999;
    pace.sure();
    return stroke(points, signal, pace);
  };
  const r = await draw();
  assert.ok(!r.ok);
  assert.match(r.text, /window|covers/);
  assert.deepEqual([glides, paint.seen.lines], [1, 0]);
});

test('a tab change during the glide blocks the first stroke even at the same position', async (t) => {
  const { paint, input, draw } = await canvas(t);
  const stroke = input.stroke;
  input.windowAt = () => paint.front;
  input.stroke = (points, signal, pace) => {
    paint.title = 'Another file - Paint';
    pace.sure();
    return stroke(points, signal, pace);
  };
  const r = await draw();
  assert.ok(!r.ok);
  assert.match(r.text, /changed/);
  assert.equal(paint.seen.lines, 0);
});

test('a one-line plan dropped entirely by Paint cannot be reported as finished', async (t) => {
  const { paint, input, draw } = await canvas(t);
  let attempts = 0;
  input.stroke = async () => attempts++;
  const r = await draw();
  assert.ok(!r.ok, r.text);
  assert.match(r.text, /strokes|showing up|nothing/);
  assert.ok(attempts > 0 && attempts <= 2);
  assert.ok(!paint.seen.keys.includes('delete'));
});

test('stop releases a blocked planner and a late plan cannot start a stroke', async (t) => {
  const { paint, studio, draw } = await canvas(t);
  const began = Promise.withResolvers(), later = Promise.withResolvers(), plan = studio.planner.plan;
  studio.planner.plan = async (...args) => { began.resolve(args.at(-1)); await later.promise; return plan(...args); };
  const controller = new AbortController(), drawing = draw({ signal: controller.signal });
  const signal = await began.promise;
  controller.abort();
  await new Promise(setImmediate);
  assert.equal(signal.aborted, true);
  assert.equal(studio.job, null);
  later.resolve();
  assert.ok((await drawing).stopped);
  await new Promise(setImmediate);
  assert.deepEqual([paint.seen.lines, paint.seen.clicks, paint.seen.keys.length], [0, 0, 0]);
});

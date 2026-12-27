'use strict';
// Stop a queued request through the real session, with only a simulated Paint window.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');
const { PretendPaint, install } = require('./pretend-paint');
const { Studio } = require('../src/main/art/studio');
const { PaintApp } = require('../src/main/art/paint-app');
const art = require('../src/main/parts/art');

const existing = 'Draw the picture I copied in Paint on the existing canvas';
const ref = { image: 'data:reference', name: 'test picture' };
const tick = () => new Promise(setImmediate);
const inputCounts = (paint) => [paint.seen.clicks, paint.seen.lines, paint.seen.keys.length];

async function fixture(t) {
  const r = rig(t), { agent, talk } = r, { jobs } = talk;
  const made = [], signals = {};
  const studio = new Studio({
    agent, talk, maker: {}, board: { onAction() {} },
    sources: { find: async (_want, signal) => { signals.lookup = signal; return ref; } },
    easel: { read: async () => ({ width: 60, height: 40, data: new Uint8Array(60 * 40 * 4).fill(255) }) },
    planner: { plan: async (_image, { x, y }, _options, signal) => {
      signals.plan = signal;
      const strokes = [[{ x: x + 50, y: y + 50 }, { x: x + 170, y: y + 50 }]];
      return { steps: [{ tool: 'brush', rgb: [0, 0, 0], size: 5, layer: 0, strokes, ms: 50 }], ms: 50 };
    } },
  });
  agent.studio = studio;
  const paint = install({ ...r, studio }, new PretendPaint());
  const vet = agent.vet.bind(agent);
  agent.vet = (action, signal) => { signals.vet = signal; return vet(action, signal); };
  talk.use(studio.skill());
  talk.on('made', (event) => made.push(event));
  await talk.start({ voice: false });
  jobs.notBefore = Infinity;
  const queue = (text = existing) => {
    const job = jobs.lineUp(text), rendering = Promise.withResolvers();
    const changed = () => { if (jobs.rendering === job) rendering.resolve(); };
    agent.on('jobs', changed);
    const running = jobs.start(job).finally(() => agent.off('jobs', changed));
    return { job, running, rendering: rendering.promise };
  };
  return { ...r, jobs, studio, paint, queue, made, signals };
}

// Deliberately ignore cancellation. A late answer can still be perfectly usable.
function hold(t, object, method) {
  const began = Promise.withResolvers(), later = Promise.withResolvers();
  const original = object[method];
  object[method] = async function (...args) {
    began.resolve(args.at(-1));
    await later.promise;
    return original.apply(this, args);
  };
  t.after(() => later.resolve());
  return { began: began.promise, release: later.resolve };
}

test('dropping a rendering reference stops the planner before a late plan can take the mouse', { timeout: 6000 }, async (t) => {
  const { jobs, studio, paint, queue, made, signals, requests } = await fixture(t);
  const plan = hold(t, studio.planner, 'plan');
  const { job, running, rendering } = queue();
  const signal = await plan.began;
  await rendering;
  jobs.drop(job.id);
  await tick();
  const released = !studio.job && !studio.brush;
  plan.release();
  await running;
  await tick();
  assert.deepEqual(inputCounts(paint), [0, 0, 0]);
  assert.ok(released, 'stop must finish even if the planner never replies');
  assert.equal(signal, signals.lookup);
  assert.equal(signal, signals.vet);
  assert.ok(signal.aborted);
  assert.equal(job.ended, 'stopped');
  assert.equal(studio.lastPainted, undefined);
  assert.deepEqual(made.map((r) => [r.ok, r.stopped]), [[false, true]]);
  assert.deepEqual(requests, []);
});

for (const stage of ['lookup', 'approval']) {
  test(`a late ${stage} cannot resume a dropped reference request`, { timeout: 6000 }, async (t) => {
    const { jobs, agent, studio, paint, queue, made, signals } = await fixture(t);
    const gate = stage === 'lookup' ? hold(t, studio.sources, 'find') : hold(t, agent, 'vet');
    const { job, running } = queue();
    const signal = await gate.began;
    jobs.drop(job.id);
    await running;
    assert.ok(signal.aborted);
    assert.equal(studio.job, null);
    gate.release();
    await tick();
    if (stage === 'lookup') assert.equal(signals.vet, undefined);
    assert.equal(signals.plan, undefined);
    assert.deepEqual(inputCounts(paint), [0, 0, 0]);
    assert.deepEqual(made.map((r) => r.stopped), [true]);
  });
}

for (const replace of [false, true]) {
  test('dropping a drawing ' + (replace ? 'leaves the next question open' : 'dismisses its own canvas question'), { timeout: 6000 }, async (t) => {
    const { jobs, agent, paint, queue, signals, talk, studio } = await fixture(t);
    paint.title = 'Existing.png - Paint';
    const canvas = hold(t, studio, 'paintWith'), asked = Promise.withResolvers();
    agent.once('approval', asked.resolve);
    const { job, running, rendering } = queue();
    await rendering;
    canvas.release();
    const { id, question } = await asked.promise;
    assert.match(question, /existing Paint document/);
    jobs.drop(job.id);
    if (replace) agent.askApproval('A different job?');
    await running;
    if (!replace) assert.equal(agent.approval, null);
    agent.answer(true, '', id);
    await tick();
    if (replace) {
      assert.equal(agent.approval?.question, 'A different job?');
      assert.equal(talk.state, 'asking');
      agent.answer(false);
    } else {
      assert.equal(talk.state, 'ready');
    }
    assert.equal(signals.plan, undefined);
    assert.deepEqual(inputCounts(paint), [0, 0, 0]);
  });
}

test('a stopped drawing cannot retry bringing Paint to the front', { timeout: 6000 }, async (t) => {
  const { agent, input, paint, queue, jobs } = await fixture(t);
  paint.behind = true;
  const bring = agent.bring.bind(agent), first = Promise.withResolvers();
  let pending, attempts = 0;
  agent.bring = (...args) => (pending = bring(...args));
  input.focusWindow = () => { attempts++; first.resolve(); };
  const { job, running } = queue();
  await first.promise;
  jobs.drop(job.id);
  await running;
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(attempts, 1);
  assert.deepEqual(inputCounts(paint), [0, 0, 0]);
});

test('stopping lookup prevents a second focus attempt on a reference behind Paint', { timeout: 6000 }, async (t) => {
  const r = rig(t), { input } = r, first = Promise.withResolvers(), focused = [];
  input.windows = [
    { id: 1, exe: 'mspaint', title: 'Untitled - Paint', front: true },
    { id: 2, exe: 'viewer', title: 'Picture', front: false },
  ];
  input.placement = () => ({ state: 'normal' });
  input.focusWindow = (id) => { focused.push(id); first.resolve(); };
  const { sources } = art({
    ...r, settings: r.agent.settings, parts: {}, listen() {}, onQuit: (fn) => t.after(fn),
    eyes: { current() {}, physicalBounds: () => ({ x: 0, y: 0, width: 1200, height: 800 }) },
  });
  const stop = new AbortController();
  const lookup = sources.find({ kind: 'front', paint: true }, stop.signal);
  await first.promise;
  stop.abort();
  await assert.rejects(lookup, { name: 'AbortError' });
  assert.deepEqual(focused, [2]);
});

test('window focus respects an already stopped request and still works as a callback', async (t) => {
  const { agent, input, log } = rig(t);
  input.windows = [{ id: 1, front: true }, { id: 2, front: false }];
  await assert.rejects(agent.bring(2, AbortSignal.abort()), { name: 'AbortError' });
  assert.deepEqual(log, []);
  await Promise.all([2].map(agent.bring.bind(agent)));
  assert.deepEqual(log, ['focus 2']);
});

test('clearing the queue after a stroke prevents a late touch-up and success report', { timeout: 6000 }, async (t) => {
  const { jobs, studio, paint, queue, signals, made } = await fixture(t);
  studio.planner.touchUp = (image, _seen, box, options, halt) => studio.planner.plan(image, box, options, halt);
  const touch = hold(t, studio.planner, 'touchUp');
  const { running, rendering } = queue();
  const signal = await touch.began;
  await rendering;
  const before = inputCounts(paint);
  assert.equal(paint.seen.lines, 1);
  jobs.clear();
  await running;
  touch.release();
  await tick();
  assert.equal(signal, signals.lookup);
  assert.ok(signal.aborted);
  assert.equal(studio.lastPainted, undefined);
  assert.deepEqual(inputCounts(paint), before);
  assert.deepEqual(made.map((r) => r.stopped), [true]);
});

for (const drop of [true, false]) {
  test('the fallback for a failed brush trial ' + (drop ? 'stops with its job' : 'can still draw'), { timeout: 6000 }, async (t) => {
    const { jobs, studio, paint, queue, signals, made, agent } = await fixture(t);
    t.mock.method(PaintApp.prototype, 'tryOut', async () => ({ ok: false }));
    agent.findNamed = async () => null;
    studio.easel.mark = async () => null;
    studio.trace = async () => ({ kind: 'lines', width: 60, height: 40, strokes: [{ pts: [10, 10, 40, 10] }] });
    const trace = hold(t, studio, 'trace');
    const { job, running, rendering } = queue('Draw the picture I copied in Paint');
    const signal = await trace.began;
    const before = inputCounts(paint);
    if (drop) {
      await rendering;
      jobs.drop(job.id);
      await running;
    }
    trace.release();
    await running;
    await tick();
    assert.equal(signal, signals.lookup);
    assert.equal(signal.aborted, drop);
    if (drop) assert.deepEqual(inputCounts(paint), before);
    else assert.equal(paint.seen.lines, 1);
    assert.deepEqual(made.map((r) => [r.ok, r.stopped]), [[!drop, drop]]);
  });
}

test('dropping a superseded job cannot stop the next drawing', { timeout: 6000 }, async (t) => {
  const { jobs, studio, paint, queue } = await fixture(t);
  const plan = hold(t, studio.planner, 'plan');
  const { job, running, rendering } = queue();
  const first = await plan.began;
  await rendering;
  const lookup = hold(t, studio.sources, 'find');
  const next = studio.after({ paint: true, source: { kind: 'copied' }, here: true });
  const second = await lookup.began;
  jobs.drop(job.id);
  plan.release();
  await running;
  assert.ok(first.aborted);
  assert.equal(studio.job.stop.signal, second);
  assert.ok(!second.aborted);
  assert.deepEqual(inputCounts(paint), [0, 0, 0]);
  lookup.release();
  assert.ok((await next).ok);
  assert.equal(paint.seen.lines, 1);
});

test('an uninterrupted reference uses the same job for lookup, approval and drawing', { timeout: 6000 }, async (t) => {
  const { paint, queue, signals, made, requests } = await fixture(t);
  const { job, running } = queue();
  await running;
  assert.equal(job.ended, 'done');
  assert.equal(paint.seen.lines, 1);
  assert.equal(signals.lookup, signals.vet);
  assert.equal(signals.lookup, signals.plan);
  assert.ok(!signals.plan.aborted);
  assert.deepEqual(made.map((r) => r.ok), [true]);
  assert.deepEqual(requests, []);
});

'use strict';
// The shell and the user's desktop are simulated. Only disposable files are
// created. Exercise the real request, job, handoff and stop logic together.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { EventEmitter } = require('node:events');
const { bench, PNG } = require('./art-bench');
const { confirmDrawing, pngBytes } = require('../src/main/art/paint-file');
const { paintLauncher, available, watch } = require('../src/main/art/paint-launch');
const { forPaint } = require('../src/main/art/paint-said');

const file = path.join(home, 'Pictures', 'Apple - 56d013dbf2.png');
const target = { id: 9, pid: 7, title: path.basename(file) + ' - Paint', exe: 'mspaint' };
const tick = async () => {};
function bridge(t, { talk = new EventEmitter(), timeout, start } = {}) {
  const children = [], notes = [];
  const fork = (module, args, options) => {
    assert.equal(path.basename(module), 'paint-launch.js');
    assert.deepEqual(args, []);
    assert.equal(options.stdio, 'ignore');
    const child = Object.assign(new EventEmitter(), { messages: [], stops: 0,
      postMessage: (data) => child.messages.push(data), kill: () => child.stops++ });
    children.push(child);
    if (start) setImmediate(start, child);
    return child;
  };
  const open = paintLauncher({ electron: { utilityProcess: { fork } }, talk, onQuit: (fn) => t.after(fn), note: (m) => notes.push(m) }, timeout);
  return { open, children, notes, talk };
}

test('a hung Paint window prevents a second handoff, while a busy window gets a chance to recover', async () => {
  let reads = 0;
  const input = { listWindows: () => [target], raw: { responsive: (id) => (assert.equal(id, target.id), ++reads > 3) } };
  assert.equal(await available(input, tick), false);
  assert.equal(await available(input, tick), true);
  assert.equal(reads, 4);
});

test('an unsaved drawing stops before restoring a hung Paint window or reading its controls', async (t) => {
  const b = await bench(t), touched = [];
  b.studio.planner = {};
  b.studio.patience = { pause: tick };
  b.agent.open = async () => touched.push('open');
  b.agent.bring = async () => touched.push('focus');
  b.agent.uia.scout = { ask: async () => touched.push('UI Automation') };
  const paint = { ...target, title: 'Untitled - Paint', front: false };
  Object.assign(b.input, { listWindows: () => [paint], raw: { responsive: () => false },
    area: () => ({ x: 0, y: 0, w: 800, h: 600 }), foreground: () => 2 });
  const r = await b.studio.saidPaint(forPaint('draw an apple in Paint without saving'), { direct: 'typed' });
  assert.equal(r.ok, false);
  assert.match(r.text, /stopped responding/);
  const { PaintApp } = require('../src/main/art/paint-app');
  const app = new PaintApp({ agent: b.agent, pause: tick, signal: new AbortController().signal });
  await assert.rejects(app.recognise(paint.id, paint.title), /stopped responding/);
  assert.deepEqual(touched, []);
});

test('a short-lived match, a reused handle and a last-moment stall cannot release dependent jobs', async () => {
  for (const sequence of [
    [target, target, null], [target, target, { ...target, pid: 8 }], [target, target, { ...target, id: 10 }],
    [target, target, { ...target, minimized: true }], [target, target, { ...target, title: 'Untitled - Paint' }],
    [target, target, { ...target, busy: true }], [target, target, target],
  ]) {
    let n = 0;
    const input = { listWindows: () => [sequence[n]].filter(Boolean), raw: { responsive: () => !sequence[n].busy } };
    const match = await confirmDrawing(input, file, new AbortController().signal, { wait: async () => { n++; }, attempts: 3 });
    assert.equal(match, sequence[2] === target ? target : null);
  }
});

test('a late hang is detected on the exact drawing with no further desktop enumeration', async () => {
  let elapsed = 0;
  const input = {
    lookup: (id) => (assert.equal(id, target.id), target),
    raw: { responsive: () => elapsed !== 15000 && elapsed < 50000 },
  };
  assert.equal(await watch(input, file, target, async (ms) => { elapsed += ms; }), 'stalled');
  assert.equal(elapsed, 55000);
  for (const changed of [null, { ...target, pid: 20 }, { ...target, title: 'A different drawing' }, { ...target, minimized: true }]) {
    input.lookup = () => changed;
    input.raw.responsive = () => assert.fail('no ping to a different or hidden document');
    assert.equal(await watch(input, file, target, tick), 'finished');
  }
  input.lookup = () => target;
  input.raw.responsive = () => true;
  elapsed = 0;
  assert.equal(await watch(input, file, target, async (ms) => { elapsed += ms; }), 'finished');
  assert.equal(elapsed, 90000);
});

test('Stop before readiness, worker death and a timeout all leave the next drawing free to start', async (t) => {
  const { open, children, notes } = bridge(t, { timeout: 30 });
  const stop = new AbortController(), next = new AbortController();
  const first = open(file, stop.signal);
  stop.abort();
  assert.equal(await first, 'stopped');
  const second = open(file, next.signal);
  children[0].emit('message', 'ready');
  children[1].emit('error', new Error('lost'));
  assert.equal(await second, 'failed');
  assert.equal(await open(file, next.signal), 'timeout');
  children[2].emit('message', 'ready');
  assert.deepEqual(children.map((c) => [c.stops, c.messages]), [[1, []], [1, []], [1, []]]);
  assert.ok(!notes.some((line) => line.includes(file)));
});

test('a launch in progress cannot be repeated or revived after Stop', async (t) => {
  const { open, children } = bridge(t), first = new AbortController(), next = new AbortController();
  const active = open(file, first.signal, () => assert.fail('no stale notices'));
  children[0].emit('message', 'ready');
  children[0].emit('message', 'ready');
  assert.equal(await open(file, next.signal), 'pending');
  first.abort();
  assert.equal(await active, 'stopped');
  children[0].emit('message', 'opened');
  children[0].emit('message', 'stalled');
  assert.equal(await open(file, next.signal), 'pending');
  assert.equal(children.length, 1);
  assert.deepEqual(children[0].messages, [file]);
  assert.equal(children[0].stops, 1);
});

test('Stop, a new drawing and an account change retire only the matching late watch', async (t) => {
  const talk = Object.assign(new EventEmitter(), { stopped: new AbortController() });
  const { open, children } = bridge(t, { talk });
  const start = async () => {
    const active = open(file, new AbortController().signal, () => assert.fail('stale warning'));
    const child = children.at(-1);
    child.emit('message', 'ready');
    child.emit('message', 'opened');
    assert.equal(await active, 'opened');
    return child;
  };
  const one = await start(), two = await start();
  assert.equal(one.stops, 1);
  one.emit('message', 'stalled');
  assert.equal(two.stops, 0);
  talk.emit('account-changed');
  assert.equal(two.stops, 1);
  two.emit('message', 'stalled');
  const three = await start();
  talk.stopped.abort();
  assert.equal(three.stops, 1);
  three.emit('message', 'stalled');
});

test('real apple and lighthouse requests retain one verified file each and report a later hang only once', async (t) => {
  const b = await bench(t), messages = [];
  await b.talk.start({ voice: false });
  b.talk.on('caption', (message) => messages.push(message));
  b.studio.pictures = () => path.join(home, 'Pictures');
  b.studio.planner = {};
  b.agent.open = () => assert.fail('no generic opener or desktop mover');
  const { open, children } = bridge(t, { talk: b.talk, start: (child) => {
    if (children.length === 1) return child.emit('message', 'busy');
    child.emit('message', 'ready');
    child.emit('message', 'opened');
  } });
  b.studio.launchPaint = open;
  for (const [i, wish] of ['draw an apple in MS Paint', 'draw a lighthouse in Paint'].entries()) {
    const r = await b.studio.saidPaint(forPaint(wish), { direct: 'typed' });
    assert.equal(r.ok, i === 1);
    if (!i) assert.match(r.text, /isn’t responding/);
    assert.deepEqual(await fs.readFile(r.file), pngBytes(PNG));
    assert.deepEqual(children[i].messages, i ? [r.file] : []);
    assert.deepEqual(r.acts.map((a) => a.data), [r.file, r.file]);
    if (!i) continue;
    for (let n = 0; n < 2; n++) children[i].emit('message', 'stalled');
    const notices = messages.filter((m) => /stopped responding/.test(m.text));
    assert.equal(notices.length, 1);
    assert.equal(notices[0].voice, '');
    assert.deepEqual(notices[0].acts, r.acts);
  }
  assert.equal(b.fake.asked.length + b.requests.length, 0);
});

'use strict';
// Real skill and session dispatch. All destinations live in the disposable home.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { bench, PNG } = require('./art-bench');
const { forPaint } = require('../src/main/art/paint-said');
const { openDrawing, saveDrawing, pngBytes } = require('../src/main/art/paint-file');

const turn = () => new Promise(setImmediate);
const circle = 'draw a red circle in Paint';
async function drawing(t, options) {
  const b = await bench(t, options);
  const pictures = await fs.mkdtemp(path.join(home, 'Pictures', 'draw-'));
  const launches = [], events = [], captions = [];
  const untouched = () => assert.fail('a new drawing must not use the desktop');
  b.studio.pictures = () => pictures;
  b.studio.planner = {};
  b.studio.wide = untouched;
  Object.assign(b.input, { combo: untouched, click: untouched, stroke: untouched,
    front: () => launches.at(-1), listWindows: () => launches });
  b.agent.apps.launch = async ({ cmd: [exe, file] }) => {
    assert.equal(exe, 'mspaint.exe');
    launches.push({ id: 11, title: path.basename(file) + ' - Paint', exe, file });
  };
  b.talk.on('made', (r) => events.push(r));
  b.talk.on('caption', (r) => captions.push(r));
  const draw = (text, signal) => b.studio.saidPaint(forPaint(text), { direct: 'typed', signal });
  const submit = async (text, direct = 'typed') => {
    let result;
    await b.talk.submit(text, { direct, spoken: direct === 'spoken', onDrawing: (p) => (result = p) });
    assert.ok(result, text);
    return result;
  };
  return { ...b, launches, events, captions, pictures, draw, submit };
}

test('spoken and typed requests keep each no-save, offline and existing-canvas instruction', () => {
  const match = (text, expected) => assert.deepEqual(forPaint(text), expected, text);
  for (const text of [
    'Open Paint and draw an apple without saving it to disk or using AI',
    'Draw an apple in Paint, don’t use AI or save it',
    'Draw an apple in Paint, no API and no save',
    'Open Paint and draw an apple, do not save it and do not use OpenAI',
  ]) match(text, { wish: 'draw an apple', mouse: true, free: true });
  for (const how of ['strictly offline', 'without using the internet', 'with no AI', 'local only', 'locally', 'without using the cloud',
    'without uploading it to OpenAI', 'do not upload it', 'keep everything on this device', 'no model calls', 'without using any paid tools']) {
    match(circle + ' ' + how, { wish: 'draw a red circle', free: true });
  }
  for (const text of ['draw a circle in Paint on the existing canvas', 'draw a circle in the Paint window I already have open',
    'open paint and draw a circle on my existing canvas']) match(text, { wish: 'draw a circle', here: true });
  match('draw a circle in Paint but do not save it or use my mouse', { blocked: true });
  for (const text of ['draw a circle around this', 'draw a line under that text', 'what is a circle in Paint?', 'open Paint', 'paint a cat offline']) match(text, null);
});

test('ordinary offline shapes pass through the real session with no input, capture, model or filename in speech', async (t) => {
  const b = await drawing(t);
  const texts = [circle, 'open Paint and draw a blue square', 'draw a smiley face in MS Paint, offline'];
  for (const [i, text] of texts.entries()) {
    const r = await b.submit(text, i === 1 ? 'spoken' : 'typed');
    assert.ok(r.ok, r.text);
    await turn();
    const message = b.captions.find((c) => c.acts?.[0]?.data === r.file);
    assert.ok(message, text);
    assert.ok(message.text.includes(path.basename(r.file)));
    assert.ok(message.voice && !message.voice.includes(path.basename(r.file)));
    assert.equal(message.stock, false);
  }
  assert.equal(b.launches.length, texts.length);
  assert.equal(b.fake.asked.length + b.requests.length + b.questions.length, 0);
});

test('offline, unknown and conflicting instructions never fall back to a paid drawing or a new file', async (t) => {
  const b = await drawing(t);
  for (const text of ['Open Paint and draw a platypus locally', 'draw a platypus in Paint without saving it or using AI',
    'draw a cat in Paint but do not save it or use my mouse']) {
    const r = await b.submit(text);
    assert.ok(!r.ok && !r.ask && !r.none, text);
    assert.match(r.text, /offline|mouse/);
  }
  assert.equal(b.launches.length + b.fake.asked.length + b.requests.length, 0);
  assert.deepEqual(await fs.readdir(b.pictures), []);
});

test('a renderer still busy at Stop cannot save, launch, or clear a later answer', async (t) => {
  const b = await drawing(t);
  await b.talk.start({ voice: false });
  const began = Promise.withResolvers(), late = Promise.withResolvers(), picture = b.studio.easel.picture;
  b.studio.easel.picture = (_request, signal) => { began.resolve(signal); return late.promise; };
  const first = b.submit(circle);
  const signal = await began.promise;
  b.talk.stopEverything();
  await turn();
  assert.ok(signal.aborted);
  assert.equal(b.studio.job, null);
  assert.ok((await first).stopped);
  assert.deepEqual(await fs.readdir(b.pictures), []);
  b.studio.easel.picture = picture;
  const second = await b.submit('draw a blue square in Paint');
  assert.ok(second.ok, second.text);
  await turn();
  const n = b.captions.length;
  late.reject(new Error('stale reply'));
  await turn();
  assert.equal(b.captions.length, n);
  assert.equal(b.launches.length, 1);
  assert.deepEqual(await fs.readdir(path.dirname(second.file)), [path.basename(second.file)]);
});

test('a late approval or reference lookup cannot revive a stopped drawing', async (t) => {
  const b = await drawing(t);
  b.studio.inPaint = () => assert.fail('a stopped reference cannot take the mouse');
  for (const reference of [true, false]) {
    const began = Promise.withResolvers(), late = Promise.withResolvers(), controller = new AbortController();
    const blocked = (_action, signal) => { began.resolve(signal); return late.promise; };
    if (reference) b.studio.sources.find = blocked;
    else b.agent.vet = blocked;
    const result = b.draw(reference ? 'draw this picture in Paint' : circle, controller.signal);
    const signal = await began.promise;
    controller.abort();
    await turn();
    assert.ok(signal.aborted);
    assert.equal(b.studio.job, null);
    assert.ok((await result).stopped);
    late.resolve(reference ? { name: 'test', image: PNG } : { yes: true });
    await turn();
  }
  assert.equal(b.launches.length + b.b.made.length + b.fake.asked.length, 0);
  assert.deepEqual(await fs.readdir(b.pictures), []);
});

test('an already cancelled request cannot stop a newer drawing', async (t) => {
  const b = await drawing(t);
  const began = Promise.withResolvers(), later = Promise.withResolvers();
  b.studio.easel.picture = () => { began.resolve(); return later.promise; };
  const active = b.draw(circle);
  await began.promise;
  const job = b.studio.job;
  const stale = await b.draw('draw a blue square in Paint', AbortSignal.abort());
  assert.ok(stale.stopped);
  assert.equal(b.studio.job, job);
  assert.ok(!job.stop.signal.aborted);
  later.resolve(PNG);
  assert.ok((await active).ok);
  assert.equal(b.launches.length, 1);
});

test('stopping a stuck launch leaves exactly one completed PNG and no retry', async (t) => {
  const b = await drawing(t);
  const began = Promise.withResolvers(), late = Promise.withResolvers(), controller = new AbortController();
  let starts = 0;
  b.agent.open = (_name, { cmd }, signal) => { starts++; began.resolve([cmd[1], signal]); return late.promise; };
  const result = b.draw(circle, controller.signal);
  const [file, signal] = await began.promise;
  controller.abort();
  await turn();
  assert.ok(signal.aborted);
  assert.equal(b.studio.job, null);
  assert.ok((await result).stopped);
  late.resolve();
  await turn();
  assert.equal(starts, 1);
  assert.deepEqual(await fs.readdir(path.dirname(file)), [path.basename(file)]);
  assert.deepEqual(await fs.readFile(file), pngBytes(PNG));
});

test('launch timeout also covers a launcher that never settles', async () => {
  let starts = 0;
  const keepAlive = setTimeout(() => {}, 1200);
  try {
    await assert.rejects(openDrawing({ open: () => (starts++, new Promise(() => {})) }, 'drawing.png',
      new AbortController().signal, { timeout: 20 }), { name: 'TimeoutError' });
    assert.equal(starts, 1);
  } finally {
    clearTimeout(keepAlive);
  }
});

test('an invalid PNG or malformed verification sample is never published', async (t) => {
  const b = await drawing(t);
  const bytes = pngBytes(PNG);
  for (const malformed of [bytes.subarray(0, -1), Buffer.alloc(80), { bytes, sample: { width: 40, height: 30, data: new Uint8Array(4) } }]) {
    b.studio.easel.picture = async () => malformed;
    const r = await b.draw(circle);
    assert.equal(r.ok, false);
    assert.match(r.text, /check|PNG/);
  }
  assert.deepEqual(await fs.readdir(b.pictures), []);
  assert.equal(b.launches.length, 0);
});

test('a late board edit after Stop cannot replace a recovered drawing', async (t) => {
  const b = await drawing(t);
  b.studio.pictures = () => { throw Object.assign(new Error('no space'), { code: 'ENOSPC' }); };
  const failed = await b.draw(circle);
  assert.match(failed.text, /disk is full.*board/);
  assert.equal(b.b.item.image, PNG);
  const controller = new AbortController(), later = Promise.withResolvers();
  b.studio.easel.effect = () => later.promise;
  const edit = b.studio.follow({ kind: 'effect', effect: 'contrast', amount: 1.2 }, { signal: controller.signal });
  controller.abort();
  await turn();
  assert.equal(b.studio.job, null);
  assert.ok((await edit).stopped);
  later.resolve(PNG + '#stale');
  await turn();
  assert.equal(b.b.item.image, PNG);
  assert.equal(b.studio.now.versions.length, 1);
  assert.equal(b.launches.length, 0);
});

test('a Bob subfolder junction cannot redirect a PNG, while a redirected Pictures root works', async () => {
  const folder = await fs.mkdtemp(path.join(home, 'Pictures', 'folder-'));
  const other = await fs.mkdtemp(path.join(home, 'Pictures', 'other-'));
  const signal = new AbortController().signal;
  await fs.symlink(other, path.join(folder, 'Bob'), 'junction');
  await assert.rejects(saveDrawing(folder, 'Ada', PNG, signal));
  assert.deepEqual(await fs.readdir(other), []);
  const file = await saveDrawing(path.join(folder, 'Bob'), 'Árbol 🖍 ..\\script.exe', PNG, signal);
  assert.match(path.basename(file), /^Árbol script exe - [0-9a-f]+\.png$/);
  assert.deepEqual(await fs.readFile(file), pngBytes(PNG));
});

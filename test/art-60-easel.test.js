'use strict';
// The app's actual easel and planner queues with synthetic renderer events.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const art = require('../src/main/parts/art');

function fixture(t, extra = {}) {
  const listeners = {}, windows = [], sent = [];
  const part = art({
    talk: {}, agent: {}, settings: { key: () => '' }, parts: {},
    onQuit: (fn) => t.after(fn), listen: (_, key, fn) => (listeners[key] = fn),
    makeWindow: () => {
      const win = Object.assign(new EventEmitter(), { webContents: new EventEmitter(), isDestroyed: () => !!win.dead,
        destroy: () => { win.dead = true; win.emit('closed'); } });
      windows.push(win);
      return win;
    },
    send: (win, _channel, data) => { assert.equal(win.isDestroyed(), false); sent.push(data); },
    ...extra,
  });
  return { ...part, windows, sent, ready: listeners['canvas:easelready'], done: listeners['canvas:easeldone'] };
}

test('startup cancellation and main-frame load failure both release the queue immediately', async (t) => {
  const b = fixture(t), stop = new AbortController();
  const first = b.easel.picture({}, stop.signal);
  stop.abort();
  await assert.rejects(first, { name: 'AbortError' });
  assert.ok(b.windows[0].dead);
  const second = b.easel.picture({});
  b.windows[1].webContents.emit('did-fail-load', null, -1, '', '', true);
  await assert.rejects(second, /couldn’t load/);
  assert.ok(b.windows[1].dead);
  const third = b.easel.picture({});
  b.windows[0].webContents.emit('render-process-gone');
  b.windows[2].webContents.emit('did-fail-load', null, -1, '', '', false);
  b.ready();
  await new Promise(setImmediate);
  assert.equal(b.sent.length, 1);
  b.done({ job: b.sent[0].job, value: 'ok' });
  assert.equal(await third, 'ok');
});

test('cancelling one render never discards an unrelated request or accepts stale replies', async (t) => {
  const b = fixture(t), stop = new AbortController();
  const a = b.easel.read({ src: 'first' }, stop.signal), other = b.easel.picture({ src: 'second' });
  b.ready();
  await new Promise(setImmediate);
  assert.deepEqual(b.sent.map((m) => m.args.src), ['first', 'second']);
  stop.abort();
  await assert.rejects(a, { name: 'AbortError' });
  assert.equal(b.windows[0].isDestroyed(), false);
  b.done({ job: b.sent[0].job, value: 'stale' });
  b.done({ job: b.sent[1].job, value: 'current' });
  assert.equal(await other, 'current');
});

test('aborted trace worker cannot retire the next worker on exit', async (t) => {
  const b = fixture(t), stop = new AbortController();
  const data = new Uint8Array(48 * 36 * 4).fill(255);
  for (let y = 9; y < 27; y++) for (let x = 9; x < 39; x++) data.set([0, 0, 0], 4 * (y * 48 + x));
  const image = { width: 48, height: 36, data };
  const pending = b.trace(image, { size: 400 }, stop.signal);
  stop.abort();
  const next = b.trace(image, { size: 80 });
  await assert.rejects(pending, { name: 'AbortError' });
  assert.ok((await next).strokes.length);
});

test('Stop or a tab change during reference lookup prevents any later screen read', async (t) => {
  let title = 'Picture - Viewer', shots = 0;
  const controller = new AbortController();
  const input = { foreground: () => 4, foregroundTitle: () => title,
    area: () => ({ x: 1, y: 1, w: 200, h: 200 }),
    listWindows: () => [{ id: 4, front: true, exe: 'viewer', title: 'Picture - Viewer' }] };
  const eyes = { current() {}, physicalBounds: () => ({ x: 0, y: 0, width: 500, height: 500 }),
    full: async () => { shots++; title = 'Private browsing'; return Buffer.from('discard'); } };
  const b = fixture(t, { input, eyes });
  assert.ok((await b.sources.find({ kind: 'front' })).none);
  assert.equal(shots, 1);
  assert.ok((await b.sources.find({ kind: 'front' })).none);
  assert.equal(shots, 1);
  assert.equal(b.windows.length, 0, 'a stale capture never goes to the renderer');
  title = 'Picture - Viewer';
  b.sources.shown = async () => { controller.abort(); return null; };
  await assert.rejects(b.sources.find({ kind: 'front' }, controller.signal), { name: 'AbortError' });
  assert.equal(shots, 1);
});

test('a reference behind Paint must never bring a private window into view', async (t) => {
  const touched = [];
  const input = {
    foreground: () => 5, placement: () => ({ state: 'normal' }), area: () => ({ x: 0, y: 0, w: 480, h: 320 }),
    listWindows: () => [{ id: 5, front: true, exe: 'mspaint', title: 'Untitled - Paint' },
      { id: 6, exe: 'browser', title: 'Private browsing' }],
  };
  const eyes = { current() {}, physicalBounds: () => ({ x: 0, y: 0, width: 900, height: 500 }),
    full: async () => touched.push('capture') };
  const b = fixture(t, { input, eyes, agent: { bring: async () => touched.push('bring') } });
  const result = await b.sources.find({ kind: 'front', paint: true });
  assert.ok(result.none);
  assert.match(result.text, /private/);
  assert.deepEqual(touched, []);
});

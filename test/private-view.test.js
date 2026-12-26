'use strict';
// Private Home pages during unrelated work. No Electron window or native reader.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { protect, isProtected } = require('../src/main/private-view');
const { Uia } = require('../src/main/uia');
const { Agent } = require('../src/main/agent');
const { wordsInFront } = require('../src/main/check');
const { inWords } = require('../src/main/worded');

function home(id = 37, width = 8) {
  const handle = Buffer.alloc(width);
  if (width === 8) handle.writeBigUInt64LE(BigInt(id));
  else handle.writeUInt32LE(id);
  return Object.assign(new EventEmitter(), {
    calls: [], getNativeWindowHandle: () => handle, isDestroyed() { return this.gone; },
    setContentProtection(on) { this.calls.push(on); },
  });
}

// Exercise the real request boundary. Calling the constructor would start
// live workers on Windows, so supply the worker and the native functions here.
function reader() {
  const u = Object.assign(Object.create(Uia.prototype), {
    ready: true, front: 37, next: 1, pending: new Map(), changed: () => 0, asked: [], scans: [],
    desk: {
      foreground: () => u.front, windowAt: (x) => x < 20 ? 37n : 42,
      windowInfo: () => ({ x: 0, y: 0, width: 400, height: 300, scale: 1 }),
      exeOfWindow: () => 'app', popupsOver: (id) => (u.scans.push(id), [37, 51]),
    },
    worker: {
      postMessage(m) {
        u.asked.push(m);
        const row = { type: 50000, name: 'Button', x: 100, y: 50, w: 60, h: 24 };
        queueMicrotask(() => u.pending.get(m.id).answer(m.kind === 'text' ? 'Document' : m.kind === 'outline' ? [row] : row));
      },
    },
  });
  u.scout = u.lister = u;
  return u;
}

test('overlapping Home pages keep one native window private until the final release', (t) => {
  const win = home(), away = home(42, 4), camera = protect(win), table = protect(win), other = protect(away);
  t.after(() => { camera(); table(); other(); });
  assert.ok(isProtected(37) && isProtected(37n) && isProtected('37') && isProtected(42));
  assert.ok(!isProtected(38));
  camera();
  camera();
  assert.ok(isProtected(37));
  assert.deepEqual(win.calls, [true]);
  table();
  table();
  assert.deepEqual(win.calls, [true, false]);
  assert.ok(!isProtected(37) && isProtected(42));
  away.gone = true;
  away.emit('closed');
  assert.ok(!isProtected(42), 'a new window can reuse the native handle');
  other();
  assert.deepEqual(away.calls, [true]);
});

test('no worker reads, popup scans, cached controls or named searches on a protected window', async (t) => {
  const u = reader(), win = home();
  u.seen = u.numbered = { hwnd: 37 };
  const leave = protect(win);
  t.after(leave);
  assert.equal(u.seen, null);
  assert.equal(u.numbered, null);
  assert.equal(await u.text(37n), '');
  assert.equal(await u.outline(37), null);
  assert.equal(await u.surroundings(37), null);
  assert.equal(await u.level(37), null);
  assert.equal(await u.find(37, ['Button']), null);
  assert.deepEqual(await u.called(37, ['Button']), []);
  assert.deepEqual(await u.links(37, []), []);
  assert.deepEqual(u.scans, []);
  assert.deepEqual(u.asked, []);
  assert.equal(await u.text(42), 'Document');
  assert.equal((await u.outline(42)).items[0].name, 'Button');
  assert.deepEqual(u.asked.at(-1).popups, [51]);
  assert.deepEqual(u.layers(42), [51, 42]);
  leave();
  assert.equal(u.numbered, null);
  assert.equal(u.seen.hwnd, 42);
  assert.equal(await u.text(37), 'Document');
  assert.equal((await u.outline(37)).items[0].name, 'Button');
});

test('focus and point reads follow the actual target, including after queueing', async (t) => {
  const u = reader();
  t.after(protect(home()));
  assert.equal(await u.focused({ value: true }), null);
  assert.equal(await u.focusedIsPassword(), true);
  assert.equal(await u.selection(42), null, 'the supplied title is not the selection owner');
  assert.equal(await u.behind(), null);
  assert.equal(await u.at(10, 10), null);
  assert.deepEqual(u.asked, []);
  u.front = 42;
  assert.equal((await u.focused()).name, 'Button');
  assert.equal((await u.at(30, 10)).name, 'Button');
  assert.deepEqual(u.asked.at(-1).excluded, ['37']);
  const { pretend } = require('./pretend-uia');
  const job = { kind: 'point', x: 10, y: 10 };
  assert.ok(pretend.ask(job));
  assert.equal(pretend.ask({ ...job, excluded: ['1'] }), null);
});

test('a short visit discards late answers for Home while a different window can finish', async () => {
  const u = reader(), win = home();
  const text = u.text(37), list = u.takeOutline(37, 20), another = u.text(42);
  assert.equal(u.asked.length, 3);
  protect(win)();
  assert.equal(await text, '');
  assert.equal(await list, null);
  assert.ok(!u.seen);
  assert.equal(await another, 'Document');
});

test('checks, descriptions and clipboard selection skip private Home even with alternate readers', async (t) => {
  const win = home(), leave = protect(win), calls = [];
  t.after(leave);
  const agent = {
    input: { foreground: () => 37, combo: () => calls.push('key') },
    front: () => ({}), steady: () => () => {}, ownUp() {},
    clip: { take: () => calls.push('clipboard') },
    uia: {
      focusedIsPassword: () => calls.push('password'),
      text: () => (calls.push('text'), 'Document'),
      outline: () => calls.push('outline'),
    },
  };
  assert.equal(await wordsInFront(agent), '');
  assert.equal(await inWords(agent), '');
  await assert.rejects(Agent.prototype.read.call(agent, { part: 1 }, {}), /private/);
  await assert.rejects(Agent.prototype.copyAll.call(agent, '', true), /private/);
  assert.deepEqual(calls, []);
  leave();
  agent.uia.focusedIsPassword = () => false;
  assert.equal(await wordsInFront(agent), 'Document');
  agent.clip.take = async (copy) => {
    const close = protect(win);
    try { await copy(); } finally { close(); }
  };
  await assert.rejects(Agent.prototype.copyAll.call(agent, '', true), /private/);
  assert.deepEqual(calls, ['text']);
});

test('a new private page retires the previous page of a long model read', async () => {
  const agent = {
    input: { foreground: () => 37 }, front: () => ({}),
    uia: { text: () => 'Example '.repeat(1000) },
  };
  const batch = { signal: new AbortController().signal, notes: [] };
  await Agent.prototype.read.call(agent, { part: 1 }, batch);
  assert.equal(batch.notes.length, 1);
  protect(home())();
  await assert.rejects(Agent.prototype.read.call(agent, { part: 2 }, batch), /private/);
  assert.equal(batch.notes.length, 1);
  assert.equal(agent.lastRead, null);
});

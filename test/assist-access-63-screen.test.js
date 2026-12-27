'use strict';
// Real Screen acquisition and invalidation with synthetic displays, IPC and
// window metadata. No native library, desktop capture or helper is started.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const Module = require('node:module');
const { broker } = require('../src/main/assist-access/broker');
const displays = [
  { id: 1, bounds: { x: 0, y: 0, width: 1280, height: 720 }, scaleFactor: 1 },
  { id: 2, bounds: { x: -1280, y: 0, width: 1280, height: 720 }, scaleFactor: 1 },
];
const screen = { getAllDisplays: () => [...displays], getPrimaryDisplay: () => displays[0], dipToScreenRect: (_, r) => r };
const ipcMain = new EventEmitter(), desktopCapturer = {};
const load = Module._load;
let Screen;
try {
  Module._load = function (id, ...rest) {
    return id === 'electron' ? { screen, ipcMain, desktopCapturer } : load.call(this, id, ...rest);
  };
  ({ Screen } = require('../src/main/screen'));
} finally { Module._load = load; }
const paused = { code: 'SCREEN_PAUSED' };

function desktop(t) {
  const eyes = new Screen(), calls = [];
  const env = { ids: [7, 12], rect: { x: -300, y: 10, w: 300, h: 200 }, guarded: true };
  const sender = {
    send(channel, { id, method }) {
      calls.push(method);
      if (!id) return;
      const reply = () => ipcMain.emit('capture:reply', { sender }, { id, ok: true, value: { bytes: Buffer.from('frame') } });
      if (env.delay === method) env.reply = reply;
      else queueMicrotask(reply);
    },
  };
  desktopCapturer.getSources = async ({ thumbnailSize }) => {
    calls.push(thumbnailSize.width ? 'thumbnail' : 'sources');
    if (env.wait) await env.wait;
    return displays.map(({ id }) => ({ id: 'screen:' + id, display_id: String(id), thumbnail: { isEmpty: () => false } }));
  };
  eyes.attach({ webContents: sender, isDestroyed: () => false });
  eyes.covered = () => !!env.game;
  const agent = Object.assign(new EventEmitter(), { screen: eyes });
  const input = { raw: { frame: (id) => id === 12 ? env.rect : null } };
  const native = {
    candidate: () => null,
    protectedWindow: (id = 7) => id === 12 ? env.guarded : false,
    visibleWindows: () => env.ids,
  };
  broker({ agent, talk: new EventEmitter(), input }, native);
  t.after(async () => { await eyes.release(); ipcMain.removeAllListeners(); });
  return { env, eyes, agent, calls, native };
}

test('a protected background window blocks its own physical display and all-display thumbnails', async (t) => {
  const { env, eyes, agent, calls } = desktop(t);
  assert.equal(agent.assistPrivate(), false);
  assert.equal(agent.assistPrivate(12), true);
  await assert.rejects(eyes.ensure(displays[1]), paused);
  await assert.rejects(eyes.still(displays[0]), paused);
  assert.deepEqual(calls, []);
  await eyes.ensure(displays[0]);
  assert.equal(eyes.live, 1);
  env.rect.x++; // A single pixel now overlaps the previously safe stream.
  await assert.rejects(eyes.grab(), paused);
  assert.equal(eyes.live, null);
  assert.deepEqual(calls, ['sources', 'open', 'close']);
  env.ids = [7];
  await eyes.still();
  env.game = true;
  await assert.rejects(eyes.ensure(), paused);
  env.game = false;
  eyes.locked = true;
  await assert.rejects(eyes.ensure(), paused);
  assert.deepEqual(calls, ['sources', 'open', 'close', 'thumbnail']);
});

test('unknown enumeration, identity, frame or display geometry blocks acquisition', async (t) => {
  const { env, eyes, calls, native } = desktop(t);
  for (const ids of [null, [], [7, NaN]]) {
    env.ids = ids;
    await assert.rejects(eyes.still(), paused);
    await assert.rejects(eyes.ensure(), paused);
  }
  env.ids = [7, 12];
  env.guarded = undefined;
  await assert.rejects(eyes.ensure(), paused);
  env.guarded = true;
  for (const rect of [null, { x: 1, y: 1, w: 0, h: 1 }, { x: NaN, y: 1, w: 1, h: 1 }]) {
    env.rect = rect;
    await assert.rejects(eyes.ensure(), paused);
  }
  env.ids = [7];
  await assert.rejects(eyes.ensure({ id: 1, bounds: {} }), paused);
  native.visibleWindows = () => { throw Error('window scan interrupted'); };
  await assert.rejects(eyes.full(), paused);
  assert.deepEqual(calls, []);
});

test('a protected window appearing mid-capture invalidates a thumbnail and an in-flight live frame', async (t) => {
  const { env, eyes, calls } = desktop(t);
  env.ids = [7];
  let unblock;
  env.wait = new Promise((resolve) => { unblock = resolve; });
  const thumbnail = eyes.still();
  env.ids.push(12);
  unblock();
  await assert.rejects(thumbnail, paused);
  env.delay = 'frame';
  const frame = eyes.grab();
  await new Promise(setImmediate);
  env.rect.x = 50;
  env.reply();
  await assert.rejects(frame, paused);
  assert.equal(eyes.live, null);
  assert.deepEqual(calls, ['thumbnail', 'sources', 'open', 'frame', 'close']);
});

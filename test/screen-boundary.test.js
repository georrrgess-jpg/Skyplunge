'use strict';
// Exercise the real capture protocol with synthetic displays and IPC only.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const Module = require('node:module');
const display = { id: 7, bounds: { x: 0, y: 0, width: 1280, height: 720 }, scaleFactor: 1 };
const screen = { getAllDisplays: () => [display], getPrimaryDisplay: () => display, dipToScreenRect: (_, r) => r };
const ipcMain = new EventEmitter(), desktopCapturer = {};
const load = Module._load;
let Screen;
try {
  Module._load = function (id, ...rest) {
    return id === 'electron' ? { screen, ipcMain, desktopCapturer } : load.call(this, id, ...rest);
  };
  ({ Screen } = require('../src/main/screen'));
} finally {
  Module._load = load;
}
const paused = { code: 'SCREEN_PAUSED' };

function desktop(t) {
  const eyes = new Screen(), calls = [];
  const state = { eyes, calls, game: false };
  const thumbnail = { isEmpty: () => false, toJPEG: () => Buffer.from('still'), toPNG: () => Buffer.from('still') };
  const sender = {
    send(channel, { id, method }) {
      calls.push(method);
      if (!id) return;
      const reply = () => ipcMain.emit('capture:reply', { sender }, { id, ok: true, value: { bytes: Buffer.from('frame') } });
      if (method === state.delay) state.reply = reply;
      else queueMicrotask(reply);
    },
  };
  desktopCapturer.getSources = async ({ thumbnailSize }) => {
    calls.push(thumbnailSize.width ? 'thumbnail' : 'sources');
    if (state.wait) await state.wait;
    return [{ id: 'screen:7', display_id: '7', thumbnail }];
  };
  eyes.attach({ webContents: sender, isDestroyed: () => false });
  eyes.blocked = () => state.game;
  t.after(async () => {
    await eyes.release();
    ipcMain.removeAllListeners();
  });
  return state;
}

test('a recognized game blocks starting a stream, still fallback, saved frames and look-ahead', async (t) => {
  const d = desktop(t), { eyes } = d;
  d.game = true;
  for (const read of [() => eyes.ensure(), () => eyes.full(), () => eyes.grab(), () => eyes.still(),
    () => eyes.crop({ h: 30, w: 30 }, {}), () => eyes.part({ frame: 1 }, {})]) await assert.rejects(read(), paused);
  assert.equal(await eyes.look(), undefined);
  eyes.prepare();
  assert.deepEqual(d.calls, []);
  d.game = false;
  assert.match((await eyes.grab()).dataUrl, /^data:image\/jpeg;base64,/);
  assert.deepEqual(d.calls, ['sources', 'open', 'frame']);
});

test('switching to a game while a frame is being encoded closes the stream without trying another source', async (t) => {
  const d = desktop(t);
  d.delay = 'frame';
  const reading = d.eyes.grab();
  await new Promise(setImmediate);
  d.game = true;
  d.reply();
  await assert.rejects(reading, paused);
  assert.deepEqual(d.calls, ['sources', 'open', 'frame', 'close']);
  assert.equal(d.eyes.live, null);
  d.game = false;
  await d.eyes.ensure();
  assert.equal(d.eyes.live, display.id);
});

test('a delayed stream cannot come back after a focus break, even on the original desktop', async (t) => {
  const d = desktop(t);
  d.delay = 'open';
  const opening = d.eyes.full();
  await new Promise(setImmediate);
  await d.eyes.release();
  d.reply();
  await assert.rejects(opening, paused);
  assert.equal(d.eyes.live, null);
  assert.deepEqual(d.calls, ['sources', 'open', 'close']);
});

test('an outstanding thumbnail is discarded on focus change', async (t) => {
  const d = desktop(t);
  let finish;
  d.wait = new Promise((resolve) => { finish = resolve; });
  const thumbnail = d.eyes.still();
  d.game = true;
  finish();
  await assert.rejects(thumbnail, paused);
  assert.deepEqual(d.calls, ['thumbnail']);
});

test('a background game protects its own monitor and vetoes desktops-wide thumbnail fallback', async (t) => {
  const d = desktop(t);
  const { gameDisplay } = require('../src/main/game-display');
  const w = { id: 91, className: 'UnityWndClass', title: '', front: false };
  const rect = { x: -1280, y: 0, w: 1280, h: 720 };
  d.eyes.covered = gameDisplay({ listWindows: (all) => all ? [w] : [], frame: () => rect }, () => false);
  await d.eyes.ensure();
  await assert.rejects(d.eyes.still(), paused);
  assert.ok(!d.calls.includes('thumbnail'));
  rect.x = -1200; // just a sliver across the edge now
  await assert.rejects(d.eyes.grab(), paused);
  assert.equal(d.eyes.live, null);
  w.minimized = true;
  await d.eyes.still();
  assert.equal(d.calls.filter((x) => x === 'thumbnail').length, 1);
});

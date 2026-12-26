'use strict';
// When Bob speaks and when he is quiet, in the real main.js with a stand-in for Electron.
require('./own-home');
const Module = require('node:module');
const EventEmitter = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-main-'));
Object.assign(process.env, { BOB_USER_DATA: dir, BOB_OPENAI_KEY: 'k', BOB_API_BASE: 'ws://127.0.0.1:1', BOB_TEST: __filename });

/** Something that can be called, made with `new` and asked for anything, and does nothing. */
const nothing = (known = {}) => new Proxy(function () {}, {
  get: (_, k) => (k in known ? known[k] : k === 'then' || typeof k === 'symbol' ? undefined : nothing()),
  set: (_, k, v) => ((known[k] = v), true),
  apply: () => nothing(),
  construct: () => nothing({ isDestroyed: () => false, isFocused: () => true, webContents: nothing() }),
});
const box = { x: 0, y: 0, width: 1920, height: 1080 };
const display = { id: 1, bounds: box, workArea: box, workAreaSize: { width: 1920, height: 1080 }, scaleFactor: 1 };
/** His windows: what they load, what is sent to them, and what they send. */
const pages = [], ipc = new EventEmitter().setMaxListeners(0);
const BrowserWindow = new Proxy(function () {}, {
  get: () => () => [],
  construct: () => {
    const events = new EventEmitter(), page = { events, sent: [], loads: 0 };
    page.contents = nothing({ on: (...a) => events.on(...a), listenerCount: (n) => events.listenerCount(n), send: (channel, data) => page.sent.push({ channel, data }), reload: () => page.loads++ });
    pages.push(page);
    return nothing({ isDestroyed: () => false, isFocused: () => true, webContents: page.contents, loadURL: async (u) => ((page.url = u), page.loads++) });
  },
});
const pageOf = (name) => pages.find((p) => p.url === `bob://app/${name}.html`);
const electron = nothing({
  BrowserWindow, ipcMain: nothing({ on: (...a) => ipc.on(...a), handle() {} }),
  app: nothing({ isPackaged: false, getPath: () => dir, requestSingleInstanceLock: () => true, whenReady: async () => {}, getLocaleCountryCode: () => 'CA', getPreferredSystemLanguages: () => ['en-CA'] }),
  screen: nothing({ getAllDisplays: () => [display], getPrimaryDisplay: () => display, getDisplayNearestPoint: () => display, getCursorScreenPoint: () => ({ x: 5, y: 900 }) }),
  Notification: nothing({ isSupported: () => false }),
  powerMonitor: nothing({ getSystemIdleTime: () => 0 }),
});

let begun;
const bob = new Promise((resolve) => (begun = resolve));
module.exports = (api) => begun(api); // main.js calls this as its test script

const load = Module._load;
Module._load = function (name, ...rest) {
  return name === 'electron' ? electron : load.call(this, name, ...rest);
};
const { setTimeout: lasting } = global, pause = (ms) => new Promise((r) => lasting(r, ms));
for (const name of ['setInterval', 'setTimeout']) {
  const timer = global[name];
  global[name] = (...args) => timer(...args).unref(); // what Bob watches and waits for must not keep the test alive
}
const EVENTS = ['uncaughtException', 'unhandledRejection'], heard = () => Object.fromEntries(EVENTS.map((e) => [e, process.listeners(e)])), before = heard();
require('../src/main/main');
const after = heard(), own = (event) => after[event].filter((f) => !before[event].includes(f)); // Node's own test runner listens to them as well, from the first test on

test('a slip that nobody waited for does not stop the job in hand, and is not told over and over', async (t) => {
  const { talk, agent, wake, rest } = await bob, stopped = [], fall = (event, words) => own(event).forEach((f) => f(new Error(words)));
  const { stopEverything } = talk;
  t.after(() => ((talk.stopEverything = stopEverything), (agent.running = false), rest()));
  talk.stopEverything = () => stopped.push(1);
  wake({ quiet: true }).catch(() => {});
  agent.running = true;
  fall('unhandledRejection', 'a picture did not come');
  assert.equal(stopped.length, 0);
  fall('uncaughtException', 'something really fell over');
  assert.equal(stopped.length, 1, 'that is another matter');
  agent.running = false;
  talk.setState('thinking', 'Thinking');
  fall('unhandledRejection', 'the answer did not come');
  assert.equal(talk.state, 'ready', 'or he would seem to be thinking for ever');
});

test('a page that goes down in the middle of something leaves nothing hanging', async (t) => {
  const { talk, agent, speaker, wake, rest } = await bob, ears = pageOf('capture'), bar = pageOf('island');
  t.after(() => ((agent.approval = null), rest()));
  wake().catch(() => {});
  talk.speechStart();
  assert.equal(talk.speaking, true);
  const was = ears.loads;
  ears.events.emit('render-process-gone', {}, { reason: 'crashed' });
  assert.equal(talk.speaking, false, 'or he would wait for the end of the sentence for ever');
  for (let i = 0; i < 100 && ears.loads === was; i++) await pause(10);
  assert.equal(ears.loads, was + 1);

  agent.approval = { id: 7, question: 'Send it?' };
  speaker.playing = true;
  bar.events.emit('render-process-gone', {}, { reason: 'oom' });
  assert.equal(speaker.playing, false);
  bar.sent.length = 0;
  ipc.emit('island:ready', { sender: bar.contents });
  assert.deepEqual(bar.sent.find((m) => m.channel === 'approval')?.data, { id: 7, question: 'Send it?' }, 'he still waits for the answer, so it has to be seen');
});

test('Bob speaks when a task got him up, and is quiet again as soon as somebody types', async (t) => {
  const { speaker, wake, rest, setTyping, talk, agent, input } = await bob;
  t.after(() => {
    rest();
    speaker.rest();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  assert.equal(speaker.mode(), 'natural', 'while he rests, a reminder is spoken');
  wake({ quiet: true }).catch(() => {}); // there is nobody to connect to
  assert.ok(talk.active);
  assert.equal(speaker.mode(), 'natural', 'nobody is typing, so what he does for a task is told out loud');
  setTyping(true);
  assert.equal(speaker.mode(), 'off');
  setTyping(false);
  assert.equal(speaker.mode(), 'off', 'the answer to what was typed');
  rest();
  wake().catch(() => {});
  let front = null, ready = null;
  const { prepare } = agent, { focusOwn } = input;
  input.focusOwn = () => (front = 'his own bar');
  agent.prepare = () => (ready = front || 'their window');
  setTyping(true);
  Object.assign(agent, { prepare }), Object.assign(input, { focusOwn });
  assert.equal(speaker.mode(), 'natural', 'they talk to him, and only type this once');
  assert.equal(ready, 'their window', 'he gets ready for a request, by the window they were in');
});

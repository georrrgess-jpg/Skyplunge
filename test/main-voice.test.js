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
    const events = new EventEmitter(), page = { events, sent: [], loads: 0, clicks: [], gone: false };
    page.contents = nothing({ on: (...a) => events.on(...a), listenerCount: (n) => events.listenerCount(n), send: (channel, data) => page.sent.push({ channel, data }), reload: () => page.loads++ });
    pages.push(page);
    return nothing({ isDestroyed: () => page.gone, isFocused: () => true, getBounds: () => box, setIgnoreMouseEvents: (on) => page.clicks.push(on), webContents: page.contents, loadURL: async (u) => ((page.url = u), page.loads++) });
  },
});
const pageOf = (name) => pages.find((p) => p.url === `bob://app/${name}.html`);
const handled = new Map(), registered = new Set();
const electron = nothing({
  BrowserWindow, ipcMain: nothing({ on: (...a) => ipc.on(...a), handle: (channel, fn) => handled.set(channel, fn) }),
  globalShortcut: nothing({ register: (key) => !!registered.add(key), unregister: (key) => registered.delete(key) }),
  app: nothing({ isPackaged: false, getPath: () => dir, requestSingleInstanceLock: () => true, whenReady: async () => {}, getLocaleCountryCode: () => 'CA', getPreferredSystemLanguages: () => ['en-CA'] }),
  screen: nothing({ getAllDisplays: () => [display], getPrimaryDisplay: () => display, getDisplayNearestPoint: () => display, getCursorScreenPoint: () => ({ x: 5, y: 900 }) }),
  Notification: nothing({ isSupported: () => false }),
  powerMonitor: nothing({ getSystemIdleTime: () => 0 }),
});

let begun;
const bob = new Promise((resolve) => (begun = resolve));
module.exports = (api) => begun(api); // main.js calls this as its test script

// Never read or focus the test runner's real desktop. In particular a game or a
// full-screen editor on the host must not affect the ordinary voice-mode case.
const editor = { id: 41, title: 'Sample document', exe: 'notepad', front: true };
const frame = () => ({ x: 5, y: 5, w: 750, h: 550 });
const desktop = {
  foreground: () => editor.id, frontWindow: () => editor, listWindows: () => [editor],
  titleOf: () => editor.title, exeOfWindow: () => editor.exe, focusWindow: () => true,
  frame, area: frame, windowInfo: () => ({ x: 5, y: 5, width: 750, height: 550, scale: 1 }), monitorAt: () => ({ x: 0, y: 0, w: 1920, h: 1080 }),
  cursor: () => ({ x: 0, y: 0 }), windowAt: () => 0, ownWindow: () => false,
  escapeDown: () => false, anyKeyDown: () => false,
};
const load = Module._load, inputModule = require.resolve('../src/main/input');
Module._load = function (name, ...rest) {
  if (rest[0]?.filename === inputModule && (name === './win32' || name === './linux')) return desktop;
  return name === 'electron' ? electron : load.call(this, name, ...rest);
};
const { setTimeout: lasting } = global, pause = (ms) => new Promise((r) => lasting(r, ms));
for (const name of ['setInterval', 'setTimeout']) {
  const timer = global[name];
  global[name] = (...args) => timer(...args).unref(); // what Bob watches and waits for must not keep the test alive
}
const EVENTS = ['uncaughtException', 'unhandledRejection'], heard = () => Object.fromEntries(EVENTS.map((e) => [e, process.listeners(e)])), before = heard();
// This case exercises voice mode on a PC with audible speakers, independent of the host's volume.
require('../src/main/uia').Uia.prototype.sound = async () => ({ muted: false, level: 50 });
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

test('a bar that crashed while somebody typed in it gives the keyboard back and lets clicks through', async (t) => {
  const { talk, wake, rest, setTyping, input } = await bob, bar = pageOf('island'), { focusOwn } = input;
  t.after(() => ((input.focusOwn = focusOwn), rest()));
  input.focusOwn = () => {};
  wake().catch(() => {});
  setTyping(true);
  ipc.emit('island:rect', { sender: bar.contents }, { x: 0, y: 0, width: 600, height: 500 });
  bar.clicks.length = 0;
  bar.sent.length = 0;
  bar.events.emit('render-process-gone', {}, { reason: 'crashed' });
  assert.equal(bar.sent.findLast((m) => m.channel === 'mode').data.typing, false);
  assert.equal(bar.clicks.at(-1), true, 'the mouse goes to what lies below');
  assert.ok(talk.active, 'what they are at with him goes on');
});

test('his eyes are told of the pointer when it moves, not twenty times a second', async (t) => {
  const { wake, rest } = await bob, bar = pageOf('island'), at = electron.screen.getCursorScreenPoint;
  t.after(() => ((electron.screen.getCursorScreenPoint = at), rest()));
  ipc.emit('island:ready', { sender: bar.contents });
  ipc.emit('island:rect', { sender: bar.contents }, { x: 0, y: 0, width: 600, height: 40 });
  wake().catch(() => {});
  const looks = () => bar.sent.filter((m) => m.channel === 'look').length;
  await pause(700);
  const first = looks();
  assert.ok(first >= 1);
  await pause(400);
  assert.equal(looks(), first);
  electron.screen.getCursorScreenPoint = () => ({ x: 300, y: 700 });
  await pause(300);
  assert.equal(looks(), first + 1);
});

test('only his own window over the screen can say that it is ready, and what comes late for a closed one does no harm', async () => {
  const { input, talk } = await bob, over = pageOf('overlay');
  over.sent.length = 0;
  ipc.emit('overlay:ready', { sender: pageOf('island').contents });
  assert.equal(over.sent.length, 0);
  ipc.emit('overlay:ready', { sender: over.contents });
  assert.equal(over.sent[0].channel, 'settings');
  over.gone = pageOf('island').gone = true;
  try {
    over.sent.length = 0;
    input.emit('glide', { x: 1, y: 1, ms: 5 });
    input.emit('click', { x: 1, y: 1 });
    talk.emit('draw', { op: 'dot', shot: { w: 100, h: 100, displayId: 1 }, x: 1, y: 1 });
    ipc.emit('island:menu', { sender: pageOf('island').contents }, {});
    assert.equal(over.sent.length, 0);
  } finally {
    over.gone = pageOf('island').gone = false;
  }
});

test('a program that is no game gets its keyboard back the sure way', { skip: process.platform !== 'win32' }, async (t) => {
  const { input } = await bob, { raw } = input, calls = [];
  const saved = { foreground: raw.foreground, focusWindow: raw.focusWindow };
  t.after(() => Object.assign(raw, saved));
  Object.assign(raw, { foreground: () => 66, focusWindow: (to, how) => (calls.push([to, how?.keys]), true) });
  input.focusWindow(70);
  assert.deepEqual(calls, [[70, undefined]], 'Windows may turn down a request that comes without a key');
  assert.equal(input.gentle(70), undefined);
});

test('the keyboard route to a competitive game sends no keys, pictures, Windows speech or live audio', { skip: process.platform !== 'win32' }, async (t) => {
  const { talk, input, speaker, wake, rest, eyes, setTyping, parts } = await bob;
  const { raw } = input, bar = pageOf('island'), calls = [], submitted = [];
  const game = { id: 65, front: true, exe: 'cs2', title: 'Counter-Strike' };
  const saved = { foreground: raw.foreground, frontWindow: raw.frontWindow, focusWindow: raw.focusWindow, listWindows: raw.listWindows, exeOfWindow: raw.exeOfWindow, titleOf: raw.titleOf };
  const submit = talk.submit;
  let id = game.id;
  Object.assign(raw, {
    foreground: () => id,
    frontWindow: () => id === game.id ? game : { id, front: true, title: 'Bob', exe: 'bob' },
    listWindows: () => [game],
    exeOfWindow: (of) => of === game.id ? game.exe : 'bob',
    titleOf: (of) => of === game.id ? game.title : 'Bob',
    focusWindow: (to, how) => { calls.push(how?.keys); id = to; return true; },
  });
  talk.submit = function (...args) {
    submitted.push(args);
    return submit.apply(this, args);
  };
  t.after(() => {
    rest();
    talk.submit = submit;
    Object.assign(raw, saved);
  });
  wake().catch(() => {});
  assert.ok(parts.sidekick.isGame());
  assert.ok(eyes.blocked());
  bar.sent.length = 0;
  setTyping(true);
  id = 66; // the keyboard now belongs to Bob
  assert.ok(speaker.muted());
  assert.ok(eyes.blocked());
  const request = { text: 'Weak spot?', direct: 'typed' };
  ipc.emit('island:submit', { sender: pageOf('capture').contents }, request);
  assert.equal(submitted.length, 0);
  ipc.emit('island:submit', { sender: bar.contents }, request);
  assert.deepEqual(submitted, [['Weak spot?', { direct: 'typed' }]]);
  assert.equal(id, game.id);
  assert.ok(calls.length > 0 && calls.every((keys) => keys === false));
  assert.ok(bar.sent.some((m) => m.channel === 'caption' && /competitive/i.test(m.data.text)));
  speaker.play({ id: 'live' }, Buffer.alloc(20));
  speaker.say('An unrelated response.', { as: 'windows' });
  speaker.useWindows('A late response.');
  assert.equal(bar.sent.some((m) => m.channel === 'voice' && ['windows', 'audio'].includes(m.data.op)), false);
  await assert.rejects(eyes.grab(), { code: 'SCREEN_PAUSED' });
  id = 66;
  assert.equal(speaker.muted(), false);
});

test('a failed Settings write leaves the original shortcut registered and does not change the live budget', async (t) => {
  const { home, settings, agent } = await bob;
  const change = handled.get('settings:set'), prior = settings.get('shortcut'), limit = agent.limit;
  const next = 'Control+Shift+9';
  assert.ok(registered.has(prior));
  t.mock.method(settings, 'save', () => { throw Error('disk full'); });
  const result = change({ sender: home.window().webContents }, { shortcut: next, budget: 123 });
  assert.match(result.error, /save/);
  assert.ok(registered.has(prior));
  assert.ok(!registered.has(next));
  assert.equal(settings.get('shortcut'), prior);
  assert.equal(agent.limit, limit);
});

test('the cheapest way for today can be chosen at rest, closes an opening live line, respects a voice that is off and lasts the day', async (t) => {
  const { settings, home, talk, speaker, wake, rest, setTyping, agent } = await bob;
  const original = settings.values, limit = agent.limit, offUntil = speaker.offUntil;
  const requests = [], local = [];
  t.mock.method(speaker, 'ready', async () => ({ send:(text) => requests.push(JSON.parse(text).type) }));
  t.mock.method(speaker, 'useWindows', (line) => local.push(line));
  speaker.offUntil = 0;
  settings.values = { ...original, pace:'careful', voice:'natural', listening:'live', conversation:'natural' };
  t.after(() => { rest(); settings.forToday(''); settings.values = original; speaker.offUntil = offUntil; });
  const change = async (on) => home.ask('coach', 'level', { level: on ? 'cheapest' : '', only: true });
  const armed = await change(true);
  assert.equal(armed.awake, false);
  assert.equal(settings.view().sessionSaver, true);
  assert.equal(talk.active, false);
  assert.equal(speaker.mode(), 'windows', 'a reminder while he rests costs nothing either');
  wake({ quiet:true }).catch(() => {});
  assert.equal(speaker.mode(), 'windows');
  assert.ok(talk.stt.thrifty());
  assert.equal(talk.live.wanted(), false);
  speaker.say('The first local receipt is ready.');
  await Promise.resolve();
  assert.deepEqual(local, ['The first local receipt is ready.']);
  assert.deepEqual(requests, []);
  await change(false);
  assert.equal(talk.stt.thrifty(), false);
  assert.equal(speaker.mode(), 'natural');
  assert.ok(talk.live.wanted());
  speaker.say('The second local receipt is ready.');
  await Promise.resolve();
  assert.deepEqual(requests, ['response.create']);
  let closed = 0;
  talk.live.ringing = { close:() => closed++ };
  await change(true);
  assert.equal(closed, 1);
  assert.equal(talk.live.ringing, null);
  assert.deepEqual(['voice', 'listening', 'conversation', 'pace'].map((k) => settings.values[k]), ['natural', 'live', 'natural', 'careful'], 'what they had chosen is kept');
  assert.equal(agent.limit, limit);
  settings.set({ voice: 'off' });
  assert.equal(speaker.mode(), 'off');
  settings.set({ voice: 'windows' });
  setTyping(true);
  assert.equal(speaker.mode(), 'off');
  rest();
  assert.equal(settings.view().sessionSaver, true, 'until midnight, however often he rests');
  await change(false);
  assert.equal(settings.view().sessionSaver, false);
  settings.set({ voice: 'natural' });
  assert.equal(speaker.mode(), 'natural');
  assert.equal(talk.stt.thrifty(), false);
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

test('what lies below his card can be clicked while somebody shows him a job, and the bar itself still takes the mouse', async (t) => {
  const { wake, rest, parts, input } = await bob, bar = pageOf('island'), at = electron.screen.getCursorScreenPoint, { teacher } = parts.skills, b = electron.BrowserWindow.prototype.getBounds?.call(bar) || { x: 0, y: 0 };
  let here = { x: 300, y: 700 };
  Object.defineProperty(teacher, 'watching', { configurable: true, writable: true, value: false });
  t.after(() => { delete teacher.watching; electron.screen.getCursorScreenPoint = at; rest(); });
  electron.screen.getCursorScreenPoint = () => here;
  input.bobMovedLast = false;
  wake().catch(() => {});
  ipc.emit('island:rect', { sender: bar.contents }, { x: 0, y: 0, width: 600, height: 300 });
  const goes = async (y) => { here = { x: b.x + 300, y: 700 }; await pause(200); here = { x: b.x + 300, y: b.y + y }; await pause(200); return bar.clicks.at(-1) === false; };
  assert.equal(await goes(200), true, 'his card can be used');
  teacher.watching = true;
  assert.equal(await goes(200), false, 'the file below it is meant');
  assert.equal(await goes(20), true);
  here = { x: b.x + 300, y: b.y + 200 };
  await pause(200);
  assert.equal(bar.clicks.at(-1), true, 'a pointer that only came past the bar still means what is below');
});

'use strict';
// Exercise the real hold controller and speech queue without a desktop,
// credentials, microphone, or OS shortcut registration.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');
const compose = require('../src/main/parts/compose');
const { holdKey, KEY } = require('../src/main/writing/hold');
const settle = () => new Promise((resolve) => setImmediate(resolve));

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1234567890 });
  const r = rig(t), { talk, agent, input, uia } = r;
  const events = [], flushes = [], wakes = [], captions = [], registered = [], quit = [], keys = [], publicWords = [];
  const win = { id: 4, title: 'Notes - Notepad', exe: 'notepad' };
  const field = { id: 'box1', name: 'Document', window: win.title, type: 50030, password: false, readonly: false, text: '' };
  const state = { held: false, writing: false };
  Object.defineProperty(talk.stt, 'writing', { get: () => state.writing });
  let shortcut;
  const globalShortcut = {
    register(key, fn) { registered.push(key); shortcut = fn; return true; },
    unregister(key) { registered.push('off ' + key); shortcut = null; },
  };
  input.raw = {
    frontWindow: () => win, foreground: () => win.id, pidOf: () => 9, popupsOver: () => [],
    holding(which) { keys.push(which); return state.held; },
  };
  input.type = async (piece, signal) => { signal.throwIfAborted(); field.text += piece; };
  uia.writing = async () => ({ ...field });
  uia.writingMatch = async (target, text) => target.id === field.id && field.text.endsWith(text);
  const ctx = {
    talk, input, agent, uia, settings: agent.settings, parts: {}, eyes: {}, isWin: true,
    electron: { globalShortcut }, onQuit: (fn) => quit.push(fn),
    wake: async (opts) => { wakes.push(opts); await talk.start({ voice: false }); },
    finishSpeech: (id) => { flushes.push(id); },
  };
  for (const name of ['compose-start', 'compose-end']) talk.on(name, (data) => events.push([name, data]));
  talk.on('local-caption', (e) => captions.push(e));
  talk.on('transcript', ({ text }) => { if (text) publicWords.push(text); });
  talk.on('asked', (text) => publicWords.push(text));
  const api = compose(ctx), binding = holdKey(ctx);
  const tick = (ms) => t.mock.timers.tick(ms);
  const down = () => { state.held = true; shortcut?.(); };
  const up = () => { state.held = false; tick(28); };
  const say = (s) => { talk.speechStart(); talk.speechEnd(true); talk.stt.emit('final', s, { original: s }); };
  const ack = (id = flushes.at(-1)) => talk.emit('compose-flushed', id);
  t.after(() => {
    quit.forEach((fn) => fn());
    assert.deepEqual([...publicWords, ...r.log, ...r.requests, ...r.asides, ...r.spoken], []);
  });
  return { ctx, talk, state, field, api, binding, down, up, tick, say, ack, events, flushes, wakes, captions, registered, keys };
}

test('hold registers once, wakes quietly, ignores repeats and waits for the matching key-up acknowledgement', async (t) => {
  const f = setup(t);
  assert.equal(KEY, 'Control+Shift+F8');
  assert.equal(f.binding.configure(true), true);
  assert.equal(f.binding.configure(true), true);
  f.down();
  f.down();
  f.tick(140);
  assert.deepEqual(f.wakes, [{ quiet: true }]);
  assert.deepEqual(f.events, [['compose-start', { mic: true, hold: true }]]);
  assert.deepEqual(f.keys[0], ['ctrl', 'shift', 'f8']);
  f.say('Um, keep this.');
  assert.deepEqual(f.flushes, []);
  f.up();
  const [id] = f.flushes;
  assert.equal(f.flushes.length, 1);
  f.ack(id + 1);
  f.tick(100);
  await settle();
  assert.equal(f.field.text, '');
  f.ack(id);
  f.ack(id);
  await settle();
  assert.equal(f.field.text, 'Keep this.');
  assert.equal(f.api.on, false);
  assert.deepEqual(f.events.slice(1), [['compose-end', { mic: true, hold: true }]]);
  f.tick(13000);
  assert.equal(f.captions.at(-1).kind, 'done');
  f.binding.configure(false);
  f.binding.configure(false);
  assert.deepEqual(f.registered, [KEY, 'off ' + KEY]);
});

test('key-up drains speech, the delayed final and the STT queue before writing once', async (t) => {
  const f = setup(t);
  f.binding.configure(true);
  f.down();
  f.say('Um, wait');
  f.talk.speechStart();
  f.talk.onPartial('Open Chrome');
  f.up();
  f.ack();
  f.tick(250);
  assert.equal(f.api.holding, true);
  f.talk.speechEnd(true);
  f.tick(500);
  assert.equal(f.api.holding, true);
  f.state.writing = true;
  f.talk.stt.emit('final', 'until tomorrow.', { original: 'until tomorrow.' });
  f.tick(300);
  assert.equal(f.api.holding, true);
  f.state.writing = false;
  f.tick(25);
  await settle();
  assert.equal(f.field.text, 'Wait until tomorrow.');
  assert.equal(f.events.length, 2);
});

for (const reason of ['missing acknowledgement', 'STT timeout', 'failed acknowledgement', 'missing window', 'IPC failure']) {
  test(reason + ' drops the entire hold and ignores a late reply', async (t) => {
    const f = setup(t);
    if (reason === 'missing window') f.ctx.finishSpeech = () => false;
    if (reason === 'IPC failure') f.ctx.finishSpeech = () => { throw Error('no renderer'); };
    f.binding.configure(true);
    f.down();
    f.say('Only the beginning.');
    if (reason === 'STT timeout') f.state.writing = true;
    f.up();
    const [id] = f.flushes;
    if (reason === 'failed acknowledgement') f.ack({ id, failed: true });
    if (reason === 'STT timeout') f.ack();
    if (reason === 'missing acknowledgement' || reason === 'STT timeout') {
      f.tick(11999);
      assert.equal(f.api.holding, true);
      f.tick(1);
    }
    assert.equal(f.api.on, false);
    assert.equal(f.captions.at(-1).kind, 'error');
    f.state.writing = false;
    f.ack(id);
    f.tick(300);
    await settle();
    assert.equal(f.field.text, '');
    assert.equal(f.events.length, 2);
  });
}

for (const failure of ['lost', 'empty']) {
  test(failure + ' transcript cancels earlier fragments and late commands stay private', async (t) => {
    const f = setup(t);
    f.binding.configure(true);
    f.down();
    f.say('Approve the changes.');
    f.talk.speechStart();
    f.talk.speechEnd(true);
    f.up();
    f.ack();
    const generation = f.talk.micGeneration;
    if (failure === 'lost') f.talk.stt.emit('lost');
    else f.talk.stt.emit('final', '', { original: '' });
    assert.equal(f.talk.micGeneration, generation + 1);
    assert.equal(f.api.on, false);
    f.talk.onPartial('Open Chrome');
    await f.talk.onFinal('Open Chrome');
    f.tick(15000);
    await settle();
    assert.equal(f.field.text, '');
    assert.equal(f.events.length, 2);
  });
}

test('a disabled shortcut cancels a pending insertion and a stale flush cannot release the next hold', async (t) => {
  const f = setup(t);
  f.binding.configure(true);
  f.down();
  f.say('Discard this.');
  f.up();
  const [old] = f.flushes;
  f.ack();
  f.binding.configure(false);
  await settle();
  assert.equal(f.field.text, '');
  f.binding.configure(true);
  f.down();
  f.say('Keep this.');
  f.up();
  f.ack(old);
  f.tick(50);
  assert.equal(f.api.holding, true);
  f.ack();
  await settle();
  assert.equal(f.field.text, 'Keep this.');
});

test('synchronous mute restoration on compose-end discards one generation only', (t) => {
  const f = setup(t);
  f.talk.on('compose-end', () => { f.talk.muted = true; });
  f.binding.configure(true);
  f.down();
  const generation = f.talk.micGeneration;
  f.talk.discardTurn();
  assert.equal(f.talk.micGeneration, generation + 1);
  assert.equal(f.talk.muted, true);
  assert.equal(f.events.length, 2);
  f.up();
  assert.deepEqual(f.flushes, []);
});

test('restoring a temporary voice session during cancellation cannot reactivate a delayed reply', async (t) => {
  const f = setup(t);
  f.talk.on('compose-end', () => f.talk.setVoice(false));
  f.binding.configure(true);
  f.down();
  f.say('Only the beginning.');
  f.talk.speechStart();
  f.talk.speechEnd(true);
  f.up();
  f.ack();
  const generation = f.talk.micGeneration;
  f.talk.discardTurn();
  f.talk.stt.emit('final', 'Open Chrome');
  f.tick(13000);
  await settle();
  assert.equal(f.field.text, '');
  assert.equal(f.talk.micGeneration, generation + 1);
  assert.equal(f.events.length, 2);
});

test('an unreadable native key state is never treated as a confirmed release', (t) => {
  const f = setup(t);
  f.binding.configure(true);
  f.down();
  f.say('Drop this.');
  f.ctx.input.raw.holding = () => undefined;
  f.tick(28);
  assert.equal(f.api.on, false);
  assert.deepEqual(f.flushes, []);
  assert.equal(f.captions.at(-1).kind, 'error');
});

test('a busy microphone, approval, locked PC or failed registration cannot arm a hold', (t) => {
  const f = setup(t);
  const keys = f.ctx.electron.globalShortcut, register = keys.register;
  keys.register = () => { throw Error('shortcut unavailable'); };
  assert.equal(f.binding.configure(true), false);
  keys.register = register;
  f.binding.configure(true);
  for (const [object, key] of [[f.state, 'writing'], [f.talk, 'speaking'], [f.talk, 'dozing'], [f.talk.agent, 'approval'], [f.ctx.eyes, 'locked']]) {
    object[key] = true;
    f.down();
    object[key] = false;
  }
  assert.deepEqual(f.events, []);
  assert.deepEqual(f.wakes, []);
});

// Run the capture page with synthetic worklet messages. Delaying a detector
// score puts key-up between the last audio block and the final mic:end.
async function capture(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const sent = [], on = {}, track = { stop() {} };
  const score = ({ state }) => ({ stateN: state, output: { data: [0.95] } });
  const detector = { run: score };
  let node;
  const globals = {
    document: { getElementById: () => ({}) },
    OffscreenCanvas: class { getContext() { return {}; } },
    navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track], getAudioTracks: () => [track] }) } },
    AudioContext: class {
      audioWorklet = { addModule: async () => {} };
      createMediaStreamSource() { return { connect() {} }; }
      close() {}
    },
    AudioWorkletNode: class { constructor() { node = this; this.port = {}; } },
    bobApi: { on: (event, fn) => { on[event] = fn; }, send: (event, data) => sent.push([event, data]) },
    ort: { env: { wasm: {} }, Tensor: class { constructor(_, data) { this.data = data; } }, InferenceSession: { create: async () => detector } },
  };
  const saved = Object.getOwnPropertyDescriptors(globalThis);
  for (const [k, value] of Object.entries(globals)) Object.defineProperty(globalThis, k, { configurable: true, value });
  t.after(() => {
    for (const k of Object.keys(globals)) {
      if (saved[k]) Object.defineProperty(globalThis, k, saved[k]);
      else delete globalThis[k];
    }
  });
  await import('../src/renderer/capture.js?' + encodeURIComponent(t.name));
  const mic = (generation, finish) => on.mic({ generation, deviceId: '', on: finish === undefined, finish });
  const feed = () => node.port.onmessage({ data: new Float32Array(768).fill(0.2) });
  const of = (event) => sent.filter(([k]) => k === 'mic:' + event).map(([, data]) => data);
  const delay = async () => {
    const gate = Promise.withResolvers(), entered = Promise.withResolvers();
    t.mock.method(detector, 'run', async (args) => { entered.resolve(); await gate.promise; return score(args); }, { times: 1 });
    feed();
    await entered.promise;
    return gate.resolve;
  };
  return { mic, feed, of, delay, sent, detector };
}

test('capture drains queued scores before acknowledging release and ignores sound after key-up', async (t) => {
  const { mic, feed, of, delay, sent } = await capture(t);
  await mic(7);
  for (let i = 0; i < 4; i++) await feed();
  const resume = await delay();
  feed();
  const finishing = mic(7, 20);
  feed();
  assert.deepEqual(of('flushed'), []);
  assert.deepEqual(of('end'), []);
  resume();
  await finishing;
  assert.equal(of('audio').length, 6);
  assert.deepEqual(of('end'), [true]);
  assert.deepEqual(of('flushed'), [20]);
  assert.deepEqual(sent.map(([k]) => k).filter((k) => k !== 'mic:level').slice(-4), ['mic:audio', 'mic:how', 'mic:end', 'mic:flushed']);
});

test('a generation change during scoring drops the old flush and preserves the next recording', async (t) => {
  const { mic, feed, of, delay } = await capture(t);
  await mic(1);
  const resume = await delay();
  const finishing = mic(1, 14);
  await mic(2);
  resume();
  await finishing;
  for (let i = 0; i < 5; i++) await feed();
  await mic(2, 15);
  assert.deepEqual(of('start'), [2]);
  assert.equal(of('audio').length, 5);
  assert.deepEqual(of('end'), [true]);
  assert.deepEqual(of('flushed'), [15]);
});

test('missing track, mismatched generation or failed detector cannot acknowledge a successful flush', async (t) => {
  const { mic, feed, of, detector } = await capture(t);
  await mic(0, 31);
  await mic(7);
  await mic(6, 32);
  t.mock.method(console, 'error', () => {});
  t.mock.method(detector, 'run', () => { throw Error('missing score'); }, { times: 1 });
  await feed();
  await mic(7, 33);
  assert.deepEqual(of('flushed'), [31, 32, 33].map((id) => ({ id, failed: true })));
});

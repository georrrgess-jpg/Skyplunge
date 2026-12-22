'use strict';
// “Hey Bob”: heard on the PC by the real models, from recorded synthetic voices
// (test/voices, made with Kokoro). Nothing may leave the hidden page before his
// name, nothing said after it may get lost, and a mistake must pass unnoticed.
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const fs = require('fs');
const path = require('path');
const { rig, sleep } = require('./rig');
const { Wake, afterName } = require('../src/main/wake');

const ROOT = path.join(__dirname, '..');
const BLOCK = 768;

/** A recording as the microphone would hand it over, in blocks of 32 ms, with quiet after it. */
function recording(name, quiet = 1.2) {
  const bytes = fs.readFileSync(path.join(__dirname, 'voices', `${name}.wav`)), from = bytes.indexOf('data') + 8, n = (bytes.length - from) >> 1;
  const all = new Float32Array(Math.ceil((n + quiet * 24000) / BLOCK) * BLOCK);
  for (let i = 0; i < n; i++) all[i] = bytes.readInt16LE(from + i * 2) / 32768;
  return Array.from({ length: all.length / BLOCK }, (_, i) => all.slice(i * BLOCK, (i + 1) * BLOCK));
}

/** The hidden page itself, with its real models, on a pretend microphone. */
let page;
async function capture() {
  if (page) return page;
  const sent = [], on = {}, tracks = { open: 0 };
  let node;
  const canvas = class { getContext() { return {}; } };
  const stream = () => { tracks.open++; const t = { stop: () => tracks.open-- }; return { getTracks: () => [t], getAudioTracks: () => [t] }; };
  const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  define('document', { getElementById: () => ({}) });
  define('OffscreenCanvas', canvas);
  define('navigator', { mediaDevices: { getUserMedia: async () => stream(), addEventListener() {} } });
  define('AudioContext', class { constructor() { this.audioWorklet = { addModule: async () => {} }; } createMediaStreamSource() { return { connect() {} }; } close() {} });
  define('AudioWorkletNode', class { constructor() { node = this; this.port = {}; } });
  define('bobApi', { on: (ch, fn) => (on[ch] = fn), send: (ch, data) => sent.push([ch, data]) });
  const real = globalThis.fetch;
  define('fetch', async (url) => (String(url).startsWith('/assets/') ? { arrayBuffer: async () => fs.readFileSync(path.join(ROOT, String(url))) } : real(url)));
  const ort = require('onnxruntime-web/wasm');
  const make = ort.InferenceSession.create.bind(ort.InferenceSession);
  define('ort', { env: { wasm: {} }, Tensor: ort.Tensor, InferenceSession: { create: (model, options) => make(typeof model === 'string' ? fs.readFileSync(path.join(ROOT, model)) : model, options) } });
  ort.env.wasm.numThreads = 1;
  await import('../src/renderer/capture.js');
  const until = async (fn) => { for (let i = 0; i < 1500 && !fn(); i++) await sleep(10); assert.ok(fn(), 'the page took too long'); };
  return (page = {
    sent, on, tracks, until,
    of: (ch) => sent.filter(([c]) => c === ch).map(([, d]) => d),
    say: async (blocks) => {
      await until(() => node?.port.onmessage);
      let last;
      for (const b of blocks) last = node.port.onmessage({ data: b });
      await last;
      await sleep(5);
    },
    fresh: () => { sent.length = 0; node = null; },
  });
}

test('at rest nothing leaves the page until he hears his name, and then the words after it are not lost', async () => {
  const p = await capture();
  p.on.wake({ on: true, deviceId: '' });
  await p.say([...recording('talk'), ...recording('talk')]);
  assert.deepEqual(p.sent.filter(([c]) => c !== 'mic:level'), [['capture:ready', undefined]], 'talk about somebody else');
  assert.equal(p.tracks.open, 1);

  const call = recording('call');
  await p.say(call);
  const order = p.sent.map(([c]) => c).filter((c) => c.startsWith('mic:') && c !== 'mic:level');
  assert.equal(order.filter((c) => c === 'mic:called').length, 1);
  assert.deepEqual(order.slice(0, 3), ['mic:called', 'mic:start', 'mic:audio']);
  assert.equal(order.at(-1), 'mic:end');
  assert.equal(p.of('mic:end').at(-1), true, 'it counts as something said');
  // Everything from just before his name to the end of the sentence, in one piece.
  const loud = (pcm) => new Int16Array(pcm.buffer).some((v) => Math.abs(v) > 1500);
  const spoken = call.filter((b) => b.some((v) => Math.abs(v) * 32767 > 1500)).length;
  assert.ok(Math.abs(p.of('mic:audio').filter(loud).length - spoken) <= 2, 'all that was loud has gone along');
});

test('what sounds like his name while he talks himself is not a call', async () => {
  const p = await capture();
  p.on.mic({ on: false, deviceId: '' });
  p.on.wake({ on: true, deviceId: '' });
  await sleep(20);
  p.sent.length = 0;
  p.on.duck('soft');
  await p.say(recording('call'));
  p.on.duck('');
  assert.deepEqual(p.of('mic:called'), []);
  await sleep(450);
  await p.say(recording('call'));
  assert.equal(p.of('mic:called').length, 1, 'and right after it he hears again');
});

test('the microphone is let go when nobody wants it', async () => {
  const p = await capture();
  p.on.mic({ on: true, deviceId: '' });
  p.on.wake({ on: false, deviceId: '' });
  assert.equal(p.tracks.open, 1);
  p.on.mic({ on: false, deviceId: '' });
  assert.equal(p.tracks.open, 0);
});

test('in a quiet room or an even hum nothing is worked out, and a likeness has to hold when it is heard again', async () => {
  const { NameListener } = await import('../src/renderer/wake.js');
  let looked = 0, heard = 0, near = -20;
  const detector = { reset() {}, score: async (b) => (looked++, b.some((v) => Math.abs(v) > 0.1) ? 0.9 : 0) };
  const spotter = { reset() {}, push: async () => (++heard % 40 ? null : { score: -3, from: 0.4, to: 0.8 }), again: async () => near };
  const l = new NameListener(detector, spotter);
  const room = (loud, n) => Array.from({ length: n }, (_, k) => Float32Array.from({ length: BLOCK }, (_, i) => Math.sin((k * BLOCK + i) * 1.3) * loud));
  const calls = async (blocks) => {
    let n = 0;
    for (const b of blocks) if (await l.hear(b)) n++;
    return n;
  };
  await calls(room(0.0001, 100));
  assert.equal(looked, 0, 'silence');
  await calls(room(0.02, 1500));
  const settled = looked;
  await calls(room(0.02, 300));
  assert.equal(looked, settled, 'a fan that keeps running');
  assert.equal(heard, 0);
  assert.equal(await calls(room(0.4, 100)), 0, 'it fell apart the second time');
  near = -1;
  assert.equal(await calls(room(0.4, 60)), 1);
});

test('the words themselves have to begin with his name', () => {
  const table = {
    'Hey Bob, open Chrome.': 'open Chrome.', 'Hey, Bob! What time is it?': 'What time is it?', 'hey bob': '', 'Hey Bob.': '', 'Bob, stop that': 'stop that',
    'Heybob open YouTube': 'open YouTube', 'Hey Bop, open Chrome': 'open Chrome', 'yeah hey Bob, mute': 'mute', 'Hey Bob… Bob is my friend': 'Bob is my friend',
    'Hey Rob, are you coming?': null, 'Hey Bobby, get down': null, 'He bobbed his head': null, 'Pay Bob on Friday': null, 'Okay Bob, whatever': null, "Hey Bob's brother": null,
    'They bought a house': null, 'I told her that Bob is late': null, 'The body of it': null, 'Hey boss': null, '': null,
  };
  for (const [said, want] of Object.entries(table)) assert.equal(afterName(said), want, said);
});

/** A session with ears, on the pretend computer. */
function ears(t, { wakeWord = true, key = 'k' } = {}) {
  const r = rig(t), told = [], bar = [], power = new EventEmitter(), values = { wakeWord, micId: '' };
  const typing = { on: false };
  const w = new Wake({
    settings: { get: (k) => values[k], key: () => key }, talk: r.talk, agent: r.agent, power,
    capture: (ch, data) => told.push([ch, data]), bar: (_ch, state) => bar.push(state), typing: () => typing.on,
    wake: () => r.talk.start({ voice: true }), rest: () => r.talk.end(),
  });
  w.update();
  r.talk.on('prefer', (patch) => (Object.assign(values, patch), w.update()));
  const listening = () => told.filter(([c]) => c === 'wake').at(-1)?.[1].on;
  /** What the hidden page does once it has heard him, and what is then written down. */
  const call = async (...parts) => {
    w.called();
    r.talk.speechStart();
    for (const p of parts.slice(0, -1)) r.talk.onPartial(p);
    r.talk.speechEnd(true);
    if (parts.length) r.talk.onFinal(parts.at(-1));
    await r.answered();
  };
  return { ...r, w, told, bar, power, values, typing, listening, call };
}

test('he listens for his name only while he rests, with a key, unmuted, switched on and somebody there', async (t) => {
  assert.equal(ears(t, { wakeWord: false }).listening(), false);
  assert.equal(ears(t, { key: '' }).listening(), false);
  const e = ears(t);
  assert.equal(e.listening(), true);
  assert.equal(e.bar.at(-1), 'on');
  await e.talk.start();
  assert.equal(e.listening(), false);
  e.talk.end();
  assert.equal(e.listening(), true);
  for (const [away, back] of [['lock-screen', 'unlock-screen'], ['suspend', 'resume']]) {
    e.power.emit(away);
    assert.equal(e.listening(), false, away);
    e.power.emit(back);
    assert.equal(e.listening(), true, back);
  }
  await e.talk.start();
  e.talk.muted = true;
  e.talk.end();
  assert.equal(e.listening(), false, 'muted stays muted');
  assert.equal(e.bar.at(-1), 'off');
});

test('“Hey Bob, open Chrome” in one breath opens Chrome, already while it is being said', async (t) => {
  const e = ears(t), shown = [];
  e.talk.on('transcript', (x) => shown.push(x.text));
  await e.call('Hey', 'Hey Bob', 'Hey Bob, open Chrome and', 'Hey Bob, open Chrome.');
  assert.deepEqual(e.log.filter((l) => /launch|browser/.test(l)).length, 1, e.log.join());
  assert.equal(e.requests.length, 0);
  assert.ok(shown.every((s) => !/bob/i.test(s)), 'his name is not part of the request');
  e.say('Hey Rob, are you there?'); // later sentences are not looked at like that
  assert.equal(e.talk.active, true);
});

test('called by a mistake he closes his eyes again: nothing is done, asked, shown or said', async (t) => {
  for (const heard of [['Hey Rob open', 'Hey Rob, open Chrome.'], ['He bobbed his head to the', 'He bobbed his head to the music'], ['']]) {
    const e = ears(t), shown = [];
    e.talk.on('transcript', (x) => x.text && shown.push(x.text));
    await e.call(...heard);
    assert.equal(e.talk.active, false, heard[0]);
    assert.equal(e.listening(), true);
    assert.deepEqual([e.requests.length, e.asides.length, e.captions.length, e.log.length, shown.length], [0, 0, 0, 0, 0]);
  }
});

test('his name alone is answered, and he goes back to rest when nobody wants more', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const e = ears(t);
  e.w.called();
  e.talk.speechStart();
  e.talk.speechEnd(true);
  e.talk.onFinal('Hey Bob.');
  await new Promise(setImmediate);
  assert.equal(e.captions.length, 1);
  t.mock.timers.tick(29000);
  assert.equal(e.talk.active, true);
  e.typing.on = true;
  t.mock.timers.tick(2000);
  assert.equal(e.talk.active, true, 'not while somebody is typing to him');
  e.typing.on = false;
  t.mock.timers.tick(31000);
  assert.equal(e.talk.active, false);
  assert.equal(e.listening(), true);
  e.talk.start();
  t.mock.timers.tick(600000);
  assert.equal(e.talk.active, true, 'woken by a key he stays up');
});

test('if nobody can say what was said, he goes back to rest rather than act on it unchecked', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const e = ears(t);
  e.w.called();
  t.mock.timers.tick(11000);
  assert.equal(e.talk.active, false);
  e.w.called();
  e.talk.speechStart();
  e.talk.onPartial('Hey Bob, write');
  t.mock.timers.tick(11000);
  assert.equal(e.talk.active, true, 'a long request takes its time');
  assert.ok(e.talk.gate, 'and his name is still taken off its end');
  e.talk.end();
  await e.talk.start();
  t.mock.timers.tick(11000);
  assert.equal(e.talk.active, true, 'nothing is left over for the next time');
});

test('the screen is locked: he rests, but not in the middle of a job', async (t) => {
  const e = ears(t);
  await e.talk.start();
  e.power.emit('lock-screen');
  assert.equal(e.talk.active, false);
  e.power.emit('unlock-screen');
  e.script.push({ text: 'done Fine.\n', ms: 60 });
  await e.talk.start();
  e.talk.submit('write a poem about the sea in my document');
  await sleep(20);
  e.power.emit('lock-screen');
  assert.equal(e.talk.active, true);
  await e.idle();
});

test('he can be asked to listen for his name, or not to, without the model', async (t) => {
  const e = ears(t, { wakeWord: false });
  await e.talk.start();
  e.say('Listen for your name.');
  await e.answered();
  assert.equal(e.values.wakeWord, true);
  assert.match(e.captions.at(-1), /stays on this PC/);
  e.say('Stop listening for your name');
  await e.answered();
  assert.equal(e.values.wakeWord, false);
  e.say('Turn off hey Bob');
  await e.answered();
  assert.equal(e.requests.length + e.asides.length, 0);
  assert.equal(e.w.asked('listen for the bell'), null);
});

test('the models are packed, small, and their licences written down', () => {
  const pkg = require('../package.json'), files = ['hey-ears.onnx', 'hey-pair.onnx', 'hey-join.onnx'];
  assert.ok(pkg.build.files.includes('assets/**'));
  const licences = fs.readFileSync(path.join(ROOT, 'assets', 'LICENSES.md'), 'utf8');
  let size = 0;
  for (const f of files) {
    size += fs.statSync(path.join(ROOT, 'assets', f)).size;
    assert.ok(licences.includes(f) && licences.includes(require('crypto').createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'assets', f))).digest('hex')), f);
  }
  assert.ok(size < 8e6);
  for (const f of ['silero_vad.onnx', 'onest.woff2', 'nunito.woff2']) assert.ok(licences.includes(f), f);
});

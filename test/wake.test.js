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
const { Wake } = require('../src/main/wake');
const { afterName } = require('../src/main/wake-words');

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
  const sent = [], on = {}, tracks = { open: 0, asked: [], there: [] };
  let node;
  const canvas = class { getContext() { return {}; } };
  const stream = () => { tracks.open++; const t = { stop: () => tracks.open-- }; return { getTracks: () => [t], getAudioTracks: () => [t] }; };
  const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  define('document', { getElementById: () => ({}) });
  define('OffscreenCanvas', canvas);
  define('navigator', { mediaDevices: { getUserMedia: async (how) => (tracks.asked.push(how.audio.deviceId?.exact || ''), stream()), enumerateDevices: async () => tracks.there, addEventListener() {} } });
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
  assert.deepEqual(p.sent.filter(([c]) => c !== 'mic:level'), [['capture:ready', undefined], ['mic:health', { state: 'ok', name: '', chosen: true }]], 'talk about somebody else. That the microphone works is no word of it');
  assert.equal(p.tracks.open, 1);

  const call = recording('call');
  await p.say(call);
  const order = p.sent.map(([c]) => c).filter((c) => /^mic:(?!level|health)/.test(c));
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

test('a doze: the same microphone listens for his name, and what it hears then is whole', async () => {
  const p = await capture();
  p.on.mic({ on: true, deviceId: '' });
  p.on.wake({ on: false, deviceId: '' });
  await p.until(() => p.tracks.open === 1);
  await sleep(50);
  const asked = p.tracks.asked.length;
  p.sent.length = 0;
  await p.say(recording('talk'));
  const order = p.sent.map(([c]) => c);
  assert.ok(order.includes('mic:audio'));
  assert.equal(p.of('mic:voice')[0], true, 'whether there is a voice in it goes along');
  assert.equal(p.of('mic:voice').at(-1), false);
  p.on.wake({ on: true, deviceId: '', bare: true });
  p.on.mic({ on: false, deviceId: '' });
  await sleep(400);
  p.sent.length = 0;
  await p.say(recording('talk'));
  assert.deepEqual([p.of('mic:audio').length, p.of('mic:start').length], [0, 0], 'nothing leaves the page');
  await p.say(recording('call'));
  assert.equal(p.of('mic:called').length, 1);
  assert.equal(p.of('mic:end').at(-1), true);
  p.on.mic({ on: true, deviceId: '' });
  p.on.wake({ on: false, deviceId: '' });
  assert.equal(p.tracks.asked.length, asked, 'it was never closed');
  p.on.wake({ on: true, deviceId: '' }); // as it was
  p.on.mic({ on: false, deviceId: '' });
});

test('the microphone is let go when nobody wants it', async () => {
  const p = await capture();
  p.on.mic({ on: true, deviceId: '' });
  p.on.wake({ on: false, deviceId: '' });
  assert.equal(p.tracks.open, 1);
  p.on.mic({ on: false, deviceId: '' });
  assert.equal(p.tracks.open, 0);
});

test('a headset that is plugged in is listened to from then on, and so is the chosen microphone once it is back', async () => {
  const p = await capture(), { tracks } = p, md = navigator.mediaDevices, usual = (label) => ({ kind: 'audioinput', deviceId: 'default', label });
  tracks.there = [usual('Default - Laptop')];
  p.on.mic({ on: true, deviceId: '' });
  await p.until(() => tracks.open === 1);
  await sleep(30);
  tracks.asked.length = 0;
  await md.ondevicechange();
  assert.equal(tracks.asked.length, 0, 'something else was plugged in');
  tracks.there = [usual('Default - Headset')];
  await md.ondevicechange();
  await p.until(() => tracks.asked.length === 1 && tracks.open === 1);
  p.on.mic({ on: true, deviceId: 'mine' });
  await p.until(() => tracks.asked.length === 2);
  await sleep(30);
  tracks.there.push({ kind: 'audioinput', deviceId: 'mine', label: 'Mine' });
  await md.ondevicechange();
  await p.until(() => tracks.asked.length === 3);
  assert.equal(tracks.asked.at(-1), 'mine');
  p.on.mic({ on: false, deviceId: '' });
  assert.equal(tracks.open, 0);
});

test('in a quiet room or an even hum nothing is worked out, and a likeness has to hold when it is heard again', async () => {
  const { NameListener } = await import('../src/renderer/wake.js');
  let looked = 0, heard = 0, near = -20, on = -20;
  const detector = { reset() {}, score: async (b) => (looked++, b.some((v) => Math.abs(v) > 0.1) ? 0.9 : 0) };
  const spotter = { reset() {}, push: async () => (++heard % 40 ? null : { call: 'hey', first: -3, from: 0.4, to: 0.8 }), again: async () => ({ best: near, onward: on }) };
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
  near = on = -1;
  assert.equal(await calls(room(0.4, 60)), 0, '“Hey Bobby” is as near as “Hey Bob”');
  on = -20;
  assert.equal(await calls(room(0.4, 60)), 1);
});

test('the words themselves have to begin with a call', () => {
  const table = {
    'Hey Bob, open Chrome.': 'open Chrome.', 'Hey, Bob! What time is it?': 'What time is it?', 'hey bob': '', 'Hey Bob.': '', 'Bob, stop that': 'stop that',
    'Heybob open YouTube': 'open YouTube', 'Hey Bop, open Chrome': 'open Chrome', 'yeah hey Bob, mute': 'mute', 'Hey Bob… Bob is my friend': 'Bob is my friend',
    'Okay Bob, open Chrome': 'open Chrome', 'OK, Bob.': '', 'Hi Bob! Mute': 'Mute', 'High Bob, mute': 'mute', 'Hello, Bob, what time is it?': 'what time is it?',
    'Yo Bob, play music': 'play music', 'Wake up, Bob.': '', 'Hey, wake up, Bob': '', 'Hey Bob, is it going to rain?': 'is it going to rain?', 'Hey Bob can you open Chrome': 'can you open Chrome',
    'Hey Rob, are you coming?': null, 'Hey Bobby, get down': null, 'He bobbed his head': null, 'Pay Bob on Friday': null, "Hey Bob's brother": null, 'Okay Bobby, your turn': null,
    'They bought a house': null, 'I told her that Bob is late': null, 'The body of it': null, 'Hey boss': null, '': null, 'Hey Bobcat fans': null, 'Okay, but not today': null,
    'Bob is late': null, 'Hey Bob is what they called him back at school.': null, 'Wake up Rob': null, 'I said okay to Bob': null, 'Bob and Ana went home': null,
  };
  for (const [said, want] of Object.entries(table)) assert.equal(afterName(said), want, said);
});

test('his name with nothing before it wakes him only for a request', () => {
  const table = {
    'Bob, open Chrome.': 'open Chrome.', 'Bob open Chrome': 'open Chrome', 'Bob, can you help me': 'can you help me', 'Bob what time is it': 'what time is it', 'Bob, put this left': 'put this left', 'Bob, is the printer on?': 'is the printer on?', 'Hey Bob': '',
    'Bob.': null, 'Bob, my brother, lives in Spain': null, 'Bob can do it': null, 'Bob put his coat on': null, 'Bob told me': null, 'Bob is the best': null, 'Bobby, open the door': null, 'Bob, who works with me, is ill': null,
  };
  for (const [said, want] of Object.entries(table)) assert.equal(afterName(said, { bare: true }), want, said);
});

/** Time goes by in seconds: a timer that starts another one would miss it otherwise. */
function pass(t, ms) {
  for (; ms > 0; ms -= 1000) t.mock.timers.tick(1000);
}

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
  pass(t, 15000);
  assert.equal(e.talk.active, true);
  e.typing.on = true;
  pass(t, 30000);
  assert.equal(e.talk.active, true, 'not while somebody is typing to him');
  e.typing.on = false;
  pass(t, 18000);
  assert.equal(e.talk.active, true, 'and the time runs from when they are done');
  pass(t, 5000);
  assert.equal(e.talk.active, false);
  assert.equal(e.listening(), true);
  e.talk.start();
  pass(t, 600000);
  assert.equal(e.talk.active, true, 'woken by a key he stays up');
});

test('while he still talks the time does not run, and what is asked next needs no name', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const e = ears(t);
  let talking = true;
  e.talk.voice.talking = () => talking;
  e.w.called();
  e.talk.speechStart();
  e.talk.speechEnd(true);
  e.talk.onFinal('Hey Bob, what time is it?');
  await new Promise(setImmediate);
  pass(t, 45000);
  assert.equal(e.talk.active, true, 'a long answer');
  talking = false;
  pass(t, 17000);
  assert.equal(e.talk.active, true);
  e.say('What day is it?');
  await new Promise(setImmediate);
  assert.equal(e.captions.length, 2);
  pass(t, 17000);
  assert.equal(e.talk.active, true);
  pass(t, 5000);
  assert.equal(e.talk.active, false);
});

test('“that’s all” puts him to rest at once, but not in the middle of a job, nor when it answers him', async (t) => {
  for (const words of ['Thanks Bob, that’s all.', 'Go to sleep.', 'Stop listening.', 'Okay, that’s it for now.', 'You can go to sleep now.']) {
    const e = ears(t);
    await e.talk.start();
    e.say(words);
    await sleep(20);
    assert.equal(e.talk.active, false, words);
    assert.equal(e.listening(), true, 'and he can be called again');
    assert.equal(e.requests.length + e.asides.length, 0, words);
  }
  const e = ears(t);
  await e.talk.start();
  e.script.push({ text: 'done Fine.\n', ms: 80 });
  e.talk.submit('write a poem about the sea in my document');
  await sleep(20);
  e.say('That’s all, thanks.');
  await sleep(20);
  assert.equal(e.talk.active, true);
  assert.match(e.captions.at(-1), /finish this first/);
  await e.idle();
  assert.equal(e.requests.length, 1, 'the job went on undisturbed');
  assert.equal(e.w.asked('That’s all.', { wasAsked: true }), null, '“Anything else for the list?”');
  assert.equal(e.w.asked('Is that all the files?'), null);
});

test('he says goodbye before he goes to rest, and stays if they go on after all', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const e = ears(t);
  e.talk.start();
  await new Promise(setImmediate);
  e.say('Good night, Bob.');
  await new Promise(setImmediate);
  assert.deepEqual(e.captions, ['See you soon!']);
  pass(t, 1000);
  assert.equal(e.talk.active, true);
  pass(t, 3000);
  assert.equal(e.talk.active, false);
  e.talk.start();
  await new Promise(setImmediate);
  e.say('Bye.');
  await new Promise(setImmediate);
  e.say('What time is it?');
  await new Promise(setImmediate);
  pass(t, 60000);
  assert.equal(e.talk.active, true);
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

test('how easily he wakes and what else he goes by reach the page that listens', async (t) => {
  const e = ears(t), last = () => e.told.filter(([c]) => c === 'wake').at(-1)[1];
  Object.assign(e.values, { wakeEase: 'strict', wakeBare: true });
  e.w.update();
  assert.equal(last().ease, 'strict');
  assert.equal(last().bare, true);
  const { NameListener } = await import('../src/renderer/wake.js'), spotter = {}, l = new NameListener({ reset() {} }, spotter), sure = {};
  for (const ease of ['strict', 'balanced', 'easy', 'nonsense']) (l.set({ ease }), (sure[ease] = spotter.sure));
  assert.ok(sure.strict > sure.balanced && sure.balanced > sure.easy);
  assert.equal(sure.nonsense, sure.balanced);
});

test('called without a “hey” only a request counts, and the bar shows it before anything else happens', async (t) => {
  const e = ears(t), order = [];
  e.w.bar = (_c, s) => order.push(s);
  e.talk.on('state', ({ state }) => order.push(state));
  e.w.called({ call: 'bob' });
  assert.equal(order[0], 'called');
  e.talk.speechStart();
  e.talk.speechEnd(true);
  e.talk.onFinal('Bob told me about it.');
  await sleep(20);
  assert.equal(e.talk.active, false);
  assert.equal(e.captions.length, 0);
  e.w.called({ call: 'bob' });
  e.talk.speechStart();
  e.talk.speechEnd(true);
  e.talk.onFinal('Bob, what time is it?');
  await sleep(20);
  assert.equal(e.talk.active, true);
  assert.equal(e.captions.length, 1);
});

test('the test in the settings listens without waking him, and ends by itself', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const e = ears(t, { wakeWord: false }), heard = [], last = () => e.told.filter(([c]) => c === 'wake').at(-1)[1];
  e.w.try((what) => heard.push(what));
  assert.deepEqual([last().on, last().trying], [false, true]);
  e.w.called({ call: 'hey' });
  assert.equal(e.talk.active, false);
  pass(t, 61000);
  assert.deepEqual(heard, [{ over: true }]);
  assert.equal(last().trying, false);
  e.talk.start();
  await new Promise(setImmediate);
  e.script.push({ text: 'done Fine.\n', ms: 50 });
  e.talk.submit('write a poem about the sea in my document');
  await new Promise(setImmediate);
  assert.throws(() => e.w.try(() => {}), /in the middle/);
});

test('“Bob” in the middle of a sentence is a word like any other', async () => {
  const { NameListener } = await import('../src/renderer/wake.js');
  const at = async (call, before) => {
    let n = 0;
    const found = { call, first: -1, from: 1.28, to: 1.5 }; // 40 blocks after he began to listen
    const spotter = { push: async () => (++n === 70 ? found : null), again: async () => ({ best: 0, onward: -20 }), reset: () => (n = 0) };
    let block = 0;
    const l = new NameListener({ reset() {}, score: async () => (++block < 24 || block > 43 || before ? 0.9 : 0.1) }, spotter);
    for (let i = 0; i < 90; i++) {
      const got = await l.hear(Float32Array.from({ length: 768 }, () => (i < 3 ? 0 : (Math.random() - 0.5) * 0.4)));
      if (got) return got.call;
    }
    return null;
  };
  assert.equal(await at('bob', false), 'bob');
  assert.equal(await at('bob', true), null);
  assert.equal(await at('hey', true), 'hey');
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

test('a call takes a moment, and what is found spread over seconds of talk is none; “Hey Bob, are” is a call and “Hey Bobby” is not', async () => {
  const { Weigher } = await import('../src/renderer/wake-spotter.js'), HEY = [49, 17], BOB = [177, 34], QUIET = 0;
  /** What the recogniser is as good as sure of, one piece after another. */
  const hear = (pieces) => {
    const w = new Weigher();
    let found = null;
    for (const piece of pieces) {
      const rows = w.asks().length, scores = new Float32Array(rows * 500);
      for (let i = 0; i < rows; i++) scores[i * 500 + piece] = 20;
      found = w.hear(scores) || found;
    }
    return { call: found?.call, further: w.onward - w.best };
  };
  const pause = (n) => Array(n).fill(QUIET);
  assert.equal(hear([...HEY, ...BOB, ...pause(5)]).call, 'hey');
  assert.equal(hear([...HEY, ...pause(15), ...BOB, ...pause(5)]).call, 'hey', 'with a breath in it');
  assert.equal(hear([...HEY, ...pause(60), ...BOB, ...pause(5)]).call, undefined);
  assert.equal(hear([...HEY, ...pause(60), ...HEY, ...BOB, ...pause(5)]).call, 'hey', 'an old “hey” is not in the way of a new one');
  assert.ok(hear([...HEY, ...BOB, ...pause(3), 34, 17, ...pause(5)]).further > -0.5, 'Bob-b-y');
  const other = 300; // begins a word of its own
  assert.ok(hear([...HEY, ...BOB, ...pause(3), other, ...pause(5)]).further < -0.5);
});

test('“stop listening, the doctor is about to ring me” shuts the microphone at once, whatever else is going on', async () => {
  const { toRest } = require('../src/main/wake-words');
  for (const s of ['Stop listening for a bit, the doctor is about to ring me.', 'don’t listen for ten minutes', 'Don’t listen until I call you', 'The doctor is calling, stop listening', 'could you stop listening while I’m on the phone', 'please don’t listen in on this',
    'stop listening to this call', 'stop listening to everything we say until the meeting is over', 'close your ears for a minute']) assert.equal(toRest(s), 'deaf', s);
  assert.deepEqual([toRest('stop listening'), toRest('stop listening', { running: true })], ['rest', 'deaf']);
  for (const s of ['stop listening to this song', 'stop listening to music', 'don’t listen to him', 'stop listening for your name', 'don’t listen for hey bob', 'why don’t you listen', 'stop listening and open Word']) assert.equal(toRest(s), null, s);
  for (const running of [false, true]) {
    const did = [], talk = { on() {}, use() {}, emit: (what) => did.push(what), active: true, state: 'ready' };
    const wake = new Wake({ settings: { get: () => false }, talk, agent: {}, capture() {}, bar() {}, wake() {}, rest: () => did.push('rest'), typing: () => false, mic: () => did.push(`mic, muted ${talk.muted}`) });
    const { answer } = wake.dismissed('deaf', running);
    assert.deepEqual(did.slice(0, 2), ['mic, muted true', 'deaf']);
    assert.match(answer, /^I’ve stopped listening.*Click me when you need me\.$/);
    wake.forget();
  }
});

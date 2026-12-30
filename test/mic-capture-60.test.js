'use strict';
// The capture page and its actual 32 ms worklet with a synthetic track,
// deterministic voice scores and explicit delivery of port messages.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

const block = (value, size = 768) => new Float32Array(size).fill(value / 16);
const pause = Array(8).fill(0);
const pcm = (value) => Math.trunc(value * 32767 / 16);

async function capture(t, cold) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const on = {}, sent = [], track = { stop() {} };
  let Processor, node;
  vm.runInNewContext(readFileSync(require.resolve('../src/renderer/mic-worklet.js'), 'utf8'), {
    AudioWorkletProcessor: class { port = {}; },
    registerProcessor: (_, cls) => { Processor = cls; },
  });
  class Node {
    constructor() {
      node = this;
      this.queue = [];
      this.port = { postMessage: (data) => this.queue.push(data) };
      this.worker = new Processor();
      this.worker.port.postMessage = (data) => { this.last = this.port.onmessage({ data }); };
    }
    acknowledge() {
      assert.ok(this.queue.length);
      this.worker.port.onmessage({ data: this.queue.shift() });
    }
    send(value, size) {
      this.worker.process([[block(value, size)]]);
      return this.last;
    }
  }
  const detector = { async run({ input, state }) {
    return { stateN: state, output: { data: [input.data[64] ? 0.95 : 0] } };
  } };
  const globals = {
    document: { getElementById: () => ({}) },
    OffscreenCanvas: class { getContext() { return {}; } },
    navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track], getAudioTracks: () => [track] }) } },
    AudioContext: class {
      audioWorklet = { addModule: async () => {} };
      createMediaStreamSource() { return { connect() {} }; }
      close() {}
    },
    AudioWorkletNode: Node,
    bobApi: { on: (k, fn) => { on[k] = fn; }, send: (k, data) => sent.push([k, data]) },
    ort: { env: { wasm: {} }, Tensor: class { constructor(_, data) { this.data = data; } }, InferenceSession: { create: async () => { await cold?.load(); return detector; } } },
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
  const mic = (generation, active = true) => on.mic({ on: active, deviceId: '', generation });
  if (cold) {
    t.mock.timers.tick(5000);
    assert.equal(cold.starts, 0, 'an idle profile never opens the speech model');
    const open = mic(0);
    await new Promise(setImmediate);
    assert.equal(cold.starts, 1);
    assert.ok(node, 'recording is ready before the model');
    node.send(1);
    node.send(2);
    cold.gate.resolve();
    await open;
  } else await mic(0);
  const feed = async (...values) => { for (const value of values) await node.send(value); };
  const of = (channel) => sent.filter(([k]) => k === 'mic:' + channel).map(([, data]) => data);
  const samples = () => of('audio').map((bytes) => {
    const values = new Int16Array(bytes.buffer);
    assert.ok(values.every((v) => v === values[0]), 'a worklet block straddled the boundary');
    return values[0];
  }).filter(Boolean);
  return { mic, feed, node: () => node, detector, of, samples, on };
}

test('cold start keeps first words, releases sessions after five idle minutes and resumes on demand', async (t) => {
  const cold = { starts: 0, gate: Promise.withResolvers(), load() { this.starts++; return this.gate.promise; } };
  const { mic, detector, samples, feed } = await capture(t, cold);
  let released = 0;
  detector.release = () => released++;
  await feed(3, 4, 5, ...pause);
  assert.deepEqual(samples(), [1, 2, 3, 4, 5].map(pcm));
  await mic(1, false);
  t.mock.timers.tick(299999);
  await mic(2);
  t.mock.timers.tick(300001);
  await new Promise(setImmediate);
  assert.equal(released, 0, 'active listening stays ready');
  await mic(3, false);
  t.mock.timers.tick(300001);
  await new Promise(setImmediate);
  assert.equal(released, 1);
  await mic(4);
  assert.equal(cold.starts, 2);
});

test('a new generation discards pre-roll, an unresolved score, queued blocks and a partial worklet block', async (t) => {
  const { mic, node, detector, feed, of, samples } = await capture(t);
  await feed(1, 2);
  const entered = Promise.withResolvers(), finish = Promise.withResolvers(), score = detector.run;
  t.mock.method(detector, 'run', async (args) => {
    entered.resolve();
    await finish.promise;
    return score(args);
  }, { times: 1 });
  node().send(3);
  await entered.promise;
  const queued = node().send(4);
  await mic(1);
  node().send(5);
  node().send(6, 128);
  node().acknowledge();
  finish.resolve();
  await queued;
  await feed(7, 8);
  assert.deepEqual(of('start'), []);
  await feed(9, 10, 11, ...pause);
  assert.deepEqual(of('start'), [1]);
  assert.deepEqual(samples(), [7, 8, 9, 10, 11].map(pcm));
  assert.deepEqual(of('end'), [true]);
});

test('an interrupted utterance drains to quiet without restarting or forwarding its tail', async (t) => {
  const { mic, node, feed, of, samples } = await capture(t);
  await feed(1, 2, 3, 4, 5);
  await mic(1);
  await mic(2); // the account hook can stop work before the audio hook retires the key
  node().acknowledge();
  await feed(6);
  node().acknowledge();
  await feed(...Array(15).fill(7), ...pause);
  assert.deepEqual(of('start'), [0]);
  assert.deepEqual(of('firm'), []);
  assert.deepEqual(of('end'), []);
  await feed(8, 9, 10, 11, 12, ...pause);
  assert.deepEqual(of('start'), [0, 2]);
  assert.deepEqual(samples(), [1, 2, 3, 4, 5, 8, 9, 10, 11, 12].map(pcm));
  assert.deepEqual(of('end'), [true]);
});

test('mute and resume forget the idle detector hits and reject the old stream', async (t) => {
  const { mic, node, feed, of, samples } = await capture(t);
  const old = node();
  await feed(1, 2);
  await mic(1, false);
  await mic(1);
  await old.send(3);
  await feed(4, 5);
  assert.deepEqual(of('start'), []);
  await feed(6, 7, 8, ...pause);
  assert.deepEqual(of('start'), [1]);
  assert.deepEqual(samples(), [4, 5, 6, 7, 8].map(pcm));
});

test('suppressing speaker echo still allows a brief follow-up on the same microphone', async (t) => {
  const { on, feed, of, samples } = await capture(t);
  await feed(1, 2, 3, 4, 5, ...pause);
  on.duck('hard');
  await feed(6, 6, 6);
  on.duck('');
  await feed(7, 8, 9, 10, ...pause);
  assert.deepEqual(of('end'), [true, true]);
  assert.deepEqual(samples(), [1, 2, 3, 4, 5, 7, 8, 9, 10].map(pcm));
});

async function delayedCall(t, trying) {
  const { Spotter } = await import('../src/renderer/wake-spotter.js');
  const { NameListener } = await import('../src/renderer/wake.js');
  t.mock.method(Spotter, 'load', async () => ({}));
  t.mock.method(performance, 'now', () => 1000);
  const entered = Promise.withResolvers(), finish = Promise.withResolvers();
  t.mock.method(NameListener.prototype, 'hear', async (audio) => {
    entered.resolve();
    await finish.promise;
    return { call: 'hey', score: 1, blocks: [audio], after: 5, quiet: 0 };
  });
  const { on, mic, node, feed, of, samples } = await capture(t);
  const original = node();
  await feed(1, 2);
  on.wake({ on: true, trying, deviceId: '' });
  await mic(0, false);
  node().acknowledge();
  const prior = node().send(3);
  await entered.promise;
  const generation = trying ? 0 : 1;
  if (trying) on.wake({ on: true, trying: false, deviceId: '' });
  else await mic(generation, false);
  node().acknowledge();
  finish.resolve();
  await prior;
  assert.deepEqual(of('called'), []);
  await feed(4);
  await mic(generation);
  on.wake({ on: false, deviceId: '' });
  await feed(5, 6, 7, 8, ...pause);
  assert.equal(node(), original);
  assert.equal(of('called').length, 1);
  assert.deepEqual(of('start'), [generation]);
  assert.deepEqual(samples(), [4, 5, 6, 7, 8].map(pcm));
  assert.deepEqual(of('end'), [true]);
}

test('a delayed wake result is discarded but a fresh call hands off its pre-roll on the same track', (t) => delayedCall(t, false));
test('finishing the local microphone test cannot release a queued test recording as a call', (t) => delayedCall(t, true));

test('a delayed voice score cannot refill the wake-word buffer after a reset', async (t) => {
  const { Spotter } = await import('../src/renderer/wake-spotter.js');
  const { NameListener } = await import('../src/renderer/wake.js');
  const found = { call: 'hey', first: 1, from: 0, to: 0 };
  t.mock.method(Spotter, 'load', async () => ({ reset() {}, push: async () => found }));
  t.mock.method(NameListener.prototype, 'certain', async () => ({ first: 1, score: 1 }));
  t.mock.method(performance, 'now', () => 1000);
  const entered = Promise.withResolvers(), finish = Promise.withResolvers();
  t.mock.method(NameListener.prototype, 'voice', async () => {
    entered.resolve();
    await finish.promise;
    return 0;
  }, { times: 1 });
  const { on, mic, node, feed, of, samples } = await capture(t);
  on.wake({ on: true, deviceId: '' });
  await mic(0, false);
  node().acknowledge();
  await feed(0);
  const prior = node().send(2);
  await entered.promise;
  await mic(1, false);
  node().acknowledge();
  finish.resolve();
  await prior;
  await feed(0, 4);
  assert.deepEqual(of('start'), [1]);
  assert.deepEqual(samples(), [pcm(4)]);
});

for (const stage of ['warm-up', 'confirmation']) {
  test('a reset stops the wake-word ' + stage + ' from feeding the new detector', async () => {
    const { NameListener } = await import('../src/renderer/wake.js');
    const entered = Promise.withResolvers(), finish = Promise.withResolvers();
    let runs = 0;
    const wait = async () => {
      runs++;
      entered.resolve();
      await finish.promise;
    };
    const listener = new NameListener({
      reset() {},
      async score() { if (stage === 'warm-up') await wait(); return 1; },
    }, {
      reset() {},
      push: async () => ({ call: 'hey', first: 1, from: 0, to: 0 }),
      async again() { await wait(); return { best: 1, onward: 1 }; },
    });
    await listener.hear(block(0));
    await listener.hear(block(0));
    const checking = listener.hear(block(2));
    await entered.promise;
    listener.reset();
    finish.resolve();
    assert.equal(await checking, null);
    assert.equal(runs, 1);
  });
}

/** Lets everything that waits for nothing but promises go on. */
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise(setImmediate); };

test('what listens for his name cannot start, and whoever is talking to him already is still heard', async (t) => {
  const { Spotter } = await import('../src/renderer/wake-spotter.js');
  const failing = Promise.withResolvers();
  t.mock.method(Spotter, 'load', () => failing.promise);
  t.mock.method(console, 'error', () => {});
  const { on, mic, node, feed, of, samples } = await capture(t);
  await mic(0, false);
  on.wake({ on: true, deviceId: '' });
  await settle();
  const resting = node();
  await mic(1);
  resting.acknowledge();
  failing.reject(new Error('no such file'));
  await settle();
  assert.equal(node(), resting);
  assert.deepEqual(of('error'), [], 'nothing is wrong with the microphone');
  await feed(1, 2, 3, 4, 5, ...pause);
  assert.deepEqual(samples(), [1, 2, 3, 4, 5].map(pcm));
  assert.deepEqual(of('end'), [true]);
});

test('“Bob” alone, switched on and off again at once, stays off', async (t) => {
  const { Spotter } = await import('../src/renderer/wake-spotter.js');
  const steps = [];
  let now = 'hey', running = 0;
  t.mock.method(Spotter, 'load', async () => ({ follow: (calls) => {
    const step = Promise.withResolvers();
    assert.equal(++running, 1, 'one after the other');
    steps.push(() => { now = calls ? 'bob' : 'hey'; running--; step.resolve(); });
    return step.promise;
  } }));
  const { on, mic } = await capture(t);
  await mic(0, false);
  on.wake({ on: true, deviceId: '' });
  await settle();
  on.wake({ on: true, deviceId: '', bare: true });
  await settle();
  on.wake({ on: true, deviceId: '', bare: false });
  await settle();
  while (steps.length) steps.shift()(), await settle();
  assert.equal(now, 'hey');
  on.wake({ on: true, deviceId: '', bare: true });
  await settle();
  while (steps.length) steps.shift()(), await settle();
  assert.equal(now, 'bob');
});

test('his name switched off while he is awake frees what listened for it, and the talk goes on', async (t) => {
  const { Spotter } = await import('../src/renderer/wake-spotter.js');
  const gone = [], part = (name) => ({ release: () => gone.push(name) });
  t.mock.method(Spotter, 'load', async () => ({ ears: part('ears'), pair: part('pair'), join: part('join') }));
  const { on, mic, node, feed, samples } = await capture(t);
  await mic(0, false);
  on.wake({ on: true, deviceId: '', wanted: true });
  await settle();
  await mic(1);
  on.wake({ on: false, deviceId: '', wanted: true });
  t.mock.timers.tick(3600000);
  await settle();
  assert.deepEqual(gone, [], 'he is only awake, and will rest again');
  on.wake({ on: false, deviceId: '', wanted: false });
  t.mock.timers.tick(60001);
  await settle();
  assert.deepEqual(gone, ['ears', 'pair', 'join']);
  while (node().queue.length) node().acknowledge();
  await feed(1, 2, 3, 4, 5, ...pause);
  assert.deepEqual(samples(), [1, 2, 3, 4, 5].map(pcm));
});

'use strict';
// Exercise actual voice scheduling with a synthetic clock, silent frames and a socket that records requests.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const EventEmitter = require('node:events');
const { Voice } = require('../src/main/voice');
const { Reader } = require('../src/main/text/reader');

const ready = () => new Promise(setImmediate);
function bench(t) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1234567890 });
  const messages = [], audio = [], windows = [], cost = [], zero = Date.now();
  const opts = { mode: 'natural', muted: false };
  const voice = new Voice({ mode: () => opts.mode, getKey: () => '' });
  voice.muted = () => opts.muted;
  voice.ws = { readyState: 1, close() {}, terminate() {}, send: (json) => messages.push(JSON.parse(json)) };
  voice.replies = new Map();
  voice.ready = async () => voice.ws;
  voice.on('audio', ({ pcm }) => audio.push({ at: Date.now() - zero, pcm }));
  voice.on('windows', (text) => windows.push(text));
  voice.on('cost', (amount) => cost.push(amount));
  const requests = () => messages.filter((m) => m.type === 'response.create');
  const created = (id = 'first') => voice.onEvent({ type: 'response.created', response: { id, metadata: requests().at(-1).response.metadata } });
  const delta = (pcm, id = 'first') => voice.onEvent({ type: 'response.output_audio.delta', response_id: id, delta: pcm.toString('base64') });
  const finish = (transcript, id = 'first') => {
    voice.onEvent({ type: 'response.output_audio_transcript.done', response_id: id, transcript });
    voice.onEvent({ type: 'response.done', response: { id, status: 'completed', usage: { output_tokens: 10 } } });
  };
  t.after(() => voice.rest());
  return { voice, opts, audio, windows, cost, messages, requests, created, delta, finish };
}

const syllable = Buffer.alloc(4800, 7);
test('a cached result is audible immediately instead of waiting behind a stalled status', async (t) => {
  const { voice, messages, audio, requests, created, delta, finish, cost } = bench(t);
  voice.hold('All set.', syllable);
  voice.say('Looking now.', { kind: 'say' });
  await ready();
  created();
  t.mock.timers.tick(80);
  voice.say('All set.', { kind: 'done' });
  assert.deepEqual(audio.map((x) => x.at), [80]);
  assert.equal(messages.filter((m) => m.type === 'response.cancel').length, 1);
  delta(syllable);
  finish('Looking now.');
  finish('Looking now.');
  assert.equal(cost.length, 1);
  assert.equal(requests().length, 1);
  assert.equal(audio.length, 1);
  t.diagnostic(`cached answer at ${audio[0].at} ms, 0 ms after it was ready, with ${cost.length} usage event for the cancelled status`);
});

test('a pending question and an explicit continuation still keep their order before a cached answer', async (t) => {
  const { voice, messages, audio, requests, created, delta, finish } = bench(t);
  voice.hold('All set.', syllable);
  voice.say('Do you agree?', { urgent: true });
  await ready();
  created();
  voice.say('All set.', { kind: 'done' });
  assert.equal(audio.length, 0);
  delta(syllable);
  finish('Do you agree?');
  voice.say('And one more thing.', { more: true });
  await ready();
  created('second');
  voice.say('All set.', { kind: 'done' });
  assert.equal(audio.length, 2);
  delta(syllable, 'second');
  finish('And one more thing.', 'second');
  assert.equal(audio.length, 4);
  assert.equal(requests().length, 2);
  assert.equal(messages.some((m) => m.type === 'response.cancel'), false);
});

test('a repeated in-flight status produces one request and one playback even if the reading cannot be cached', async (t) => {
  const { voice, audio, requests, created, delta, finish } = bench(t);
  voice.say('Still checking.', { kind: 'say' });
  await ready();
  created();
  voice.say('Still checking.', { kind: 'say' });
  delta(syllable);
  finish('Different words.');
  await ready();
  assert.equal(requests().length, 1);
  assert.equal(audio.length, 1);
  assert.equal(voice.current, null);
});

test('leading digital silence is skipped, soft speech and mid-sentence pauses are preserved exactly', async (t) => {
  const { voice, audio, created, delta, finish } = bench(t);
  voice.say('A quiet beginning.');
  await ready();
  created();
  const quietStart = Buffer.alloc(480);
  quietStart.writeInt16LE(1);
  const silence = Buffer.alloc(9600);
  delta(silence);
  delta(Buffer.concat([silence, quietStart, syllable]));
  delta(silence);
  delta(syllable);
  finish('A quiet beginning.');
  const played = Buffer.concat(audio.map((x) => x.pcm));
  const first = played.indexOf(quietStart);
  assert.ok(first >= 0 && first <= 48 * 10, `${first / 48} ms before first nonzero sample`);
  assert.ok(played.subarray(first).equals(Buffer.concat([quietStart, syllable, silence, syllable])));
  assert.ok(voice.recall('A quiet beginning.').equals(played));
  t.diagnostic(`retained ${first / 48} ms of 400 ms of leading zeros and every sample from the first nonzero value`);
});

test('an all-silence stream cannot keep deferring the Windows fallback', async (t) => {
  const { voice, audio, windows, created, delta } = bench(t);
  voice.say('A question?');
  await ready();
  created();
  for (let i = 0; i < 5; i++) {
    delta(Buffer.alloc(9600));
    t.mock.timers.tick(500);
  }
  assert.equal(audio.length, 0);
  assert.deepEqual(windows, ['A question?']);
  assert.equal(voice.replies.size, 0);
});

test('quiet mode is checked again after connection and during the stream, including queued speech', async (t) => {
  const { voice, opts, audio, windows, requests, messages, created, delta, finish, cost } = bench(t);
  voice.say('Waiting.');
  opts.mode = 'off';
  await ready();
  assert.equal(requests().length, 0);
  assert.equal(voice.left(), 0);
  opts.mode = 'natural';
  voice.say('Back again.');
  voice.say('Following.', { more: true });
  await ready();
  created();
  opts.muted = true;
  delta(syllable);
  assert.equal(messages.at(-1).type, 'response.cancel');
  assert.equal(voice.left(), 0);
  opts.muted = false;
  finish('Back again.');
  await ready();
  assert.equal(requests().length, 1);
  assert.deepEqual([audio, windows, cost.length], [[], [], 1]);
});

test('switching to Windows while opening avoids the paid request without losing the line', async (t) => {
  const { voice, opts, windows, requests } = bench(t);
  voice.say('Now local.');
  opts.mode = 'windows';
  await ready();
  assert.equal(requests().length, 0);
  assert.deepEqual(windows, ['Now local.']);
});

test('account refusal routes queued lines to Windows on the first failure and a new key can try again', async (t) => {
  const { voice, requests, created, windows } = bench(t);
  voice.say('Before.');
  voice.say('After.', { more: true });
  await ready();
  created();
  voice.onEvent({ type: 'response.done', response: {
    id: 'first', status: 'failed', status_details: { error: { code: 'insufficient_quota' } },
  } });
  await ready();
  assert.equal(requests().length, 1);
  assert.deepEqual(windows, ['Before.', 'After.']);
  assert.ok(voice.offUntil > Date.now());
  const socket = voice.ws;
  voice.rest();
  assert.equal(voice.offUntil, 0);
  voice.ws = { ...socket };
  voice.say('Fresh.');
  await ready();
  assert.equal(requests().length, 2);
});

test('a rate limit honors the server delay without attempting the next line during that delay', async (t) => {
  const { voice, requests, windows } = bench(t);
  voice.say('One.');
  voice.say('Two.', { more: true });
  await ready();
  voice.onEvent({ type: 'error', error: { code: 'rate_limit_exceeded', message: 'Please try again in 7.2s.' } });
  await ready();
  assert.equal(requests().length, 1);
  assert.deepEqual(windows, ['One.', 'Two.']);
  assert.equal(voice.offUntil - Date.now(), 7200);
  t.mock.timers.tick(7201);
  voice.say('Three.');
  await ready();
  assert.equal(requests().length, 2);
});

test('an explicit natural voice preview remains playable with ordinary speech disabled', async (t) => {
  const { voice, opts, requests, created, delta, audio, finish } = bench(t);
  opts.mode = 'off';
  voice.say('Preview.', { as: 'natural' });
  await ready();
  assert.equal(requests().length, 1);
  created();
  delta(syllable);
  finish('Preview.');
  assert.equal(audio.length, 1);
});

test('Session Saver keeps typed read-aloud and the explicit voice sample local, even during connection', async (t) => {
  const { voice, opts, requests, windows } = bench(t);
  const talk = Object.assign(new EventEmitter(), { active: true, use() {} });
  const settings = { get: (key) => key === 'voice' ? 'natural' : undefined, sessionSaver: true };
  const ctx = { talk, settings, speaker: voice, agent: new EventEmitter(), listen() {}, parts: {} };
  let sample;
  require('../src/main/parts/speech')(ctx);
  require('../src/main/parts/easier')({ ...ctx, home: { page: (_, page) => { sample = page.hear; } } });
  const reader = new Reader(ctx);
  t.after(() => reader.close());
  opts.mode = 'off'; // Bob is answering a typed request
  reader.begin('Read these private words.');
  await ready();
  reader.stop();
  sample();
  await ready();
  assert.deepEqual(windows, ['Read these private words.', 'This is how I sound now. Is it a good pace for you?']);
  assert.equal(requests().length, 0);
  settings.sessionSaver = false;
  sample();
  settings.sessionSaver = true;
  await ready();
  assert.equal(windows.length, 3);
  assert.equal(requests().length, 0);
  settings.sessionSaver = false;
  sample();
  await ready();
  assert.equal(requests().length, 1);
  assert.equal(settings.get('voice'), 'natural');
});

test('a pace change during streaming cannot file the previous voice under the new speed', async (t) => {
  const { voice, requests, created, delta, finish } = bench(t);
  voice.say('Private test phrase.');
  await ready();
  created();
  delta(syllable);
  voice.pace = () => 'slow';
  finish('Private test phrase.');
  assert.equal(voice.recall('Private test phrase.')?.length, undefined);
  voice.say('Private test phrase.');
  await ready();
  assert.equal(requests().length, 2);
  voice.pace = () => 'normal';
  assert.ok(voice.recall('Private test phrase.').equals(syllable));
});

test('private phrases only consult memory and a second read still uses the cache', async (t) => {
  const { voice, requests, audio, created, delta, finish } = bench(t);
  const disk = t.mock.method(fs, 'readFileSync', () => { throw new Error('unexpected disk access'); });
  voice.dir = 'unused';
  voice.say('Private example for the test.');
  await ready();
  created();
  delta(syllable);
  finish('Private example for the test.');
  voice.say('Private example for the test.');
  assert.equal(disk.mock.callCount(), 0);
  assert.equal(audio.length, 2);
  assert.equal(requests().length, 1);
});

test('replacing a recording with a different length keeps memory accounting exact and bounded', (t) => {
  const { voice } = bench(t);
  voice.hold('A.', Buffer.alloc(2000));
  voice.hold('A.', Buffer.alloc(6000));
  voice.hold('B.', Buffer.alloc(1000));
  assert.equal(voice.held, 7000);
  voice.hold('Huge.', Buffer.alloc(24e6 + 2));
  assert.equal(voice.held, 7000);
  assert.equal(voice.memory.size, 2);
});

test('a duplicate cost or a late request error cannot affect the next line', async (t) => {
  const { voice, created, requests, cost, finish, windows, delta } = bench(t);
  voice.say('Earlier.');
  await ready();
  created();
  const [old] = requests();
  assert.ok(old.event_id);
  voice.stop();
  voice.say('Current.');
  await ready();
  created('second');
  voice.onEvent({ type: 'error', error: { code: 'server_error', event_id: old.event_id } });
  finish('Earlier.');
  finish('Earlier.');
  delta(syllable, 'second');
  finish('Current.', 'second');
  assert.deepEqual(windows, []);
  assert.equal(cost.length, 2);
});

test('no new connection is warmed while muted or cooling down', async (t) => {
  const { voice, opts } = bench(t);
  const open = t.mock.method(voice, 'ready');
  opts.muted = true;
  voice.warm();
  voice.check();
  opts.muted = false;
  voice.offUntil = Date.now() + 1000;
  voice.warm();
  voice.check();
  await ready();
  assert.equal(open.mock.callCount(), 0);
});

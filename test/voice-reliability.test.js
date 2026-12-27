'use strict';
// Exercise the cancellation races in-process, without a microphone, sound output or server.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Voice } = require('../src/main/voice');
const { Pieces } = require('../src/main/listen');

const tick = () => new Promise((resolve) => setImmediate(resolve));

function speaker(t) {
  const sent = [], heard = [], paid = [];
  const v = new Voice({ mode: () => 'natural' });
  v.recall = () => null;
  v.replies = new Map();
  v.ws = { readyState: 1, send: (s) => sent.push(JSON.parse(s)), close() {} };
  v.ready = async () => v.ws;
  for (const event of ['windows', 'audio', 'silence']) v.on(event, () => heard.push(event));
  v.on('cost', (amount) => paid.push(amount));
  t.after(() => v.rest());
  return { v, sent, heard, paid, requests: () => sent.filter((x) => x.type === 'response.create') };
}

test('an urgent Windows question cuts off natural speech, releases buffered audio and still accounts for usage', async (t) => {
  const { v, sent, heard, paid, requests } = speaker(t);
  v.say('Opening the menu.');
  v.say('One more thing.', { more: true });
  await tick();
  v.onEvent({ type: 'response.created', response: { id: 'old', metadata: requests()[0].response.metadata } });
  const delta = { type: 'response.output_audio.delta', response_id: 'old', delta: 'AAAA' };
  v.onEvent(delta);
  v.say('Should I continue?', { urgent: true, as: 'windows' });
  assert.equal(v.replies.size, 0);
  assert.equal(v.current, null);
  assert.deepEqual(sent.at(-1), { type: 'response.cancel', response_id: 'old' });
  v.onEvent(delta);
  v.onEvent({ type: 'response.done', response: { id: 'old', status: 'cancelled', usage: { output_tokens: 2 } } });
  await tick();
  assert.equal(requests().length, 1);
  assert.deepEqual(heard, ['audio', 'silence', 'windows']);
  assert.equal(paid.length, 1);
  assert.ok(paid[0] > 0);
});

test('an urgent Windows question cancels speech still connecting, before any audio is ordered', async (t) => {
  const { v, requests, heard } = speaker(t);
  v.say('Just checking.');
  v.say('Send it?', { urgent: true, as: 'windows' });
  await tick();
  assert.equal(requests().length, 0);
  assert.deepEqual(heard, ['silence', 'windows']);
});

test('only the latest status goes out while connecting, but questions and continuations keep their place', async (t) => {
  const { v, requests } = speaker(t);
  v.say('One moment.');
  v.say('Already done.');
  await tick();
  assert.equal(requests().length, 1);
  assert.match(requests()[0].response.input[0].content[0].text, /Already done/);
  v.stop();
  v.say('Are you sure?', { urgent: true });
  v.say('Please confirm.', { more: true });
  await tick();
  assert.match(requests()[1].response.input[0].content[0].text, /Are you sure/);
  assert.equal(v.queue.length, 1);
});

test('muting during connection prevents the request and clears queued speech', async (t) => {
  const { v, requests } = speaker(t);
  v.say('One thought.');
  v.say('Then another.', { more: true });
  v.muted = () => true;
  await tick();
  assert.equal(requests().length, 0);
  assert.equal(v.left(), 0);
});

for (const acknowledged of [false, true]) {
  test(`discarded recording ${acknowledged ? 'after' : 'before'} acknowledgement cannot trigger a costly fallback or steal the next answer`, (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const p = new Pieces(), trouble = [], final = [];
    p.ws = { readyState: 1, send() {}, close() {} };
    t.after(() => p.stop());
    p.on('trouble', (e) => trouble.push(e.code));
    p.on('final', (text) => final.push(text));
    const record = () => {
      for (let i = 0; i < 12; i++) p.audio(Buffer.alloc(1536), true);
      p.cut(p.takes.at(-1));
    };
    const ack = (id) => p.onEvent({ type: 'input_audio_buffer.committed', item_id: id });
    record();
    if (acknowledged) ack('old');
    p.discard();
    t.mock.timers.tick(2600);
    assert.deepEqual(trouble, []);
    record();
    p.commit(380);
    if (!acknowledged) ack('old');
    ack('fresh');
    p.onEvent({ type: 'conversation.item.input_audio_transcription.failed', item_id: 'old', error: { code: 'server_error' } });
    p.onEvent({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'fresh', transcript: 'Open Paint.' });
    assert.deepEqual(final, ['Open Paint.']);
    assert.deepEqual(trouble, []);
    assert.equal(p.waiting.length, 0);
    assert.equal(p.times.length, 1);
  });
}

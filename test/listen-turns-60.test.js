'use strict';
// No microphone. Distinct sample values let us check exactly what reached each socket, including the quietest words.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { WebSocketServer } = require('ws');
const { once } = require('node:events');
const { Transcriber } = require('../src/main/openai');
const { Listener, THRIFTY_PER_MINUTE } = require('../src/main/listen');

const frame = (sample) => Buffer.from(new Int16Array(768).fill(sample).buffer);
const done = (item_id, transcript) => ({ type: 'conversation.item.input_audio_transcription.completed', item_id, transcript });
const ack = (item_id) => ({ type: 'input_audio_buffer.committed', item_id });
const written = (target) => target.sent.filter((m) => m.audio).map((m) => Buffer.from(m.audio, 'base64'));
const bytes = (target) => Buffer.concat(written(target));
const quiet = frame(0), loud = frame(2000);

function socket() {
  return {
    readyState: 1, sent: [],
    send(msg) { this.sent.push(JSON.parse(msg)); },
    close() { this.readyState = 3; },
    terminate() { this.close(); },
  };
}

function listening(t) {
  const stt = new Listener(() => ''), pieces = stt.pieces;
  const live = stt.ws = socket(), slow = pieces.ws = socket();
  const paid = [], final = [], errors = [], notes = [];
  stt.thrifty = () => true;
  stt.on('seconds', (s, rate) => paid.push({ s, rate }));
  stt.on('final', (text) => final.push(text));
  stt.on('error', (e) => errors.push(e.code));
  stt.on('noted', (message) => notes.push(message));
  t.after(() => stt.stop());
  function speak(n, pcm = loud, voice = true) {
    for (let i = 0; i < n; i++) stt.audio(pcm, voice);
  }
  const pause = (n = 8) => speak(n, quiet, false);
  return { stt, pieces, live, slow, final, paid, errors, notes, speak, pause };
}

test('a valid, very soft follow-up with one more detected block keeps the word before the trailing pause', (t) => {
  const { stt, slow, pause, paid } = listening(t);
  for (let i = 0; i < 9; i++) stt.audio(quiet);
  for (const n of [20, 30, 40]) stt.audio(frame(n)); // three blocks of pre-roll with a positive detector score
  stt.audio(frame(50), true); // a short follow-up qualifies with four, see Turns.least
  pause(12);
  stt.commit(128);
  const sent = bytes(slow);
  const values = Array.from({ length: sent.length / quiet.length }, (_, i) => sent.readInt16LE(i * quiet.length));
  assert.deepEqual(values.filter(Boolean), [20, 30, 40, 50]);
  t.diagnostic(`soft follow-up retained ${values.filter(Boolean).length}/4 voiced blocks`);
  assert.equal(paid.length, 1);
  assert.equal(paid[0].rate, THRIFTY_PER_MINUTE);
});

test('the short last word after a pause is preserved even when only one block registered', (t) => {
  const { stt, pieces, slow, final, speak, pause } = listening(t);
  speak(20);
  pause(6);
  speak(1, frame(23), false);
  speak(1, frame(34));
  pause(12);
  stt.commit(680);
  assert.equal(slow.sent.filter((m) => m.type === 'input_audio_buffer.commit').length, 2);
  assert.ok(bytes(slow).includes(Buffer.concat([frame(23), frame(34)])));
  pieces.onEvent(done('1', 'Send it.'));
  pieces.onEvent(done('2', 'No.'));
  assert.deepEqual(final, ['Send it, no.']);
});

test('a short word does not upload a long trailing pause and a rejected cough stays on the PC', (t) => {
  const { stt, slow, speak, pause, paid } = listening(t);
  speak(1);
  speak(3, loud, false);
  pause();
  stt.discard();
  assert.equal(bytes(slow).length, 0);
  assert.deepEqual(paid, []);
  speak(6);
  pause(72);
  stt.commit(192);
  const sent = bytes(slow);
  assert.ok(sent.includes(Buffer.concat(Array(6).fill(loud))));
  assert.ok(sent.length <= 14 * loud.length, `${sent.length / loud.length} blocks for six of speech`);
  assert.ok(Math.abs(paid[0].s - sent.length / 48000) < 1e-6);
  t.diagnostic(`discarded cough sent 0 bytes, short word with trailing quiet sent ${sent.length / loud.length}/78 blocks`);
});

test('thrifty speech is sent in batches without moving the first commit or changing a single sample', (t) => {
  const { stt, slow, speak, pause, paid } = listening(t);
  const samples = Array.from({ length: 32 }, (_, i) => frame(1200 + i));
  for (const pcm of samples) speak(1, pcm);
  assert.ok(written(slow).length > 0, 'an upload is already in flight as they finish');
  pause(4);
  assert.equal(slow.sent.at(-1).type, 'input_audio_buffer.commit');
  assert.ok(bytes(slow).equals(Buffer.concat([...samples, ...Array(4).fill(quiet)])));
  assert.ok(written(slow).length <= 6, `${written(slow).length} appends for 36 blocks`);
  pause(4);
  stt.commit(1024);
  assert.equal(paid.length, 1);
  assert.ok(Math.abs(paid[0].s - 1.152) < 1e-6);
  t.diagnostic(`36 blocks in ${written(slow).length} appends, ${bytes(slow).length} PCM bytes identical at the 128 ms pause`);
});

test('a closing socket never starts the paid timer or charges before an actual replay', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { stt, pieces, slow, paid, notes, speak, pause } = listening(t);
  slow.readyState = 2;
  speak(25);
  pause();
  stt.commit(800);
  assert.deepEqual(paid, []);
  t.mock.timers.tick(2600);
  assert.deepEqual(notes, []);
  pieces.ws = socket();
  pieces.replay();
  assert.equal(paid.length, 1);
  assert.equal(bytes(pieces.ws).length, 29 * loud.length);
  assert.equal(pieces.ws.sent.at(-1).type, 'input_audio_buffer.commit');
});

test('a duplicate completion cannot consume a new piece still waiting for its ID', (t) => {
  const { stt, pieces, final, speak } = listening(t);
  speak(15);
  stt.commit(480);
  pieces.onEvent(done('old', 'First.'));
  speak(15);
  stt.commit(480);
  pieces.onEvent(done('old', 'First.'));
  pieces.onEvent(done('new', 'Second.'));
  assert.deepEqual(final, ['First.', 'Second.']);
});

test('out-of-order pieces cannot surface a bare command or lose the qualification during recovery', async (t) => {
  const { stt, pieces, live, final, speak, pause, paid } = listening(t);
  const partial = [];
  stt.on('partial', (text) => partial.push(text));
  for (let i = 1; i <= 3; i++) {
    speak(18, frame(i * 1000));
    pause(5);
    pieces.onEvent(ack('p' + i));
  }
  stt.commit(1900);
  pieces.onEvent(done('p2', 'Not.'));
  assert.deepEqual(partial, []);
  await stt.takeOver({ code: 'slow', message: 'fixture' });
  assert.equal(bytes(live).includes(frame(2000)), false, 'already transcribed sound is never resent');
  assert.ok(bytes(live).includes(frame(1000)) && bytes(live).includes(frame(3000)));
  assert.equal(live.sent.filter((e) => e.type === 'input_audio_buffer.commit').length, 2);
  stt.onEvent(ack('a'));
  stt.onEvent(ack('b'));
  stt.onEvent(done('b', 'Send it.'));
  assert.deepEqual(final, []);
  stt.onEvent(done('a', 'Please do.'));
  assert.deepEqual(final, ['Please do not, send it.']);
  assert.deepEqual(partial, []);
  assert.equal(stt.writing, false);
  assert.equal(stt.order.length, 0);
  assert.equal(paid.filter((p) => p.rate === THRIFTY_PER_MINUTE).length, 3);
});

test('a failed missing piece cannot turn a qualified answer into an unconditional yes', async (t) => {
  const { stt, pieces, final, speak, pause } = listening(t);
  speak(17);
  pause();
  pieces.onEvent(done('yes', 'Yes.'));
  speak(16);
  stt.commit(1200);
  await stt.takeOver({ code: 'slow', message: 'fixture' });
  stt.onEvent({ type: 'conversation.item.input_audio_transcription.failed', item_id: 'lost' });
  assert.deepEqual(final, ['']);
  assert.equal(stt.writing, false);
});

test('an empty second piece is not permission to act on a partial yes', (t) => {
  const { stt, pieces, final, speak, pause } = listening(t);
  speak(16);
  pause(5);
  pieces.onEvent(done('first', 'Yes.'));
  speak(14);
  stt.commit(960);
  pieces.onEvent({ type: 'error', error: { code: 'input_audio_buffer_commit_empty' } });
  assert.deepEqual(final, ['']);
  assert.equal(stt.order.length, 0);
});

test('a blank transcript for a voiced part cannot silently shorten a qualified answer', (t) => {
  const { stt, pieces, final, speak, pause } = listening(t);
  const partial = [];
  stt.on('partial', (text) => partial.push(text));
  speak(16);
  pause(5);
  speak(14);
  pause(5);
  pieces.onEvent(ack('first'));
  pieces.onEvent(ack('second'));
  pieces.onEvent(done('second', ' '));
  pieces.onEvent(done('first', 'Yes.'));
  stt.commit(960);
  assert.deepEqual(partial.filter(Boolean), []);
  assert.deepEqual(final, ['']);
});

test('fallback delayed by a new live recording cannot replay a stale command or reset its deadline', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1234567890 });
  const { stt, live, final, speak, errors } = listening(t);
  const old = frame(1240);
  speak(16, old);
  stt.commit(512);
  stt.lively = () => true;
  speak(15);
  await stt.takeOver({ code: 'slow', message: 'fixture' });
  t.mock.timers.tick(8500);
  stt.commit(480);
  assert.equal(bytes(live).includes(old), false);
  stt.onEvent(done('fresh', 'Fresh request.'));
  assert.deepEqual(final, ['', 'Fresh request.']);
  assert.deepEqual(errors, ['late']);
  assert.equal(stt.writing, false);
});

test('an empty live commit settles the matching turn immediately and cannot steal the next transcript', (t) => {
  const { stt, final, speak } = listening(t);
  stt.lively = () => true;
  speak(2);
  stt.commit(64);
  stt.onEvent({ type: 'error', error: { code: 'input_audio_buffer_commit_empty' } });
  assert.deepEqual(final, ['']);
  assert.equal(stt.writing, false);
  speak(12);
  stt.commit(384);
  stt.onEvent(done('next', 'Next tab.'));
  assert.deepEqual(final, ['', 'Next tab.']);
});

test('losing one path invalidates undelivered replies on the other and prevents late fallback', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { stt, pieces, final, speak, notes } = listening(t);
  speak(18);
  stt.commit(576);
  pieces.onEvent(ack('lost'));
  stt.lively = () => true;
  speak(10);
  stt.commit(320);
  stt.onEvent(ack('stale'));
  pieces.giveUp();
  stt.onEvent(done('stale', 'Yes.'));
  t.mock.timers.tick(3000);
  assert.deepEqual([notes, final], [[], []]);
  stt.ws = socket();
  speak(10);
  stt.commit(320);
  stt.onEvent(done('fresh', 'Next tab.'));
  assert.deepEqual(final, ['Next tab.']);
});

test('loss on the other line closes a socket with an unacknowledged commit before it can steal the next turn', (t) => {
  const { stt, pieces, live, final, speak } = listening(t);
  stt.lively = () => true;
  speak(14);
  stt.commit(448);
  pieces.giveUp();
  assert.equal(live.readyState, 3);
  assert.equal(stt.writing, false);
  stt.ws = socket();
  speak(10);
  stt.commit(320);
  stt.onEvent(done('another', 'No.'));
  assert.deepEqual(final, ['No.']);
});

test('a live request interrupted by a closing socket charges only the samples it could send', (t) => {
  const { stt, live, speak, paid } = listening(t);
  stt.lively = () => true;
  speak(4);
  live.readyState = 2;
  speak(4);
  stt.commit(256);
  assert.equal(bytes(live).length, 4 * loud.length);
  assert.equal(paid.length, 4);
  stt.reset();
  stt.ws = socket();
  stt.replay();
  assert.equal(bytes(stt.ws).length, 8 * loud.length);
  assert.ok(Math.abs(paid.reduce((sum, x) => sum + x.s, 0) - 12 * 0.032) < 1e-6);
});

test('a service refusal while connected cannot retry on another model after the timer fires', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { stt, live, pieces, notes, errors, speak } = listening(t);
  speak(20);
  stt.commit(640);
  pieces.onEvent({ type: 'error', error: { code: 'insufficient_quota' } });
  t.mock.timers.tick(3000);
  assert.deepEqual(errors, ['quota']);
  assert.equal(bytes(live).length, 0);
  assert.deepEqual(notes, []);
  assert.equal(stt.writing, false);
});

test('an account refusal on the live line abandons buffered audio and prevents delayed replays', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { stt, live, errors, final, speak } = listening(t);
  stt.lively = () => true;
  speak(15);
  stt.commit(480);
  stt.onEvent({ type: 'error', error: { code: 'invalid_api_key' } });
  assert.equal(stt.writing, false);
  assert.equal(live.readyState, 3);
  stt.onEvent(done('late', 'Yes.'));
  t.mock.timers.tick(12000);
  assert.deepEqual([errors, final], [['auth'], []]);
});

test('a socket that closes in the middle of replay only counts transmitted samples', (t) => {
  const { stt, live, paid, speak } = listening(t);
  stt.lively = () => true;
  live.readyState = 2;
  speak(8);
  stt.commit(256);
  stt.reset();
  const next = stt.ws = socket(), record = next.send.bind(next);
  next.send = (value) => {
    record(value);
    if (next.sent.length === 3) next.readyState = 2;
  };
  stt.replay();
  assert.equal(bytes(next).length, 3 * loud.length);
  assert.equal(stt.turns.length, 0);
  assert.ok(Math.abs(paid.reduce((s, x) => s + x.s, 0) - 3 * 0.032) < 1e-6);
});

test('a temporarily slow request does not make later turns pay live rates after recovery', async (t) => {
  const { stt, pieces } = listening(t);
  pieces.times = [700, 800, 980, 835];
  await stt.takeOver({ code: 'slow', message: 'fixture' });
  stt.restUntil = 0;
  assert.equal(stt.may(), true);
});

test('live replies for a discarded or completed recording cannot finish a newer one', (t) => {
  const { stt, final, speak } = listening(t);
  stt.lively = () => true;
  speak(8);
  stt.onEvent({ type: 'conversation.item.input_audio_transcription.delta', item_id: 'discard', delta: 'Yes.' });
  stt.discard();
  speak(15);
  stt.commit(480);
  stt.onEvent(done('discard', 'Yes.'));
  stt.onEvent(done('new', 'No.'));
  stt.onEvent(done('new', 'No.'));
  assert.deepEqual(final, ['No.']);
});

test('cancelling retires both listening paths, clears delayed work and permits a clean restart', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { stt, pieces, slow, live, final, notes, speak, pause, errors } = listening(t);
  stt.configure({ keywords: ['Private'], context: 'Previous question' });
  speak(20);
  pause();
  stt.commit(640);
  stt.lively = () => true;
  speak(20);
  stt.commit(640);
  stt.onEvent({ type: 'conversation.item.input_audio_transcription.delta', item_id: 'pending', delta: 'Yes.' });
  speak(8);
  stt.cancel();
  stt.cancel();
  assert.equal(stt.writing, false);
  assert.equal(stt.now, null);
  assert.deepEqual([stt.order, stt.later, stt.takes, pieces.takes, pieces.waiting], [[], [], [], [], []]);
  assert.deepEqual([slow.readyState, live.readyState], [3, 3]);
  assert.deepEqual([stt.context, pieces.context, stt.keywords, pieces.keywords], ['', '', [], []]);
  t.mock.timers.tick(15000);
  pieces.onEvent(done('pending', 'Yes.'));
  stt.onEvent(done('pending', 'Yes.'));
  assert.deepEqual([notes, final, errors], [[], [], []]);
  stt.ws = socket();
  speak(12);
  stt.commit(384);
  stt.onEvent(done('current', 'Next tab.'));
  assert.deepEqual(final, ['Next tab.']);
});

test('a transient server problem does not blacklist thrifty listening for the whole session', async (t) => {
  const { stt } = listening(t);
  await stt.takeOver(Object.assign(new Error('temporarily unavailable'), { code: 'busy' }));
  assert.equal(stt.may(), false);
  stt.restUntil = 0;
  assert.equal(stt.may(), true);
});

test('a new account starts without either refusal or a speed penalty from the previous one', (t) => {
  const { stt, pieces } = listening(t);
  Object.assign(stt, { refused: true, onlySince: Date.now(), restUntil: Date.now() + 5000 });
  pieces.times = [900, 950, 1000, 1050];
  stt.stop();
  assert.equal(stt.may(), true);
  assert.equal(stt.onlySince, 0);
  assert.equal(pieces.times.length, 0);
});

async function loopback(t, key) {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await once(server, 'listening');
  const previous = process.env.BOB_API_BASE;
  process.env.BOB_API_BASE = `ws://127.0.0.1:${server.address().port}`;
  const stt = new Transcriber(key);
  t.after(() => {
    stt.stop();
    for (const client of server.clients) client.terminate();
    server.close();
    if (previous === undefined) delete process.env.BOB_API_BASE;
    else process.env.BOB_API_BASE = previous;
  });
  return { server, stt };
}

test('stop during a handshake followed by an immediate restart sends nothing over the first socket', async (t) => {
  let key = 'first';
  const { server, stt } = await loopback(t, () => key), received = [];
  server.on('connection', (ws, request) => {
    ws.on('message', (msg) => {
      received.push([request.headers.authorization, JSON.parse(msg).type]);
      if (received.length === 2) server.emit('both');
    });
  });
  const both = once(server, 'both', { signal: AbortSignal.timeout(3000) });
  const first = stt.start();
  stt.stop();
  key = 'second';
  const next = stt.start();
  stt.audio(loud);
  await Promise.all([first, next, both]);
  assert.deepEqual(received, [['Bearer second', 'session.update'], ['Bearer second', 'input_audio_buffer.append']]);
});

test('a flapping socket backs off re-uploading the same turn, but the next turn gets prompt recovery', async (t) => {
  const { server, stt } = await loopback(t, () => 'fixture');
  const delays = [], reconnect = stt.reconnect.bind(stt);
  stt.reconnect = (delay) => {
    delays.push(delay);
    reconnect(delay);
  };
  let attempts = 0;
  server.on('connection', (ws) => ws.on('message', (message) => {
    if (JSON.parse(message).type !== 'input_audio_buffer.commit') return;
    ++attempts;
    if (attempts === 4 || attempts === 6) ws.send(JSON.stringify(done('line', 'Received.')));
    else ws.close();
  }));
  await stt.start();
  for (let i = 0; i < 2; i++) {
    const result = once(stt, 'final', { signal: AbortSignal.timeout(5000) });
    stt.audio(loud);
    stt.commit(32);
    const [text] = await result;
    assert.equal(text, 'Received.');
  }
  assert.deepEqual(delays, [0, 400, 800, 0]);
});

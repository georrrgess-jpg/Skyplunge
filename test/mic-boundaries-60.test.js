'use strict';
// Exercise the real session and both transcribers, including their socket
// callbacks. No listening port, device, desktop, or model is needed.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');

const frame = (id) => Buffer.from(new Int16Array(768).fill(id).buffer);
const sample = (pcm) => Buffer.from(pcm).readInt16LE();

class Socket extends EventEmitter {
  static OPEN = 1;
  constructor(_url, options) {
    super();
    this.auth = options.headers.Authorization;
    this.readyState = Socket.OPEN;
    this.pending = [];
    this.commits = [];
    queueMicrotask(() => this.emit('open'));
  }
  send(json) {
    const { type, audio } = JSON.parse(json);
    if (audio) {
      const bytes = Buffer.from(audio, 'base64');
      for (let i = 0; i < bytes.length; i += 1536) this.pending.push(bytes.readInt16LE(i));
    } else if (type === 'input_audio_buffer.commit') this.commits.push(this.pending.splice(0));
    else if (type === 'input_audio_buffer.clear') this.pending = [];
  }
  reply(id, text) {
    const type = 'conversation.item.input_audio_transcription.';
    this.emit('message', JSON.stringify({ type: type + 'delta', item_id: id, delta: text }));
    this.emit('message', JSON.stringify({ type: type + 'completed', item_id: id, transcript: text }));
  }
  close() { this.readyState = 3; this.emit('close'); }
  terminate() { this.close(); }
  ping() {}
}

const ws = require('ws'), entry = require.cache[require.resolve('ws')];
try {
  entry.exports = Socket;
  require('../src/main/openai');
} finally {
  entry.exports = ws;
}
const { rig } = require('./rig');
const { Wake } = require('../src/main/wake');

async function ears(t, mode) {
  const { talk } = rig(t), { stt, settings } = talk;
  for (const k of ['start', 'commit', 'discard']) delete stt[k]; // undo the rig's transcript shortcuts
  const get = settings.get;
  settings.get = (key) => key === 'listening' ? mode : get(key);
  talk.speculative = () => false;
  await talk.start({ voice: false });
  await talk.setVoice(true);
  return { talk, stt, socket: () => (mode === 'thrifty' ? stt.pieces : stt).ws };
}

test('rest lets the wake-word listener claim the microphone before talking releases it', async (t) => {
  const { talk } = await ears(t, 'live');
  const updates = [];
  new Wake({
    talk, agent: talk.agent, typing: () => false, bar() {},
    settings: { get: (key) => key === 'wakeWord', key: () => 'fixture' },
    capture: (channel, { on }) => updates.push([channel, on]),
  });
  talk.on('discard-mic', () => updates.push(['mic', talk.active]));
  talk.end();
  assert.deepEqual(updates, [['wake', true], ['mic', false]]);
});

test('idle sound cannot choose the next listening mode or displace a delayed transcript', async (t) => {
  const { talk, stt } = await ears(t, 'thrifty');
  const sent = [];
  talk.submit = async (text) => sent.push(text);
  talk.speechStart();
  talk.audio(frame(101));
  talk.speechEnd(true);
  talk.audio(frame(102));
  stt.lively = () => true;
  talk.speechStart();
  talk.audio(frame(103));
  talk.speechEnd(true);
  await stt.start();
  assert.deepEqual(stt.pieces.ws.commits, [[101]]);
  assert.deepEqual(stt.ws.commits, [[103]]);
  stt.ws.reply('later', 'Press Tab.');
  assert.deepEqual(sent, []);
  stt.pieces.ws.reply('first', 'Press Enter.');
  assert.deepEqual(sent, ['Press Enter.', 'Press Tab.']);
});

for (const mode of ['live', 'thrifty']) {
  test(mode + ' rejects idle PCM and the tails of key replacement, Stop, mute and rest', async (t) => {
    const { talk, stt, socket } = await ears(t, mode);
    const heard = [], changes = [];
    talk.on('discard-mic', () => changes.push(talk.micGeneration));
    talk.live = { begins() {}, ends() {}, cancel() {}, hears: (pcm) => heard.push(sample(pcm)) };
    talk.audio(frame(99));
    assert.equal(stt.writing, false);
    const interruptions = [
      async () => { talk.settings.key = () => 'replacement'; await talk.keyChanged(true); },
      () => talk.stopEverything(),
      async () => { talk.muted = true; talk.speechStart(); talk.audio(frame(98)); talk.muted = false; await talk.setVoice(true); },
      async () => { talk.end(); await talk.start({ voice: false }); await talk.setVoice(true); },
      async () => { await talk.setVoice(false); await talk.setVoice(true); },
    ];
    for (const [i, cancel] of interruptions.entries()) {
      const n = i * 3 + 1, old = socket(), generation = talk.micGeneration;
      talk.speechStart(generation);
      talk.audio(frame(n));
      await cancel();
      assert.equal(old.readyState, 3);
      assert.ok(changes.at(-1) > generation);
      const cost = talk.cost, blocks = talk.ahead.ear.blocks;
      talk.speechStart(generation); // a start already posted when the turn was cancelled
      talk.voiced(true);
      talk.audio(frame(n + 1));
      talk.sounded({ quiet: 256 });
      talk.speechEnd(true);
      assert.deepEqual([stt.writing, stt.now, talk.spoken.length, talk.how, talk.listening], [false, null, 0, null, false]);
      assert.equal(talk.ahead.ear.blocks, blocks);
      assert.equal(talk.cost, cost);
      talk.speechStart();
      talk.audio(frame(n + 2)); // includes the case where the replacement socket is still opening
      talk.speechEnd(true);
      await stt.start();
      assert.equal(socket().auth, 'Bearer replacement');
      assert.deepEqual(socket().commits, [[n + 2]]);
      assert.deepEqual(heard.splice(0), [n, n + 2]);
      talk.audio(frame(97)); // between two turns, while a valid transcript is pending
      assert.equal(stt.now, null);
      assert.deepEqual(socket().pending, []);
    }
  });

  test(mode + ' drops a late transcript from a retired socket without losing the new answer', async (t) => {
    const { talk, stt, socket } = await ears(t, mode);
    const old = socket(), submitted = [], partials = [];
    talk.submit = async (text) => submitted.push(text);
    stt.on('partial', (text) => partials.push(text));
    talk.speechStart();
    talk.audio(frame(1500));
    talk.speechEnd(true);
    await talk.keyChanged(true);
    talk.speechStart(talk.micGeneration);
    talk.audio(frame(1600));
    talk.speechEnd(true);
    old.reply('old', 'Press Delete.');
    assert.deepEqual([partials, submitted], [[], []]);
    assert.equal(talk.spoken.length, 1);
    socket().reply('fresh', 'Press Enter.');
    assert.deepEqual(submitted, ['Press Enter.']);
    assert.equal(stt.writing, false);
    assert.equal(talk.spoken.length, 0);
  });

  test(mode + ' keeps normal, short follow-up and wake-word pre-roll after a fresh start', async (t) => {
    const { talk, socket } = await ears(t, mode);
    const { Turns } = await import('../src/renderer/turns.js');
    const turns = new Turns({
      start: () => talk.speechStart(talk.micGeneration),
      audio: (pcm, voice) => { if (voice !== undefined) talk.voiced(voice); talk.audio(pcm); },
      end: (ok) => talk.speechEnd(ok),
    });
    const say = (...ids) => {
      for (const id of ids) turns.hear(frame(id), id ? 0.95 : 0, false, id ? 0.1 : 0);
    };
    const pause = Array(8).fill(0);
    await talk.keyChanged(true);
    say(...pause, 0, 10, 20, 30, 40, 50, ...pause);
    say(11, 21, 31, 41, ...pause); // the fourth hit alone follows the pre-roll
    turns.join({ blocks: [1200, 1300, 1400, 1500, 1600].map(frame), after: 5, quiet: 0 });
    say(...pause);
    assert.deepEqual(socket().commits.map((ids) => ids.filter(Boolean)), [
      [10, 20, 30, 40, 50], [11, 21, 31, 41], [1200, 1300, 1400, 1500, 1600],
    ]);
  });
}

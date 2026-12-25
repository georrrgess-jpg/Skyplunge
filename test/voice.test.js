'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { start } = require('./fake-openai');
const { Voice, speakable } = require('../src/main/voice');
const { Transcriber } = require('../src/main/openai');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function rig(t, { mode = 'natural' } = {}) {
  const fake = await start();
  process.env.BOB_API_BASE = fake.base;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-voice-'));
  const make = () => new Voice({ getKey: () => 'k', mode: () => mode, dir });
  const voice = make();
  const log = [];
  const watch = (v) => {
    for (const e of ['audio', 'end', 'silence', 'windows', 'cost']) v.on(e, (x) => log.push([e, x, Date.now()]));
    return v;
  };
  watch(voice);
  t.after(async () => {
    voice.rest();
    await fake.close();
    delete process.env.BOB_API_BASE;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const seen = (e) => log.filter((x) => x[0] === e);
  const until = async (fn, ms = 4000) => {
    for (const t0 = Date.now(); !fn(); await sleep(5)) assert.ok(Date.now() - t0 < ms, 'took too long');
  };
  return { fake, voice, log, seen, until, make: () => watch(make()) };
}

test('reads a line aloud, then plays it from disk the next time', async (t) => {
  const r = await rig(t);
  r.voice.say('Opening Chrome.', { stock: true });
  await r.until(() => r.seen('end').length === 1);
  assert.deepEqual(r.fake.said, ['Opening Chrome.']);
  assert.equal(r.fake.sessions[0].audio.output.format.rate, 24000);
  assert.equal(r.fake.sessions[0].audio.input.turn_detection, null);
  assert.ok(r.seen('audio').length > 2, 'it streams instead of waiting for the end');
  assert.ok(r.seen('cost')[0][1] > 0);

  const later = r.make();
  later.say('Opening Chrome.', { stock: true });
  assert.equal(r.seen('end').length, 2, 'at once');
  assert.equal(r.fake.said.length, 1, 'without asking again');
  later.rest();
});

test('a new pace holds from the next line on, over the same connection, and old recordings of the other pace stay out of it', async (t) => {
  const r = await rig(t);
  r.voice.say('Opening Chrome.', { stock: true });
  await r.until(() => r.seen('end').length === 1);
  assert.equal(r.fake.sessions[0].audio.output.speed, 1.1);
  r.voice.pace = () => 'slow';
  r.voice.say('Opening Chrome.', { stock: true });
  await r.until(() => r.seen('end').length === 2);
  assert.deepEqual(r.fake.said, ['Opening Chrome.', 'Opening Chrome.'], 'said again, slower');
  assert.ok(r.fake.sessions.some((s) => s.audio.output.speed < 1));
});

test('private lines and wrong readings are never kept', async (t) => {
  const r = await rig(t);
  r.voice.say('Sent it to Dana.');
  await r.until(() => r.seen('end').length === 1);
  r.fake.transcriptOf = () => 'Sure! Which browser?';
  r.voice.say('Opening Edge.', { stock: true });
  await r.until(() => r.seen('end').length === 2);
  assert.equal(r.voice.recall('Opening Edge.'), null);
  assert.equal(r.make().recall('Sent it to Dana.'), null, 'not on disk');
});

test('the same line is not paid for twice while he is running, whatever it says', async (t) => {
  const r = await rig(t);
  r.voice.say('Sent it to Dana.');
  await r.until(() => r.seen('end').length === 1);
  r.voice.say('Sent it to Dana.');
  assert.equal(r.seen('end').length, 2, 'at once');
  assert.equal(r.fake.said.length, 1);
});

test('the time, the volume and timers are kept, what is about somebody is not', async (t) => {
  const r = await rig(t);
  r.voice.pump = () => {};
  const kept = (line) => (r.voice.say(line), r.voice.queue[0].stock);
  for (const line of ['It’s 3:47 PM.', 'It’s 15:07.', '10 minutes, starting now.', 'One hour and 5 minutes, starting now.', 'Volume at 40%.', '87%, and charging.', '40%, about 3 hours left.']) assert.ok(kept(line), line);
  for (const line of ['It’s 3:47 PM in Dana’s town.', 'You have 300 dollars.', '10 minutes until the dentist.', '40% of your savings.']) assert.ok(!kept(line), line);
});

test('of a long text only the next part is made, so cutting him off saves the rest', async (t) => {
  const r = await rig(t);
  const parts = Array.from({ length: 6 }, (_, i) => `This is sentence number ${i + 1}, and it is about as long as such a sentence of his usually is, or a little longer.`);
  r.voice.say(parts.join(' '));
  await r.until(() => r.seen('end').length >= 1);
  await sleep(150);
  assert.ok(r.fake.said.length <= 2, `${r.fake.said.length} parts`);
  assert.deepEqual(r.fake.said, parts.slice(0, r.fake.said.length));
  assert.equal(r.voice.left(), Infinity, 'there is more to come');
  // Nothing is missing when he is left to it, and there is no gap.
  const early = [];
  r.voice.on('audio', () => early.push(r.voice.playedBy - Date.now()));
  r.voice.playedBy = Date.now() + 3100;
  r.voice.pump();
  const { length } = r.fake.said;
  await r.until(() => r.fake.said.length > length, 1000);
  await r.until(() => early.length > 0);
  assert.ok(early[0] > 2000, `${early[0]} ms before it was needed`);
  r.voice.stop();
  const made = r.fake.said.length;
  await sleep(200);
  assert.equal(r.fake.said.length, made);
});

test('what is used stays when the store is full', async (t) => {
  const r = await rig(t);
  r.voice.keep('Old but used.', Buffer.alloc(9.6e4), true);
  const past = new Date(Date.now() - 864e5);
  fs.utimesSync(r.voice.file('Old but used.'), past, past);
  r.make().recall('Old but used.');
  await sleep(50);
  assert.ok(fs.statSync(r.voice.file('Old but used.')).mtimeMs > Date.now() - 60e3);
});

test('waking connects, and pays for no line that nobody has asked for', async (t) => {
  const r = await rig(t);
  r.voice.warm();
  await r.until(() => r.fake.sessions.length === 1);
  await sleep(150);
  assert.deepEqual(r.fake.said, []);
});

test('stops mid-sentence, and a newer line skips the queue', async (t) => {
  const r = await rig(t);
  r.voice.say('This is a very long explanation that goes on and on and on for a good while.');
  await r.until(() => r.seen('audio').length >= 2);
  r.voice.stop();
  const n = r.seen('audio').length;
  await sleep(120);
  assert.equal(r.seen('audio').length, n);
  assert.equal(r.fake.cancelled.length, 1);
  assert.equal(r.seen('silence').length, 1);

  r.voice.say('One.');
  r.voice.say('Two.');
  r.voice.say('Three.');
  await r.until(() => r.fake.said.includes('Three.'));
  assert.ok(!r.fake.said.includes('Two.'));
});

test('falls back to the Windows voice, and stops trying for a while', async (t) => {
  const r = await rig(t);
  r.fake.voiceBroken = true;
  r.voice.say('Hello.');
  await r.until(() => r.seen('windows').length === 1);
  r.voice.say('Hello again.');
  await r.until(() => r.seen('windows').length === 2);
  r.voice.say('Third.');
  assert.equal(r.seen('windows').length, 3, 'no waiting once it is known to be broken');
  assert.equal(r.fake.said.length, 2);
});

test('the Windows voice says a long answer in order, without cutting itself off', async (t) => {
  const r = await rig(t);
  r.fake.voiceBroken = true;
  const said = [];
  r.voice.on('windows', (line, more) => said.push([line, !!more]));
  r.voice.say('One.');
  r.voice.say('Two.', { more: true });
  r.voice.say('Three.', { more: true });
  await r.until(() => said.length === 3);
  assert.deepEqual(said, [['One.', false], ['Two.', true], ['Three.', true]]);
});

test('knows his own voice', async (t) => {
  const r = await rig(t);
  r.voice.say('Should I send it to Dana?');
  await r.until(() => r.seen('audio').length > 0);
  assert.ok(r.voice.talking());
  assert.ok(r.voice.isEcho('send it to Dana'));
  assert.ok(r.voice.isEcho('Send it.'));
  for (const real of ['Yes.', 'Yes, send it.', 'No, wait', 'Stop']) assert.ok(!r.voice.isEcho(real), real);
  assert.equal(speakable('Done 🎉 see https://x.com/a?b "now"'), 'Done see x.com now');
});

async function ears(t) {
  const fake = await start();
  process.env.BOB_API_BASE = fake.base;
  const stt = new Transcriber(() => 'k');
  const log = [];
  for (const e of ['final', 'revised', 'error']) stt.on(e, (x) => log.push([e, x, Date.now()]));
  await stt.start();
  t.after(async () => {
    stt.stop();
    await fake.close();
    delete process.env.BOB_API_BASE;
  });
  const speakFor = async (ms) => {
    for (let i = 0; i < ms; i += 32) {
      stt.audio(new Uint8Array(1536));
      await sleep(32);
    }
    stt.commit();
    return Date.now();
  };
  return { fake, stt, log, speakFor };
}

test('a finished sentence counts before OpenAI marks it final', async (t) => {
  const r = await ears(t);
  r.fake.heard.push('Close this tab.');
  const ended = await r.speakFor(900);
  await sleep(800);
  assert.deepEqual(r.log.map((x) => x.slice(0, 2)), [['final', 'Close this tab.']]);
  assert.ok(r.log[0][2] - ended < 420, `${r.log[0][2] - ended} ms; the official one takes about 560`);
});

test('a late correction is reported once, and turns stay in order', async (t) => {
  const r = await ears(t);
  r.fake.heard.push({ text: 'Open crime.', final: 'Open Chrome.' }, 'Scroll down.');
  await r.speakFor(400);
  await r.speakFor(400);
  await sleep(900);
  assert.deepEqual(r.log.map((x) => x.slice(0, 2)), [['final', 'Open crime.'], ['revised', 'Open Chrome.'], ['final', 'Scroll down.']]);
});

test('half an answer is never taken for the whole one', async (t) => {
  const r = await ears(t);
  for (const said of ['Yes. Not yet.', 'Yes. Actually wait.', 'Close this tab. Not that.']) {
    r.log.length = 0;
    r.fake.heard.push(said);
    await r.speakFor(500);
    await sleep(850);
    assert.deepEqual(r.log.map((x) => x.slice(0, 2)), [['final', said]]);
  }
  r.log.length = 0;
  r.stt.patience = () => null;
  r.fake.heard.push({ text: 'Yes.', final: 'Yes, but not to Dana.' });
  await r.speakFor(400);
  await sleep(850);
  assert.deepEqual(r.log.map((x) => x.slice(0, 2)), [['final', 'Yes, but not to Dana.']], 'waits for the official version when told to');
});

test('a stream that dies halfway does not leave him mute', async (t) => {
  const r = await rig(t);
  r.fake.stallAfter = 2;
  r.voice.say('This one stops halfway through.');
  await r.until(() => r.seen('audio').length === 2);
  await sleep(60); // let the stream notice
  r.fake.stallAfter = Infinity;
  r.voice.say('Next line.');
  await r.until(() => r.seen('end').length === 1, 5000);
  assert.ok(r.fake.said.includes('Next line.'));
});

test('a question cuts ahead of small talk', async (t) => {
  const r = await rig(t);
  r.voice.say('Here is a rather long story about what I am up to right now, in detail.');
  await r.until(() => r.seen('audio').length > 3);
  r.voice.say('Should I send it?', { urgent: true });
  assert.equal(r.seen('silence').length, 1);
  await r.until(() => r.fake.said.includes('Should I send it?'));
  assert.ok(r.voice.playedBy - Date.now() < 1500);
});

test('resting while connecting costs nothing', async (t) => {
  const r = await rig(t);
  r.voice.warm({ find: () => true });
  r.voice.rest();
  await sleep(400);
  assert.deepEqual(r.fake.said, []);
  assert.equal(r.voice.ws, null);
  r.voice.say('Back again.');
  await r.until(() => r.seen('end').length === 1);
  assert.equal(r.seen('windows').length, 0);
});

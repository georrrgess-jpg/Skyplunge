'use strict';
// Listening for less: pieces of speech written down once they are over, and the dear way with live words
// for when he works, or when the thrifty one fails. No word may be lost, and none paid twice.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Listener, join, THRIFTY_PER_MINUTE } = require('../src/main/listen');
const { LISTEN_PER_MINUTE } = require('../src/main/openai');
const { sound, BLOCK_MS } = require('./speech');
const { start } = require('./fake-openai');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (ok, ms = 6000) => {
  for (const end = Date.now() + ms; !ok(); await sleep(5)) if (Date.now() > end) throw new Error('it never came');
};
const LOUD = sound(true), QUIET = sound(false);

async function ears(t, { lively = () => false } = {}) {
  const fake = await start(), was = process.env.BOB_API_BASE;
  process.env.BOB_API_BASE = fake.base;
  const stt = new Listener(() => 'k'), log = [], paid = { thrifty: 0, live: 0 };
  stt.thrifty = () => true;
  stt.lively = lively;
  for (const e of ['partial', 'final', 'error', 'lost']) stt.on(e, (x, y) => (e !== 'partial' || x) && log.push([e, x?.message ?? x, Date.now(), y]));
  stt.on('seconds', (s, rate = LISTEN_PER_MINUTE) => (paid[rate === THRIFTY_PER_MINUTE ? 'thrifty' : 'live'] += s));
  await stt.start();
  t.after(async () => {
    stt.stop();
    was === undefined ? delete process.env.BOB_API_BASE : (process.env.BOB_API_BASE = was);
    await fake.close();
  });
  /** Numbers are ms: speech, and when negative quiet. As from the microphone, so the end of the turn is quiet as well. */
  const say = async (...parts) => {
    for (let i = 0; i < 9; i++) stt.audio(QUIET);
    for (const ms of parts) for (let i = 0; i < Math.abs(ms) / BLOCK_MS; i++) {
      stt.audio(ms > 0 ? LOUD : QUIET, ms > 0);
      await sleep(BLOCK_MS - 1);
    }
    const last = Date.now();
    for (let i = 0; i < 8; i++) stt.audio(QUIET, false), await sleep(BLOCK_MS - 1);
    stt.commit(500);
    return last;
  };
  return { stt, fake, log, paid, say, of: (e) => log.filter(([x]) => x === e).map(([, text]) => text) };
}

test('pieces are joined as somebody would have written them', () => {
  for (const [a, b, gap, want] of [
    ['Open Chrome.', 'And search for cats.', 200, 'Open Chrome and search for cats.'],
    ['Turn it up.', 'To fifty.', 200, 'Turn it up to fifty.'],
    ['Open the.', 'Chrome window.', 500, 'Open the Chrome window.'],
    ['Open Chrome.', 'Search for cats.', 200, 'Open Chrome, search for cats.'],
    ['What is the weather in New?', 'York?', 150, 'What is the weather in New York?'],
    ['Write to Tom.', 'Tell him I am late.', 700, 'Write to Tom. Tell him I am late.'],
    ['Is it raining?', 'I have no umbrella.', 700, 'Is it raining? I have no umbrella.'],
    ['', 'Yes.', 0, 'Yes.'], ['Yes.', '', 0, 'Yes.'],
  ]) assert.equal(join(a, b, gap), want);
});

test('the words are there about when the turn is over, and only the speech itself is sent', async (t) => {
  const e = await ears(t);
  e.fake.heard = ['Open Chrome.'];
  const last = await e.say(1000);
  await until(() => e.of('final').length);
  const at = e.log.find(([x]) => x === 'final')[2] - last;
  assert.deepEqual(e.of('final'), ['Open Chrome.']);
  assert.ok(at < 128 + 300 + 90, `${at} ms, of which the server took 300`);
  assert.equal(e.fake.pieces.committed, 1);
  assert.ok(e.fake.pieces.sound[0] <= 1.42, `${e.fake.pieces.sound[0]} s for one of speech`);
  assert.equal(e.paid.live, 0);
  assert.ok(Math.abs(e.paid.thrifty - e.fake.pieces.sound[0]) < 0.001);
});

test('they go on after a breath: what they had said is known by then, and nothing is sent twice', async (t) => {
  const e = await ears(t);
  e.fake.pieces.delay = 120;
  e.fake.heard = ['Open Chrome.', 'And search for cats.'];
  await e.say(700, -230, 1100);
  await until(() => e.of('final').length);
  assert.deepEqual(e.of('final'), ['Open Chrome and search for cats.']);
  assert.equal(e.of('partial')[0], 'Open Chrome.', 'he can begin with it');
  const sum = e.fake.pieces.sound.reduce((a, b) => a + b);
  assert.ok(sum > 1.8 && sum < 0.7 + 1.1 + 0.8, `${sum} s`);
  assert.ok(Math.abs(e.paid.thrifty - sum) < 0.001);
});

test('a long pause is not sent, and the soft beginning of what follows is', async (t) => {
  const e = await ears(t), soft = new Uint8Array(new Int16Array(768).fill(1).map((_, i) => Math.sin(i / 6) * 80).buffer);
  e.fake.heard = ['One.', 'Two.'];
  for (let i = 0; i < 20; i++) e.stt.audio(LOUD, true);
  for (let i = 0; i < 40; i++) e.stt.audio(QUIET, false);
  for (let i = 0; i < 3; i++) e.stt.audio(soft, false);
  for (let i = 0; i < 20; i++) e.stt.audio(LOUD, true);
  e.stt.commit(1000);
  await until(() => e.fake.pieces.sound.length === 2);
  assert.ok(e.fake.pieces.sound[1] >= (20 + 3) * 0.032 - 0.001);
  assert.ok(e.fake.pieces.sound.reduce((a, b) => a + b) < 60 * 0.032);
});

test('somebody who gets very soft at the end is heard to the end', async (t) => {
  const e = await ears(t), soft = new Uint8Array(new Int16Array(768).map((_, i) => Math.sin(i / 6) * 300).buffer);
  e.fake.heard = ['Turn it up to', 'fifty.'];
  for (let i = 0; i < 20; i++) e.stt.audio(LOUD, true);
  for (let i = 0; i < 20; i++) e.stt.audio(soft, true); // too soft for the ear, but the detector hears it
  for (let i = 0; i < 8; i++) e.stt.audio(QUIET, false);
  e.stt.commit(1000);
  await until(() => e.of('final').length);
  assert.ok(e.fake.pieces.sound.reduce((a, b) => a + b) >= 40 * 0.032);
});

test('a cough is neither written down nor paid', async (t) => {
  const e = await ears(t);
  for (let i = 0; i < 12; i++) e.stt.audio(QUIET);
  for (let i = 0; i < 4; i++) e.stt.audio(LOUD, i === 0);
  for (let i = 0; i < 8; i++) e.stt.audio(QUIET, false);
  e.stt.discard();
  await sleep(50);
  assert.deepEqual([e.fake.pieces.committed, e.paid.thrifty, e.paid.live, e.stt.pieces.takes.length], [0, 0, 0, 0]);
});

test('while he works the words come live, and what was said before is told first', async (t) => {
  let works = false;
  const e = await ears(t, { lively: () => works });
  e.fake.pieces.delay = 1600;
  e.fake.heard = ['Write a letter.', { text: 'Stop it now please.', pace: 60 }];
  await e.say(500);
  works = true;
  e.stt.expect();
  await e.say(1000);
  assert.ok(e.of('partial').some((x) => /^Stop/.test(x)), 'before the end of it');
  await until(() => e.of('final').length === 2);
  assert.deepEqual(e.of('final'), ['Write a letter.', 'Stop it now please.']);
  assert.ok(e.paid.live > 0.9 && e.paid.thrifty < 1);
});

test('an account that can’t have the thrifty way gets the other one, without a word lost', async (t) => {
  const e = await ears(t);
  e.fake.pieces.refuse = true;
  e.stt.configure({ keywords: ['Chrome'] });
  await sleep(60);
  assert.equal(e.stt.may(), false);
  e.fake.heard = ['Open Chrome.', 'Open Spotify.'];
  await e.say(600);
  await until(() => e.of('final').length);
  assert.deepEqual([e.of('final'), e.paid.thrifty, e.of('error')], [['Open Chrome.'], 0, []]);
});

test('refused in the middle of a sentence: all of it goes the other way', async (t) => {
  const e = await ears(t);
  e.fake.heard = ['Do not delete the report.'];
  for (let i = 0; i < 20; i++) e.stt.audio(LOUD, true);
  e.stt.takeOver(Object.assign(new Error('nope'), { code: 'model_not_found' }));
  for (let i = 0; i < 20; i++) e.stt.audio(LOUD, true);
  await sleep(100);
  e.stt.commit(1000);
  await until(() => e.of('final').length);
  assert.deepEqual(e.of('final'), ['Do not delete the report.']);
  assert.ok(Math.abs(e.paid.live - 40 * 0.032) < 0.01, `${e.paid.live}`);
});

test('a piece without an answer is written down the other way, and joined to what there was', async (t) => {
  const e = await ears(t);
  e.fake.pieces.delay = 60;
  e.fake.heard = ['Open Chrome.', { text: 'never', delay: 60e3 }, 'And search for cats.'];
  await e.say(700, -230, 800);
  await until(() => e.of('final').length);
  assert.deepEqual(e.of('final'), ['Open Chrome and search for cats.']);
  assert.ok(e.paid.live < 1.3, 'only what was missing');
  assert.equal(e.stt.may(), false, 'and it is left alone for a while');
  e.stt.restUntil = 0;
  assert.equal(e.stt.may(), true);
});

test('a server that is slow every time is not worth it', async (t) => {
  const e = await ears(t);
  e.stt.pieces.times = [900, 400, 950, 1000];
  assert.equal(e.stt.may(), false);
  assert.ok(e.stt.restUntil > Date.now() + 60e3);
  e.stt.restUntil = 0;
  assert.equal(e.stt.may(), true, 'later it is tried again');
  e.stt.pieces.times = [300, 400, 1950, 350];
  assert.equal(e.stt.may(), true);
});

test('a line that drops costs nothing of what was said, and what is written down is not sent again', async (t) => {
  const e = await ears(t);
  e.fake.pieces.delay = 60;
  e.fake.heard = ['Do not delete.', 'The report.'];
  for (let i = 0; i < 20; i++) e.stt.audio(LOUD, true);
  for (let i = 0; i < 5; i++) e.stt.audio(QUIET, false);
  await until(() => e.of('partial').length);
  for (let i = 0; i < 10; i++) e.stt.audio(LOUD, true);
  e.stt.pieces.ws.terminate();
  await sleep(5);
  for (let i = 0; i < 10; i++) e.stt.audio(LOUD, true);
  e.stt.commit(1000);
  await until(() => e.of('final').length);
  assert.deepEqual([e.of('final'), e.of('lost')], [['Do not delete the report.'], []]);
  assert.ok(e.fake.pieces.sound[1] >= 20 * 0.032 - 0.001);
});

test('set to live words, the thrifty line is not even opened', async (t) => {
  const e = await ears(t);
  e.stt.stop();
  e.stt.thrifty = () => false;
  await e.stt.start();
  assert.ok(e.stt.ws && !e.stt.pieces.ws);
  e.fake.heard = ['Open Chrome.'];
  await e.say(500);
  await until(() => e.of('final').length);
  assert.equal(e.paid.thrifty, 0);
});

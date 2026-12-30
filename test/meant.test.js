'use strict';
// What the microphone catches and nobody said to Bob must not cost a picture and an answer.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { doubtful } = require('../src/main/meant');
const { LUNA } = require('../src/main/thrift');

// Nearly certainly for him by what addressed.js knows, and the one more question is worth its price.
const TALK = 'the heading over there is still in the old colour';
async function room(t, { pace = { effort: 'none', tier: 'default' } } = {}) {
  const r = rig(t);
  r.agent.settings.pace = () => pace;
  await r.talk.start();
  r.hear = async (text, quiet = 10 * 60e3) => {
    r.talk.lastTalk = Date.now() - quiet;
    r.agent.repliedAt = 0;
    r.say(text);
    for (let i = 0; i < 100; i++) await sleep(3);
    await r.idle();
  };
  return r;
}

test('talk between people is asked about cheaply and then let go of', async (t) => {
  const r = await room(t);
  r.chats.push('NO');
  await r.hear(TALK);
  assert.deepEqual([r.asides.length, r.requests.length], [1, 0]);
  assert.equal(r.asides[0].model, LUNA);
  assert.ok(JSON.stringify(r.asides[0]).length < 1900, 'short, and without a picture');
  assert.equal(r.talk.state, 'ready');
});

test('whenever it is not a plain no, he deals with it as usual', async (t) => {
  for (const answer of ['YES', 'NO, but maybe', 'Sure.', new Error('down')]) {
    const r = await room(t);
    r.chats.push(answer);
    await r.hear(TALK);
    assert.equal(r.requests.length, 1, String(answer));
  }
  const late = await room(t);
  late.agent.socket.create = ((was) => (body, how) => (how.aside ? new Promise(() => {}) : was(body, how)))(late.agent.socket.create);
  await late.hear(TALK);
  await sleep(1300);
  await late.idle();
  assert.equal(late.requests.length, 1, 'and one that takes too long is not waited for');
});

test('who says it a second time means him', async (t) => {
  const r = await room(t);
  r.chats.push('NO');
  await r.hear('the numbers for march are still missing over there');
  await r.hear('the numbers for march are still missing there');
  assert.deepEqual([r.asides.length, r.requests.length], [1, 1]);
});

test('nothing is asked about what is plainly for him, what is typed, or in the middle of a conversation', async (t) => {
  for (const text of ['Bob, she walked out of the meeting', 'I need a new folder for the invoices', 'put the invoices of march in order', 'the page is all in the wrong language', 'would you mind the gap in the second line', 'rename the last two to march']) assert.ok(!doubtful(text, 1e9, 45e3), text);
  assert.ok(doubtful(TALK, 1e9, 45e3));
  assert.ok(!doubtful(TALK, 10e3, 45e3));
  const r = await room(t);
  await r.hear(TALK, 5000);
  assert.deepEqual([r.asides.length, r.requests.length], [0, 1]);
  const typed = await room(t);
  typed.talk.lastTalk = 0;
  await typed.talk.submit(TALK);
  await typed.idle();
  assert.deepEqual([typed.asides.length, typed.requests.length], [0, 1]);
  const fast = await room(t, { pace: { effort: 'none', tier: 'fast' } });
  await fast.hear(TALK);
  assert.deepEqual([fast.asides.length, fast.requests.length], [0, 1], 'at the Fast pace nothing is held up');
});

test('the question to the small model survives the task list, which has a word of the same name', async (t) => {
  const { whole } = require('./whole');
  const b = await whole(t);
  b.agent.settings.pace = () => ({ effort: 'none', tier: 'default' });
  await b.talk.start();
  b.talk.lastTalk = b.agent.repliedAt = 0;
  b.chats.push('NO');
  let others = 0;
  b.talk.on('overheard', () => others++);
  await b.talk.submit(TALK, { spoken: true });
  await b.idle();
  assert.deepEqual([b.asides.length, b.requests.length, others], [1, 0, 1]);
});

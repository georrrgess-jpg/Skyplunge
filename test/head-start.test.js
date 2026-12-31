'use strict';
// He begins while he waits to be sure that they are done: what is sent early, what nobody may notice of it, and that it never does anything
// that he would not have done a moment later. See src/main/talk/head-start.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');

const HOW = { quiet: 40, held: 0, bends: 0, sinks: 0, loud: 0, tone: 0 };
const TELL = 'Tell me about the tallest mountain in Africa.', DESK = 'Turn these notes into a neat table.', WRITE = 'Reply to Dana that Thursday works.';

async function ready(t, { often = 0, ...options } = {}) {
  const b = rig(t, { budget: 5, ...options }), { talk } = b;
  b.input.windows = [{ id: 2, title: 'Letter - Word', exe: 'winword', front: true }];
  await talk.start();
  await sleep(30);
  for (const x of [TELL, DESK, WRITE, 'Delete the second paragraph.']) talk.foresee(x), talk.knownAs(x), talk.done({ text: x, how: HOW }); // the first time takes long, see warm.js
  talk.stops.often = often;
  talk.lastTalk = Date.now();
  const seen = [];
  for (const e of ['caption', 'speak', 'asked', 'plan', 'approval']) talk.on(e, (x) => (x?.text || x?.kind !== 'clear') && seen.push([e, x?.text || x]));
  /** One turn of the microphone, with how it sounded, so that he waits. */
  const turn = (text, at = HOW) => (talk.speechStart(), talk.sounded(at), talk.speechEnd(true), talk.onFinal(text));
  /** As soon as this is so, however busy the PC is. */
  const until = async (fn) => { for (let i = 0; i < 400 && !fn(); i++) await sleep(4); };
  return { ...b, seen, turn, until };
}

test('a question is asked while he still waits, and nothing of it shows before he is sure', async (t) => {
  const b = await ready(t);
  b.chats.push('Kilimanjaro is the tallest. It is in Tanzania.');
  b.turn(TELL);
  assert.ok(b.talk.held, 'he waits');
  await b.until(() => b.asides.length || !b.talk.held);
  assert.equal(b.asides.length, 1, 'and has asked already');
  assert.ok(b.talk.held);
  assert.deepEqual(b.seen, []);
  assert.equal(b.agent.history.length, 0);
  for (let i = 0; i < 100 && b.talk.held; i++) await sleep(10);
  await b.answered();
  assert.equal(b.asides.length, 1, 'once');
  assert.equal(b.captions.at(-1), 'Kilimanjaro is the tallest. It is in Tanzania.');
  assert.equal(b.spoken[0], 'Kilimanjaro is the tallest.');
  assert.equal(b.talk.head.told.used, 1);
});

test('whoever goes on gets an answer to all of it, and what was begun is gone without a trace, but paid', async (t) => {
  const b = await ready(t);
  b.chats.push('Kilimanjaro.', 'Kilimanjaro, and in Europe Mont Blanc.');
  b.turn(TELL);
  await b.until(() => b.asides.length);
  assert.equal(b.asides.length, 1);
  const cost = b.talk.cost;
  b.turn('And in Europe.');
  for (let i = 0; i < 100 && b.talk.held; i++) await sleep(10);
  await b.answered();
  assert.ok(!b.captions.includes('Kilimanjaro.'));
  assert.match(JSON.stringify(b.asides.at(-1).input), /And in Europe|and in Europe/);
  assert.equal(b.talk.head.told.vain, 1);
  assert.ok(b.talk.cost > cost);
});

test('a job is thought about early, and none of its commands runs before he is sure', async (t) => {
  const b = await ready(t);
  b.script.push({ text: 'key ctrl+b\ndone That’s a table now.\n', ms: 40 });
  b.turn(WRITE);
  assert.ok(b.talk.held);
  await b.until(() => b.requests.length);
  await sleep(50);
  assert.equal(b.requests.length, 1, 'asked');
  assert.ok(b.talk.held && !b.agent.running);
  assert.deepEqual(b.log.filter((l) => /key|click|type/.test(l)), []);
  assert.deepEqual(b.seen, []);
  assert.equal(b.agent.sideNotes.length + b.agent.history.length + b.agent.inbox.length, 0, 'and he knows nothing of it yet');
  for (let i = 0; i < 120 && b.talk.held; i++) await sleep(10);
  await sleep(20);
  await b.idle();
  assert.equal(b.requests.filter((q) => !q.previous_response_id).length, 1, 'the same reply');
  assert.deepEqual(b.log.filter((l) => /^key/.test(l)), ['key ctrl+b']);
  assert.equal(b.talk.head.told.used, 1);
});

test('they go on: the first half of a wish is never done', async (t) => {
  const b = await ready(t);
  b.script.push({ text: 'key delete\ndone Deleted.\n', ms: 10 }, { text: 'key ctrl+b\ndone Bold.\n' });
  b.turn('Delete the second paragraph.');
  await b.until(() => b.requests.length);
  assert.equal(b.requests.length, 1);
  b.turn('No, make it bold instead.');
  for (let i = 0; i < 200 && (b.talk.held || !b.captions.length); i++) await sleep(10);
  await b.idle();
  assert.ok(!b.log.includes('key delete'), b.log.join());
  assert.equal(b.agent.wish.includes('bold'), true);
});

test('another window came to the front meanwhile: he looks again and asks again', async (t) => {
  const b = await ready(t);
  b.script.push({ text: 'key ctrl+b\ndone First.\n' }, { text: 'key ctrl+i\ndone Second.\n' });
  b.turn(DESK);
  await b.until(() => b.requests.length);
  assert.equal(b.requests.length, 1);
  b.input.windows = [{ id: 5, title: 'Budget - Excel', exe: 'excel', front: true }];
  for (let i = 0; i < 120 && b.talk.held; i++) await sleep(10);
  await sleep(20);
  await b.idle();
  assert.equal(b.requests.length, 2);
  assert.deepEqual(b.log.filter((l) => /^key/.test(l)), ['key ctrl+i']);
  assert.equal(b.talk.head.now, null);
});

test('“stop” while he waits: nothing happens, whatever has come back', async (t) => {
  const b = await ready(t);
  b.script.push({ text: 'key delete\ndone Deleted.\n' });
  b.turn('Delete the second paragraph.');
  await sleep(40);
  b.turn('Stop.');
  await sleep(1000);
  assert.ok(!b.agent.running && !b.log.includes('key delete'));
  assert.equal(b.talk.head.now, null);
});

test('at Cheapest, near the limit and in private nothing is sent early, and it is done a moment later all the same', async (t) => {
  for (const set of [(b) => (b.talk.settings.sessionSaver = true), (b) => (b.talk.settings.sparing = true), (b) => (b.agent.spent = 4.999, b.agent.limit = 4.999), (b) => (b.agent.assistPrivate = () => true)]) {
    const b = await ready(t);
    set(b);
    b.turn(TELL);
    await sleep(60);
    assert.equal(b.asides.length + b.requests.length, 0);
    b.talk.stopEverything();
  }
});

test('work is only sent early for those who seldom stop inside a sentence', async (t) => {
  const b = await ready(t, { often: 0.3 });
  b.turn(DESK);
  await sleep(60);
  assert.equal(b.requests.length, 0, 'but all of it is ready');
  assert.ok(b.talk.head.now?.shot);
  for (let i = 0; i < 200 && b.talk.held; i++) await sleep(10);
  await sleep(30);
  await b.idle();
  assert.equal(b.requests.length, 1);
});

test('where it is for nothing too often, he waits until he is sure, and finds back later', async (t) => {
  const { head } = (await ready(t)).talk;
  assert.ok(head.may('desk') && head.may('ask'));
  head.counts({ lane: 'desk' }, true);
  assert.ok(!head.may('desk') && head.may('ask'), 'one in vain is enough for a while');
  head.counts({ lane: 'desk' }, false);
  assert.ok(head.may('desk'));
  for (let i = 0; i < 5; i++) head.counts({ lane: 'ask' }, true);
  assert.ok(!head.may('ask'));
  for (let i = 0; i < 8; i++) head.counts({ lane: 'ask' }, false);
  assert.ok(head.may('ask'));
});

test('what is done here, what is in doubt and what must go on is no matter for the model yet', async (t) => {
  const { talk, asides, requests, turn } = await ready(t);
  for (const said of ['Open Chrome.', 'What time is it?', 'Turn it up.', 'Send it to the', 'Remind me to']) {
    turn(said);
    await sleep(30);
    talk.stopEverything();
  }
  assert.equal(asides.length + requests.length, 0);
  assert.equal(talk.foresee('What is the weather like tomorrow?'), '');
  assert.equal(talk.foresee('Do that again.'), '');
});

test('a reply that is over before he is sure counts as well, and one that failed is asked for anew', async (t) => {
  const b = await ready(t), { create } = b.agent.socket;
  let first = true;
  b.agent.socket.create = (body, o) => (first ? ((first = false), Promise.reject(Object.assign(new Error('gone'), { code: 'network' }))) : create(body, o));
  b.chats.push('Kilimanjaro.');
  b.turn(TELL);
  for (let i = 0; i < 100 && (b.talk.held || !b.captions.length); i++) await sleep(10);
  assert.equal(b.captions.at(-1), 'Kilimanjaro.');
  assert.equal(b.asides.length, 1);
});

test('a second wish on the same page of the conversation is got ready but not sent twice', async (t) => {
  const b = await ready(t);
  b.script.push({ text: 'key ctrl+b\ndone Bold.\n' }, { text: 'key ctrl+i\ndone Slanted.\n' });
  b.talk.submit('Make the heading bold and a bit larger.');
  await sleep(40);
  await b.idle();
  const before = b.requests.length;
  b.talk.lastTalk = Date.now();
  b.turn('Make it slanted too, and blue.');
  await sleep(80);
  if (b.talk.held) assert.equal(b.requests.length, before);
  for (let i = 0; i < 120 && b.talk.held; i++) await sleep(10);
  await sleep(30);
  await b.idle();
  assert.equal(b.requests[before].previous_response_id, `r${before}`);
  assert.deepEqual(b.log.filter((l) => /^key/.test(l)), ['key ctrl+b', 'key ctrl+i']);
});

test('what a part has put around the questions is not asked by the stand-in', async (t) => {
  const b = await ready(t), ask = b.talk.chat.ask.bind(b.talk.chat);
  let times = 0;
  b.talk.chat.ask = (...a) => (times++, ask(...a));
  b.turn(TELL);
  for (let i = 0; i < 100 && b.talk.held; i++) await sleep(10);
  await b.answered();
  assert.deepEqual([times, b.asides.length], [1, 1]);
});

test('an early reply that wants to send something still has to ask first', async (t) => {
  const b = await ready(t);
  b.talk.lastTalk = Date.now() - 1000;
  let clicks = 0;
  const { click } = b.input;
  b.input.click = async (x) => (clicks++, click(x));
  b.script.push({ text: 'click 5 5 | Send\n' }, { text: 'done ok\n' });
  b.turn(WRITE);
  await b.until(() => b.agent.approval);
  assert.equal(b.talk.head.told.used, 1);
  assert.ok(b.agent.approval);
  assert.equal(clicks, 0);
});

test('a question that was asked early costs what it would have cost, once', async (t) => {
  const cost = [];
  for (const early of [true, false]) {
    const b = await ready(t), before = b.talk.cost;
    if (!early) b.talk.head.may = () => false;
    b.chats.push('Kilimanjaro.');
    b.turn(TELL);
    await b.until(() => b.captions.length);
    await sleep(60);
    assert.equal(b.talk.head.told.used, early ? 1 : 0);
    cost.push(b.talk.cost - before);
  }
  assert.ok(cost[0] > 0 && Math.abs(cost[0] - cost[1]) < 1e-9, cost.join(' '));
});

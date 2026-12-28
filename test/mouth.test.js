'use strict';
// Who speaks when several answers and a job have something to say: nobody talks over anybody, and nothing is said twice.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const { Mouth } = require('../src/main/talk/mouth');
const { Threads } = require('../src/main/talk/threads');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A talk with a voice that is speaking for as long as `loud` says so. */
function talker({ mode = 'natural' } = {}) {
  const jobs = { current: null, queue: [], asides: [], recent: [], planning: new Set(), whenOver: [] }, agent = Object.assign(new EventEmitter(), { running: false });
  const talk = Object.assign(new EventEmitter(), { agent, jobs, active: true, speaking: false, spoken: [], settings: { get: () => true } });
  const voice = (talk.voice = { on: false, rest: 5000, mode: () => mode, talking: () => voice.on, left: () => voice.rest, queue: [], muted: () => false });
  const threads = new Threads(talk), mouth = new Mouth(talk, threads), said = [];
  mouth.times.look = 5;
  talk.on('speak', (s) => said.push(s.text));
  /** An answer, as the session tells it. @returns what is read out at once, or '' */
  const answer = (ask, text) => {
    const t = threads.end(threads.begin(ask), 'done', { text }), c = { kind: 'done', text, aside: true, thread: t.id };
    mouth.passes(c);
    const now = c.voice ?? c.text;
    if (now) voice.on = true;
    return now;
  };
  const line = (kind, text, more = {}) => { const c = { kind, text, ...more }; mouth.passes(c); return c.voice ?? c.text; };
  return { talk, voice, threads, mouth, said, answer, line };
}

test('the first answer is read, short ones follow in the order in which they are ready', async () => {
  const { answer, voice, said } = talker();
  assert.equal(answer('What’s the capital of Peru?', 'Lima.'), 'Lima.');
  assert.equal(answer('Who wrote Hamlet?', 'Shakespeare.'), '', 'he is still speaking');
  assert.equal(answer('What’s 7 times 8?', '56.'), '');
  await sleep(30);
  assert.deepEqual(said, [], 'nobody talks over the first');
  voice.on = false;
  await sleep(30);
  assert.deepEqual(said, ['About Hamlet: Shakespeare.', '56.'], 'and he says which question it is for when there is another since');
});

test('of several long ones he reads the first, and the rest when they ask for it', async () => {
  const { answer, voice, said, threads, mouth } = talker(), long = (x) => `${x} is a long story, which takes more than one breath to tell, and nobody wants to hear four of them in a row.`;
  answer('What’s the capital of Peru?', long('Lima'));
  for (const [q, a] of [['Who wrote Hamlet?', 'Hamlet'], ['When did the Berlin Wall fall?', 'The Berlin Wall'], ['How old is Rome?', 'Rome']]) answer(q, long(a));
  voice.on = false;
  await sleep(40);
  assert.deepEqual(said, [long('Hamlet'), 'Two more are on your screen.']);
  assert.deepEqual(threads.list().map((t) => t.said), [false, false, true, true]);
  // The bar says that its card was up long enough. That is no reason not to read it out.
  assert.equal(threads.act(threads.list()[0].id, 'seen').ok, true);
  assert.equal(threads.list()[0].said, true);
  assert.equal(mouth.all(), `${long('The Berlin Wall')} ${long('Rome')}`, '“read them to me”: oldest first');
  assert.ok(threads.list().every((t) => t.said));
});

test('what the job has to say waits until the answers are through; a question of his does not', async () => {
  const { answer, line, voice, said } = talker();
  answer('What’s the capital of Peru?', 'Lima.');
  assert.equal(line('done', 'The letter is ready.'), '');
  assert.equal(line('ask', 'Send it?'), 'Send it?');
  await sleep(20);
  assert.deepEqual(said, []);
  voice.on = false;
  await sleep(20);
  assert.deepEqual(said, ['The letter is ready.']);
});

test('they speak, so he stops, and says what was cut off once more; unless they have heard enough', async () => {
  const a = talker();
  a.answer('What’s the capital of Peru?', 'Lima.');
  a.mouth.cut();
  a.voice.on = false;
  a.talk.speaking = true;
  await sleep(20);
  assert.deepEqual(a.said, [], 'not into their words');
  a.talk.speaking = false;
  await sleep(20);
  assert.deepEqual(a.said, ['Lima.']);
  const b = talker();
  b.answer('What’s the capital of Peru?', 'Lima.');
  b.mouth.cut();
  b.voice.on = false;
  b.mouth.enough();
  await sleep(20);
  assert.deepEqual(b.said, []);
  const c = talker();
  c.answer('What’s the capital of Peru?', 'Lima.');
  c.voice.rest = 200;
  c.mouth.cut();
  await sleep(20);
  assert.deepEqual(c.said, [], 'they had all but heard it');
});

test('without a voice everything stands there to be read, and counts as read', async () => {
  const { answer, said, threads } = talker({ mode: 'off' });
  answer('What’s the capital of Peru?', 'Lima.');
  answer('Who wrote Hamlet?', 'Shakespeare.');
  await sleep(20);
  assert.deepEqual(said, []);
  assert.ok(threads.list().every((t) => t.said));
});

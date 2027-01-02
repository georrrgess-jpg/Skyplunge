'use strict';
// How much work one sentence makes before he does something. It is counted and not timed, so that a slow computer changes
// nothing: with more than 150 parts, one more round of questions to all of them is what people notice.
const { test } = require('node:test');
const assert = require('node:assert');
const { everyone } = require('./all-parts');
const { warm, SAID } = require('../src/main/talk/warm');

const ROUNDS = 8; // the most that all parts together are asked about one sentence, said in one clause

function counted(talk) {
  const seen = { calls: 0 };
  for (const skill of talk.skills) {
    const { match } = skill;
    skill.match = function (...a) {
      seen.calls++;
      return match.apply(this, a);
    };
  }
  return seen;
}

test('a sentence is not put to all the parts again and again', async (t) => {
  const { talk, agent } = await everyone(t, { real: true, budget: 1e6 });
  agent.socket.create = () => new Promise(() => {});
  const seen = counted(talk), all = talk.skills.length;
  for (const text of ['Open Chrome.', 'How tall is the Eiffel Tower?', 'Set a timer for ten minutes.', 'Turn the volume down a little.', 'What do you think of the sea?']) {
    seen.calls = 0;
    talk.speechStart();
    talk.speechEnd(true);
    talk.onFinal(text, { voiced: 1500 });
    t.diagnostic(`${text} ${(seen.calls / all).toFixed(1)} rounds`);
    assert.ok(seen.calls <= ROUNDS * all, `${text}: ${seen.calls} questions to ${all} parts`);
    talk.stopEverything();
    talk.held = null;
  }
});

test('what was found for one sentence is not used once something has changed', async (t) => {
  const { talk } = await everyone(t, { real: true, budget: 1e6 });
  let asked = 0;
  const find = () => talk.weigh(() => talk.ponder('trial', 'one', () => ++asked));
  talk.onOne(() => {
    assert.deepEqual([find(), find()], [1, 1], 'kept for the sentence');
    talk.request = (talk.request || 0) + 1;
    assert.equal(find(), 2, 'something has begun since');
    assert.equal(find(), 2);
  });
  assert.equal(find(), 3, 'and the next sentence begins anew');
});

test('he gets ready mostly while nobody types, and gives up once he is spoken to', async (t) => {
  const { talk } = await everyone(t, { real: true, budget: 1e6 }), seen = counted(talk);
  let still = false, waits = 0, ms = 0; // each look takes a millisecond: a quick computer gets through more of them in the same time
  const done = warm(talk, { said: SAID.slice(0, 1), still: () => still, clock: () => ms++, pause: () => (waits++, new Promise((r) => setImmediate(r))) });
  while (waits < 20) await new Promise((r) => setImmediate(r));
  assert.ok(seen.calls < talk.skills.length / 2, `they are typing: ${seen.calls}`); // a little now and then all the same, or the first sentence would take two seconds
  still = true;
  assert.ok(await done >= talk.skills.length);
  still = false;
  const other = warm(talk, { said: SAID.slice(0, 1), still: () => still, pause: () => new Promise((r) => setImmediate(r)) });
  talk.asked = true;
  assert.equal(await other, 0);
  talk.asked = null;
});

test('he gets ready before the first sentence and leaves nothing behind', async (t) => {
  const b = await everyone(t, { real: true, budget: 1e6 }), { talk } = b;
  const seen = counted(talk), before = [b.log.length, b.captions.length, b.requests.length], heard = [];
  for (const e of ['asked', 'transcript', 'state']) talk.on(e, (x) => heard.push([e, x]));
  const looks = await warm(talk, { said: SAID.slice(0, 2), pause: () => new Promise((r) => setImmediate(r)) });
  assert.ok(looks >= talk.skills.length * 2 && seen.calls >= looks / 2, `${looks} looks`);
  assert.deepEqual([b.log.length, b.captions.length, b.requests.length], before);
  assert.deepEqual(heard, []);
  assert.ok(!talk.asked && !talk.request && !talk.agent.running);
  // Some parts take note of what they were asked last: from the first real wish on, nobody practises.
  talk.request = 1;
  assert.equal(await warm(talk, { said: SAID.slice(0, 1) }), 0);
});

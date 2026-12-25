'use strict';
// Where one word settles it, nobody waits for the reply to be closed, which OpenAI does a while later.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { wordOf } = require('../src/main/openai');
const { Meant } = require('../src/main/meant');
const check = require('../src/main/check');

const CLOSES = 700;
/** A model that says this at once, and closes the reply only a good while later. */
const model = (says) => {
  const asked = [];
  return {
    asked, at: 0,
    async create(body, { onDelta, signal }) {
      const text = typeof says === 'function' ? says(asked.length) : says;
      asked.push(body);
      await sleep(5);
      for (const part of text.match(/[^]{1,3}/g)) onDelta('text', part);
      this.at = Date.now();
      await sleep(CLOSES);
      if (signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      return { usage: { input_tokens: 700, output_tokens: 1 }, output: [{ type: 'message', content: [{ text }] }] };
    },
  };
};
const timed = async (fn) => {
  const from = Date.now(), value = await fn();
  return { value, ms: Date.now() - from };
};

test('a word that settles it counts at once, and is paid for once the reply is closed', async () => {
  const paid = [];
  const { value, ms } = await timed(() => wordOf(model('OK'), {}, { settled: (all) => all === 'OK', charge: (r) => paid.push(r.usage.input_tokens) }));
  assert.equal(value, 'OK');
  assert.ok(ms < CLOSES / 2, `${ms}`);
  assert.equal(paid.length, 0);
  await sleep(CLOSES + 50);
  assert.deepEqual(paid, [700]);
});

test('without such a word it is all of the reply, and what goes wrong is told', async () => {
  const { value, ms } = await timed(() => wordOf(model('FIX: the date is wrong'), {}, { settled: (all) => all === 'OK', charge() {} }));
  assert.equal(value, 'FIX: the date is wrong');
  assert.ok(ms >= CLOSES - 20);
  await assert.rejects(wordOf({ create: async () => { throw new Error('no line'); } }, {}, { settled: () => false, charge() {} }), /no line/);
});

test('whether a sentence is for him: a yes counts at once, a no only when it is all that is said', async (t) => {
  const { agent } = rig(t);
  agent.thrift.refused.delete('luna');
  agent.settings.pace = () => ({ effort: 'none', tier: 'default' });
  const ask = (says, text) => {
    agent.socket = model(says);
    return timed(() => new Meant().ask(agent, text));
  };
  const yes = await ask('YES', 'they moved the whole thing to thursday again');
  assert.ok(yes.value === true && yes.ms < CLOSES / 2, `${yes.ms}`);
  assert.equal((await ask('NO', 'they moved the whole thing to friday again')).value, false);
  assert.equal((await ask('No idea, it may be', 'they moved the whole thing to monday again')).value, true);
});

test('the second look: an OK holds up nobody, and a fault is read to its end', async (t) => {
  const { agent } = rig(t);
  agent.wish = 'rename the file';
  agent.trail.short = () => 'press Rename';
  agent.socket = model('OK');
  const fine = await timed(() => check.look(agent, { words: 'It is renamed.' }));
  assert.ok(fine.value === '' && fine.ms < CLOSES / 2, `${fine.ms}`);
  agent.socket = model('FIX: it is called Report 2, not Report 3.');
  assert.equal((await check.look(agent, { words: 'It is renamed.' })), 'it is called Report 2, not Report 3.');
});

test('a question about the screen goes on to the one who sees it as soon as the word is there', async (t) => {
  const b = rig(t);
  await b.talk.start();
  const { create } = b.agent.socket, slow = model('SCREEN');
  let looked = 0;
  b.agent.socket.create = (body, o) => (o.aside ? slow.create(body, o) : ((looked = Date.now()), create(body, o)));
  b.script.push({ text: 'done It is a red one.\n' });
  await b.talk.submit('What is the capital of Peru?');
  for (let i = 0; i < 200 && !looked; i++) await sleep(5);
  assert.equal(slow.asked.length, 1);
  assert.ok(looked && looked - slow.at < CLOSES * 0.75, `${looked - slow.at}`);
  await b.idle();
  assert.ok(b.captions.includes('It is a red one.'));
});

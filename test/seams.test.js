'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { OPS } = require('../src/main/ops');
const { parseLine } = require('../src/main/parser');

test('a pack can add a command', async (t) => {
  const seen = [];
  OPS.set('hum', { quiet: true, parse: (rest) => ({ tune: rest.trim() }), describe: (c) => `Humming ${c.tune}`, run: async (agent, cmd, { batch }) => { seen.push(cmd.tune); batch.notes.push('Hummed.'); } });
  t.after(() => OPS.delete('hum'));
  assert.deepEqual(parseLine('hum a song'), { op: 'hum', tune: 'a song' });
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'hum a song\n' }, { text: 'done ok\n' });
  await r.talk.submit('hum something');
  await r.idle();
  assert.deepEqual(seen, ['a song']);
  assert.match(r.lastText(), /Hummed\./);
});

test('a skill takes a request before the model sees it, or passes it on', async (t) => {
  const r = rig(t);
  await r.talk.start();
  let answer = { answer: 'Added.' };
  r.talk.use({ match: (text) => (/^add /.test(text) ? { care: 'now', run: async () => answer } : null) });
  await r.talk.submit('add milk to my list');
  await sleep(10);
  assert.equal(r.requests.length, 0);
  assert.equal(r.captions.at(-1), 'Added.');
  answer = null;
  r.talk.submit('add milk to my list');
  await sleep(20);
  await r.idle();
  assert.equal(r.requests.length, 1);
});

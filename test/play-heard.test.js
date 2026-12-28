'use strict';
// "Come out of the taskbar" said in pieces, or put right after it was misheard, with the whole Bob: he comes, as it is still
// their own word. From a page, a rule or a task the same words do not bring him out.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { himself, sleep } = require('./self-rig');
const outside = require('./play-rig');

async function bob(t, had) {
  const b = await himself(t, had), r = outside.rig(), { match } = r.talk.play;
  b.talk.play = { match };
  return { ...b, out: () => r.api.view().active, why: () => r.captions.at(-1)?.text || '' };
}
const mic = () => ({ spoken: true, turn: {}, direct: 'spoken' });

test('with all the time they need, in two pieces', async (t) => {
  const b = await bob(t, { patience: 'endless' });
  await b.talk.submit('come out of', mic());
  await b.talk.submit('the taskbar', mic());
  assert.equal(b.out(), false, 'not before they are done');
  await b.talk.submit('that’s all', mic());
  await sleep(20);
  assert.equal(b.out(), true, b.why());
});

test('“no, I said come out of the taskbar”', async (t) => {
  const b = await bob(t);
  await b.talk.submit('come out of the task bag', mic());
  await sleep(20);
  assert.equal(b.out(), false, 'nobody knows that one');
  await b.idle();
  await b.talk.submit('no, I said come out of the taskbar', mic());
  await sleep(20);
  assert.equal(b.out(), true, b.why());
});

test('the same from a task or a rule does not bring him out', async (t) => {
  const b = await bob(t);
  await b.talk.submit('come out of the task bag', { spoken: true });
  await b.idle();
  await b.talk.submit('no, I said come out of the taskbar', { spoken: true });
  await sleep(20);
  assert.equal(b.out(), false);
  await b.talk.submit('come out of the taskbar', { by: { id: 3 } });
  assert.equal(b.out(), false);
  assert.match(b.why(), /Ask me directly/);
});

'use strict';
// A question about what he waits for a yes to: it is answered, the approval stays open, and it is never a yes.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { asksAbout } = require('../src/main/talk/beside');

const until = async (what) => { for (let i = 0; i < 300 && !what(); i++) await sleep(5); };

/** He has written to Jonas and asks whether to send it. @param call they are on a call, where he is slowest to take a sentence for his */
async function asking(t, call) {
  const r = rig(t);
  await r.talk.start();
  r.talk.ears.room = () => (call ? { call: true } : {});
  r.script.push({ text: 'confirm Send it to Jonas?\nclick 2 2 send\ndone Sent.\n' });
  r.talk.submit('write to Jonas and send it');
  await until(() => r.agent.approval);
  assert.ok(r.agent.approval, 'he asks');
  await sleep(30);
  return { r, open: r.agent.approval, from: r.captions.length };
}

for (const call of [false, true]) for (const typed of [false, true]) for (const question of ['Who is it going to?', 'What does it say?', 'How much is it?', 'What is the subject?', 'Okay, but who is it going to?', 'Sure, who is it going to?']) {
  test(`“${question}” ${typed ? 'typed' : 'said'}${call ? ' on a call' : ''} while he waits for a yes is taken as a question`, async (t) => {
    const { r, open, from } = await asking(t, call);
    if (typed) r.talk.submit(question); else r.say(question);
    await until(() => r.captions.length > from);
    const said = r.captions.slice(from);
    assert.ok(said.length && !said.includes('Was that an answer? Say yes or no.'), said.join(' / '));
    assert.equal(r.agent.approval, open, 'the approval is still open');
    assert.ok(!r.log.includes('click 2'), 'nothing was sent');
    await sleep(20);
    r.say('No.');
    await until(() => !r.agent.approval);
    assert.ok(!r.agent.approval, 'and a plain no still ends it');
  });
}

test('the answer to a question in between leaves the yes to them', async (t) => {
  const { r } = await asking(t, true);
  r.say('Who is it going to?');
  await sleep(60);
  assert.ok(!r.log.includes('click 2'));
  r.say('Yes.');
  await sleep(60);
  if (r.agent.approval) r.say('Yes.'); // he may ask once more what the yes was for
  await until(() => r.log.includes('click 2'));
  assert.ok(r.log.includes('click 2'), r.captions.join(' / '));
});

for (const typed of [false, true]) for (const back of ['Yes?', 'Sure?', 'Okay?', 'Go ahead?', 'Send it?']) test(`“${back}” ${typed ? 'typed' : 'said'} asks back and is no yes`, async (t) => {
  const { r, open } = await asking(t);
  if (typed) r.talk.submit(back); else r.say(back);
  await sleep(60);
  assert.equal(r.agent.approval, open);
  assert.ok(!r.log.includes('click 2'), 'nothing was sent');
  assert.ok(r.captions.includes('Was that an answer? Say yes or no.'));
});

test('what is no question about it is still weighed as before', () => {
  for (const [text, is] of [['Is Jonas the right one?', true], ['Which address?', true], ['Did you feed the dog?', false], ['What are we having for dinner?', false], ['Yes.', false], ['Send it.', false]])
    assert.equal(asksAbout(text, 'Send it to Jonas?'), is, text);
});

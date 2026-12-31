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

// What is typed is settled in the bar: there only a bare yes or no is an answer, see typedAnswer in src/renderer/bar.js.
for (const call of [false, true]) for (const back of ['Yes?', 'Sure?', ...(call ? [] : ['Okay?', 'OK?']), 'Go ahead?', 'Send it?']) for (const then of ['Yes.', back])
  test(`“${back}” said${call ? ' on a call' : ''} is asked about once, and “${then}” after it counts`, async (t) => {
    const { r, open, from } = await asking(t, call);
    r.say(back);
    await until(() => r.captions.length > from);
    await sleep(40);
    assert.equal(r.agent.approval, open);
    assert.ok(!r.log.includes('click 2'), 'nothing was sent');
    assert.deepEqual(r.captions.slice(from), ['Is that a yes?']);
    r.say(then);
    await until(() => r.log.includes('click 2'));
    assert.ok(r.log.includes('click 2'), r.captions.join(' / '));
    assert.equal(r.captions.filter((c) => c === 'Is that a yes?').length, 1);
  });

test('an “Okay?” on a call may be for the others: he asks, and only a clear yes counts', async (t) => {
  const { r, open, from } = await asking(t, true);
  for (let i = 0; i < 2; i++) { r.say('Okay?'); await sleep(50); }
  assert.equal(r.agent.approval, open);
  assert.ok(r.captions.slice(from).every((c) => c === 'Was that an answer? Say yes or no.') && r.captions.length > from);
  r.say('Yes.');
  await until(() => r.log.includes('click 2'));
  assert.ok(r.log.includes('click 2'));
});

test('after “Yes?” a no is a no, and a question in between begins it anew', async (t) => {
  const one = (await asking(t)).r;
  one.say('Yes?');
  await sleep(40);
  one.say('No.');
  await until(() => !one.agent.approval);
  assert.ok(!one.agent.approval && !one.log.includes('click 2'));
  const { r, open } = await asking(t);
  r.say('Yes?');
  await sleep(40);
  r.say('Send it to whom?');
  await sleep(60);
  assert.equal(r.agent.approval, open);
  r.say('Yes?');
  await sleep(60);
  assert.equal(r.agent.approval, open, 'that yes may have been about the answer');
  assert.equal(r.captions.filter((c) => c === 'Is that a yes?').length, 2);
  assert.ok(!r.log.includes('click 2'));
});

test('what is no question about it is still weighed as before', () => {
  for (const [text, is] of [['Is Jonas the right one?', true], ['Which address?', true], ['Did you feed the dog?', false], ['What are we having for dinner?', false], ['Yes.', false], ['Send it.', false]])
    assert.equal(asksAbout(text, 'Send it to Jonas?'), is, text);
});

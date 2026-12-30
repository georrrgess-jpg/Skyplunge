'use strict';
// A yes that he waits for in a job, while he still shows something else that he is not sure was for him.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');

const until = async (what) => { for (let i = 0; i < 300 && !what(); i++) await sleep(5); };

for (const [word, sent] of [['Yes.', true], ['No.', false]]) test(`“${word}” to his question is no answer to what he only half heard before it`, async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'confirm Send it to Jonas?\nclick 2 2 send\ndone Sent.\n' }, { text: 'done Fine.\n' });
  let went = 0;
  await sleep(1);
  r.talk.ears.show('turn the heading blue', () => went++);
  r.talk.submit('write to Jonas and send it'); // the pretend model asks at once
  await until(() => r.agent.approval);
  assert.ok(r.agent.approval, 'he asks');
  r.say(word);
  await sleep(30);
  assert.equal(went, 0, 'the other thing is not begun');
  assert.ok(!r.agent.approval, 'and the question is answered');
  await r.idle();
  assert.equal(r.log.includes('click 2'), sent, r.log.join());
});

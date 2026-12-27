'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig'); // own-home before Bob's modules
const { sums } = require('../src/main/quick');

const requests = [
  ['Add five and six.', '11.'],
  ['Add twenty-five to thirty.', '55.'],
  ['Add one hundred and five to thirty.', '135.'],
  ['Add one point five to two point five.', '4.'],
  ['Add 1,200 and 34.50.', '1,234.5.'],
  ['Subtract 15 from 80.', '65.'],
  ['Subtract twenty one from one hundred.', '79.'],
  ['Subtract 42 from 10.', '-32.'],
  ["What's the sum of twelve and thirteen?", '25.'],
  ['What is the sum of 4 and 7?', '11.'],
  ['What does twelve times seven equal?', '84.'],
  ['What does 7 plus 3 equal?', '10.'],
  ['What is 12 plus 9 equal to?', '21.'],
  ['What does 15% of 80 equal?', '12.'],
  ['What does four times five equal?', '20.'],
  ['What does eleven times twelve equal?', '132.'],
  ['What does zero plus zero equal?', '0.'],
];

test('everyday arithmetic is answered immediately without the screen, agent or network', async (t) => {
  const r = rig(t);
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected network request'); });
  const send = t.mock.method(r.agent, 'send');
  const grab = t.mock.method(r.screen, 'grab');
  await r.talk.start();
  for (const [text, answer] of requests) {
    assert.equal(r.talk.knownAs(text), 'now', text);
    const index = r.captions.length;
    r.say(text);
    assert.equal(r.captions[index], answer, text);
  }
  for (const spy of [fetch, send, grab]) assert.equal(spy.mock.callCount(), 0);
  assert.deepEqual([r.requests, r.asides, r.log], [[], [], []]);
});

test('arithmetic commands require the right connector and complete, unambiguous operands', () => {
  for (const text of [
    'Add one hundred and five.', 'Add five to it.', 'Add five and six and seven.',
    'Subtract 5 and 10.', 'Subtract 10% from 80.', 'Add five to the timer.', 'Add 6 from 9.',
    'Add two and three to the list.', 'Add 2 and 3 then open Chrome.',
    'What is the sum of column A?', 'What is the sum of 25 and 30 in Excel?', 'What is the sum of 4 to 10?',
    'What does 9/11 equal?', 'What does 5 divided by zero equal?', 'What is 5 equal to?',
    'What does 555-1234 equal?', 'What does 12 plus 3 equal in binary?',
  ]) assert.equal(sums(text), null, text);
});

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');
const { sums } = require('../src/main/quick');
const { heard, moneyQuestion } = require('../src/main/live/money');
const { facts } = require('../src/main/facts');

const arithmetic = [
  ['What is the mean of 2,4,6?', '4.'],
  ['What’s the total of 1,200, 450, and 35?', '1,685.'],
  ['Add up twenty-five, thirty and forty-five.', '100.'],
  ['What is the product of one hundred and five and three?', '315.'],
  ['Take 15 away from 9.', '-6.'],
  ['What’s the difference between minus five and 20?', '25.'],
  ['Average -12, 8, and 4.', '0.'],
  ['Please, -5 plus two.', '-3.'],
  ['Hey Bob, can you double minus twelve for me?', '-24.'],
  ['Could you tell me what is triple 1.25?', '3.75.'],
  ['Halve one hundred and ten.', '55.'],
  ['Split 240 into four equal parts.', '60.'],
  ['What’s fifty-six split among seven friends?', '8.'],
  ['Split 63 three ways.', '21.'],
  ['Split $1,200.50 between two people.', '600.25.'],
  ['What is £10 split three ways?', '2 shares of £3.33 and 1 share of £3.34.'],
  ['Split ten dollars between three of us.', '2 shares of $3.33 and 1 share of $3.34.'],
  ['Split €0.29 into three equal parts.', '1 share of €0.09 and 2 shares of €0.10.'],
];
const clocks = [
  ['How long from 11 pm until midnight?', '1 hour.'],
  ['How many minutes are there between noon and 12:01 p.m.?', '1 minute.'],
  ['How long is it from 12:45 a.m. to 1 a.m.?', '15 minutes.'],
  ['How many minutes from 23:50 to 00:20?', '30 minutes.'],
  ['What time is 20 minutes after 23:50?', '00:10.'],
  ['What time is two hours before 01:00?', '23:00.'],
  ['What time is one hour and a half after 6 pm?', '7:30 PM.'],
  ['What time will it be 45 minutes before 12:45 AM?', 'Midnight.'],
  ['What time would it be a quarter of an hour after 11:45 am?', 'Noon.'],
  ['How many minutes are there in three quarters of an hour?', '45 minutes.'],
  ['How many seconds are in one minute and one second?', '61 seconds.'],
  ['Convert 60 minutes into hours and minutes.', '1 hour.'],
  ['What is 0 minutes in hours and minutes?', '0 minutes.'],
];

test('plain arithmetic, overnight time and exact bill shares also work on the voice path', async (t) => {
  const r = rig(t);
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected network request'); });
  const send = t.mock.method(r.agent, 'send'), grab = t.mock.method(r.screen, 'grab');
  await r.talk.start();
  for (const [text, answer] of [...arithmetic, ...clocks]) {
    assert.equal(sums(text)?.answer, answer, text);
    assert.equal(r.talk.knownAs(text), 'now', text);
    const index = r.captions.length;
    r.say(text);
    assert.equal(r.captions[index], answer, text);
  }
  assert.deepEqual([fetch.mock.callCount(), send.mock.callCount(), grab.mock.callCount()], [0, 0, 0]);
  assert.deepEqual([r.requests, r.asides, r.log], [[], [], []]);
});

test('partial, malformed, ambiguous and conditional arithmetic is left alone', () => {
  for (const text of [
    'Double everything.', 'Double 50 and append the answer.', 'Add $10 to my account.',
    'What is the difference between five and my balance?', 'Take ten away from my timer.',
    'Take five from twenty.', 'Product of 5 to 6.', 'What is the product of 2 and 3 and 4?',
    'Average 1, 2, and', 'Average 20,,40.', 'Average the next ten rows.', 'Add up 2, 4 and print it.',
    'Split 40 euros with Sam.', 'Split the bill 3 ways.', 'Split $20 euros three ways.',
    'Split $2.355 three ways.', 'Split 50 between zero of us.', 'Split $60 2.5 ways.',
    'Split $5 into 2 parts and send them.', 'Split 20 dollars 3 ways, rounded to the nearest dollar.',
    'How long from 9 am to 17:00?', 'How long from 9:30 to 22:00?', 'How long from 5 pm to 5 pm?',
    'How long between 4 pm and 1 pm?', 'How long from 8 pm Friday to noon on Saturday?',
    'How many minutes between 3 pm PST and 4 pm EST?', 'What time is 5 minutes after 00:10 pm?',
    'What time is two hours before 13 p.m.?', 'What time is a few minutes after noon?',
    'What time is a couple of hours before noon?', 'What time is 30 seconds before 5 pm?',
    'What time is 24 hours after 3pm?', 'What time is 20 minutes before my meeting at noon?',
    'What time is the flight if I leave half an hour after 6 am?',
    'What time is 30 minutes after noon in London?', 'Remind me to call 20 minutes after 4pm.',
    'How many minutes in a few hours and a half?', 'How many minutes in quarters of an hour?',
  ]) assert.equal(sums(text), null, text);
});

test('simple conversions still use facts and exchange rates still go to the money skill', () => {
  for (const text of ['How many minutes in three hours?', 'What is 15 miles in kilometers?']) {
    assert.equal(sums(text), null);
    assert.ok(facts(text), text);
  }
  assert.equal(heard('What’s 45 dollars split five ways?', 'US'), null);
  assert.equal(heard('How much is 75 euros split between four people?', 'US'), null);
  assert.equal(heard('How much is 75 euros', 'US'), 'EUR');
  assert.equal(sums('What is 75 euros in dollars?'), null);
  assert.deepEqual(moneyQuestion('What is 75 euros in dollars?', 'US'), { n: 75, from: 'EUR', to: 'USD', rate: false });
});

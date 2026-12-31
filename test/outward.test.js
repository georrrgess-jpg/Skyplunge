'use strict';
// Wishes that have nothing to do with the screen are sent without a picture of it, and all others with one. See src/main/outward.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { outward, trusts, learn } = require('../src/main/outward');

const LETTER = 'Letter - Word', SHOP = 'Shoes for sale - Google Chrome';

test('a flight, a dentist, a present: nothing of it is on the screen', () => {
  for (const t of ['Find me a cheap flight to Lisbon in the second week of March.', 'I need a pair of size 43 running shoes under a hundred euros, see what you can find.', 'Get me the train times from Ghent to Paris tomorrow morning.', 'Look for a dentist near here that takes new patients.', 'Book a table for four on Saturday at an Italian place.', 'Track down the manual of our washing machine, it is a Bosch.',
    'Pay a visit to the council website and see when they collect the bins.', 'Order a pizza with mushrooms.', 'Hey Bob, could you find the nearest pharmacy that is open now?', 'Check what a second hand Golf from 2018 costs these days.']) assert.ok(outward(t, { front: LETTER }), t);
});

test('what may be about something that is open goes with the picture', () => {
  for (const t of ['Find a typo in the letter.', 'Order the rows by date.', 'Check the total.', 'Find the cheapest one.', 'Buy the cheaper one of the two.', 'Book the second one.', 'Find the price.', 'Compare the prices.', 'Get rid of the last sentence.', 'Find the price of the Bosch in the list.', 'Check my email for a flight confirmation.', 'Find my boarding pass.',
    'Find a picture of a train and put it in.', 'Buy it.', 'Check what this costs.', 'Order these by price.', 'Look for the invoice of the plumber in my downloads.', 'Book a meeting with Dana tonight.', 'Look up the price of the selected product.', 'Click the blue button.', 'Go to the website.', 'Find a recipe and write the ingredients in this list.', '']) {
    for (const front of [LETTER, SHOP]) assert.equal(outward(t, { front }), '', `${t} (${front})`);
  }
  assert.ok(outward('Find a pair of running shoes under 50 euros.', { front: LETTER }));
  assert.equal(outward('Find a pair of running shoes under 50 euros.', { front: SHOP }), '', 'the shop is open already');
  assert.equal(outward('Book a table for two on Friday.', { front: 'Da Mario, Porto - Google Chrome' }), '', 'and so may be the restaurant');
});

test('where he wants to see the screen after all, he takes the picture along for a while, and tries again later', () => {
  const book = {};
  for (let i = 0; i < 9; i++) learn('book', 'blind', book);
  assert.deepEqual(book, {});
  learn('book', 'looked', book);
  assert.ok(!trusts('book', book) && trusts('find', book));
  for (let i = 0; i < 3; i++) learn('book', 'seen', book);
  assert.ok(trusts('book', book));
  assert.ok(Object.values(book).every(Number.isFinite) && Object.keys(book).join() === 'see book', 'a number for a kind of wish, and no words of theirs');
});

test('the first request has no picture, he gets it when he asks, and it is remembered', async (t) => {
  const b = rig(t), pictures = (q) => JSON.stringify(q.input).includes('input_image');
  b.input.windows = [{ id: 2, title: LETTER, exe: 'winword', front: true }];
  await b.talk.start();
  b.script.push({ text: 'look\n' }, { text: 'done It is there.\n' }, { text: 'done And another.\n' });
  b.talk.submit('Find me a cheap flight to Lisbon in March.');
  await sleep(40);
  await b.idle();
  assert.deepEqual(b.requests.slice(0, 2).map(pictures), [false, true]);
  assert.equal(b.agent.thrift.goesOn['see find'], 0.25);
  b.agent.previousId = null;
  const { length } = b.requests;
  b.talk.submit('Find me a cheap hotel in Porto in April.');
  await sleep(40);
  await b.idle();
  assert.ok(pictures(b.requests[length]));
});

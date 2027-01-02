'use strict';
// A reminder, a note and an alarm take the words behind them along, and a statement in front says for which place and day the rest
// is asked: neither may cost a part of what was said, and "add eggs to my list" is no news for the search that has just begun.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { some, wishes } = require('../src/main/talk/wishes');
const { whose } = require('../src/main/crew/whose');
const { about } = require('../src/main/crew/about');
const { weatherQuestion } = require('../src/main/quick');

const clock = (p) => (/\b(?:timer|alarm|remind me|list|note)\b/i.test(p) || weatherQuestion(p) || /^what time is it$/i.test(p) ? p : '');

test('what stands behind a reminder in a row of wishes is done, and where it may be a part of it he asks', () => {
  assert.deepEqual(some('remind me to water the plants, add eggs to my list and find a cheap bike online', { known: clock }), ['remind me to water the plants', 'add eggs to my list', 'find a cheap bike online']);
  const known = (p) => clock(p) || (/^look up the train times$/.test(p) ? p : '');
  assert.deepEqual(wishes('set a timer for ten minutes, remind me to call mum and look up the train times', { known }), { ask: 'look up the train times', parts: ['set a timer for ten minutes', 'remind me to call mum and look up the train times'] });
  for (const t of ['remind me to buy milk, call mum and water the plants', 'remind me at six to check the oven and look for the recipe', 'remind me to buy milk and eggs']) assert.equal(some(t, { known: clock }), null, t);
});

test('a bare “remind me” is of what stands before it, and no wish of its own', () => {
  for (const t of ['I have to call Sam at 3, remind me', 'I need to remember to call the bank, can you remind me at 2?', 'the bins go out tonight, and remind me of it']) assert.equal(some(t, { known: clock }), null, t);
});

test('the weather is asked for the place and the day that stand in front', () => {
  const first = (t) => some(t, { known: clock })?.[0];
  assert.equal(first("I'm in Ghent on Saturday, what's the weather doing, where can you park near the centre, and is there a decent waffle place"), "what's the weather doing in Ghent on Saturday");
  assert.equal(first("we're going to Porto next week, is it going to rain and which museums are open on Monday"), 'is it going to rain in Porto next week');
  assert.equal(first("my sister lives in Leeds, what's the weather like there today and what can we do with kids"), "what's the weather like today in Leeds");
  // Nobody here can say that: then none of it is answered for here and now.
  for (const t of ['my cousin is in Tokyo, what time is it and what should I send her', "I have a day off on Friday, what's the weather like and what can I do near here", "I'm cooking for Anna on Friday, what's the weather like and what should I make"]) assert.equal(first(t), undefined, t);
  assert.equal(first("I'm tired, what time is it and what should I eat"), 'what time is it');
});

test('a line for their own list is no change of a search that runs', () => {
  const live = [{ id: 'a', kind: 'web', text: 'Compare three vacuum cleaners', title: 'Compare three vacuum cleaners', also: ['list', 'table', 'comparison'] }];
  for (const t of ['Add eggs to my list', 'put bread and butter on my list', 'add rice to my shopping list']) assert.deepEqual([whose(t, { live }), about(t, { sides: live })], [null, null], t);
  assert.equal(whose('add a cheap one to the list', { live })?.act, 'change');
  assert.equal(whose('add eggs to my list', { live: [{ kind: 'think', text: 'Write a shopping list', title: 'Shopping list' }] })?.act, 'change');
});

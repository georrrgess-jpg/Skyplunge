'use strict';
// "Google cheap flights to Rome", "no, Milan": the word that was wrong gives way and the rest of the search stays, see src/main/talk/swap.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { swap } = require('../src/main/talk/swap');
const { someone } = require('./a-turn');

test('like takes the place of like', () => {
  for (const [query, to, now] of [
    ['cheap flights to Rome', 'Milan', 'cheap flights to Milan'], ['cheap flights to Rome', 'to Milan', 'cheap flights to Milan'], ['cheap flights to rome', 'milan', 'cheap flights to milan'],
    ['best laptops 2025', '2026', 'best laptops 2026'], ['best laptops', 'for gaming', 'best laptops for gaming'], ['guitar lessons for beginners', 'piano', 'piano lessons for beginners'],
    ['guitar lessons for beginners', 'for kids', 'guitar lessons for kids'], ['blue running shoes for men', 'red ones', 'red running shoes for men'], ['hotels in Paris in May', 'Lyon', 'hotels in Lyon in May'],
    ['hotels in Paris in May', 'in June', 'hotels in Paris in June'], ['hotels in Paris in May', 'in Lyon', 'hotels in Lyon in May'], ['Oslo weather tomorrow', 'Bergen', 'Bergen weather tomorrow'], ['vegan pancakes', 'waffles', 'vegan waffles'],
  ]) assert.equal(swap(query, to), now, `${query} / ${to}`);
});

test('all of it gives way where the new words say as much, and he does not guess where it is not plain', () => {
  for (const [query, to] of [['yoga', 'pilates'], ['blue shoes', 'garden chairs'], ['Taylor Swift', 'Ed Sheeran'], ['Yellow by Coldplay', 'Clocks']]) assert.equal(swap(query, to), '', query);
  assert.equal(swap('how to descale a kettle', 'a coffee machine'), null);
});

for (const [first, then, did] of [
  ['google cheap flights to Rome', 'no, Milan', /q=cheap%20flights%20to%20Milan/], ['google best laptops 2025', 'I meant 2026', /q=best%20laptops%202026/],
  ['search YouTube for guitar lessons for beginners', 'no, piano', /search_query=piano%20lessons%20for%20beginners/], ['show me directions to the airport', 'no, to the station', /destination=station/],
  ['google cheap flights to Rome', 'no, open Word', /launch Word/],
]) test(`“${first}”, “${then}”`, async (t) => {
  const x = await someone(t);
  await x.turn(first);
  const r = await x.turn(then);
  assert.match(r.log.join(' ; '), did);
  assert.doesNotMatch(r.said, /remember that/, 'a slip is no lesson');
});

test('a line on a list is changed, and not a second one added', async (t) => {
  const x = await someone(t);
  await x.turn('add honey to my shopping list');
  await x.turn('no, oat milk');
  assert.deepEqual(x.lists().map((l) => l.slice(1).map((s) => s.toLowerCase())), [['oat milk']]);
});

'use strict';
// "Google cheap flights to Rome", "no, Milan": the word that was wrong gives way and the rest of the search stays, see src/main/talk/swap.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { swap, instead } = require('../src/main/talk/swap');
const { someone } = require('./a-turn');

test('like takes the place of like', () => {
  for (const [query, to, now] of [
    ['cheap flights to Rome', 'Milan', 'cheap flights to Milan'], ['cheap flights to Rome', 'to Milan', 'cheap flights to Milan'], ['cheap flights to rome', 'milan', 'cheap flights to milan'],
    ['best laptops 2025', '2026', 'best laptops 2026'], ['best laptops', 'for gaming', 'best laptops for gaming'], ['guitar lessons for beginners', 'piano', 'piano lessons for beginners'],
    ['guitar lessons for beginners', 'for kids', 'guitar lessons for kids'], ['blue running shoes for men', 'red ones', 'red running shoes for men'], ['hotels in Paris in May', 'Lyon', 'hotels in Lyon in May'],
    ['hotels in Paris in May', 'in June', 'hotels in Paris in June'], ['hotels in Paris in May', 'in Lyon', 'hotels in Lyon in May'], ['Oslo weather tomorrow', 'Bergen', 'Bergen weather tomorrow'], ['vegan pancakes', 'waffles', 'vegan waffles'],
    ['how to clean white trainers', 'suede boots', 'how to clean suede boots'], ['how to clean trainers', 'suede boots', 'how to clean suede boots'], ['best shoes for hiking', 'waterproof boots', 'best waterproof boots for hiking'],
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

test('the words of a reminder, a line on a list and the length of a timer are put right where they stand', async (t) => {
  for (const said of ['not Lisa, Laura', 'Laura, not Lisa', 'no, Laura', 'no, call Laura']) {
    const x = await someone(t);
    await x.turn('remind me tonight at 8 to call Lisa');
    assert.equal((await x.turn(said)).where, 'here', said);
    assert.match(x.tasks(), /"Call Laura"/, said);
    assert.doesNotMatch(x.tasks(), /Lisa/, said);
  }
  for (const said of ['not almond milk, oat milk', 'make that oat milk instead', 'no, oat milk']) {
    const x = await someone(t);
    await x.turn('add almond milk to my shopping list');
    await x.turn(said);
    assert.deepEqual(x.lists(), [['Shopping list', 'Oat milk']], said);
  }
  const x = await someone(t);
  await x.turn('set a timer for 5 hours');
  await x.turn('I meant minutes, not hours');
  assert.match(x.tasks(), /"ms":300000/);
  assert.doesNotMatch(x.tasks(), /"ms":18000000/);
});

test('what was not said before cannot be put right', () => {
  assert.equal(instead('remind me to call Lisa', 'not Peter, Laura'), '');
  assert.equal(instead('call Lisa and then Lisa again', 'not Lisa, Laura'), '', 'twice in it: nobody knows which');
  assert.equal(instead('set a timer for 5 hours', 'minutes, not hours'), 'set a timer for 5 minutes');
  assert.equal(instead('buy a carpet', 'not car, bus'), '');
});

test('another day for a reminder moves it, and another name leaves its day alone', async (t) => {
  const x = await someone(t);
  await x.turn('remind me to pay Dana back tonight');
  assert.match((await x.turn('not tonight, tomorrow')).said, /tomorrow/);
  assert.match(x.tasks(), /"title":"Pay Dana back"/);
  const y = await someone(t);
  await y.turn('remind me to call Lisa tomorrow');
  await y.turn('no, Laura');
  assert.match(y.tasks(), /"title":"Call Laura"/);
});

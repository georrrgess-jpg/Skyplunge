'use strict';
// What is to be bought is one list, whatever they call it, and he reads out what is on it. See src/main/widgets/shopping.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { someone } = require('./a-turn');
const { isShopping } = require('../src/main/widgets/shopping');

const low = (x) => x.lists().map((l) => l.map((s) => s.toLowerCase()));

test('grocery, shopping and food list are the same one', async (t) => {
  for (const s of ['Shopping list', 'grocery list', 'Groceries', 'food list', 'my weekly shopping list']) assert.ok(isShopping(s), s);
  for (const s of ['Packing list', 'Wish list', 'Food ideas', 'Shop floor', '']) assert.ok(!isShopping(s), s);
  const x = await someone(t);
  await x.turn('add milk to my shopping list');
  await x.turn('add butter to the grocery list');
  await x.turn('put eggs on the groceries');
  assert.deepEqual(low(x), [['shopping list', 'milk', 'butter', 'eggs']]);
  assert.match((await x.turn('what do I need to buy')).said, /3 things: milk, butter and eggs/);
  assert.match((await x.turn('what’s on my grocery list')).said, /3 things: milk, butter and eggs/);
});

test('a long one is read up to six, and then how many more', async (t) => {
  const x = await someone(t);
  await x.turn('add milk, eggs, rice, tea, jam, salt, ham, figs and leeks to my shopping list');
  assert.match((await x.turn('what is on my shopping list')).said, /9 things: milk, eggs, rice, tea, jam, salt and 3 more/);
});

test('without one he says so, and asks no model', async (t) => {
  const x = await someone(t), r = await x.turn('what do I need to buy');
  assert.equal(r.where, 'here');
  assert.match(r.said, /no shopping list/);
  assert.deepEqual(x.lists(), []);
});

test('two that are there already stay two until they say yes, and he asks once', async (t) => {
  const x = await someone(t), { store } = x.b.widgets.inside;
  store.add({ kind: 'list', title: 'Grocery list', data: { items: ['Butter', 'Rice'] } });
  store.add({ kind: 'list', title: 'Shopping list', data: { items: ['Milk'] } });
  const r = await x.turn('add honey to my shopping list');
  assert.match(r.said, /You also have a grocery list with 2 things\. Should I put them on one list\?/);
  assert.equal(x.lists().length, 2);
  assert.doesNotMatch((await x.turn('add tea to my shopping list')).said, /Should I/, 'only once');
  assert.equal(x.lists().length, 2);
  await x.turn('join my shopping lists');
  assert.deepEqual(low(x), [['shopping list', 'milk', 'honey', 'tea', 'butter', 'rice']]);
  await x.turn('undo that');
  assert.equal(x.lists().length, 2, 'and it can be taken back');
});

test('a yes joins them', async (t) => {
  const x = await someone(t), { store } = x.b.widgets.inside;
  store.add({ kind: 'list', title: 'Grocery list', data: { items: ['Butter'] } });
  store.add({ kind: 'list', title: 'Shopping list', data: { items: ['Milk'] } });
  await x.turn('add honey to my shopping list');
  await x.turn('yes');
  assert.equal(x.lists().length, 1);
});

test('what the dinners need goes onto the same list, when they say so', async (t) => {
  const x = await someone(t);
  x.b.parts.dinner.groceries = () => ['Flour (500 g)', 'Milk'];
  assert.match((await x.turn('what do I need to buy')).said, /Your dinner plan needs 2 things\. Should I put them on a shopping list\?/);
  assert.deepEqual(x.lists(), []);
  await x.turn('add milk to my shopping list');
  await x.turn('add the dinner groceries to my shopping list');
  assert.deepEqual(low(x), [['shopping list', 'milk', 'flour (500 g)']]);
});

test('one that they ask for by another name is made, and he offers to put the two together', async (t) => {
  const x = await someone(t);
  await x.turn('add milk to my shopping list');
  const r = await x.turn('make a grocery list with bread');
  assert.deepEqual(low(x), [['shopping list', 'milk'], ['grocery list', 'bread']]);
  assert.match(r.said, /You also have a shopping list with 1 thing\. Should I put them on one list\?/);
});

test('however they put something on it', async (t) => {
  for (const [say, items] of [['add pears to the groceries', ['Pears']], ['I need bread and olive oil on the shopping list', ['Bread', 'Olive oil']], ['we need fish and chips on my grocery list', ['Fish and chips']]]) {
    const x = await someone(t);
    await x.turn(say);
    assert.deepEqual(x.lists().map((l) => l.slice(1)), [items], say);
  }
  const x = await someone(t);
  assert.match((await x.turn('what’s on my food list')).said, /no shopping list/);
  assert.equal((await x.turn('add it to the groceries')).where, 'model', '“it” is not a thing to buy');
});

test('nothing is lost when two lists become one: the same thing on both, and too much for one list', async (t) => {
  const x = await someone(t), { store } = x.b.widgets.inside, many = (n, w) => Array.from({ length: n }, (_, i) => `${w} ${i}`);
  store.add({ kind: 'list', title: 'Grocery list', data: { items: ['Milk'] } });
  store.add({ kind: 'list', title: 'Shopping list', data: { items: ['Milk'] } });
  assert.match((await x.turn('join my shopping lists')).said, /all on your shopping list now, 1 thing/);
  assert.equal(x.lists().length, 1);
  assert.match((await x.turn('join my shopping lists')).said, /only the one list/);
  const y = await someone(t), other = y.b.widgets.inside.store;
  other.add({ kind: 'list', title: 'Grocery list', data: { items: many(150, 'tin') } });
  other.add({ kind: 'list', title: 'Shopping list', data: { items: many(150, 'jar') } });
  assert.match((await y.turn('join my shopping lists')).said, /too long for one list/);
  assert.deepEqual(y.lists().map((l) => l.length), [151, 151]);
});

test('“a list of books to read” is theirs to fill, “of good books” is asked of him', async (t) => {
  const x = await someone(t);
  await x.turn('make a list of books to read');
  await x.turn('add Middlemarch');
  assert.deepEqual(x.lists(), [['Books to read', 'Middlemarch']]);
  assert.equal((await x.turn('make a list of good books to read')).where, 'model');
});

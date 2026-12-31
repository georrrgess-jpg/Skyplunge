'use strict';
// One shopping list, whatever it is called; what is on a list is told; two that stand there are joined only when they say so.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone, sleep } = require('./all-parts');
const { isShopping, called, told } = require('../src/main/widgets/shopping');

async function bob(t, options) {
  const b = await everyone(t, { bare: true, ...options }), { store } = b.ctx.parts.widgets.inside;
  const say = async (text) => {
    const n = b.captions.length, r = b.requests.length + b.asides.length;
    await b.talk.submit(text, { spoken: true, direct: 'spoken' });
    for (let i = 0; i < 40 && b.talk.busy > 0; i++) await sleep(5);
    return { said: b.captions.slice(n).filter((c) => c !== text).join(' | '), calls: b.requests.length + b.asides.length - r };
  };
  return { b, say, lists: () => store.items.filter((w) => w.kind === 'list'), store, on: (w) => w.data.items.map((i) => i.text.toLowerCase()) };
}

test('names of one list', () => {
  for (const s of ['Shopping list', 'grocery list', 'Groceries', 'the weekly shopping list', 'food list']) assert.ok(isShopping(s), s);
  for (const s of ['Packing list', 'Shopping mall ideas', 'Food for the dog', 'Books to read']) assert.ok(!isShopping(s), s);
  const list = (title, ...items) => ({ title, data: { items: items.map((text) => ({ text })) } });
  const shop = list('Shopping list'), food = list('Groceries'), pack = list('Packing list');
  assert.deepEqual(called('my grocery list', [shop, pack]), [shop]);
  assert.deepEqual(called('the shopping list', [shop, food, pack]), [shop], 'the one of that very name first');
  assert.deepEqual(called('my reading list', [shop, food, pack]), []);
  assert.equal(told(list('x', 'Milk', 'USB cable')), '2 things: milk and USB cable.');
  assert.equal(told(list('x', ...'abcdefghi')), '9 things: a, b, c, d, e, f and 3 more.');
});

test('the grocery list and the shopping list are one, and he tells what is on it', async (t) => {
  const { say, lists, on } = await bob(t);
  await say('add butter to the grocery list');
  await say('add rice to my shopping list');
  assert.equal(lists().length, 1);
  assert.deepEqual(on(lists()[0]), ['butter', 'rice']);
  for (const s of ['what’s on my shopping list?', 'what do I need to buy', 'What do we need from the store?', 'what’s left on the grocery list']) {
    const r = await say(s);
    assert.equal(r.calls, 0, s);
    assert.match(r.said, /butter and rice/, s);
  }
  assert.match((await say('is there any rice on the shopping list')).said, /^Yes, rice/);
  assert.match((await say('did I put eggs on my shopping list')).said, /^No, eggs are not on your (?:grocery|shopping) list/);
  await say('add them');
  assert.deepEqual(on(lists()[0]), ['butter', 'rice', 'eggs']);
  await say('put coffee on there as well');
  assert.ok(on(lists()[0]).includes('coffee'));
});

test('two lists that are there already stay two until they say so, and undo parts them again', async (t) => {
  const { say, lists, store, on } = await bob(t);
  store.add({ kind: 'list', title: 'Shopping list', data: { items: ['Milk', 'Eggs'] } });
  store.add({ kind: 'list', title: 'Grocery list', data: { items: ['Rice', 'Milk'] } });
  const first = await say('what’s on my shopping list');
  assert.match(first.said, /milk and eggs\. You also have a grocery list with 2 things\. Should I put them on one list\?/);
  assert.doesNotMatch((await say('what’s on my shopping list')).said, /Should I/, 'offered once');
  await say('add tea to the grocery list');
  assert.deepEqual(on(lists()[1]), ['rice', 'milk', 'tea'], 'each by its own name');
  assert.equal(lists().length, 2);
  await say('put them together');
  assert.equal(lists().length, 1);
  assert.deepEqual(on(lists()[0]).sort(), ['eggs', 'milk', 'rice', 'tea']);
  await say('undo that');
  assert.equal(lists().length, 2);
});

test('what is not a list of his goes on to whoever knows it', async (t) => {
  const { say, b, lists } = await bob(t);
  const mine = b.ctx.parts.widgets.inside.lists;
  for (const s of ['what’s on my shopping list', 'what’s on my packing list', 'what’s on my calendar', 'what’s on TV', 'is there anything on my list', 'put this picture on there', 'put them together', 'add it', 'is there a bank on the main street'])
    assert.equal(mine.match(s, {}), null, s);
  assert.match((await say('what do I need to buy')).said, /no shopping list yet/i);
  assert.equal(lists().length, 0, 'asking makes none');
});

test('what the planned dinners need is counted, and put on the list only when they ask for it', async (t) => {
  const { say, b, lists, on } = await bob(t);
  b.ctx.parts.dinner.groceries = () => ['Tomatoes', 'Basil'];
  await say('add milk to my shopping list');
  const r = await say('what do I need to buy');
  assert.match(r.said, /milk\. And for your dinners you need 2 things/);
  assert.doesNotMatch(r.said, /basil/i, 'the plan is private, so its groceries are not told into the history');
  await say('put them on my shopping list');
  assert.deepEqual(on(lists()[0]), ['milk', 'tomatoes', 'basil']);
});

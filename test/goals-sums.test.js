'use strict';
// Sums as people say them: for the budget of a goal, for what its check compares with it, and for what Bob may spend.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { number, money, tidy, sumIn } = require('../src/main/goals/sums');
const { measure } = require('../src/main/goals/check');
const { apply } = require('../src/main/goals/change');
const { NOW, going } = require('./goals-example');

test('A number is read whole or not at all', () => {
  for (const [says, is] of [['twenty-five', 25], ['two hundred', 200], ['a thousand', 1000], ['1.2k', 1200], ['1,200', 1200], ['2k', 2000]]) assert.equal(number(says), is, says);
  for (const says of ['', 'many', 'twenty something odd']) assert.equal(number(says), null, says);
});

test('What he may spend is in dollars and cents, and what is not understood is no amount', () => {
  for (const [says, is] of [['twenty-five cents', 0.25], ['50 cents', 0.5], ['a dollar and a half', 1.5], ['two dollars', 2], ['$1.20', 1.2]]) assert.equal(money(says), is, says);
  assert.equal(money('a few cents more or so'), null);
});

test('A budget is kept as a figure in the money that it was in', () => {
  assert.equal(tidy('2k', '900 euros'), '2,000 euros');
  assert.equal(tidy('700', '900 euros'), '700 euros');
  assert.equal(tidy('a thousand euros'), '1,000 euros');
  assert.equal(tidy('1200', '$900'), '1,200 dollars');
  for (const none of ['-50', '0', '-50 euros']) assert.equal(tidy(none, '900 euros'), '', none);
  assert.equal(tidy('whatever it takes', '900 euros'), 'whatever it takes', 'and words stay words');
  const lie = { rows: [], load: {}, now: NOW };
  assert.equal(apply(going, [{ op: 'set', key: 'budget', value: '2k' }], lie).goal.facts.find((f) => f.key === 'budget').value, '2,000 euros');
  assert.deepEqual(apply(going, [{ op: 'set', key: 'budget', value: '-50' }], lie).did.refused.map((r) => r.why), ['sum']);
});

test('Prices are held against a budget however it was said, and one that nobody can read lets nothing pass as checked', () => {
  const step = { make: 'text', check: { say: 'x', count: 3, fields: ['price'], max: 'budget' } }, out = { line: 'x', text: '', table: { head: ['Hotel', 'Price'], rows: [['A', '600 €'], ['B', '700 €'], ['C', '5,000 €']].map((cells) => ({ cells })) } };
  const by = (value) => measure(step, out, { facts: [{ key: 'budget', value, type: 'money' }] });
  for (const value of ['900 euros', '1.2k', 'a thousand', '1,200 euros']) assert.match(by(value).missing, /^C costs more than/, value);
  assert.match(by('two hundred euros').missing, /3 of them/);
  assert.equal(by('10k').ok, true);
  assert.notEqual(by('not too much').ok, true);
  assert.equal(sumIn('two hundred euros').value, 200);
});

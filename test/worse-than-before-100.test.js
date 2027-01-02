'use strict';
// What Bob 10 did worse than Bob 9.2 when ordinary sentences were put to both, and what both did wrong: two alarms in one breath,
// a timer named after the second one, "stop it, they’re burnt" that came to nothing, a new name that took "on the list" along.
require('./by-day');
const test = require('node:test'), assert = require('node:assert/strict');
const { wanted } = require('../src/main/library/find');
const { day } = require('./helpful-rig');

const items = (b, kind) => b.ctx.parts.widgets.inside.store.items.filter((w) => w.kind === kind);
const shown = (b) => items(b, 'list').flatMap((w) => w.data.items.map((i) => (i.done ? `[x]${i.text}` : i.text))).join(' | ');
const tasks = (b) => b.list.items.filter((x) => x.when && !x.done);
const alarms = (b) => tasks(b).filter((t) => t.when.type !== 'timer').map((t) => t.when.times.join()).sort().join(' | ');
const timers = (b) => tasks(b).filter((t) => t.when.type === 'timer').map((t) => `${t.title} ${t.when.ms / 60e3}`).sort().join(' | ');
const answer = (r) => r.said.join(' ');

test('two alarms in one breath are two alarms, each at its hour', async (t) => {
  const b = await day(t);
  await b.tell('set an alarm for 7 and another one at 7:10 just in case');
  assert.equal(alarms(b), '420 | 430');
});

test('several timers in one breath each have their length and their name', async (t) => {
  const b = await day(t);
  await b.tell('set a timer for 12 minutes for the pasta and 20 for the garlic bread');
  assert.equal(timers(b), 'Garlic bread timer 20 | Pasta timer 12');
});

test('one timer stays one, whatever is said about it', async (t) => {
  for (const [said, want] of [['set a timer for 15 minutes for the rice and beans', 'Rice and beans timer 15'], ['set a timer for 6 minutes for the eggs, I like them soft', 'Eggs timer 6'],
    ['set a timer for an hour and 20 minutes for the roast', 'Roast timer 80']]) {
    const b = await day(t);
    await b.tell(said);
    assert.equal(timers(b), want, said);
  }
});

test('“stop it” with a reason behind it stops, and is not passed over', async (t) => {
  const b = await day(t);
  await b.tell('set a timer for 5 minutes for the onions');
  const r = await b.tell("stop it, they're burnt already");
  assert.ok(answer(r), 'there is an answer');
  assert.ok(!tasks(b).some((x) => x.when.type === 'timer' && x.on && x.when.left === null), 'nothing runs any more');
});

test('another name for a thing on the list does not take the list along', async (t) => {
  const b = await day(t);
  await b.tell('put milk and bread on my shopping list');
  await b.tell('swap the milk for oat milk on the list');
  assert.equal(shown(b), 'Oat milk | Bread');
  await b.tell('change bread to rolls on my shopping list');
  assert.equal(shown(b), 'Oat milk | Rolls');
});

test('what was ticked can be put back on the list', async (t) => {
  const b = await day(t);
  await b.tell('put milk and bread on my shopping list');
  await b.tell('I got the bread');
  assert.equal(shown(b), 'Milk | [x]Bread');
  await b.tell('put the bread back on the list');
  assert.equal(shown(b), 'Milk | Bread');
});

test('what has to be worked out first is not written down word for word', async (t) => {
  const b = await day(t);
  await b.tell('put milk on my shopping list');
  for (const said of ['add the stuff for a lasagne to my shopping list', 'put everything we need for pancakes on my shopping list']) {
    const r = await b.tell(said);
    assert.equal(shown(b), 'Milk', said);
    assert.ok(r.asked.length, `${said}: the model works it out`);
  }
  await b.tell('add stuffing to my shopping list');
  assert.equal(shown(b), 'Milk | Stuffing');
});

test('what they are to remember today is what they asked to be reminded of', async (t) => {
  const b = await day(t);
  await b.tell('remind me in two hours to ring the bank');
  const r = await b.tell('what have I got to remember');
  assert.match(answer(r), /bank/i);
});

test('“what did I write down about the boiler” asks for what is in the papers, not for the newest of them', () => {
  assert.deepEqual(wanted('what did I write down about the boiler'), { act: 'holds', what: 'the boiler' });
  assert.equal(wanted('what did I write yesterday').act, 'list');
});

test('a “like” before the hour is no part of what there is to do', async (t) => {
  const b = await day(t);
  await b.tell('remind me tomorrow to ring the plumber, like around ten');
  assert.equal(tasks(b)[0]?.title, 'Ring the plumber');
});

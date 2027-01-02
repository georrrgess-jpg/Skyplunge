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
  for (const said of ['add the stuff for a lasagne to my shopping list', 'put everything we need for pancakes on my shopping list', 'put the ingredients for a curry on the shopping list']) {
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

// The second round: new sentences, put to both again.
const clocks = (b) => tasks(b).map((t) => t.when.times?.join()).join(' | ');

test('“an hour and a half” is one length, whatever they say behind it', async (t) => {
  const b = await day(t);
  const r = await b.tell('wake me in an hour and a half, I need a nap');
  assert.ok(!tasks(b).some((x) => x.when.type === 'at' && x.when.at - Date.now() < 80 * 60e3), 'no alarm after one hour');
  assert.ok(r.asked.length || tasks(b).length, 'it is set here or goes to the model as a whole');
});

test('“no, twenty to” is about the hour that was just said', async (t) => {
  for (const [first, then, want] of [['ten to five', 'no, twenty to', 16 * 60 + 40], ['ten to five', 'no, ten past', 17 * 60 + 10], ['5 pm', 'actually quarter to', 16 * 60 + 45], ['5 pm', 'no, half past', 17 * 60 + 30]]) {
    const b = await day(t);
    await b.tell(`remind me tomorrow at ${first} to pick up the kids`);
    await b.tell(then);
    assert.equal(clocks(b), String(want), `${first}, ${then}`);
  }
});

test('an hour that takes the place of one in the evening is in the evening too', () => {
  const { sameHalf } = require('../src/main/talk/changed');
  const made = (said, reading) => sameHalf(said, reading);
  assert.equal(made('remind me tomorrow at 6 to call Jo, no, 8', 'remind me tomorrow at 8 to call Jo'), 'remind me tomorrow at 8 pm to call Jo');
  assert.equal(made('remind me tomorrow at six, sorry, seven thirty, to call Jo', 'remind me tomorrow at seven thirty to call Jo'), 'remind me tomorrow at seven thirty pm to call Jo');
  for (const [said, reading] of [['set an alarm for 6, no, at 7', 'set an alarm at 7'], ['remind me at 8 tomorrow, no, 9', 'remind me at 9 tomorrow'], ['remind me tomorrow morning at 6, no, 8', 'remind me tomorrow morning at 8'],
    ['lunch tomorrow at 1, no, 11', 'lunch tomorrow at 11'], ['call Jo at 6 am, no, 8', 'call Jo at 8']]) assert.equal(made(said, reading), reading, said);
});

test('“what’s Thursday like, am I free?” is about Thursday', () => {
  const { howsTheDay } = require('../src/main/talk/wishes'), all = () => true;
  assert.equal(howsTheDay("what's Thursday like, am I free?", all), "what's on my calendar on Thursday");
  assert.equal(howsTheDay("what's tomorrow looking like, am I busy?", all), "what's on my calendar tomorrow");
  assert.equal(howsTheDay("how's the weekend looking, have I got much on?", all), "what's on my calendar at the weekend");
  for (const s of ['is it raining tomorrow, am I free now?', 'what time is it, am I free?', "what's the weather like on Saturday, am I free?", "what's tomorrow like, and can you call Jo?", 'am I free tomorrow?']) assert.equal(howsTheDay(s, all), '', s);
});

test('“wait, get it back” is no new name for what stands on the list', async (t) => {
  const b = await day(t);
  await b.tell('put milk on my shopping list');
  await b.tell("delete the shopping list, we're done");
  await b.tell('wait, get it back');
  assert.equal(shown(b), 'Milk');
  const c = await day(t);
  await c.tell('put milk on my shopping list');
  await c.tell('make it oat milk');
  assert.equal(shown(c), 'Oat milk', 'a new name still is one');
});

test('the weekend has two days', () => {
  const { period } = require('../src/main/calendar/dates');
  const now = new Date(2027, 2, 9, 14, 20).getTime();
  for (const w of ['at the weekend', 'the weekend', 'this weekend', 'over the weekend']) assert.equal(period(w, now)?.count, 2, w);
});

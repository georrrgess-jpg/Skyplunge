'use strict';
// How people go on in half a sentence, as it was examined for Bob 10: one more timer, all but one of them, half an hour later, a
// percentage of the same, only the last of what was just put down, and what comes after something else in the calendar. None of it
// takes the model, and none of it may do a deed on a guess.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { again } = require('../src/main/hand/again');
const { onward } = require('../src/main/plainer');
const { command } = require('../src/main/calendar/voice');
const { whenText } = require('../src/main/tasks/when'), { saved } = require('../src/main/tasks/words');
const calendar = require('../src/main/packs/calendar'), shared = require('../src/main/packs/connections');
const { aboutDay } = require('../src/main/crew/day');
const { day } = require('./helpful-rig');

const open = (b) => b.ctx.parts.tasks.inside.skill.list.open(), cardsOf = (b) => b.ctx.parts.widgets.inside.skill.store;
const names = (b) => open(b).filter((t) => t.when).map((t) => t.title).sort();
const all = async (b, ...texts) => { let out; for (const t of texts) out = await b.tell(t); return out; };
const quiet = (told, what) => assert.equal(told.asked.length, 0, what || 'no model');

test('one more timer with a bare number, and all of them but one', async (t) => {
  const b = await day(t);
  quiet(await all(b, 'set a timer for 12 minutes for the potatoes', 'And one for the soup, 25.'));
  assert.equal(open(b).find((x) => /soup/i.test(x.title)).when.ms, 25 * 60e3);
  await b.tell('set a timer for 40 minutes for the rice');
  quiet(await b.tell('Cancel all the timers except the rice.'));
  assert.deepEqual(names(b), ['Rice timer']);
  quiet(await b.tell('Give it three more minutes.'));
  assert.equal(Math.round((open(b).find((x) => x.when?.type === 'timer').when.ends - Date.now()) / 60e3), 43);
  quiet(await all(b, 'set a timer for 50 minutes for the cake', 'give them both five more minutes'));
  assert.deepEqual(open(b).filter((x) => x.when?.type === 'timer').map((x) => Math.round((x.when.ends - Date.now()) / 60e3)).sort(), [48, 55]);
  await b.tell('cancel the cake timer');
  await b.tell('cancel all my timers except the lasagna');
  assert.deepEqual(names(b), ['Rice timer'], 'when the one to stay is not there, nothing goes');
});

test('"half past, actually" keeps the hour, and a reminder that was broken off is asked about', async (t) => {
  const b = await day(t);
  quiet(await all(b, 'remind me tomorrow at nine to ring the garage', 'Half past, actually.'));
  assert.deepEqual(names(b), ['Ring the garage']);
  assert.equal(new Date(open(b).find((x) => /garage/i.test(x.title)).when.at || 0).getMinutes() || open(b).find((x) => /garage/i.test(x.title)).when.times?.[0] % 60, 30);
  const told = await b.tell('What else have I got you reminding me of tomorrow?');
  quiet(told), assert.match(told.said.join(' '), /garage/);
  assert.match((await b.tell('Remind me to, uh...')).said.join(' '), /What should I remind you about/);
  await all(b, 'pay the rent.', 'On the first, every month. In the morning.');
  assert.match(whenText(open(b).find((x) => /rent/i.test(x.title)).when), /1st of every month/);
});

test('only the last one: of what was put on the list, before and after the undo', async (t) => {
  const b = await day(t), on = () => cardsOf(b).items.find((w) => w.kind === 'list').data.items.map((i) => i.text.toLowerCase());
  await all(b, 'put milk and eggs on the shopping list', 'And candles and a birthday card.');
  quiet(await b.tell('Undo that. No, only the last one.'));
  assert.deepEqual(on(), ['milk', 'eggs', 'candles']);
  await all(b, 'add bread and apples to the shopping list', 'Undo that.');
  assert.deepEqual(on(), ['milk', 'eggs', 'candles']);
  quiet(await b.tell('No, only the last one.'));
  assert.deepEqual(on(), ['milk', 'eggs', 'candles', 'bread']);
  const other = await day(t);
  await all(other, 'put cheese, ham and bread on the shopping list', 'undo that, no, just the last one');
  assert.deepEqual(other.ctx.parts.widgets.inside.skill.store.items.find((w) => w.kind === 'list').data.items.map((i) => i.text.toLowerCase()), ['cheese', 'ham'], 'the list itself stays');
});

test('a sum goes on with what it was about', () => {
  const answered = { kind: 'sum', text: "What's 15 percent of 240?", answer: '36.' };
  assert.deepEqual(again('And twenty?', { answered }), ['what is 20 percent of 240']);
  assert.deepEqual(again('and twenty five', { answered }), ['what is 25 percent of 240']);
  assert.deepEqual(again('Add that to it.', { answered }), ['what is 240 plus 36']);
  assert.deepEqual(again('take that off it', { answered }), ['what is 240 minus 36']);
  assert.deepEqual(again('and twenty', { answered: { kind: 'sum', text: '12 plus 30', answer: '42.' } }), [], 'of any other sum it would be a guess');
  assert.deepEqual(again('and you', { answered }), []);
  assert.deepEqual(onward('Split three ways?', { kind: 'sum', text: 'x', answer: '288.' }), ['288 divided by 3']);
});

test('half a question is about the day he has just told, and a thing is moved right after another', () => {
  const now = new Date(2027, 2, 10, 16, 0).getTime(), at = (text, more) => command(text, { now, recent: true, ...more });
  const r = at('anything after four?', { listed: 'tomorrow' });
  assert.equal(r.kind, 'follow'), assert.equal(r.on, 'tomorrow'), assert.match(r.when, /after four|from/);
  assert.notEqual(at('anything after four?', {})?.on, 'tomorrow', 'without a day that was told there is none to ask about');
  assert.equal(at('and the day after?', { listed: 'tomorrow' }).when, '2027-03-12');
  assert.equal(at('and the day after?', {})?.when, undefined);
  assert.equal(at('and the day after that', { listed: 'tomorrow', title: 'Standup', of: () => ({ day: '2027-03-11', ends: '10:00' }) }).when, '2027-03-12', 'that is the day, and not the one event on it');
  const of = (name) => (/^it$/.test(name) ? { day: '2027-03-12', ends: '11:30' } : null), moved = at('And the project review to Friday as well, right after it.', { title: 'Retro', of, known: () => true });
  assert.equal(moved.kind, 'move'), assert.match(moved.value, /11:30/);
});

test('the last days of a month are told as they are', () => {
  const on = (dom) => saved({ title: 'Send the invoice', when: { type: 'month', dom, times: [540] } }, { now: Date.now(), h12: true });
  assert.match(on(31), /shorter months it’s on the last day/);
  assert.ok(!/shorter/.test(on(28)));
});

test('the model hears of the calendar where a day and what people do then are spoken of, and not with a mere day', () => {
  const was = shared.link;
  shared.link = { has: () => false, whole: { book: {} } };
  try {
    for (const text of ['parents evening is Thursday at six, put it in', 'she comes later on Tuesday', 'save the date: 14 May', 'the plumber is coming tomorrow at noon']) assert.ok(calendar.when.test(text), text);
    for (const text of ['open the report from Monday', 'write a letter for Monday', 'move this column to the left', 'search for flights on Friday', 'what is the weather tomorrow']) assert.ok(!calendar.when.test(text), text);
  } finally { shared.link = was; }
  assert.ok(aboutDay('Sunday I’m making lasagne for nine guests'));
  assert.ok(!aboutDay('what is on the news on Sunday'));
});

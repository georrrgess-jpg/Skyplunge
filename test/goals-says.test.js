'use strict';
// What becomes a goal, what is said about one, and above all what does not touch any: see goals-sentences.js for the lists.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { understand, titled, money, within } = require('../src/main/goals/says');
const { LARGE, LARGE_FRESH, SMALL, SMALL_FRESH, ABOUT } = require('./goals-sentences');
const { NOW, goals, going, draft, done } = require('./goals-example');

const maker = (t) => /\b(?:poster|slides|presentation|logo|cards?)\b/i.test(t), all = { goals, now: NOW, maker }, none = { now: NOW };
const near = (goal, more = {}) => ({ ...all, current: { id: goal.id, at: NOW - 30e3 }, ...more });
const ops = (text, about = all) => { const found = understand(text, about); return found?.do === 'ops' ? found.ops : found; };

test('Large wishes become a goal, each with a title, and those that are missed are counted', (t) => {
  assert.equal(LARGE.length >= 60, true);
  assert.equal(LARGE_FRESH.length, 40);
  const missed = [...LARGE, ...LARGE_FRESH].filter((x) => !['new', 'of'].includes(understand(x, none)?.do));
  t.diagnostic(`missed ${missed.length} of ${LARGE.length + LARGE_FRESH.length}: ${missed.join(' | ') || 'none'}`);
  assert.deepEqual(missed, []);
  for (const x of [...LARGE, ...LARGE_FRESH]) if (understand(x, none).do === 'new') assert.match(understand(x, none).title, /^[\p{Lu}\d].{2,}/u, x);
});

test('None of the small ones becomes a goal or touches one, without goals, with three, and just after a word about one', () => {
  assert.equal(SMALL.length >= 140, true);
  assert.equal(SMALL_FRESH.length, 40);
  for (const x of [...SMALL, ...SMALL_FRESH]) {
    assert.equal(understand(x, none), null, x);
    assert.equal(understand(x, all), null, `${x} (three goals)`);
    // What was spoken of an hour ago is no "it" any more.
    assert.equal(understand(x, { ...all, current: { id: going.id, at: NOW - 3600e3 } }), null, `${x} (an hour later)`);
  }
});

test('Another ability that wants the sentence keeps it, but not one that says it is a goal', () => {
  const vetoed = () => true;
  assert.equal(understand('Help me plan a trip to Norway', { ...none, vetoed }), null);
  assert.equal(understand('Add a visit to the tile museum to the Lisbon trip', { ...all, vetoed }), null);
  assert.equal(understand('New goal: a trip to Norway', { ...none, vetoed }).kind, 'trip');
});

test('What is asked first: the day of a trip, what a project is about, and nothing when it is said', () => {
  const ask = (x) => { const { kind, ask: q, due } = understand(x, none); return [kind, q, due?.day || '']; };
  assert.deepEqual(ask('Get me ready for my trip to Lisbon in March'), ['trip', 'due', '2027-03-01']);
  assert.deepEqual(ask('Get me ready for my trip to Lisbon on the 9th of March'), ['trip', '', '2027-03-09']);
  assert.deepEqual(ask('Help me with my science fair project, it is due on the 14th of March'), ['project', 'about', '2027-03-14']);
  assert.deepEqual(ask('Help me with my project about volcanoes, it is due on the 14th of March'), ['project', '', '2027-03-14']);
  assert.deepEqual(ask('Plan Mum’s 60th, it’s on Saturday'), ['event', '', '2027-02-20']);
  assert.deepEqual(ask('Help me plan the garden for this spring').slice(0, 2), ['project', '']);
  assert.equal(titled('Get me ready for my trip to Lisbon in March', NOW), 'Trip to Lisbon');
  assert.equal(titled('Plan Mum’s 60th, it’s on Saturday', NOW), "Mum's 60th");
  assert.equal(understand('Plan the party for tomorrow', none), null, 'what is due tomorrow is no goal');
  assert.equal(understand('New goal: the party tomorrow', none).do, 'new', 'unless they say so');
});

test('A second wish for the same trip opens the one that is there', () => {
  assert.deepEqual(understand('Get me ready for my trip to Lisbon in March', all), { do: 'open', id: going.id, there: true });
  assert.equal(understand('Help me plan a trip to Rome', all).do, 'new');
});

test('Words about the goals that are there find the right one', () => {
  for (const [text, what, more] of ABOUT) {
    const found = understand(text, all);
    assert.equal(found?.do, what, `${text}: ${JSON.stringify(found)}`);
    for (const [key, value] of Object.entries(more)) assert.equal(found[key], value, text);
  }
});

test('Changes are read on this PC: days, facts, steps, and several in one sentence', () => {
  assert.deepEqual(ops('The flight is on the 11th of March now'), [{ op: 'due', day: '2027-03-11', from: 'said' }]);
  assert.deepEqual(ops('The deadline has moved to the 20th of March'), [{ op: 'due', day: '2027-03-20', from: 'said' }]);
  assert.deepEqual(ops('The budget for Lisbon is 700 now'), [{ op: 'set', key: 'budget', value: '700 euros' }]);
  assert.deepEqual(ops('We are three people now', near(going)), [{ op: 'set', key: 'people', value: '3' }]);
  assert.deepEqual(ops('I’ve booked the flight'), [{ op: 'tick', step: 's3', on: true }]);
  assert.deepEqual(ops('I bought the seeds and pots'), [{ op: 'tick', step: 's4', on: true }]);
  assert.deepEqual(ops('Move the packing to the 6th of March', near(going)), [{ op: 'move', step: 's17', day: '2027-03-06' }]);
  assert.deepEqual(ops('Leave out the charts, and I’ll make the poster myself', near(draft)), [{ op: 'drop', step: 's7' }, { op: 'give', step: 's8', who: 'you' }]);
  assert.deepEqual(ops('You decide about the music', near(draft)), [{ op: 'give', step: 's3', who: 'bob' }]);
  assert.deepEqual(ops('Look up the opening times again', near(going)), [{ op: 'again', step: 's9' }]);
  assert.deepEqual(ops('Yes, but leave out the charts', near(draft)), [{ op: 'drop', step: 's7' }]);
  assert.deepEqual(ops('Call it Science week', near(draft)), [{ op: 'name', title: 'Science week' }]);
  // Half of it not understood: then all of it goes to the model, and nothing is done by halves.
  assert.equal(understand('Leave out the charts, and make it more colourful', near(draft)).do, 'change');
});

test('Two goals that fit are asked about, and the answer picks one', () => {
  const two = [going, { ...draft, facts: [...draft.facts, { key: 'budget', label: 'Budget', value: '50 euros', type: 'money', from: 'said' }] }];
  const found = understand('The budget is 800 now', { ...all, goals: two });
  assert.equal(found.do, 'which');
  assert.deepEqual(found.ids, [going.id, draft.id]);
  assert.deepEqual(found.then.by[going.id], [{ op: 'set', key: 'budget', value: '800 euros' }]);
  const pending = { kind: 'which', which: found.ids, then: found.then };
  for (const [said, id] of [['For Lisbon', going.id], ['the science one', draft.id], ['The second one', draft.id], ['the trip', going.id]]) assert.equal(understand(said, { ...all, goals: two, pending })?.id, id, said);
  assert.equal(understand('Something else', { ...all, goals: two, pending }), null);
});

test('Answers to his questions while he plans', () => {
  const due = { kind: 'due', id: 'x' }, about = { kind: 'about', id: 'x' }, say = (text, pending) => understand(text, { ...all, pending });
  for (const x of ['The 9th', 'on the 9th', 'We leave on the 9th', '9 March', 'Probably the 9th of March']) assert.equal(say(x, due)?.due?.day, '2027-03-09', x);
  for (const x of ['Not sure', 'I don’t know yet', 'No idea yet']) assert.equal(say(x, due)?.none, true, x);
  assert.equal(say('Plants and music', about).text, 'Plants and music');
  assert.equal(say('Open Spotify', about), null);
  assert.equal(say('What’s the weather?', about), null);
  assert.equal(say('What’s the weather on the 9th?', due), null);
});

test('Without a name it is about the goal only for two minutes, and never when it is an order of another kind', () => {
  assert.equal(understand('Add a visit to the museum', near(going)).do, 'change');
  assert.equal(understand('What’s next?', near(going)).do, 'next');
  assert.equal(understand('Add a visit to the museum', all), null);
  assert.equal(understand('What’s next?', all), null);
  for (const x of ['Add milk to my shopping list', 'Open Word', 'Make the window bigger', 'What’s the weather?', 'Stop', 'Yes']) assert.equal(understand(x, near(going, { vetoed: (t) => /list|window/.test(t) })), null, x);
  assert.equal(understand('Undo that', near(going)), null, 'something else may have happened since');
  assert.deepEqual(understand('Undo that', near(going, { last: { id: going.id } })), { do: 'undo', id: going.id });
});

test('A finished goal can be opened and forgotten, and is not changed by the way', () => {
  assert.deepEqual(understand('Forget the birthday dinner', all), { do: 'forget', id: done.id });
  assert.equal(understand('The birthday is on the 20th of March', all), null);
  assert.deepEqual(understand('Bring the birthday dinner back', { ...all, goals: [going], lost: [done] }), { do: 'undo', id: done.id });
});

test('Money in words, and steps by theirs', () => {
  for (const [x, usd] of [['80 cents', 0.8], ['a dollar', 1], ['$2.50', 2.5], ['two dollars', 2], ['half a dollar', 0.5], ['1.20 dollars', 1.2], ['much', null]]) assert.equal(money(x), usd, x);
  assert.deepEqual(within(going, 'the passport').map((s) => s.id), ['s14']);
  assert.deepEqual(within(going, 'dragons'), []);
});

test('Large wishes in other words are heard or offered, and have a title without “I have”', () => {
  const { titled, maybe } = require('../src/main/goals/says'), at = +new Date(2027, 1, 18, 9, 30);
  assert.equal(understand('my group presentation is on March 12 help me get it done', { now: at })?.do, 'new');
  assert.equal(understand('Can you help me clean the kitchen', { now: at }), null);
  for (const [wish, title] of [['I have an essay due on 9 March, help me with it', 'Essay'], ['We are moving offices in June, help me plan it', 'Moving offices'], ['I’m going to Lisbon in March, get me ready', 'Going to Lisbon']]) assert.equal(titled(wish, at), title);
  for (const [text, yes] of [['I’ve got this science project due the 14th', true], ['I have surgery on 20 March, help me get ready', true], ['The report is due tomorrow', false], ['What is due on the 14th?', false]]) assert.equal(maybe(text, at), yes, text);
});

test('The way back is the end of the trip, and no other day to leave', () => {
  const at = +new Date(2027, 1, 18, 9, 30), trip = { id: 'lisbonab', title: 'Trip to Lisbon', names: ['lisbon'], kind: 'trip', state: 'on', due: { day: '2027-03-09', sure: true, is: 'flight', from: 'said' }, facts: [], steps: [] };
  const hear = (text) => understand(text, { goals: [trip], current: { id: trip.id, at }, now: at })?.ops?.[0];
  for (const text of ['We fly back on the 14th', 'we stay until the 14th', 'we come home on the 14th']) assert.deepEqual([hear(text)?.day, hear(text)?.last], ['2027-03-09', '2027-03-14'], text);
  assert.deepEqual([hear('We leave on the 14th')?.day, hear('We leave on the 14th')?.last], ['2027-03-14', undefined]);
});

test('Long and strange sentences are read quickly', () => {
  const from = process.hrtime.bigint();
  for (const x of ['help me plan '.repeat(40), 'a '.repeat(290), `Help me plan ${'very '.repeat(100)}trip`, 'the budget for the '.repeat(30), 'and '.repeat(140), `I need to ${'x'.repeat(500)}`]) understand(x, near(going));
  assert.equal(Number(process.hrtime.bigint() - from) / 1e6 < 400, true);
});

test('sentences the last look found unheard: a flight that moves, a limit, the calendar, a step that is done', () => {
  const now = +new Date(2027, 1, 18, 9, 30), one = (id, title) => ({ id, title, who: 'you', state: 'open', needs: [], uses: [], options: [], what: '' });
  const goals = [{ id: 'a', title: 'Trip to Lisbon', names: ['lisbon', 'trip'], kind: 'trip', state: 'on', due: { day: '2027-03-10', sure: true, from: 'said', is: 'flight' }, facts: [], steps: [one('s1', 'Pack'), one('s2', 'Book the flight')] }];
  const said = (text, current = { id: 'a', at: now - 1000 }) => understand(text, { goals, current, now });
  for (const text of ['The flight was cancelled, we fly on the 16th now', 'I can’t go on the 10th any more, the 17th works']) assert.equal(said(text)?.do, 'change', text);
  for (const text of ['I can’t go to the gym on the 10th', 'I can’t go to the gym on the 10th any more', 'The 17th works better']) assert.equal(said(text), null, text);
  assert.equal(said('I can’t go on the 10th any more, the 17th works', null), null, 'without a goal that is spoken of, it is about something else');
  assert.deepEqual(said('Don’t spend more than 20 cents on the Lisbon trip', null), said('The limit for Lisbon is 20 cents', null));
  assert.deepEqual(said('Spend no more than 700 euros for Lisbon', null)?.ops?.map((o) => [o.op, o.key, o.value]), [['set', 'budget', '700 euros']]);
  assert.deepEqual([said('Put my Lisbon steps in the calendar', null)?.do, said('Put my steps for Lisbon in the calendar', null)?.do], ['calendar', 'calendar']);
  assert.equal(said('What’s the plan for Lisbon?', null)?.do, 'next');
  assert.deepEqual(said('I’m done packing')?.ops, said('I’m done with packing')?.ops);
  assert.ok(said('I’m done packing')?.ops);
  assert.equal(said('I’m done eating'), null);
});

test('a journey on foot is a trip, and who comes along is not its title', () => {
  const text = 'My sister and I are hiking the West Highland Way in June, get everything organised';
  assert.equal(understand(text, { goals: [], now: +new Date(2027, 1, 18, 9, 30) })?.do, 'new');
  assert.equal(titled(text), 'Hiking the West Highland Way');
  for (const other of ['I am walking the dog, get everything organised', 'My sister and I are hiking']) assert.notEqual(understand(other, { goals: [], now: +new Date(2027, 1, 18, 9, 30) })?.kind, 'trip', other);
});

test('“the flight” is the day that they leave and not the step of booking it, and a step is known by all of its words', () => {
  const now = +new Date(2027, 1, 18, 9, 30), one = (id, title, day) => ({ id, title, who: 'you', state: 'open', needs: [], uses: [], options: [], what: '', day });
  const goals = [{ id: 'a', title: 'Trip to Lisbon', names: ['lisbon', 'trip'], kind: 'trip', state: 'on', due: { day: '2027-03-09', sure: true, from: 'said', is: 'flight' }, facts: [{ key: 'budget', label: 'Budget', value: '900 euros', type: 'money', from: 'said' }], steps: [one('s1', 'Book the flight', '2027-02-22'), one('s2', 'Book the hotel', '2027-02-23')] }];
  const said = (text) => understand(text, { goals, current: { id: 'a', at: now - 1000 }, now })?.ops?.map((o) => [o.op, o.step || o.key || '', o.day || o.value]);
  assert.deepEqual(said('Push the flight to the 12th'), [['due', '', '2027-03-12']]);
  assert.deepEqual(said('Push the flight back a week'), [['due', '', '2027-03-16']]);
  assert.deepEqual(said('I’ll book the flight on Saturday'), [['move', 's1', '2027-02-20']]);
  assert.deepEqual(said('Move booking the flight to Saturday'), [['move', 's1', '2027-02-20']]);
  assert.deepEqual(said('Our budget went up to 1200 euros'), [['set', 'budget', '1,200 euros']]);
  assert.equal(understand('Put the Lisbon thing on hold', { goals, now })?.do, 'pause');
  assert.equal(understand('Put the thing on hold', { goals, now }), null);
});

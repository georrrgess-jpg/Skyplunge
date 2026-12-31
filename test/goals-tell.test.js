'use strict';
// What Bob says about goals: the sentences of section 9 of DESIGN-goals.md, word for word, and that none of them claims too much.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const tell = require('../src/main/goals/tell');
const { apply } = require('../src/main/goals/change');
const { batch } = require('../src/main/goals/ask');
const { place, loadOf } = require('../src/main/goals/lay');
const { NOW, going, draft, done, step } = require('./goals-example');

const lie = { rows: [], partial: false, hours: { start: 9, end: 17 }, load: {}, now: NOW }, only = (...steps) => ({ ...going, steps });
const change = (goal, ops, more = {}) => { const { goal: g, did } = apply(goal, ops, { ...lie, ...more }); return { g, did, ...tell.changed(goal, g, did, NOW, { ops }) }; };

test('What they would call it', () => {
  assert.deepEqual([going, draft, done].map(tell.short), ['Lisbon', 'the science fair project', 'the birthday dinner']);
  assert.equal(tell.short({ ...going, kind: 'event', title: 'Mum’s 60th' }), 'Mum’s 60th');
  assert.equal(tell.short({ ...going, kind: 'learn', title: 'Learn Spanish' }), '“Learn Spanish”');
  assert.deepEqual([0.001, 0.01, 0.3, 0.996, 1, 1.2].map(tell.cents), ['less than a cent', '1 cent', '30 cents', '$1', '$1', '$1.20']);
});

test('While he plans, one question', () => {
  assert.equal(tell.ask('trip', 'due'), 'I’m planning it. Which day do you leave?');
  assert.equal(tell.ask('event', 'due'), 'I’m planning it. When is it?');
  assert.equal(tell.ask('project', 'about'), 'What is it about?');
  assert.equal(tell.ask('project', 'due', { first: false }), 'And when is it due?');
});

test('The plan in four sentences at most, with the price, and what is a guess or tight', () => {
  const say = (goal, more) => tell.planned(goal, { now: NOW, ...more });
  assert.equal(say({ ...draft, guess: 0.3, limit: 0.5 }), '9 steps, 5 of them yours. About 30 cents, never more than 50. Shall I begin?');
  assert.equal(say({ ...draft, due: { ...draft.due, from: 'calendar', last: '2027-03-18' } }), '9 steps, 5 of them yours. I took the 14th to the 18th of March from your calendar. About 20 cents, never more than 35. Shall I begin?');
  assert.match(say({ ...draft, due: { ...draft.due, day: '2027-03-01', sure: false, from: 'guess' } }), /I’ve planned for 1 March, as you didn’t name a day\./);
  assert.match(say(draft, { lay: { fits: true, tight: ['s4'], cut: [] } }), /That’s tight: “Buy seeds and pots” has to be done on Saturday\./);
  assert.match(say(draft, { lay: { fits: false, tight: [], cut: ['s3'] } }), /It doesn’t fit before 14 March\. I’d leave out “Which music do they hear\?”/);
  assert.match(say({ ...draft, private: true }), /I’ll keep it only until I’m closed\./);
  for (const more of [{}, { lay: { fits: false, tight: ['s4'], cut: ['s3'] } }]) assert.ok(say({ ...draft, private: true }, more).split(/[.?] /).length <= 5);
});

test('Begun, next and how far', () => {
  assert.equal(tell.began(going, NOW, { runs: ['s1', 's4', 's7'] }), 'I’m on the first three.');
  assert.equal(tell.began(only(step('s1', 'Order the cake', 'you', { day: '2027-02-19' })), NOW), 'Your turn first: order the cake, tomorrow.');
  assert.equal(tell.next(only(step('s1', 'Check your passport', 'you', { day: '2027-02-19' }), step('s2', 'Compare hotels', 'bob', { state: 'going' }), ...['a', 'b'].map((id) => step(id, 'Which?', 'decide', { options: [{ label: 'x', why: '' }] }))), NOW, { doing: ['s2'] }), 'Check your passport, tomorrow. I’m comparing hotels. Two decisions are ready.');
  assert.equal(tell.next(only(step('s2', 'Compare hotels', 'bob', { state: 'going' })), NOW, { doing: ['s2'] }), 'Nothing for you right now. I’m comparing hotels.');
  assert.equal(tell.next(going, NOW, { doing: ['s4'] }), '“Check your passport” was meant for yesterday. I’m comparing three hotels. One decision is ready.');
  assert.match(tell.next(draft, NOW), /hasn’t begun\. Shall I begin\?$/);
  assert.match(tell.next({ ...going, state: 'paused' }, NOW), /^Lisbon is on hold\./);
  assert.equal(tell.far([going, draft, done], NOW), 'Lisbon: 4 of 16, one decision waits for you. Science fair project: not begun yet.');
  assert.equal(tell.far([only(step('s1', 'A', 'bob', { state: 'done' }), step('s2', 'B', 'you', { day: '2027-02-20' }))], NOW), 'Lisbon: 1 of 2, on time.');
  assert.match(tell.far([going], NOW, () => ({ offline: true })), /waits for the internet/);
  assert.equal(tell.far([], NOW), 'You have no goals right now.');
  assert.match(tell.far(Array.from({ length: 6 }, (_, n) => ({ ...draft, title: `Goal ${n}` })), NOW), /Two more are on the page\.$/);
});

test('The decisions are read out with what he would take and why', () => {
  const goal = only(step('s5', 'Which hotel do you take?', 'decide', { day: '2027-02-20', options: [{ label: 'The hotel in Alfama', why: '84 a night and close to everything' }, { label: 'Baixa House', why: '' }] }), step('s8', 'Where do you go for a day?', 'decide', { day: '2027-02-22', options: [{ label: 'Sintra', why: 'The palaces are what most people come for.' }, { label: 'Cascais', why: '' }] }));
  assert.deepEqual(tell.needs(batch([goal]), [], [goal]), { text: 'Two things for Lisbon. The hotel: I’d take the one in Alfama. 84 a night and close to everything. Where do you go for a day? I’d take Sintra. The palaces are what most people come for.', question: 'Shall I go with both?' });
  assert.equal(tell.needs([], [], [goal]).text, 'Nothing right now.');
});

test('What did not work is said with the reason and two ways on, and a part is never called done', () => {
  const by = (id) => tell.trouble(going, going.steps.find((s) => s.id === id));
  assert.equal(by('s10').text, 'I couldn’t find tickets for the tram: the page did not open. The rest goes on.');
  assert.equal(by('s10').question, 'Shall I try again, or do you want to look yourself?');
  assert.match(by('s9').text, /^“Look up opening times” is only half there/);
  assert.equal(by('s13').act, 'press');
  for (const s of going.steps) { const t = tell.trouble(going, s); if (t && !s.look) assert.doesNotMatch(t.text, /\bdone\b|successfully/i); }
  assert.equal(tell.other(going, { kind: 'limit', text: '2', usd: 0.09, day: '' }).text, 'Lisbon has used its 50 cents. Two steps are left, about 9 cents.');
  assert.equal(tell.other(going, { kind: 'day', text: 'Thursday', usd: 0, day: '2027-02-25' }).text, 'Your calendar has Lisbon on Thursday now.');
});

test('A change says what else it touches, and nothing when there is nothing', () => {
  assert.equal(change(draft, [{ op: 'drop', step: 's7' }, { op: 'give', step: 's8', who: 'you' }]).text, 'Done. 8 steps, 6 of them yours.');
  assert.equal(change(draft, [{ op: 'drop', step: 's7' }]).question, 'Shall I begin?');
  const flight = change(going, [{ op: 'due', day: '2027-03-11', from: 'said' }]);
  assert.match(flight.text, /^The departure is on 11 March now\. /);
  assert.match(change(going, [{ op: 'tick', step: 's14', on: true }]).text, /^“Check your passport” is ticked off\. Next: /);
  assert.equal(change(going, [{ op: 'set', key: 'likes', value: 'old trams and good food' }]).text, 'You like: old trams and good food. Nothing else changes.');
  const dear = change(going, [{ op: 'set', key: 'city', value: 'Porto' }], { guess: () => 0.2 });
  assert.equal(dear.did.asks, true);
  assert.match(dear.text, /That would do .* again, about .*\.$/);
  assert.equal(dear.question, 'Shall I?');
  assert.equal(change(going, [{ op: 'answer', step: 's8', pick: 1 }]).text, 'Noted: Cascais.');
});

test('Why something could not be changed, in a sentence for each reason', () => {
  for (const [ops, says] of [[[{ op: 'due', day: '2027-01-01' }], /over already/], [[{ op: 'give', step: 's3', who: 'bob' }], /I leave to you/], [[{ op: 'move', step: 's1', day: '2027-03-01' }], /done already/], [[{ op: 'drop', step: 'x' }], /no longer there/]]) assert.match(change(going, ops).text, says);
  for (const why of ['gone', 'over', 'past', 'empty', 'full', 'last', 'binds', 'answer', 'first', 'no-result', 'same-day', 'wrong', 'unknown']) assert.match(tell.refused(why, { step: 's1' }, going), /^\S.*[.]$/, why);
});

test('Forgetting names what goes and what stays', () => {
  assert.equal(tell.forget(going, { tasks: 3, files: 2 }), 'Delete the plan, its results and its 3 open tasks? The 2 files stay in Documents.');
  assert.equal(tell.forget(draft, {}), 'Delete the plan?');
});

test('One line at the start of a day, and none when there is nothing for today', () => {
  const goal = only(step('s1', 'Check your passport', 'you', { day: '2027-02-18' }), ...['a', 'b'].map((id) => step(id, 'Which?', 'decide', { options: [{ label: 'x', why: '' }] })));
  assert.equal(tell.dayLine([goal], NOW), 'For Lisbon, check your passport today, and two decisions are ready.');
  assert.equal(tell.dayLine([only(step('s1', 'Check your passport', 'you', { day: '2027-02-17' }))], NOW), 'For Lisbon, “Check your passport” was meant for yesterday.');
  assert.equal(tell.dayLine([only(step('s1', 'Pack', 'you', { day: '2027-03-07' }))], NOW), '');
  assert.equal(tell.dayLine([{ ...goal, state: 'paused' }, draft, done], NOW), '');
  assert.deepEqual(tell.waiting(goal, NOW), { id: going.id, title: 'Trip to Lisbon', sub: 'Check your passport, today. Two decisions are ready' });
  assert.equal(tell.waiting(draft, NOW), null);
});

test('What goes to the model about a goal is short, and has no result of a page in it', () => {
  const lore = tell.lore(going, NOW);
  assert.ok(lore.length <= 400);
  assert.match(lore, /Trip to Lisbon.*2027-03-09/);
  assert.doesNotMatch(lore, /Sintra|flights leave/);
});

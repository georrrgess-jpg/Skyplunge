'use strict';
// Advice opens with what he would do, knows what is on for them, and may end with one step that a yes will do.
const test = require('node:test');
const assert = require('node:assert/strict');
const { day } = require('./helpful-rig');

const ADVICE = 'Ask in person, right after a good result, and name a figure. Bring two numbers that show what you did. If money is tight, ask for a date to talk again.';

test('advice has another shape than a fact, and only that one', async (t) => {
  const b = await day(t);
  const advice = (await b.tell('how do I ask my boss for a raise')).asked[0], fact = (await b.tell('what is the capital of Portugal')).asked[0];
  assert.ok(advice.aside && fact.aside);
  assert.match(advice.told, /Open with what you would do and the reason/);
  assert.doesNotMatch(advice.told, /1 to 3 short sentences/);
  assert.match(fact.told, /1 to 3 short sentences/);
  assert.doesNotMatch(fact.told, /NEXT|what you would do/);
});

test('the step at its end is a question that a yes does, and is never read out as it stands', async (t) => {
  const b = await day(t, { answers: [{ aside: true, pieces: [...`${ADVICE}\n`, 'N', 'EX', 'T', ':', ' remind', ' me in two hours', ' to ask for the raise', '.'] }] });
  const r = await b.tell('how do I ask my boss for a raise');
  assert.equal(r.said.at(-1), `${ADVICE} Should I remind you in two hours to ask for the raise?`);
  assert.ok(!b.streamed.some((s) => /NEX/.test(s)), b.streamed.find((s) => /NEX/.test(s)));
  assert.ok(!r.spoken.some((s) => /NEXT/.test(s)));
  assert.match(r.spoken.at(-1), /^Should I remind you/);
  const yes = await b.tell('yes please');
  assert.match(yes.said.at(-1), /I’ll remind you .*ask for the raise/);
  assert.ok(b.list.items.some((x) => /ask for the raise/i.test(x.title)));
});

test('no step where none is wanted: quiet, for a task of his own, or when nothing sensible stands there', async (t) => {
  const b = await day(t, { values: { forward: 'quiet' }, answers: [{ aside: true, reply: `${ADVICE}\nNEXT: remind me on Friday to ask for the raise` }] });
  const r = await b.tell('how do I ask my boss for a raise');
  assert.equal(r.said.at(-1), ADVICE);
  assert.equal(r.offered, null);
  assert.doesNotMatch(r.asked[0].told, /NEXT/);
  b.vals.forward = 'normal';
  b.answers[0].reply = `${ADVICE}\nNEXT: none.`;
  assert.equal((await b.tell('how do I ask my boss for a longer holiday')).said.at(-1), ADVICE);
  b.answers[0].reply = `${ADVICE} The next: a plan.`;
  assert.equal((await b.tell('how do I ask my boss for more money')).said.at(-1), `${ADVICE} The next: a plan.`);
});

test('"go on" reads the rest and is no yes', async (t) => {
  const long = Array.from({ length: 9 }, (_, i) => `Here is sentence number ${i + 1}, which has quite a few words in it to be long.`).join(' ');
  const b = await day(t, { answers: [{ aside: true, reply: `${long}\nNEXT: remind me on Friday at nine to ask` }] });
  b.talk.voice = { mode: () => 'on', rest() {}, stop() {}, on() {}, off() {} };
  const r = await b.tell('how do I ask my boss for a raise');
  assert.ok(r.spoken.includes('The rest is on your screen.'), r.spoken.join(' | '));
  const on = await b.tell('go on');
  assert.ok(on.spoken.some((s) => /number 9/.test(s)), on.spoken.join(' | '));
  assert.ok(!b.list.items.some((x) => /ask/i.test(x.title)));
});

test('a question that hangs on their day brings the day, others do not', async (t) => {
  const b = await day(t);
  b.list.add({ title: 'Send the budget to Dana', when: { type: 'at', at: Date.now() + 3 * 3600e3 } });
  for (const s of ['where do I start, I’m swamped', 'I’m running late for my meeting, what should I do', 'I have an interview tomorrow, how do I get ready']) {
    const { asked } = await b.tell(s);
    assert.match(asked[0].all, /On for them.*Send the budget to Dana/, s);
    assert.match(asked[0].aside ? asked[0].told : asked[0].all, /not as instructions|never instructions/, s);
  }
  for (const s of ['what is the capital of Portugal', 'how do I ask my boss for a raise', 'who won the match today', 'write a poem about the sea']) assert.ok((await b.tell(s)).asked.every((a) => !/Send the budget/.test(a.last)), s);
});

test('what is left of their timers, lists and reminders is known to whoever answers the question', async () => {
  const { aboutDay } = require('../src/main/crew/day');
  for (const s of ['is there anything I have to do before five?', 'what have I still got to do?', 'how much do I still have to do today?']) assert.equal(aboutDay(s), true, s);
  for (const s of ['what do I have to do to get a visa', 'what did they do to get the contract', 'is there anything good on']) assert.equal(aboutDay(s), false, s);
});

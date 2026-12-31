'use strict';
// A yes to "Should I …?" is the user's own wish: done, and not refused. People say it in many ways.
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone, sleep } = require('./all-parts');
const { answered, Offers } = require('../src/main/crew/offers');
const { classifyAnswer } = require('../src/main/risk');
const { asQuestion } = require('../src/main/packs/offer');

test('how people take an offer or put it off', () => {
  for (const t of ['yes', 'sure', 'why not', 'Why not?', 'if you don’t mind', 'I don’t see why not', 'that would be great', 'I’d like that', 'can’t hurt', 'yes, why not', 'good idea', 'please do', 'sure, that would be helpful', 'Yeah, do that please']) assert.equal(answered(t), 'yes', t);
  for (const t of ['maybe later', 'not now', 'not right now', 'later', 'no, not now', 'hmm, later today', 'in a bit']) assert.equal(answered(t), 'later', t);
  for (const t of ['no', 'no thanks', 'nah', 'don’t', 'please don’t', 'never mind', 'I would not like that', 'not a good idea']) assert.equal(answered(t), 'no', t);
  for (const t of ['yes but on Friday instead', 'yes and send it to Dana', 'open Word', 'why not Friday']) assert.notEqual(answered(t), 'yes', t);
  assert.equal(classifyAnswer('why not'), 'no', 'before something risky it still takes a plain yes');
  assert.notEqual(classifyAnswer('that would be great'), 'yes');
});

test('“not now” teaches him nothing about what they like', () => {
  const o = new Offers();
  for (let i = 0; i < 5; i++) o.heard({ question: 'Should I put it in your calendar?' }, 'later');
  assert.ok(o.may('Should I put it in your calendar?'));
  o.heard({ question: 'Should I put it in your calendar?' }, 'no'), o.heard({ question: 'Should I put it in your calendar?' }, 'no');
  assert.ok(!o.may('Should I put it in your calendar?'));
});

test('the request is in their words, and says when it leans on the talk before it', () => {
  assert.equal(asQuestion('remind you on Thursday to check your mail').request, 'Yes, remind me on Thursday to check my mail');
  assert.equal(asQuestion('open the file you sent').request, 'Yes, open the file I sent');
  for (const [s, a] of [['ooh yes please do', 'yes'], ['oh no', 'no'], ['oh, open Chrome', 'other'], ['okay so what time is it', 'other']]) assert.equal(answered(s), a, s);
  assert.equal(asQuestion('compare lease offers near you').request, 'Yes, compare lease offers near me');
  assert.equal(asQuestion('find a gift that suits you').request, 'Yes, find a gift that suits me');
  assert.ok(asQuestion('look up the opening hours').leans && asQuestion('set a timer for the pasta').leans);
  assert.ok(!asQuestion('remind you on Thursday at nine to check in').leans && !asQuestion('look up flights to Lisbon').leans);
});

/** @returns what came of a yes to this offer */
async function yes(t, offer, word = 'yes') {
  const b = await everyone(t, { real: true }), said = [], asked = [];
  b.ctx.parts.connections.calendars.list = async () => ({ events: [], failed: [], old: NaN });
  b.talk.on('caption', (c) => c.kind === 'done' && said.push(c.text));
  const { send } = b.agent;
  b.agent.send = function (text, ...rest) { asked.push(text); void send; void rest; };
  b.agent.offered = { ...asQuestion(offer), at: Date.now(), next: true };
  await b.talk.submit(word, { spoken: true, direct: 'spoken' });
  await sleep(30);
  return { said: said.join(' '), asked, b };
}

test('a yes puts the appointment into the calendar', async (t) => {
  const { said, asked, b } = await yes(t, 'put the dentist on Tuesday at three in your calendar');
  assert.match(said, /^Added Dentist to your calendar/);
  assert.deepEqual(asked, []);
  assert.equal(b.ctx.parts.calendar.items().length, 1);
});

test('what only the talk before it knows goes to the model that has it', async (t) => {
  const { said, asked } = await yes(t, 'add the flight to your calendar', 'why not');
  assert.equal(said, '');
  assert.deepEqual(asked, ['Yes, add the flight to my calendar']);
});

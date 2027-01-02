'use strict';
// What became a wrong deed on this PC although nobody had asked for it: an order with a day and an hour put down as an appointment,
// an order taken for the new name of a timer, words of a correction on the shopping list.
require('./own-home');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { command } = require('../src/main/calendar/voice');
const { change } = require('../src/main/hand/follow');
const { again } = require('../src/main/hand/again');
const { amended } = require('../src/main/widgets/amended');
const { things } = require('../src/main/widgets/phrases');
const { mended } = require('../src/main/talk/changed');
const { understand } = require('../src/main/tasks/phrases');
const { away } = require('../src/main/calendar/fills');
const { everyone } = require('./all-parts');

test('what is to be done on a day at an hour is no appointment, whatever the verb', () => {
  const at = 'on Friday at nine';
  for (const said of ['tell Sam I can come', 'let Tom know we meet', 'book a table at Luigi’s', 'order a taxi', 'pay the rent', 'record the match', 'post this', 'water the plants', 'feed the cat', 'collect the dry cleaning',
    'pick up Leo', 'ring the dentist', 'ring dentist', 'pay dentist', 'chase the surgery', 'film the concert', 'watch the game', 'attend the wedding', 'ask mum about lunch', 'thank Dana for dinner', 'congratulate Tom', 'invoice the gym',
    'charge the bike', 'submit the review', 'finish the presentation', 'prepare the lesson', 'iron my shirt', 'take the train', 'catch the flight', 'bake a cake', 'walk the dog', 'clean the kitchen', 'bring the kids to the party',
    'drive Anna to ballet', 'swap yoga', 'confirm lunch', 'decline the meeting', 'accept the meeting', 'join the call', 'transfer fifty to savings', 'renew the passport', 'return the parcel', 'vote', 'warn Sam about the exam',
    'promise Leo a game', 'review the contract', 'test the microphone', 'train the new guy', 'match the invoices', 'date the letter', 'sync my phone', 'visit Dana', 'descale the coffee machine', 'visit dentist', 'review presentation',
    'my boss wants the review', 'my sister has a concert', 'there’s no yoga', 'I have no meeting', 'put the bins out', 'put fifty in savings', 'put the chicken in', 'note that Sam comes', 'note the gas reading', 'stick the washing on', 'pop round to Sam',
    'dentist says it is fine']) for (const connected of [false, true]) assert.equal(command(`${said} ${at}`, { connected }), undefined, said);
  for (const said of ['keep the door open tomorrow at 3 for the plumber', 'reserve a table tomorrow at 7 for two', 'physio Friday at nine works for me', 'dinner Friday at 7 is off', 'my flight on Friday at 6 is cancelled']) assert.equal(command(said), undefined, said);
});

test('what an appointment is called, with its day and hour, still goes into the calendar', () => {
  for (const said of ['dentist Wednesday at quarter past three', 'Dentist appointment on Wednesday at 3', 'lunch with Tom on Friday at 1', 'dinner at Nando’s Friday at 7', 'team meeting Monday at 10', 'project review on Thursday at 2', 'piano lesson Monday at 4',
    'a haircut on Saturday at ten', 'Leo’s football match on Saturday at 10', 'birthday party for Mia on Sunday at 3', 'flight to Rome on Friday at 6', 'call with the bank tomorrow at 9:30', 'driving test Friday at 8', 'yoga every Tuesday at 7',
    'I have a haircut Saturday at ten', 'my physio is on Friday at nine', 'put dinner with Tom on Friday at 7', 'put the dentist in on Friday at two', 'put the plumber in for Friday at nine', 'block an hour tomorrow at 3 for deep work']) assert.ok(command(said)?.words, said);
  assert.equal(command('the school concert is on Friday at 7').words, 'the school concert on Friday at 7');
});

test('an order is never a new name for what is there', () => {
  for (const said of ['cancel the timer, the pasta one, not the glue', 'stop the pasta, not the glue', 'add five minutes to the pasta one, not the glue', 'descale the kettle, not the glue', 'text Tom, not Anna', 'not the glue, stop the pasta']) assert.equal(change(said), null, said);
  for (const [said, from, to] of [['Petra, not Peter', 'Peter', 'Petra'], ['not milk, oat milk', 'milk', 'oat milk'], ['I meant call Petra, not Peter', 'Peter', 'call Petra'], ['put oat milk on instead of milk', 'milk', 'oat milk']]) assert.deepEqual(change(said), { from, to }, said);
});

test('what is taken back in the same breath does not get onto the list', () => {
  for (const [said, want] of [['eggs, no forget the eggs, add butter', 'Butter'], ['milk, no scrap the milk, add tea', 'Tea'], ['butter, no wait, not butter, add cheese', 'Cheese'], ['oat milk, not milk', 'Oat milk'], ['milk, eggs, scratch that, bread', 'Milk, Bread'],
    ['milk, eggs, no wait, oat milk', 'Oat milk, Eggs'], ['milk and eggs, actually not the eggs', 'Milk'], ['milk, eggs, no eggs, butter', 'Milk, Butter'], ['six eggs, no, twelve eggs', 'Twelve eggs'],
    // what only looks like it stays whole
    ['no-sugar cola and milk', 'No-sugar cola, Milk'], ['drop scones and milk', 'Drop scones, Milk'], ['forget-me-nots', 'Forget-me-nots'], ['milk, eggs and bread', 'Milk, Eggs, Bread']]) assert.equal(amended(said, things)?.join(', '), want, said);
  for (const said of ['milk, eggs, no wait, butter', 'eggs, no, add butter', 'milk, forget the cheese', 'milk, no', 'milk, no sugar cola']) assert.equal(amended(said, things), null, said);
  assert.deepEqual(mended('add call mum, buy stamps, no, forget the stamps'), []);
});

test('“open that file” after one was found is that file, and no name to look for', () => {
  const last = { kind: 'file', asked: 'find' };
  for (const said of ['open that file', 'open that document', 'show me that file', 'open the document']) assert.deepEqual(again(said, { last }), ['open it'], said);
  for (const said of ['delete that file', 'send that document', 'print this file']) assert.deepEqual(again(said, { last }), [], said);
  assert.equal(again('the insurance one', { last })[0], 'find my insurance');
});

test('whatever he puts into the calendar himself, he names what is there already', async (t) => {
  const b = await everyone(t, { pages: new Map(), real: true }), told = async (said) => { b.say(said); await b.answered(); return b.captions.at(-1).replace(/\s/g, ' '); };
  assert.match(await told('I have physio tomorrow at 9 am'), /^Added Physio/);
  assert.match(await told('set up a call with the bank for tomorrow at 9:30 am'), /That overlaps with Physio/);
  assert.match(await told('block an hour tomorrow at 9 am for deep work'), /That overlaps with Physio/);
  assert.doesNotMatch(await told('set up a call with Sam for tomorrow at 2 pm'), /overlaps/);
});

test('being away for days stands against an appointment, and a birthday does not', () => {
  const on = (title, days) => away({ title, allDay: true, start: 0, end: days * 86400e3 });
  assert.deepEqual([on('Trip to Ottawa', 3), on('Vacation', 1), on('Conference', 1), on('Something', 4), on('Anna’s birthday', 1), on('Payday', 1), on('Something', 1)], [true, true, true, true, false, false, false]);
});

test('an alarm with its reason behind it is one alarm, and two wishes are never one', () => {
  const list = (items) => ({ items, open: () => items, get: () => null }), c = (items = []) => ({ now: +new Date(2027, 2, 3, 21, 50), list: list(items), ringing: [], recent: [] });
  const read = (said, items) => { const got = understand(said, c(items)); return got && (got.act === 'add' ? got.tasks.map((x) => `${x.title} ${x.when?.times}`).join(', ') : got.act); };
  for (const said of ['Set my alarm for 6:30, school starts at 8', 'set my alarm for 6:30', 'alarm for 6:30, early shift at 7', 'set an alarm for 6:30, train at 7:10']) assert.equal(read(said), 'Alarm 390', said);
  assert.equal(read('Wake me at 6, flight at 9'), 'Wake up 360');
  for (const said of ['wake me at 6, Tom at 7', 'set an alarm for 6 and a gym alarm for 7', 'set my alarm for 6 and my gym alarm for 7', 'set an alarm for 6 and a timer for ten minutes', 'set an alarm for 6 tomorrow and add milk to my list', 'create a task to buy milk and a reminder to call Sam at 7'])
    assert.equal(read(said), null, said);
});

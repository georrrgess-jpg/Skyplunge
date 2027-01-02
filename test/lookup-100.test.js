'use strict';
// One plain thing to look up is a question: it goes to the small model, which may search, and not to the one with the picture
// of the screen. And "whether" is heard as the weather only where the weather can be meant.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { isQuestion } = require('../src/main/quick');
const { mend } = require('../src/main/heard');
const { confides } = require('../src/main/sense/talk');
const { TaskList } = require('../src/main/tasks/list');
const { understand } = require('../src/main/tasks/phrases');

test('"find out whether …" is the question behind it', () => {
  for (const s of ['Look up whether campfires are allowed at lakes in Sweden.', 'find out whether it’s legal to park on grass', 'Can you find out how long a passport takes to renew?', 'find out what time zone Nepal is in', 'Find out when the school holidays start', 'find out how to get rid of moths']) assert.ok(isQuestion(s), s);
  for (const s of ['find out if Anna has answered', 'find out which of these is cheapest', 'find out why my printer isn’t working', 'find out who sent this mail', 'find out what’s in the folder', 'find out when the train goes and book it', 'find my keys', 'find out more']) assert.ok(!isQuestion(s), s);
});

test('"whether campfires are allowed" says nothing about the weather', () => {
  const heard = (s) => mend(s, { names: [], knows: (t) => /\bweather\b/i.test(t) })?.text || s;
  for (const s of ['Look up whether campfires are allowed at lakes in Sweden', 'google whether dogs can eat plums', 'check whether we need a visa']) assert.equal(heard(s), s);
  for (const s of ['what’s the whether in London', 'how is the whether today', 'show me the whether']) assert.equal(heard(s), s.replace('whether', 'weather'));
});

test('what their body does to them gets a word, and what is on the PC does not become talk', () => {
  for (const s of ['I can’t sleep.', 'My back hurts from sitting.', 'I’ve got a headache.', 'I had a row with my sister.', 'I don’t know what to cook tonight.', 'my eyes are burning', 'my head is killing me since this morning', 'I have a sore throat']) assert.ok(confides(s), s);
  for (const s of ['My back button hurts', 'I can’t focus on this window', 'I can’t focus the search box', 'I have a cold call at nine', 'I’ve got a temperature sensor here', 'I don’t know what to do', 'I can’t sleep, set a timer', 'my hands are on the keyboard', 'I had a row in the table', 'I had a row with errors in the table']) assert.ok(!confides(s), s);
});

test('"my alarm for 6:30" is set like any other', () => {
  const now = new Date(2027, 2, 10, 16).getTime(), list = new TaskList('/nowhere/tasks.json', { now: () => now });
  const ask = (text) => understand(text, { list, recent: [], toldOf: [], ringing: [], heard: [], soon: null, now, h24: false, monthFirst: true, calendar: true });
  for (const s of ['Set my alarm for 6:30, school starts at 8.', 'set my alarm for half past six']) assert.deepEqual((ask(s)?.tasks || []).map((t) => t.when.times), [[6 * 60 + 30]], s);
  assert.ok(!ask('set my alarm sound to birds')?.tasks);
});

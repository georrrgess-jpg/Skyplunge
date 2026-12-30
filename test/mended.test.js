'use strict';
// People put themselves right while they talk, and spell things out. What reaches the others is what they meant.
const test = require('node:test');
const assert = require('node:assert/strict');
const { mended, corrects } = require('../src/main/mended');
const { spelled, letters } = require('../src/main/spelled');
const { Listener } = require('../src/main/listen');
const { everyone } = require('./all-parts');

const table = (fn, rows) => rows.forEach(([said, meant = said]) => assert.equal(fn(said), meant, said));

test('a word put right in the same breath counts, and the first one is gone', () => table(mended, [
  ['Remind me to call Sam on Monday, no, I mean Tuesday, at 3.', 'Remind me to call Sam on Tuesday at 3.'],
  ['Remind me to call Sam on Monday. No, I mean Tuesday.', 'Remind me to call Sam on Tuesday.'],
  ['Set a timer for ten, no wait, fifteen minutes.', 'Set a timer for fifteen minutes.'],
  ['Set a timer for ten minutes, no, fifteen.', 'Set a timer for fifteen minutes.'],
  ['Email it to Tom, sorry, Anna, and say hi.', 'Email it to Anna, and say hi.'],
  ['Move the meeting from 3 to 4, I mean 5.', 'Move the meeting from 3 to 5.'],
  ['Book a table for two, make that four, at seven.', 'Book a table for four at seven.'],
  ['Send it to my boss, no, to my wife.', 'Send it to my wife.'],
  ['Schedule it for Friday at 10, no, Thursday, with Anna.', 'Schedule it for Thursday at 10 with Anna.'],
  ['We need five chairs, no, six chairs and two tables.', 'We need six chairs and two tables.'],
  ['I want a flight to Rome on June 5th, um, no sorry, June 6th.', 'I want a flight to Rome on June 6th.'],
  ['Call Mom, I mean Dad.', 'Call Dad.'],
]));

test('sentences that only look like it stay as they are', () => table(mended, [
  ['Is Tom there? No, Anna is.'], ['I have no Tuesday free.'], ['He said no, Tuesday is fine.'], ['Tell Sam I will come on Monday, sorry I am late.'], ['Write that I am sorry, I mean it.'],
  ['No, not that one.'], ['There are no 5 people.'], ['I actually like Monday.'], ['I told him no, Anna, and he left.'], ['Actually, make it 4.'], ['Open Word and Excel.'], ['No.'],
]));

test('addresses and numbers that are read out letter by letter', () => {
  table(spelled, [
    ['Write to anna dot smith at gmail dot com about lunch.', 'Write to anna.smith@gmail.com about lunch.'],
    ['My email is john underscore doe 55 at hot mail dot co dot uk.', 'My email is john_doe55@hotmail.co.uk.'],
    ['Email Anna at example dot com.', 'Email anna@example.com.'],
    ['Go to www dot example dot com slash news.', 'Go to www.example.com/news.'],
    ['Call five five five, one two three four.', 'Call 555-1234.'],
    ['The code is one two three.', 'The code is 123.'],
    ['Meet me at example dot com.', 'Meet me at example.com.'],
    ['The dot is small, look at Dot and me.'], ['One two three four.'], ['It takes two or three.'], ['Nine one one.'],
  ]);
  table(letters, [['spelled S-I-O-B-H-A-N', 'spelled Siobhan'], ['the N H S said'.replace(/N H S/, 'N H S'), 'the NHS said'], ['I a m'], ['vitamin C, D, E and K']]);
  table(letters, [['My name is T I M.', 'My name is Tim.'], ['her name is A N N, not Anna', 'her name is Ann, not Anna'], ['It is spelled Z O E', 'It is spelled Zoe'], ['spelled L-E-E', 'spelled Lee'], ['call me J O E', 'call me Joe'],
    ['spelled I B M', 'spelled IBM'], ['my name is J F K', 'my name is JFK'], ['the B B C and the U S A', 'the BBC and the USA'], ['named after the N H S', 'named after the NHS'], ['My name is Tim.']]);
});

test('whoever listens gets the sentence as it was meant, also when OpenAI puts a word right later', () => {
  const ears = new Listener(() => 'k'), got = [];
  ears.on('final', (t) => got.push(t));
  ears.on('revised', (t) => got.push(t));
  ears.final('Remind me on Monday, no, I mean Tuesday, at 3.', {});
  ears.revised('Write to anna dot smith at gmail dot com.', {});
  ears.final('', {});
  assert.deepEqual(got, ['Remind me on Tuesday at 3.', 'Write to anna.smith@gmail.com.', '']);
});

test('“no, I mean Tuesday” right after it is done changes that, without the model', async (t) => {
  // Fix the local clock so the corrected reminder always has the same spoken date. Before anything starts, as the parts hold on to the clock they find then.
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-29T16:00:00').getTime() });
  const b = await everyone(t);
  const tuesday = /Tuesday, January 5 at 3 PM/;
  const rows = [
    ['Remind me to call Sam on Monday at 3', 'No, I mean Tuesday.', tuesday], ['Set a timer for ten minutes', 'No, fifteen.', /15 minutes/], ['Set an alarm for 7 am', 'Sorry, I meant 8 am.', /8 AM/],
    ['Set the volume to thirty', 'No, forty.', /40%/], ['Open Chrome', 'No, I meant Spotify.', /spotify/i],
  ];
  for (const [first, then, told] of rows) {
    await b.route(first);
    const r = await b.route(then);
    assert.notEqual(r.who, 'agent', then);
    assert.match(String(r.said), told, then);
  }
  const reminders = b.list.items;
  assert.equal([...reminders].filter((x) => /Sam/.test(x.title)).length, 1, 'changed, not made a second time');
  assert.equal(b.requests.length, 0);
  assert.equal((await b.route('No, the other one.')).who, 'agent', 'what is not plain is for the model');
  assert.equal(corrects('No.'), '');
});

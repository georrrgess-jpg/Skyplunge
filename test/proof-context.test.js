'use strict';
// Independent examples of local corrections, including the tempting near misses.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { check } = require('../src/main/proof/check');
const { Dictionaries, read } = require('../src/main/proof/dictionaries');
const speller = read(new Dictionaries().sources(['en-US', 'en-GB']));
const edits = (text, options) => check(text, speller, options).map((m) => [text.slice(m.from, m.to), m.fix[0]]);

test('English context singles out a correction and preserves the original span', () => {
  for (const [text, wrong, right] of [
    ['Are their any spare blankets upstairs?', 'their', 'there'],
    ['Their might still be a seat by the door.', 'Their', 'There'],
    ['They said their nothing we can do.', 'their', "there's"],
    ['I hope there customers will enjoy lunch.', 'there', 'their'],
    ['How many tickets are their for the concert?', 'their', 'there'],
    ['We need to check you password before signing in.', 'you', 'your'],
    ['You’re employees are waiting in the lobby.', 'You’re', 'Your'],
    ['I am sure its locked.', 'its', "it's"],
    ['The board voted on it’s recommendations.', 'it’s', 'its'],
    ['That bag is to heavy for the shelf.', 'to', 'too'],
    ['The door is to narrow for the desk.', 'to', 'too'],
    ['I have never felt quiet so happy.', 'quiet', 'quite'],
    ['Let us no before the weekend.', 'no', 'know'],
    ['I need to book the won room we liked.', 'won', 'one'],
    ['Several of them where already at the station.', 'where', 'were'],
    ['We walked write past the library.', 'write', 'right'],
    ['Would you please advice us about the delay?', 'advice', 'advise'],
    ['The author who’s latest book was sold out is coming.', 'who’s', 'whose'],
    ['She earned a masters degree in biology.', 'masters', "master's"],
    ['Our dogs birthday is in March.', 'dogs', "dog's"],
    ['The driver need to rest before noon.', 'need', 'needs'],
    ['If she think so, we can wait.', 'think', 'thinks'],
    ['The children went to to school early.', ' to', ''],
    ['I think Ive seen this before.', 'Ive', "I've"],
    ['They just finished the construcstruction work.', 'construcstruction', 'construction'],
    ['The first group was small and the second gruop was large.', 'gruop', 'group'],
  ]) assert.deepEqual(edits(text), [[wrong, right]], text);
});

test('Names, compounds, legitimate plurals, auxiliaries and uncertain readings stay quiet', () => {
  for (const text of [
    'Is their other dog still asleep?', 'They’re friends now.', 'I know there in the garden is a fountain.',
    'The person who’s on duty is a nurse.', 'I suggest that he take the bus.', 'We demand that she make a choice.',
    'My daughter and my son want to go together.', 'Can the driver wait for us?', 'The new plan to close the park is flawed.',
    'The sheep like to rest in the shade.', 'When did he leave?', 'I will have to slow down.',
    'Can you just write to my office?', 'The cat is quiet as usual.', 'We sent you files yesterday.',
    'I like to go to sea in spring.', 'They won four tickets.', 'It is our turn to say no.',
    'Our lawyer is Dr. Bowerly and she is available.', 'I used recieve.mail.example.org for a test.',
    'The GitHub repo is linked from the docs.', 'Our office has a new helpdesk.',
    'The student came to to find a crowd around her.', 'Read the label on the bottle before use.',
    'I need to warm up first.', 'The administrator will have to close the gate.',
    'She would never tell you no.',
  ]) assert.deepEqual(edits(text), [], text);
});

test('Local context still honors the cursor, ignored rules, literal code and personal words', () => {
  const unfinished = 'I am sure its';
  assert.deepEqual(edits(unfinished, { caret: unfinished.length }), []);
  assert.deepEqual(edits('Their might also be a message.', { never: (m) => m.words === 'Their' }), []);
  assert.deepEqual(edits('Check the build with `their might be` in the report.'), []);
  assert.deepEqual(edits('I think Ive been here.', { mine: (word) => word === 'ive' }), []);
  assert.deepEqual(edits('We will check the server and its files.'), []);
});

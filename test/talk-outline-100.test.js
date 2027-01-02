'use strict';
// "Parts of this request" is read by the model as a list of what to do. A wrong list is worse than none.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert');
const { outlineOf } = require('../src/main/sense/outline');
const { takeOut, numbered } = require('../src/main/sense/items');

const parts = (s) => outlineOf(s).parts.map((p) => p.text);

test('one thing that is taken back leaves the others', () => {
  assert.deepEqual(parts('Wake me at six, no wait, half past six, and put butter and oat milk on the list, actually forget the butter, and turn the volume down to twenty.'), ['Wake me at half past six', 'put oat milk on the list', 'turn the volume down to twenty']);
  assert.match(outlineOf('Invite Tom and Lisa to lunch on Friday, actually not Lisa, and book a table at the Anchor for three people.').text, /1\. Invite Tom to lunch on Friday .*Taken back, so not to be done: Lisa\./);
  assert.match(outlineOf('Order paper, pens and a stapler, forget the pens, and mail Ines that they come on Monday, and then close Outlook.').text, /1\. Order paper and a stapler  2\. mail Ines/);
  assert.match(outlineOf('Send the team the minutes, no, not Bruno, and print the agenda for everybody, and close Outlook.').text, /^$|not Bruno/);
  assert.equal(takeOut('put eggs, milk and flour on the list', 'the flour'), 'put eggs and milk on the list');
  assert.equal(takeOut('mail Kim', 'Kim'), null);
});

test('numbers with a comma, names and the things for a list are not cut', () => {
  assert.match(outlineOf('Open the offer, change the 4,500 to 5,400, save it as PDF and mail it to Rita, then close Word.').text, /change the 4,500 to 5,400/);
  assert.doesNotMatch(outlineOf('Play Salt and Thunder and open Research and Development and put call Mum and Dad on my to-do list.').text, /\d\. Dad/);
});

test('facts are no steps, and then their own words stand alone', () => {
  for (const s of [
    'So, I become today a visitor at three. Then the offer, there is standing 4,500, this must be 5,400, and then as PDF to the Mrs Lindqvist. And my handy is empty, remind me also on this.',
    'Two fifty hundred is too much for him, make it two thousand, and then ask him about the other three thousand.',
    'By eleven at the latest we will be quiet. Full stop. New paragraph. If it bothers you, ring the bell, or better, come and join us.',
    'I was at Brightwell from March 2019 to June 2021. Then nothing for a year and a half.',
  ]) assert.equal(outlineOf(s).text, '', s);
  assert.doesNotMatch(outlineOf('Um, honestly the whole thing with the council drives me mad. Open the letter, print it twice and put both copies into the folder Council, then close Word.').text, /nothing more/);
});

test('what they have numbered themselves is taken as they numbered it', () => {
  assert.deepEqual(numbered("Okay, three things. One, dentist Wednesday at quarter past three. Two, write down that the spare key is with the neighbour. Three, what's on my calendar tomorrow?"), ['dentist Wednesday at quarter past three', 'write down that the spare key is with the neighbour', "what's on my calendar tomorrow?"]);
  for (const s of ['Call one, two and three', 'Ready? One, two, three, go', 'Set it to one, no, two, please']) assert.equal(numbered(s), null, s);
});

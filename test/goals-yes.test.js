'use strict';
// The words of each question that Bob puts about a goal are answers to it, in every way that people say them; and what only begins
// like one is none.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { heard, changedMind } = require('../src/main/goals/yes');
const is = (kind, text) => heard(kind, text)?.is || '';

test('A yes in the words of the question', () => {
  for (const [kind, ...all] of [
    ['begin', 'Yes, begin.', 'begin', 'start', 'ok start', 'yes please start', 'go', 'let’s go', 'Oh yes please, that would be lovely', 'sure, why not', 'do it', 'Yes, go ahead please', 'go ahead and begin'],
    ['again', 'try again', 'yes, try again', 'again', 'Yes'], ['take', 'good enough', 'it’s good enough', 'yes', 'that will do', 'that’s fine', 'keep it like that', 'yes, it is'],
    ['redo', 'ok do it again', 'do it again', 'do them again', 'yes'], ['limit', 'go on', 'yes, go on'], ['press', 'do it now', 'yes, now'], ['resume', 'go on with it', 'yes'], ['day', 'yes, go by that'], ['end', 'put it away', 'yes, it’s over'],
  ]) for (const text of all) assert.equal(is(kind, text), 'yes', `${kind}: ${text}`);
});

test('A plain no is one, and a no with something behind it is a change', () => {
  for (const text of ['no', 'maybe later', 'no thanks', 'not yet', 'no, not now']) assert.equal(is('begin', text), 'no', text);
  for (const [text, rest] of [['No wait, the 10th', 'the 10th'], ['No, the 10th of March.', 'the 10th of March'], ['yes, but on the 10th', 'on the 10th'], ['yes but leave out the day trips', 'leave out the day trips']]) assert.deepEqual([is('begin', text), heard('begin', text).rest], ['more', rest], text);
  assert.equal(heard('take', 'no, look for the prices').rest, 'look for the prices');
});

test('The second way that a question offers is heard too', () => {
  for (const text of ['I look myself', 'I’ll look myself', 'no, I’ll do it', 'let me look']) assert.equal(is('again', text), 'self', text);
  for (const text of ['no, try again', 'try again']) assert.equal(is('take', text), 'again', text);
});

test('What only begins with such a word is something else', () => {
  for (const text of ['go to youtube.com', 'start Spotify', 'good morning', 'great idea for a film', 'make it louder', 'again and again it fails', 'begin the timer']) assert.equal(is('begin', text), '', text);
});

test('Somebody who corrects himself', () => {
  for (const [text, rest] of [['sorry, I meant the 10th', 'the 10th'], ['no wait, the 10th', 'the 10th'], ['Actually, take Alfama', 'take Alfama'], ['I changed my mind, Cascais for the day trip', 'Cascais for the day trip'], ['no strawberries', ''], ['take Alfama', '']]) assert.equal(changedMind(text), rest, text);
});

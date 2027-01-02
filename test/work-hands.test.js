'use strict';
// Words in a text that is there: marked without dragging, and changed without touching the words beside them. And rounds in which nothing was left to do.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { mark, change, apart } = require('../src/main/reword');
const pack = require('../src/main/packs/change');

/** A program with one text in it, whose selection and keys work on that text. */
function program(text) {
  const p = { text, from: 0, to: 0, typed: [], keys: [] };
  const swap = (neu) => ((p.text = p.text.slice(0, p.from) + neu + p.text.slice(p.to)), (p.from = p.to = p.from + neu.length));
  p.bob = {
    guard: async () => {}, landed: async () => {},
    input: { foreground: () => 1, type: async (t) => (p.typed.push(t), swap(t)), combo: async (k) => (p.keys.push(k.join('+')), k[0] === 'delete' && swap('')) },
    uia: {
      reword: async ({ text: words, lead = '', tail = '' } = {}) => {
        if (words === undefined) return { text: p.text, readonly: false };
        const i = p.text.indexOf(lead + words + tail);
        (p.from = i + lead.length), (p.to = p.from + words.length);
        return { text: p.text, done: i >= 0, readonly: false };
      },
      selection: async () => ({ text: p.text.slice(p.from, p.to) }),
    },
  };
  p.with = (more) => ({ signal: new AbortController().signal, notes: (p.notes = []), at: (x) => x, ...more });
  return p;
}
const LETTER = 'The plan looked simple.\nHowever, the river was much deeper than expected, and in the end the group turned back.\nSwimming takes place on Tuesday at the lake.';

test('a stretch of text is marked from its first words to its last, and it is said what is marked', async () => {
  const p = program(LETTER);
  await mark(p.bob, 'However', 'in the end', p.with());
  assert.equal(p.text.slice(p.from, p.to), 'However, the river was much deeper than expected, and in the end');
  assert.match(p.notes[0], /^Selected: “However/);
  assert.equal(p.text, LETTER, 'nothing is typed');
  await assert.rejects(mark(p.bob, 'the', 'lake', p.with()), /is there \d times/);
  await assert.rejects(mark(p.bob, 'Tuesday', 'However', p.with()), /does not come after/);
  await assert.rejects(mark(p.bob, 'Thursday', '', p.with()), /does not have “Thursday”/);
});

test('of a sentence given anew only the word that differs is touched', async () => {
  const p = program(LETTER);
  await change(p.bob, 'Swimming takes place on Tuesday at the lake', 'Swimming takes place on Wednesday at the lake', p.with());
  assert.deepEqual(p.typed, ['Wednesday']);
  assert.ok(p.text.endsWith('place on Wednesday at the lake.'));
  for (const [was, neu] of [['a b c', 'a b b c'], ['one two', 'one'], ['Hello, Tom', 'Hello Tom'], ['x', 'y'], ['the the', 'the'], ['at 5 pm', 'at 6 pm'], ['big red car', 'big blue car'], ['a', 'a b'], ['on Monday, maybe', 'on Monday'], ['Tuesday', 'Tuesday']]) {
    const d = apart(was, neu);
    assert.ok(d.n > 0, was);
    assert.equal(was.slice(0, d.skip) + d.neu + was.slice(d.skip + d.n), neu);
  }
});

test('signs for bold are not written into a text', async () => {
  const p = program(LETTER);
  await assert.rejects(change(p.bob, 'However, the river', '**However, the river**', p.with()), /mark However, the river`, then `key ctrl\+b/);
  assert.equal(p.text, LETTER);
});

test('the model hears of both orders when a wish is about words in a text, and not otherwise', () => {
  for (const s of ['It says Tuesday, that is wrong, it’s Wednesday', 'it says Tuesday but it’s Wednesday', 'that should be Friday, not Thursday', 'the picnic is on Wednesday, not Tuesday.', 'mark from However until in the end, and make this fat', 'make the heading bold', 'the price is wrong, it is 12 not 21', 'It should read Dear Ms Lopez', 'Her name is spelled with an e, Anne not Ann', 'underline from Once until the end of the paragraph', 'change Tuesday to Friday']) assert.ok(pack.when.test(s), s);
  for (const s of ['what should I cook, not pasta', 'open the door', 'play some music', 'this page says I should restart', 'remind me tomorrow at 9, not 10', 'is it raining', 'it is not working', 'is that right or not?', 'turn the lights to red, not blue']) assert.ok(!pack.when.test(s), s);
  assert.deepEqual(pack.ops.mark.parse('However ... in the end', String), { first: 'However', last: 'in the end' });
  assert.deepEqual(pack.ops.mark.parse('“the lake”', String), { first: 'the lake', last: '' });
});

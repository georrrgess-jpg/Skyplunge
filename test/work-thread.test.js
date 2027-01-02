'use strict';
// Half a sentence after something was done is about that: windows that were just set, a plan that was just made.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { understand } = require('../src/main/desk/phrases');
const { findWindow } = require('../src/main/apps');
const { everyone } = require('./all-parts');

const wins = [{ id: 10, title: 'Letter - Word', exe: 'winword', front: true }, { id: 11, title: 'Trains - Google Chrome', exe: 'chrome' }];
const c = (more) => ({ names: [], windows: () => wins, findWindow: (n) => findWindow(wins, n), moved: true, undoable: true, lately: { act: 'split', things: [{ id: 10, name: 'Word' }, { id: 11, name: 'Chrome' }] }, ...more });

test('half a sentence after two windows were set is about these windows', () => {
  for (const [s, act, more] of [['Other way round.', 'swap'], ['no, the other way around', 'swap'], ['make it the other way round', 'swap'], ['Just Word.', 'size', { way: 'max', what: { id: 10, name: 'Word' } }], ['only Chrome please', 'size', { way: 'max', what: { id: 11, name: 'Chrome' } }],
    ['a bit more room', 'size', { way: 'bigger' }], ['more space for Word', 'size', { way: 'bigger', what: { id: 10, name: 'Word' } }], ['make small', 'size', { way: 'smaller' }], ['want see both', 'pair'], ['both again', 'pair'], ['Word bigger please', 'size', { way: 'bigger', what: { id: 10, name: 'Word' } }], ['Chrome left', 'put', { things: [{ id: 11, name: 'Chrome', spot: 'left' }] }]]) {
    const got = understand(s, c());
    assert.equal(got?.act, act, s);
    for (const [k, v] of Object.entries(more || {})) assert.deepEqual(got[k], v, s);
  }
});

test('the same words with no window set before, and other things after one, are left to others', () => {
  const cold = c({ lately: null, moved: false, undoable: false });
  for (const s of ['Other way round.', 'Just Word.', 'a bit more room', 'make small', 'Chrome left', 'bigger', 'I want both reports']) assert.equal(understand(s, cold), null, s);
  for (const s of ['just a minute', 'just kidding', 'only on Monday', 'turn left', 'both are fine', 'I want both reports', 'what is on the left', 'the one on the left', 'a little room', 'more milk', 'make the title bigger', 'the title a bit bigger', 'word count']) assert.equal(understand(s, c()), null, s);
  assert.equal(understand('want see both', { ...cold, windows: () => [...wins, { id: 12, title: 'Third' }] }), null, 'with three there it is not clear which two');
});

test('“put that in my calendar too” is about what was just made, so it goes to who has that, and nothing is called an unclear event', async (t) => {
  const b = await everyone(t);
  const mine = (s) => b.talk.skills?.find((k) => k.order === 7.11)?.match(s, { direct: 'spoken' });
  {
    for (const s of ['Can you put that in my calendar too?', 'put the sessions in my calendar', 'add them all to my calendar']) assert.equal(mine(s), undefined, s);
    assert.ok(mine('Put dinner with Tom on Friday at 7'));
  }
});

'use strict';
// A report that owns up to one thing he does not know is no giving up, and what he works out from his own entries is no invention.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { givesUp } = require('../src/main/long/gives-up');
const { Known, unfounded } = require('../src/main/long/truth');
const asked = require('../src/main/asked');

test('a report of what is done that owns up to one unknown passes, and a real giving up does not', () => {
  for (const t of [
    'It is in the basket, not ordered. I could not see allergy information for the oats.', 'Everything is filled in and saved as a draft. I can’t tell whether Tom counts as an adult.', 'I’ve put both invoices in the folder. I couldn’t find a date on the second one.',
    'The table is sorted by price. I can’t confirm that the prices include tax.', 'Your seat is booked for Friday, but I couldn’t check whether the train has a dining car.', 'I added the three guests. I wasn’t able to verify Ana’s address.',
  ]) assert.ok(!givesUp(t), t);
  for (const t of [
    'I couldn’t open it.', 'Sorry, couldn’t find the button.', 'I can’t see the button.', 'I could not fill in the form.', 'I filled in the name, but I couldn’t attach the file.', 'The page won’t load.', 'I am stuck on this screen.',
    'The name is in. The upload didn’t work.', 'I could not tell which one you mean.', 'I couldn’t save it. I can’t see why.',
  ]) assert.ok(givesUp(t), t);
});

test('the sum of what he entered himself is known, another one is not', () => {
  const k = new Known();
  for (const [d, n] of [['Mon', 8], ['Tue', 8], ['Wed', 6], ['Thu', 8], ['Fri', 8]]) k.enter(`set ${d} hours: ${n}`), k.enter(`set ${d} project: Birch`);
  k.add('<<<\nThis week\nDraft saved\n>>>');
  assert.deepEqual(unfounded('Your week is saved, 38 hours.', k), []);
  assert.deepEqual(unfounded('Your week is saved, 45 hours.', k), ['45']);
  assert.deepEqual(unfounded('Your week is saved, 38 hours.', k, { own: false }), ['38'], 'before something is sent his own entries prove nothing');
});

test('“I’ll hand it in” is no name that has to be entered', () => {
  const trail = { text: () => 'set Mon hours: 8 set Project: Birch set Wed project: Cedar', entries: [] };
  assert.deepEqual(asked.unsaid('Fill in my hours: eight on Birch, Wednesday six on Cedar. Just the draft, I’ll hand it in myself.', trail, 'Saved.'), []);
  assert.deepEqual(asked.unsaid('Fill in my hours: Birch eight, Cedar six, Maple two.', trail, 'Saved.'), ['Maple']);
});

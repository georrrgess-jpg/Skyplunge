'use strict';
// One yes covers what it names: who has agreed to "Unsubscribe from all" is not asked once more when the next page wants to hear
// "Yes, unsubscribe". Anything larger, or that takes more along than that, is still asked about.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { Agreed } = require('../src/main/agreed');

/** They said yes to the first press, it was made, and the page after it has come up with these words. */
async function next(first, label, page, { mine = 0, more = '', outline = true } = {}) {
  const hit = (name) => ({ hit: { name, hwnd: '7' } }), a = new Agreed();
  const bob = { settings: { get: () => 'risky' }, goal: { said: [] }, front: () => ({ exe: 'chrome', title: 'Preferences' }), input: { foreground: () => '7', lastUserAt: 0 }, uia: { outline: async () => (outline ? { items: [{ name: label, type: 50000 }], notes: [{ name: page }] } : null) } };
  a.yes(bob, `Click “${first}”?`);
  a.went(bob, `Click “${first}”?`, hit(first));
  bob.pressed = { hit: hit(first).hit, at: Date.now() + 1, hwnd: '7' };
  bob.input.lastUserAt = mine && Date.now() + mine;
  return a.covers(bob, `Click “${label}”?${more}`, hit(label));
}

test('the same once more on the next page needs no second yes', async () => {
  assert.equal(await next('Unsubscribe from all', 'Yes, unsubscribe', 'Are you sure?\nYou would miss 20% off everything.'), true);
  assert.equal(await next('Unsubscribe', 'Confirm unsubscribe', 'Do you want to leave this list?'), true);
});

test('what is larger, costs something or is not seen to be the same is asked about', async () => {
  for (const [first, label, page, how] of [
    ['Unsubscribe', 'Unsubscribe from all', 'Choose what you want to get'], ['Unsubscribe', 'Yes, unsubscribe from everything', 'Are you sure?'], ['Unsubscribe', 'Yes, delete my account', 'Are you sure?'],
    ['Unsubscribe', 'Yes, unsubscribe', 'This also closes your account.'], ['Unsubscribe', 'Yes, unsubscribe', 'Your paid plan ends today, without a refund.'], ['Unsubscribe', 'Yes, unsubscribe', 'A fee of €5 applies.'],
    ['Read more', 'Yes, unsubscribe', 'Are you sure?'], ['Unsubscribe', 'Yes, unsubscribe', 'Are you sure?', { mine: 5000 }], ['Unsubscribe', 'Yes, unsubscribe', 'Are you sure?', { more: ' It says: nothing can be undone.' }],
    ['Unsubscribe', 'Yes, unsubscribe', 'Are you sure?', { outline: false }], ['Send', 'Yes, send', 'Are you sure?'], ['Publish', 'Yes, publish', 'Are you sure?'],
  ]) assert.notEqual(await next(first, label, page, how), true, `${first} > ${label}: ${page}`);
});

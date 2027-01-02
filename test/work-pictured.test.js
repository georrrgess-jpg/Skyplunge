'use strict';
// A picture of the whole screen shows more than what was meant: who takes it hears of the bank page behind the slides.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { pictured, note, said } = require('../src/main/pictured');

test('what others should not see on a picture is named, and ordinary windows are not', () => {
  const w = (title, exe, more) => ({ title, exe, ...more }), slides = w('Howto - PowerPoint', 'powerpnt'), bank = w('Account - My Bank - Google Chrome', 'chrome'), mail = w('Inbox - Outlook', 'outlook');
  const all = pictured([slides, bank, mail, w('Hidden', 'x', { minimized: true })]);
  assert.deepEqual(all.own, ['Account - My Bank', 'Inbox - Outlook']);
  assert.match(said(all), /^\. “Account - My Bank” is on it too$/, 'a mailbox is there all day, and only the model hears of it');
  assert.match(note(all), /should not go to others unseen/);
  assert.equal(said(pictured([bank, slides])), '', 'what is in front they see themselves');
  assert.equal(said(pictured([{ ...slides, x: 0, y: 0, w: 1920, h: 1040 }, { ...bank, x: 100, y: 80, w: 900, h: 700 }])), '', 'covered by a window that fills the screen');
  const plain = pictured([slides, w('Costs - Excel', 'excel')]);
  assert.equal(said(plain), '');
  assert.match(note(plain), /“Costs/);
  assert.doesNotMatch(note(plain), /unseen/);
  assert.equal(note(pictured([])), '');
});

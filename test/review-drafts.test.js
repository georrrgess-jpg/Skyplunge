'use strict';
// The second mail of a job is looked at for itself, and not with the words of the first one in it.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Drafts } = require('../src/main/office/draft-check');

test('what was wrong with a mail that has gone is not said of the next one', () => {
  for (const send of [{ op: 'press', names: ['Send'] }, { op: 'click', label: 'Send' }, { op: 'key', combos: [['ctrl', 'enter']] }]) {
    const d = new Drafts(), go = (cmd) => d.see(cmd, 'Inbox - Gmail');
    const mail = (to, subject, text) => [{ op: 'key', combos: [['c']] }, { op: 'type', text: to }, { op: 'set', names: ['Subject'], text: subject }, { op: 'write', text }].forEach(go);
    mail('jonas@example.com', 'Plan', 'Dear Jonas, I have attached the plan.');
    assert.match(d.warn('Send it to Jonas?'), /attachment/);
    go(send);
    assert.match(d.warn('Send it to Jonas?'), /attachment/, 'the question about this very step still says so');
    mail('mira@example.com', 'Lunch', 'Dear Mira, see you at noon.');
    assert.equal(d.warn('Send it to Mira?'), 'Send it to Mira?');
    assert.doesNotThrow(() => d.before('Send it to Mira?'));
  }
});

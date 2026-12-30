'use strict';
// What a mail is looked over for before anybody is asked whether it may go.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { check, wrongDays, greets, fits, Drafts } = require('../src/main/office/draft-check');
const now = new Date(2026, 11, 30);
const of = (more) => check({ to: 'ben@example.org', subject: 'Hall', text: 'Hi Ben, is the hall free?', files: 0, now, ...more });

test('A mail in order gets no remark', () => {
  for (const more of [{}, { text: 'Hello all, see you on Friday, 1 January 2027.' }, { text: 'Dear Mr Smith, thank you.', to: 'jsmith@example.org' }, { text: 'Hi Bob, thanks for your attachment.', to: 'Robert Hill' }, { text: 'Dear Anna, the plan is attached.', files: 1, to: 'Anna Berg <a.berg@example.org>' },
    { text: 'Hi Zoë, done!', to: 'zoe@example.org' }, { text: 'Dear Sir, a question.', to: 'info@example.org' }, { text: 'Hi Mia, all fine.', to: 'info@example.org' }, { text: 'Hi Ana and Tom, hello.', to: 'ana@example.org; tom@example.org' }, { text: 'Hi Ben, I could not open the attachment.' }, { text: 'Hi Ben, thanks a lot! NASA has called.' }, { to: null, subject: null }])
    assert.deepEqual(of(more), [], JSON.stringify(more));
});
test('What somebody would be sorry about is said', () => {
  for (const [more, want] of [[{ to: '' }, /nobody is in To/], [{ subject: '' }, /no subject/], [{ text: 'Hi Ben, the plan is attached.' }, /nothing is attached/], [{ text: 'Hallo Ben, anbei der Plan.' }, /nothing is attached/], [{ text: 'Hi Ben, attached.', files: null }, /I have not attached/],
    [{ text: 'Hi Ben, see you at [time].' }, /still to fill in: \[time\]/], [{ text: 'Dear Clara, is it free?' }, /greets Clara, but goes to ben@/], [{ to: 'ben@gmial.com' }, /mistyped/], [{ to: 'ben@example.con' }, /mistyped/], [{ to: 'ben@gmail,com' }, /mistyped/],
    [{ text: 'Hi Ben, as I already said, no.' }, /sharper/], [{ text: 'Hi Ben, ANSWER ME RIGHT NOW please' }, /shouting/], [{ text: 'Hi Ben, let us meet on Friday, 7 January 2027.' }, /is a Thursday/]])
    assert.match(of(more).join('; '), want, JSON.stringify(more));
  assert.deepEqual(of({ text: 'Fine.\nOn Monday Ben wrote:\nplan attached' }), [], 'what stands below was written by the other one');
});
test('A weekday and its date', () => {
  for (const right of ['Friday, 1 January 2027', 'Fri 1 January', 'Friday, January 1st, 2027', 'Freitag, den 1. Januar 2027', 'Freitag, 01.01.2027', 'vendredi 1 janvier 2027', 'Friday 5 people come', 'Monday to Friday', 'Sunday 3 march']) assert.deepEqual(wrongDays(right, now).filter((s) => !/3 march/.test(s)), [], right);
  for (const wrong of ['Friday, 2 January 2027', 'Monday, January 1st, 2027', 'Montag, 01.01.2027', 'Tuesday 2027-01-01']) assert.equal(wrongDays(wrong, now).length, 1, wrong);
  // Without a year another year may be meant, so only what is wrong in all of them counts.
  assert.equal(wrongDays('Monday 1 January', now).length, 1);
});
test('Names', () => {
  assert.equal(greets('Dear Dr. Holm,\n'), 'Holm');
  assert.equal(greets('Good morning Ida Holm'), 'Ida Holm');
  assert.equal(greets('Hello everyone'), '');
  assert.equal(greets('Hi, is it free'), '');
  assert.ok(fits('Bill', 'william.hill@example.org'));
  assert.ok(!fits('Tom', 'anna.berg@example.org'));
});
test('What he writes himself in Gmail or the new Outlook is looked over once, and then in the question', () => {
  const d = new Drafts();
  d.see({ op: 'open', target: 'https://mail.google.com/mail/?view=cm&fs=1&to=ben%40example.org&su=Plan&body=Hi%20Ben%2C%20the%20plan%20is%20attached.' });
  assert.throws(() => d.before('Send this to Ben?'), (e) => e.pushedBack && /Not asked yet.*attachment/.test(e.message));
  d.before('Send this to Ben?');
  assert.match(d.warn('Send this to Ben?'), /^The text speaks of an attachment.*Send this to Ben\?$/);
  assert.equal(d.warn('Delete the file?'), 'Delete the file?');
  d.see({ op: 'press', names: ['Attach files'] });
  assert.equal(d.warn('Send this to Ben?'), 'Send this to Ben?');
  // A new one begins with nothing of the old.
  d.see({ op: 'press', names: ['New mail'] });
  d.see({ op: 'set', names: ['To'], text: 'anna@example.org' }, 'Mail - Outlook');
  d.see({ op: 'set', names: ['Add a subject'], text: 'Saturday' }, 'Mail - Outlook');
  d.see({ op: 'write', text: 'Dear Tom,\nsee you.' }, 'Mail - Outlook');
  assert.throws(() => d.before('Send the email to Anna?'), /greets Tom, but goes to anna@/);
  // Words in a document are no mail, whatever he asks.
  const doc = new Drafts();
  doc.see({ op: 'write', text: 'Dear Tom, the list is attached.' }, 'Letter - Google Docs');
  assert.equal(doc.warn('Send it?'), 'Send it?');
});

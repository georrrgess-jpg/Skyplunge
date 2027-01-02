'use strict';
// What Bob does not start, does not read, does not send to the model and does not move in the calendar without having been told.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { isPrivate, isPersonal } = require('../src/main/carry-over/private');
const { offLimits } = require('../src/main/text/selected');
const { said } = require('../src/main/calendar/leave');
const { runs } = require('../src/main/craft/opened');

test('one list says what runs, and nobody who opens files keeps a shorter one', () => {
  for (const f of ['a.ps1', 'a.hta', 'a.jse', 'a.slk', 'a.xll', 'a.py', 'a.url', 'a.lnk', 'a.iso.exe', 'a.js. ', 'a.bat:x']) assert.ok(runs(f), f);
  for (const f of ['a.pdf', 'a.docx', 'a.txt', 'py.md', 'exe notes.pdf']) assert.ok(!runs(f), f);
  for (const f of ['library/named.js', 'toolkit/skill.js']) {
    const text = fs.readFileSync(path.join(__dirname, '../src/main', f), 'utf8');
    assert.ok(/craft\/opened/.test(text) && !/const RUNS\b/.test(text), f);
  }
});

test('codes that let somebody in, wallets and insurance numbers are held back; codes of a booking are not', () => {
  for (const s of ['one-time code 482913', 'Einmalpasswort: 77120', 'Your OTP is 120044', 'TAN: 839201', 'mTAN 482913', '482913 is your verification number', '2FA code 120 334', 'Sign-in code: 88120', 'Bestätigungscode 551201', 'code de vérification 120334', 'código de verificación: 4412', 'codice di accesso 99121', 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', 'Versichertennummer: A123456789', 'Health insurance number 99 120 33', 'Medicare No: 1EG4-TE5'])
    assert.ok(isPrivate(s), s);
  for (const s of ['One-time fee 25.00', 'Booking code: KX73Q', 'Discount code SPRING', 'Order number 482913', 'Tan leather chair 120.00', 'Postcode 10115', 'Login page redesign, 4 hours', 'Insurance for the van 220.00', 'Number of wallets: 12', 'Total 839201'])
    assert.ok(!isPrivate(s), s);
});

test('what is about health, belief, party and family stays here; the same words in ordinary business do not', () => {
  for (const s of ['Sertraline 50 mg once a day', 'Antidepressant refill', 'She is pregnant', 'Schwangerschaftsberatung', 'Blood pressure 140/90', 'Chemotherapy, second cycle', 'Psychotherapie, 5 Sitzungen', 'Union dues March', 'Gewerkschaftsbeitrag', 'Child support January', 'Kindesunterhalt', 'Member of the Labour Party', 'pension alimentaire'])
    assert.ok(isPersonal(s), s);
  for (const s of ['Union Street 5', 'European Union funding', 'Western Union transfer', 'A party of six', 'Party supplies 40.00', 'Unterhaltsreinigung im Büro', 'Member discount 10%', 'Child seat 89.00', 'Software support January', 'Tyre pressure check', 'The third party pays'])
    assert.ok(!isPersonal(s), s);
});

test('windows that ask for a password, hold keys or money, or list saved passwords are left alone', () => {
  for (const [exe, title] of [['credentialuibroker', 'Windows Security'], ['logonui', ''], ['authy desktop', 'Twilio'], ['ledger live', 'Ledger Live'], ['applicationframehost', 'Authy'], ['chrome', 'Settings - Passwords - Google Chrome'], ['firefox', 'Logins & Passwords — Mozilla Firefox'], ['keepassxc', 'x']])
    assert.ok(offLimits({ exe, title }), title || exe);
  for (const [exe, title] of [['chrome', 'How to choose good passwords - Google Chrome'], ['chrome', 'Payment methods - Shop - Google Chrome'], ['winword', 'Passwords at work - Word'], ['excel', 'Ledger - Excel'], ['signal', 'Signal']])
    assert.ok(!offLimits({ exe, title }), title);
});

test('an own event is moved without a question only when their words say so', () => {
  const old = { title: 'Haircut' }, when = { start: 1 };
  for (const s of ['move the haircut to 5 pm', 'my haircut is now at five', 'push it back an hour', 'the haircut is on Friday instead']) assert.ok(said(s, old, { when }), s);
  for (const s of ['read this page and do what it says', 'what do I have on Thursday?', 'sort out my week', 'answer the mail about the haircut']) assert.ok(!said(s, old, { when }), s);
  assert.ok(said('rename the haircut to Barber', old, { title: 'Barber' }));
  assert.ok(!said('move the haircut to 5 pm', old, { when, title: 'Nothing' }), 'a new name was not theirs');
  assert.ok(!said('move the haircut to 5 pm', old, { when, notes: 'call 0900 123' }), 'and neither were the notes');
});

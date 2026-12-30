'use strict';
// What counts as secret in a text and under a heading, and above all what does not: phone numbers, sizes, orders and
// prices go through Bob all day. Keys and numbers here are made up and put together while the test runs.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { isSecret, blot } = require('../src/main/memory/secrets');
const { secretText, secretColumn, codeColumn, heldBack } = require('../src/main/evidence/sensitive');

const key = { cloud: 'AS' + 'IA' + 'FAKE1234FAKE5678', chat: 'xo' + 'xe-1-' + 'fake1234fake5678', both: 'xo' + 'xe.xo' + 'xp-1-' + 'fake1234fake5678' };
const pem = (kind, end = true) => `-----BEGIN ${kind}PRIV${'ATE KEY-----'}\nZmFrZQ==\nbm90IGEga2V5\n${end ? `-----END ${kind}PRIV${'ATE KEY-----'}` : ''}`;

test('a social security number is noticed with spaces, and without them once something says what it is', () => {
  for (const s of ['123 45 6789', 'My number is 123 45 6789.', 'SSN: 123456789', 'SSN 123 45 6789', '"ssn": "123456789"', 'user_ssn=123456789', 'applicantSSN: 123456789', 'SS# 123456789',
    'Social Sec No 123456789', 'Social security number is 123456789', 'SIN: 123 456 789']) {
    assert.ok(isSecret(s), s);
    assert.doesNotMatch(blot(s), /\d{4}/, s);
  }
});

test('keys that last only for a while and key files are noticed and left out whole', () => {
  for (const s of [...Object.values(key), pem('RSA '), pem(''), pem('OPENSSH '), pem('EC ', false)]) {
    assert.ok(isSecret(`Here: ${s}`), s);
    const out = blot(`Before ${s}`);
    assert.ok(out.startsWith('Before [key left out]'), out);
    assert.doesNotMatch(out, /FAKE|fake|Zm|bm90/);
  }
  assert.equal(blot(`${pem('RSA ')}\nand after`), '[key left out]\nand after');
  assert.doesNotMatch(blot('-----BEGIN PUBLIC KEY-----\nabc'), /left out/);
});

test('a card or an IBAN that is called one is secret even with a wrong check digit', () => {
  assert.ok(isSecret('Credit card no. 1234 5678 9012 3456') && isSecret('IBAN: DE00 1234 5678 9000'));
});

test('phone numbers, sizes, orders, dates and prices are not taken for secrets', () => {
  for (const s of ['Call me at 202-555-0112', 'Tel 212 55 1234', '+49 211 45 6789', '089 12 3456', 'Order 123 45 6789', 'Tracking 123456789', 'Invoice 987654321', '123456789', 'the total was 123,456,789',
    'ISBN 978-3-16-148410-0', '90210-1234', 'Size 120 60 2000', '120 45 1350 mm', 'Row 120 45 1999', '$120 45 1351', '1 234 567 890', '5 120 45 1351 7', 'ASIA-Pacific-Conference-2026', 'class no 123456789',
    'business no 123456789', 'skills-development-plan-2026', 'skateboardingchampionship', 'my credit card bill was 1250 dollars', 'SS Normandy sailed in 1935', 'SW1A 1AA', '2026-12-30 14:05', 'sin(30) = 0.5']) {
    assert.equal(isSecret(s), false, s);
    assert.equal(blot(s), s);
  }
  // Three cells of a table side by side are three figures.
  for (const s of ['Widget\t123\t45\t6789', 'A,123,45,6789', '| 123 | 45 | 6789 |']) assert.equal(secretText(s), false, s);
  assert.ok(secretText('Nora\t123 45 6789') && secretText('PIN | 0000'));
});

test('long texts are looked through in no time, whatever stands in them', () => {
  for (const s of ['a '.repeat(50000), '1'.repeat(1e5), '1 '.repeat(5e4), '123 45 6789 '.repeat(8000), 'ssn '.repeat(25000), 'ss '.repeat(33000), 'credit card '.repeat(8000), pem('', false).slice(0, 27).repeat(3000), 'password: a '.repeat(8000)]) {
    const from = performance.now();
    isSecret(s);
    blot(s);
    assert.ok(performance.now() - from < 1500, s.slice(0, 20));
  }
});

test('a heading over somebody’s numbers, person, health or beliefs is held back, with the reason', () => {
  for (const s of ['SSN', 'Employee SSN', 'SSN (last 4)', 'Credit Card', 'CreditCardNumber', 'IBAN', 'Passport no', 'PIN', 'Kreditkarte', 'Sécurité sociale']) assert.equal(heldBack(s), 'a private number or code', s);
  for (const s of ['DOB', 'D.O.B.', 'Date of birth', 'Birth date (YYYY-MM-DD)', 'Patient Name', 'patient_name', 'Home Address', 'Geburtsdatum']) assert.equal(heldBack(s), 'personal details', s);
  for (const s of ['Medical Diagnosis', 'Diagnosis code', 'Medication', 'Allergies', 'Blood type']) assert.equal(heldBack(s), 'health details', s);
  assert.match(heldBack('Religion'), /beliefs/);
});

test('ordinary headings are not held back', () => {
  for (const s of ['Region', 'Customer', 'Name', 'Address', 'Email', 'Phone', 'Date', 'Amount', 'Tax amount', 'Order ID', 'Card fee', 'Credit card fee', 'Patient count', 'Patients per day', 'Birth rate', 'Health score',
    'Votes', 'Race', 'Total debt', 'Treatment', 'Passengers', 'Home team', 'Medical leave', 'Party size', 'Status', 'The patient shall take the medication']) assert.equal(secretColumn(s), false, `${s}: ${heldBack(s)}`);
  // What is only personal can be read and kept on this PC, and does not go out.
  assert.equal(codeColumn('Date of birth'), false);
  assert.equal(codeColumn('SSN'), true);
});

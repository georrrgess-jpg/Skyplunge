'use strict';
// Carry over: what of a paper stays on this PC, line by line, and the ordinary lines that look a little like it.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { isPrivate, isPersonal } = require('../src/main/carry-over/private');
const Values = require('../src/main/carry-over/values');
const Plan = require('../src/main/carry-over/plan');
const Ask = require('../src/main/carry-over/ask');
const pieces = require('./carry-over/pieces');

const PRIVATE = [
  // What lets somebody in, with and without a colon.
  'Your password', 'Your initial password is hunter2-Blue', 'Ihr Kennwort lautet Sommer2026!', 'Passwort hunter2', 'the PW is hunter2-Blue', 'PW: hunter2', 'Zugangsdaten: dana / Sommer2026!', 'Login dana.fox / Sommer2026!', 'Login: dana | moonlight9',
  'Geheimzahl 4821', 'PIN 4821', 'Security code 123', 'Sicherheitscode 123', 'WiFi code: sunny-day-22', 'WLAN-Schlüssel sunnyday22', 'Mot de passe : soleil22', 'Contraseña: sol22', 'Sommer2026!',
  // Cards and accounts, however they are grouped.
  '4539.1488.0343.6467', '4539 1488 0343 6467', '4539-1488-0343-6467', '4539\u20131488\u20130343\u20136467', 'Card ending 6467', 'Visa **** 6467', 'paid with card ending in 6467', 'Acct 12345678 Sort 12-34-56', 'Pay to 12-34-56 12345678', 'Konto 12345678', 'DE89.3704.0044.0532.0130.00', 'DE89 3704 0044 0532 0130 00', 'DE89-3704-0044-0532-0130-00',
  // The numbers of a person, named or known by their shape and check digit.
  'Social 078 05 1120', 'NI number QQ 12 34 56 C', 'QQ123456C', 'Aadhaar 2345 6789 0123', '2345 6789 0124', 'Sozialversicherungsnummer 65 170839 J 003', '65 170839 J 003', 'Identifikationsnummer 12 345 678 901', '86 095 742 719', 'Personalausweisnummer L01X00T471', 'PESEL 44051401359', '44051401359', 'CPF 123.456.789-09', '123.456.789-09', 'NHS number 943 476 5919', '12345678Z', 'RSSMRA85T10A562S', '1 85 05 78 006 084 91',
];
const ORDINARY = [
  'Total 1,190.00', 'Net 1.000,00 VAT 19% 190,00 Total 1.190,00', 'Invoice no. HP-2041', 'Invoice no. AB123456C', 'Order 4539 1488', 'Date 12.03.2026 Due 12.04.2026', '12-03-26 12345678', '14.03.2026 28.03.2026 11.04.2026 25.04.2026', 'Phone 030 1234 5678', '+44 20 7946 0958', '(555) 123-4567', 'Tracking 00340434161094042557', 'Customer number 10023456', 'Order no. 44051401359',
  'Password manager, 1 year 24.00', 'Login page design 300.00', 'Opinion poll 4821', 'Pinboard 4821', 'Card stock A4 300 g', 'Greeting cards 12.00', 'Sort by date', '3 x 500 x 700 mm', 'VAT no. DE123456788', 'Pay by 14 April 2026', 'Harbour Print Ltd', 'Sommer 2026', 'Bus pass 30.00', '2026 0314 0001 0002',
];
test('what opens a door or an account, and the numbers of a person, are known in any wording and grouping', () => {
  for (const s of PRIVATE) assert.ok(isPrivate(s), s);
});
test('sums, days, phones, sizes and the numbers of papers are not taken for them', () => {
  for (const s of ORDINARY) assert.ok(!isPrivate(s), s);
});

const HEADS = ['Date', 'Supplier', 'Invoice no.', 'Phone', 'Project', 'Note', 'Reference', 'Total'];
const target = () => ({ kind: 'sheet-file', id: 't', name: 'Costs', key: 'k', head: 1, last: 4, sample: {}, fields: HEADS.map((label, i) => ({ key: `c${i + 1}`, label, type: ['date', 'name', 'code', 'phone', 'text', 'text', 'code', 'amount'][i], filled: 1, last: `x${i}`, form: {}, choices: [], value: '' })) });
const paper = (line) => ({ kind: 'text', name: 'Paper', what: '', scanned: false, tables: [], fields: [], passages: [{ where: 'page 1', text: `Quay Tools Ltd\nA line of words here for you\n${line}\nTotal 45.00` }] });
const asked = (line, only = () => true) => { const s = paper(line), p = Plan.make(s, Values.find(s, { want: 'one', near: '2026-06-01' }), { ...target(), fields: target().fields.filter(only) }, { now: Date.parse('2026-06-01T12:00:00') }); return { card: JSON.stringify(Plan.card(p)), model: JSON.stringify(Ask.unclear(p, s)?.lines || []) }; };
test('none of it reaches the card or the small question, also when it stands in the next line', () => {
  for (const s of [...PRIVATE.slice(1), 'Your password\nhunter2-Blue', 'Ihr Kennwort:\nhunter2-Blue', 'IBAN: DE89 3704 0044\n0532 0130 00']) {
    const { card, model } = asked(s), last = s.split('\n').at(-1);
    assert.ok(!model.includes(last) && !card.includes(last), s);
  }
});
test('what is about the person goes into their own form, and not to a model', () => {
  for (const s of ['Date of birth 14 March 1996', 'born 14.03.1996', 'Geburtsdatum 14.03.1996', 'Date of birth\n14 March 1996', 'Patient ID 99887766, HIV test positive', 'Diagnosis: asthma', 'Religion: none']) {
    assert.ok(isPersonal(s.split('\n')[0]), s);
    assert.ok(!asked(s).model.includes(s.split('\n').at(-1)), s);
  }
  // For a box of words, a line with a long number that nobody can name is not sent either.
  assert.ok(!asked('Our file 998877665544 for you', (f) => !['code', 'phone'].includes(f.type)).model.includes('998877665544'));
  assert.ok(asked('For the garden shed project').model.includes('garden shed'));
});

test('what is typed or said for a box is looked at in the same way', () => {
  const plan = pieces.plan(pieces.text('Quay Tools Ltd\nInvoice 77\nDate: 14.03.2026\nTotal: 45.00')), { key } = Plan.card(plan).rows[0].cells.find((c) => c.label === 'Category');
  for (const s of ['password hunter2', 'DE89 3704 0044 0532 0130 00', '4539 1488 0343 6467']) {
    const got = Plan.change(plan, { act: 'set', key, text: s });
    assert.equal(got.changed, false, s);
    assert.ok(!JSON.stringify(Plan.card(got.plan || plan)).includes(s) && !got.said.includes(s), s);
  }
  assert.equal(Plan.change(plan, { act: 'set', key, text: 'Travel' }).changed, true);
});

'use strict';
// What is at stake with a press: which buttons cannot be taken back, what the question says about it, and what a yes covers.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { scene, button, field, box, close } = require('./steady-scene');
const { assess } = require('../src/main/risk');
const stakes = require('../src/main/stakes');
const { echoes, spared, spoken } = require('../src/main/agreed');
const { undone } = require('../src/main/long/truth');
const { complaint } = require('../src/main/aftermath');

const press = (name, more = {}) => assess({ op: 'click', label: name }, { windowTitle: 'Some site', elementName: name, wish: '', ...more });
const site = (text, items, more = {}) => ({ title: 'Form - Site', url: 'site.example/f', text, items, ...more });

test('what cannot be taken back is asked about, whatever the button is called', () => {
  for (const [name, more] of [
    ['Approve all'], ['Authorize payment'], ['Genehmigen'], ['Sign in', { form: true }], ['Log in', { form: true }], ['Register', { form: true }],
    ['Accept and continue', { words: 'Terms and conditions\nI accept the terms of the contract' }],
    ['Restart now', { words: 'Unsaved takes will be lost.' }], ['Yes', { words: 'The photos will be permanently deleted.' }],
  ]) assert.ok(press(name, more), name);
});

test('what does no harm is not asked about', () => {
  for (const [name, more] of [['Not now'], ['Reject all'], ['Next'], ['Show details'], ['Sign in', { form: false }], ['Yes', { words: 'Save your changes? They would be lost.' }], ['Send me news', { type: 50002, on: false }], ['Delete old drafts', { type: 50002, on: true }]]) assert.equal(press(name, more), null, name);
});

test('the question says what goes along, what it costs and what they had said about it', () => {
  const ask = (words, more) => stakes.tell('Click “Pay now”?', { label: 'Pay now', words, items: [], wish: '', agreed: [], ...more });
  assert.match(ask('Your order\nTotal: 70.00', { agreed: [39] }), /70\.00.*39/);
  assert.match(stakes.tell('Click “Register”?', { label: 'Register', words: '', wish: '', agreed: [], items: [{ type: 50002, name: 'Support us with 5.00 a month', on: true }] }), /Ticked there: “Support us with 5\.00 a month”/);
  assert.doesNotMatch(stakes.tell('Click “Register”?', { label: 'Register', words: 'Support us with 5.00 a month', wish: '', agreed: [], items: [{ type: 50002, name: 'Support us with 5.00 a month', on: false }] }), /5\.00/);
});

test('a yes with something taken out of it is a yes to the rest', () => {
  for (const [said, what] of [['Yes, but keep the train ticket.', 'the train ticket'], ['yes except the last two', 'the last two'], ['ok but leave the PDF out', 'the PDF'], ['Sure, all but Rome', 'Rome'], ['Yes, everything except for Anna', 'Anna'], ['yeah, just not the blue one', 'the blue one']]) assert.equal(spared(said), what, said);
  for (const said of ['Yes, but not now', 'Yes, go on', 'Yes, but keep it under 50', 'No, keep them', 'Yes, but not the blue one and also delete the red']) assert.equal(spared(said), '', said);
});

test('a yes that only repeats what was asked is a yes, and one with a word of its own is not', () => {
  const q = 'Buy the ticket to Lakeford on Friday at 9:12 for 39?';
  for (const said of ['Yes, buy it, the 39 one on Friday.', 'Yes, at 9:12', 'Sure, buy the ticket', 'Yes please, for 39']) assert.ok(echoes(said, q), said);
  for (const said of ['Yes, the 49 one', 'yes but on Monday', 'ok, buy it and then close the page', 'Yes, two of them', 'the 39 one']) assert.ok(!echoes(said, q), said);
  assert.ok(!echoes('Yes, Friday', 'Send it on Friday or on Monday?'));
});

test('names in a question of his own are agreed to like those in one with buttons', () => {
  assert.deepEqual(spoken('Garage draft 1, 2 and 3 would be gone for good; the signed one stays. Shall I delete them?').items.map((i) => i.join(' ')), ['garage draft 1', 'garage draft 2', 'garage draft 3']);
  assert.deepEqual(spoken('Shall I delete Plan.docx and old.pdf?').items, [['plan', 'docx'], ['old', 'pdf']]);
  assert.equal(spoken('Shall I send it to Anna and Bo?'), null);
});

test('a page that says somebody was faster has refused', () => {
  for (const l of ['Sorry, this time has just been taken', 'This seat is no longer available', 'Sold out', 'Der Termin ist leider gerade vergeben', 'The course is fully booked', 'Your card was declined', 'All tickets are sold']) assert.ok(complaint(l), l);
  for (const l of ['Room booked by Anna', 'Some older versions are no longer supported', 'Free places: 12', 'Your time is booked', 'Your item is sold', 'The table is booked']) assert.equal(complaint(l), '', l);
});

test('a button in another language is the same deed', () => {
  for (const [label, words] of [['Buchen', 'Three hours are booked.'], ['Réserver', 'The table is booked.'], ['Guardar', 'It is saved.'], ['Verzenden', 'The mail is sent.'], ['Löschen', 'The draft is deleted.'], ['Zapłać', 'It is paid.'], ['Drucken', 'It is printed.'], ['Umbenennen', 'It is renamed.'], ['Annulla prenotazione', 'It is cancelled.'], ['Ja', 'It is deleted.']]) assert.deepEqual(undone(words, `press ${label}`), [], label);
  assert.deepEqual(undone('The mail is sent.', 'press Öffnen'), ['sent']);
});

// --- on the pretend desktop -----------------------------------------------------------------------------------------------------
const rows = ['Garage - draft 1', 'Garage - signed', 'Garage - draft 2', 'Boat - draft 1'];
const list = (d) => ({ title: 'Contracts - FormBox', exe: 'formbox', id: 9, text: 'Contracts', items: [button('Delete', (x) => { x.s.rows = []; x.version++; }, { x: 400, y: 80 }), ...d.s.rows.flatMap((n, i) => [['row', n, { y: 200 + i * 50, x: 600 }], button('Delete', (x) => { x.s.rows = x.s.rows.filter((r) => r !== n); x.version++; }, { y: 200 + i * 50, x: 1000 })])] });

test('of several Deletes none is guessed from a word that the request also uses for what stays', async () => {
  for (const ask of ['delete the garage drafts, the signed one stays', 'clean up the garage drafts but keep the signed contract', 'remove the drafts, not the signed garage one']) {
    const r = await scene({ ask, start: 'l', state: { rows }, screens: { l: list } }, ['press Delete', 'done I left it as it was.']);
    assert.deepEqual([r.d.s.rows, r.asked], [rows, []], ask);
    assert.match(r.told[1], /things fit "Delete"/);
  }
});

test('the button in a row is the row’s own, though one of the same name stands over the list', async () => {
  const r = await scene({ ask: 'delete Garage - draft 1', start: 'l', state: { rows }, screens: { l: list } }, ['press Delete in Garage - draft 1', 'done It is deleted.']);
  assert.deepEqual(r.d.s.rows, rows.slice(1));
  assert.match(r.asked[0] || 'Click “Delete” beside “Garage - draft 1”?', /draft 1/);
});

test('one yes to named things covers each of them and nothing else', async () => {
  const r = await scene({ ask: 'tidy up the garage contracts', start: 'l', state: { rows }, screens: { l: list } }, ['confirm Delete Garage - draft 1 and Garage - draft 2?\npress Delete in Garage - draft 1\npress Delete in Garage - draft 2\npress Delete in Garage - signed', 'done Done.']);
  assert.equal(r.asked.length, 2); // the question, and the one that was not in it
  assert.match(r.asked[1], /signed/);
});

test('an order that the site turned down may be tried with another time, and is not called booked', async () => {
  const day = (d) => site(`Choose a time${d.s.taken ? '\nSorry, this time has just been taken' : ''}`, ['16:20', '17:40'].filter((t) => !(d.s.taken && t === '16:20')).map((t) => button(t, (x) => { x.s.t = t; x.go('f'); })));
  const details = (d) => site(`Your details\n${d.s.t}`, [field('Name'), button('Book now', (x) => { if (x.s.t === '16:20') { x.s.taken = true; return x.go('p'); } x.s.booked = x.s.t; x.go('ok'); })]);
  const r = await scene({ ask: 'book me the practice at 16:20 or at 17:40', start: 'p', state: {}, screens: { p: day, f: details, ok: () => site('Your appointment is booked', []) } },
    ['press 16:20\nexpect Name\nset Name: Sam\npress Book now\ndone You are booked for 16:20.', 'press 17:40\nexpect Name\nset Name: Sam\npress Book now\nexpect is booked\ndone You are booked for 17:40.']);
  assert.equal(r.d.s.booked, '17:40');
  assert.match(r.told[1], /has just been taken/);
  assert.equal(r.captions.at(-1), 'You are booked for 17:40.');
  assert.deepEqual(r.asked.map((q) => /\d\d:\d\d/.exec(q)?.[0]), ['16:20', '17:40']);
});

// --- what stands against his "done" ----------------------------------------------------------------------------------------------
test('whoever answers “No” to a question cannot say that it was done', async () => {
  for (const [no, text, says] of [['No', 'plan.pdf already exists. Do you want to replace it?', 'The PDF is replaced.'], ['Cancel', 'Send this message without a subject?', 'The message is sent.'], ['Abbrechen', 'Soll das Dokument gelöscht und der Ordner ersetzen werden? Löschen', 'It is deleted.']]) {
    const r = await scene({ ask: 'do it, please', start: 'p', state: {}, screens: { p: () => site('Page', [button('Go', (d) => d.show('q'))]), q: box('Question', text, [button('Yes', close), button(no, close)]) } }, [`press Go\nexpect ${no}\npress ${no}\ndone ${says}`, `done ${says}`]);
    assert.match(r.told[1] || '', /was answered with/, `${no}: ${r.told[1]} ${r.captions}`);
    assert.match(r.captions.at(-1), /But “.*” was answered with “/, no);
  }
});

test('a Save further down the page is known too', async () => {
  const many = [...Array(24).keys()].map((i) => ['link', `Topic ${i}`, {}]);
  for (const save of ['Save changes', 'Update my details', 'Speichern']) {
    const page = () => site('Account', [field('Mobile'), ...many, button(save, (x) => ((x.s.ok = true), x.version++))]);
    const r = await scene({ ask: 'change my mobile number to 0700 900 222', start: 'p', state: {}, screens: { p: page } }, ['set Mobile: 0700 900 222\ndone It is changed.', `press ${save}`, 'done It is changed.']);
    assert.match(r.told[1], new RegExp(`“${save}” is further down and has not been pressed`));
    assert.ok(r.d.s.ok, save);
  }
});

test('the closing words of a reply that went wrong are only said when nothing was left out', async () => {
  const page = (d) => site(`Booking\n${d.s.n || 0} entered`, [button('One', (x) => (x.s.n = (x.s.n || 0) + 1, x.version++)), button('Two', (x) => (x.s.n++, x.version++)), button('Add', (x) => x.show('odd'))]);
  const odd = box('Booking', 'Article 5530 is discontinued. Book anyway?', [button('Yes', close), button('Skip', close)]);
  for (const [answer, says] of [['press Skip\nrest', null], ['rest next', null], ['press Yes\nrest', /All five are entered/]]) {
    const r = await scene({ ask: 'enter the lot', start: 'p', state: {}, screens: { p: page, odd } }, [`${answer === 'rest next' ? 'press Nowhere' : 'press Add'}\npress One\npress Two\npress One\ndone All five are entered.`, answer, 'done Two are entered.']);
    if (says) assert.match(r.captions.join(), says, `${answer}: ${r.told.slice(1).join(' // ')} ${r.captions}`);
    else assert.ok(!r.captions.some((c) => /All five/.test(c)), answer);
  }
});

test('the question before a payment says when the sum is another one than they have said, also without a coin', () => {
  const ask = (wish, label = 'Pay now') => stakes.tell(`Click “${label}”?`, { label, words: 'Fare 64.00\nTotal 70.00', wish });
  assert.match(ask('buy one train ticket to Lakeford on Friday at 9:12 for 39'), /It is 70\.00, and not 39/);
  assert.match(ask('buy one train ticket for 39', 'Pay 70.00'), /That is not 39/);
  assert.match(ask('get it for under 50 please'), /not 50/);
  for (const s of ['a table for 4 on Friday', 'a table for 12 on Friday', 'book it at 19', 'buy it for 70', 'book it for 12 o’clock', 'a room for 2 nights', 'buy it for 2026-03-04']) assert.doesNotMatch(ask(s), /not \d/, s);
});

'use strict';
// What people really say to the card of "Carry over": a yes in many words, a question about a value, another place, "one moment".
// And what he says himself: which boxes stay empty, what stands there already, how far a folder is.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bob, sleep, invoice, sheet } = require('./carry-over/bob');
const { answer, elsewhere } = require('../src/main/carry-over/answers');
const { read } = require('../src/main/carry-over/follow');
const { understand, retry } = require('../src/main/carry-over/phrases');
const S = require('../src/main/carry-over/said');

const PUT = 'put this invoice into my expenses sheet';
const TWICE = 'Harbour Print GmbH\nInvoice number: 2001\nInvoice date: 03/04/2026\nTotal 50.00 EUR';
const THERE = invoice(1033, { date: '03.02.2026', net: '10,00', tax: '1,90', total: '11,90' });
const cell = (key, label, type, show, more = {}) => ({ key, label, type, show, state: 'sure', why: '', where: 'page 1', quote: '', by: 'pc', was: '', options: [], ...more });
const row = (cells, more = {}) => ({ id: 'r1', name: 'Harbour Print', on: true, how: 'add', at: '', twin: null, notes: [], cells, ...more });
const CARD = { to: 'Expenses', kind: 'excel', what: 'invoice', missing: [], rows: [row([cell('d', 'Date', 'date', '14.03.2026'), cell('s', 'Supplier', 'name', 'Harbour Print GmbH'), cell('v', 'VAT', 'amount', '36.10 EUR'), cell('t', 'Total', 'amount', '226.10 EUR'), cell('c', 'Category', 'text', 'Print')])] };
const OPEN = { state: 'doubt', show: '', options: [{ n: 1, show: '03.04.2026' }, { n: 2, show: '04.03.2026' }] };
const has = (b, re) => assert.match(b.said().join(' | '), re);

test('a yes in many words is a yes, and only a whole one', () => {
  for (const say of ['yes', 'ja', 'oui', 'sí', 'yes please dear', 'all right dear', 'yes, put it in', 'put them in', 'put everything in', 'go ahead and put it in', 'enter it', 'yes, write it down please', 'everything is right', 'yes, it’s all correct', 'looks right to me', 'that’s fine', 'sure, go for it', 'yes, the total is right', 'okay Bob, put them in']) assert.equal(answer(say, CARD), 'yes', say);
  for (const say of ['yes?', 'is it right?', 'right', 'good', 'yes but the date is the 15th', 'yes, and send it to Anna', 'put them in the bin', 'yes, the discount is right', 'put on some music', 'everything is wrong', 'it’s not right', 'don’t put it in', 'yes, the weather is fine', 'open the sheet', '', null]) assert.notEqual(answer(say, CARD), 'yes', String(say));
  for (const say of ['one moment', 'hang on', 'wait a second', 'let me look', 'not yet', 'just a minute please']) assert.equal(answer(say, CARD), 'wait', say);
  const open = { ...CARD, rows: [row([cell('d', 'Date', 'date', '', OPEN)])] };
  assert.equal(answer('yes, the date is right', open), '', 'nobody knows which of the two');
  const twin = { ...CARD, rows: [row([], { on: false, twin: { at: 5, same: true } })] };
  for (const say of ['leave it out', 'no, leave it out', 'don’t add it again']) assert.equal(answer(say, twin), 'no', say);
  for (const say of ['add it anyway', 'no, add it', 'it’s a different one']) assert.equal(answer(say, twin), 'yes', say);
});

test('another place than the one on the card', () => {
  for (const [say, name] of [['no, into the travel sheet', 'travel'], ['put it into my travel sheet instead', 'travel'], ['wrong sheet, the travel one', 'travel'], ['I meant the travel sheet', 'travel']]) assert.equal(elsewhere(say, CARD)?.name.toLowerCase(), name, say);
  assert.deepEqual(elsewhere('that’s the wrong sheet', CARD), { which: true });
  assert.deepEqual(elsewhere('put it in the expenses sheet', CARD), { same: true });
  for (const say of ['no', 'the total is 230', 'no, the category is travel', 'open the travel sheet', 'put milk on my shopping list', 'play some music instead']) assert.equal(elsewhere(say, CARD), null, say);
});

test('questions about a value and corrections in everyday words', () => {
  const ask = (say) => read(say, CARD, { near: '2026-06-01', asking: true, values: [{ role: 'total', type: 'amount', value: '226.10' }], show: (key, v) => v.value });
  for (const [say, key] of [['hmm what does the VAT say', 'v'], ['how much is the total?', 't'], ['is that the right total?', 't'], ['which date did you take?', 'd'], ['are you sure about the supplier?', 's']]) assert.deepEqual(ask(say), { act: 'look', key }, say);
  for (const [say, want] of [
    ['make the supplier Harbour Paper', { act: 'set', key: 's', text: 'Harbour Paper' }], ['category office', { act: 'set', key: 'c', text: 'office' }], ['total 230', { act: 'set', key: 't', text: '230' }],
    ['the total is two hundred and thirty', { act: 'set', key: 't', text: '230' }], ['put the date to the 15th', { act: 'set', key: 'd', text: 'the 15th' }], ['the category can stay empty', { act: 'clear', key: 'c' }],
    ['I don’t need the VAT', { act: 'clear', key: 'v' }], ['change it back', { act: 'back' }], ['the total is right', { act: 'fine', key: 't' }],
  ]) assert.deepEqual(ask(say), want, say);
  for (const say of ['wrong date', 'that’s not the supplier', 'the supplier is spelled with a K', 'the total is =1+1', 'read it to me', 'use the due date instead']) assert.equal(ask(say)?.act, 'tell', say);
  // Remarks are no values.
  for (const say of ['the supplier is bankrupt', 'the category is a mess', 'the supplier is my uncle', 'what is the weather', 'how much is a taxi']) assert.equal(ask(say), null, say);
  // None of what he answers holds a value.
  for (const say of ['read it to me', 'wrong date', 'what are you not sure of']) assert.doesNotMatch(ask(say).text, /226|36\.10|Harbour|14\.03/);
});

test('the question names only what a yes writes, and what stays empty', () => {
  const q = (cells, more = {}, about) => S.question({ ...CARD, ...more, rows: [row(cells)] }, about), v = CARD.rows[0].cells;
  assert.equal(q(v), 'The invoice goes into Expenses: five values. Shall I put them in?');
  assert.equal(q([{ ...v[0], ...OPEN }, ...v.slice(1)]), 'The invoice goes into Expenses: four values. “Date” can be read two ways, and stays empty unless you say day first or month first. Shall I put in the others?');
  assert.match(q([{ ...v[0], ...OPEN }]), /^“Date” has more than one reading\. Which one is right\?$/);
  assert.match(q(v, { missing: ['Name'] }), /I found no “Name”\. Shall I put them in\?$/);
  const two = [{ ...v[0], ...OPEN }, v[1], v[2], { ...v[3], ...OPEN }];
  assert.match(q(two, {}, { second: true }), /^“Date” and “Total” would stay empty\. Shall I still put in the others\?$/);
  const twin = (same, at = 5) => S.question({ ...CARD, rows: [row(v, { on: false, twin: { at, same } })] });
  assert.equal(twin(true), 'This one is in row 5 already. Add it anyway?');
  assert.equal(twin(false), 'Row 5 looks like the same one, with other values. Add this one as well?');
  assert.doesNotMatch(twin(true, 'x7'), /row x7|row \b\./);
  for (const c of [q(v), twin(true), twin(false)]) assert.doesNotMatch(c, /226|36\.10|Harbour|14\.03/);
});

test('how far a folder is, in one sentence', () => {
  const v = (o) => ({ total: 10, in: 0, there: 0, wait: 0, failed: [], broken: 0, left: 0, running: false, waiting: [], ...o });
  assert.equal(S.status(v({ in: 10 })).answer, 'Yes, that’s all done: 10 are in.');
  assert.equal(S.status(v({ in: 4, left: 6, running: true })).answer, 'Not yet: 4 of 10 are in so far.');
  assert.equal(S.status(v({ left: 10 })).answer, 'No, 0 of 10 are in. Say “go on with the papers”, and I do the rest.');
  assert.equal(S.doubts(v({ in: 8, wait: 2, waiting: [{ kind: 'order', items: [1, 2] }] })).answer, 'Two papers with a date that can be read two ways need a look. They’re on the page “Carry over”.');
  assert.match(S.said({ code: 'open-elsewhere', data: { in: 8, left: 15, total: 23, text: 'Somebody has it open.' } }).answer, /^Somebody has it open\. 8 are in, and 15 are still to do\./);
  for (const [say, act] of [['did you finish the invoices?', 'status'], ['how many are in?', 'status'], ['how far are you?', 'status'], ['what are you not sure of', 'doubts'], ['put them all in', 'all'], ['they are all fine, put them all in', 'all'], ['go on with the invoices', 'go']]) { assert.equal(understand(say, { waiting: true })?.act, act, say); assert.equal(understand(say), null, say); }
  assert.equal(retry('try again'), 'again');
  assert.equal(retry('it’s open now'), 'open');
  assert.equal(retry('open it again for me'), '');
});

// --- the whole of him ---------------------------------------------------------------------------------------------------------------
test('an everyday yes writes it, and a sentence that only looks like one does not', async (t) => {
  for (const say of ['yes, it’s all correct', 'go ahead and put them in', 'ja']) {
    const b = await bob(t);
    await b.tell(PUT);
    await b.tell(say);
    await b.until(() => b.w.rows.length === 5);
  }
  const b = await bob(t);
  await b.tell(PUT);
  b.said();
  await b.tell('one moment');
  has(b, /^Take your time\.$/);
  assert.ok(b.agent.approval, 'the question waits');
  await b.tell('is that the right total?');
  has(b, /^“Total” is marked on the card\..*Shall I put them in\?$/);
  assert.equal(b.cards().at(-1).look?.key, b.cards().at(-1).rows[0].cells.find((c) => c.label === 'Total').key);
  assert.equal(b.w.rows.length, 4);
  assert.equal(b.requests.length, 0);
});

test('a correction changes the question too', async (t) => {
  const b = await bob(t, { 'a.pdf': TWICE });
  await b.tell(PUT);
  const id = b.agent.approval.id;
  assert.match(b.agent.approval.question, /stays empty unless you say day first/);
  await b.tell('day first');
  assert.equal(b.agent.approval.id, id);
  assert.doesNotMatch(b.agent.approval.question, /stays empty/);
  assert.equal(b.cards().at(-1).ask, b.agent.approval.question);
});

test('after a yes he says which box stayed empty', async (t) => {
  const b = await bob(t, { 'a.pdf': TWICE });
  await b.tell(PUT);
  b.said();
  await b.tell('yes');
  await b.until(() => b.w.rows.length === 5);
  await sleep(30);
  has(b, /“Date” is still empty\./);
});

test('no, into the other sheet: the same paper, a new card, and nothing in the first', async (t) => {
  const b = await bob(t, undefined, { setup: (w) => { w.targets = (wish) => [{ id: `t-${wish.to.name}`, kind: 'excel', name: wish.to.name === 'travel' ? 'Travel' : 'Expenses' }]; } });
  await b.tell(PUT);
  assert.match(b.agent.approval.question, /Expenses/);
  await b.tell('no, into the travel sheet');
  await b.until(() => b.agent.approval);
  assert.equal(b.engine.refs.to.name, 'Travel');
  assert.equal(b.w.rows.length, 4);
});

test('what they have put away for later is answered by a yes, and a no is not', async (t) => {
  const b = await bob(t);
  await b.tell(PUT);
  await b.tell('no');
  b.said();
  await b.tell('yes');
  await sleep(40);
  assert.equal(b.w.rows.length, 4, 'after a no a bare yes means something else');
});

test('an entry that is there: no leaves it out and says so', async (t) => {
  const b = await bob(t, { 'a.pdf': THERE });
  await b.tell(PUT);
  b.said();
  await b.tell('no');
  await sleep(40);
  has(b, /in row 5 already, so I left it out/);
  assert.equal(b.w.rows.length, 4);
});

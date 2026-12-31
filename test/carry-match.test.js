'use strict';
// Which value goes into which column, and when he may call it sure: each condition alone has to turn it into a doubt.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sheet, text, invoice, plan, cell, ROWS, HEADS } = require('./carry-over/pieces');
const { typeOf, fieldsOf } = require('../src/main/carry-over/match');
const { shape, same, back } = require('../src/main/carry-over/shape');

const state = (p, label) => cell(p, label).state;
const doubt = (p, label) => { const c = cell(p, label); assert.equal(c.state, 'doubt', `${label}: ${c.state} ${c.value}`); assert.ok(c.why); return c; };

test('an ordinary invoice is sure throughout, and written as the sheet writes', () => {
  const p = plan(text(invoice()));
  for (const l of HEADS.slice(0, 6)) assert.equal(state(p, l), 'sure', l);
  assert.deepEqual(['Date', 'Supplier', 'Invoice no.', 'Total'].map((l) => cell(p, l).show), ['14.03.2026', 'Harbour Print GmbH', '1043', '226.10 EUR']);
});
test('1. only the kind fits, not the label', () => {
  const t = sheet({ heads: ['Supplier', 'Total'], rows: [], formats: [] });
  assert.match(doubt(plan(text('Harbour Print GmbH\nInvoice 9\nWorth of it: 44.00 EUR'), t), 'Total').why, /label/);
  assert.equal(state(plan(text('Harbour Print GmbH\nInvoice 9\nWorth of it: 44.00 EUR')), 'Total'), 'empty', 'with three columns for amounts he does not even guess');
});
test('2. two readings', () => {
  const c = doubt(plan(text('Blue Lamp Ltd\nInvoice 88\nDate 03/04/2026\nTotal 12.00 EUR')), 'Date');
  assert.deepEqual([c.value, c.options.length], ['', 2]);
});
test('3. it does not look like the rest of the column: currency, or the pattern of a number', () => {
  assert.match(doubt(plan(text('Blue Lamp Ltd\nInvoice 88\nDate 14 March 2026\nTotal 12.00 USD')), 'Total').why, /USD|currency/i);
  doubt(plan(text(invoice('AB-77-XK-9000123'))), 'Invoice no.');
});
test('4. two values with an equal right to a column', () => {
  const c = doubt(plan(text('Blue Lamp Ltd\nInvoice 88\nTotal 80.00 EUR\nGrand total 96.00 EUR')), 'Total');
  assert.equal(c.options.length, 2);
});
test('5. a check speaks against it', () => {
  const p = plan(text(invoice(1043, { total: '262,10' })));
  for (const l of ['Net', 'VAT', 'Total']) doubt(p, l);
  assert.equal(p.rows[0].notes.some((n) => n.kind === 'sum'), true);
  assert.equal(cell(p, 'Total').value, '262.10', 'it is carried as printed, and not mended');
});
test('6. off a picture, with nothing else that proves it', () => {
  doubt(plan(text('Blue Lamp\nInvoice 88\nTotal\t12.00', { scanned: true, kind: 'scan' })), 'Total');
  const p = plan(text(invoice(), { scanned: true, kind: 'scan' }));
  assert.equal(state(p, 'Total'), 'sure', 'the sums prove it');
  doubt(plan(text(invoice(), { scanned: true, kind: 'scan', unsure: ['226,10'] })), 'Total');
});

test('two amounts and two amount columns do not change places', () => {
  const t = sheet({ heads: ['Date', 'Shipping', 'Total'], rows: [], formats: [] }), p = plan(text('Blue Lamp Ltd\nInvoice 88\nDate 14 March 2026\nTotal 30.00\nPostage 4.00'), t);
  assert.deepEqual([cell(p, 'Shipping').value, cell(p, 'Total').value], ['4.00', '30.00']);
});

test('habit: after three rows of the same supplier, not after two, and never for an amount', () => {
  const c = doubt(plan(text(invoice())), 'Category');
  assert.deepEqual([c.value, c.by], ['Print', 'habit']);
  assert.equal(state(plan(text(invoice()), sheet({ rows: ROWS.slice(1) })), 'Category'), 'empty');
  assert.equal(state(plan(text(invoice(88, { who: 'Blue Lamp GmbH' }))), 'Category'), 'empty');
  const flat = ROWS.map((r) => [...r.slice(0, 3), 50, 9.5, 59.5, r[6]]), p = plan(text('Harbour Print GmbH\nRechnung 1043\nDatum 14.03.2026'), sheet({ rows: flat }));
  for (const l of ['Net', 'VAT', 'Total']) assert.equal(state(p, l), 'empty', l);
});

test('what only the user may fill in, and what the sheet works out by itself', () => {
  const t = sheet({ heads: ['Supplier', 'IBAN', 'Total', 'Tax'], rows: [], formats: [], formulas: [false, false, false, true] }), p = plan(text(invoice(1, { more: 'IBAN: DE00 0000 0000 0000 0000 00' })), t);
  const c = cell(p, 'IBAN');
  assert.deepEqual([c.state, c.value], ['yours', '']);
  assert.ok(c.why);
  assert.ok(!JSON.stringify(p).includes('DE00'));
});

test('a column says by its contents what it holds', () => {
  const { fields } = fieldsOf({ heads: ['When', 'Ref', 'Money'], rows: [['03.04.2026', '0012', '1.190,00 €'], ['21.04.2026', '0013', '12,00 €']].map((cells, i) => ({ n: i + 2, cells })), formats: [] });
  assert.deepEqual(fields.map((f) => f.type), ['date', 'code', 'amount']);
  assert.deepEqual([fields[0].form.order.slice(0, 3), fields[2].form.dec], ['dmy', ',']);
  assert.equal(typeOf({ key: 'x', label: 'Invoice date' }, []).type, 'date');
});

test('shape: the target decides how it looks, and nothing becomes a formula', () => {
  const text1 = { type: 'text', form: {}, choices: [] };
  for (const v of ['=SUM(1)', '+cmd', '@me', '-x']) assert.deepEqual(shape({ type: 'text', value: v }, text1).typed, { t: 's', v }, v);
  assert.equal(shape({ type: 'code', value: '00012345678901234567' }, { type: 'code', form: { number: true }, choices: [] }).typed.t, 's');
  assert.equal(shape({ type: 'date', value: '2026-04-03' }, { type: 'date', form: { order: 'mdy/', year: 4 } }).put.replace(/^0/, '').replace('/0', '/'), '4/3/2026');
  assert.ok(same('1190', '1190.00', 'amount') && !same('1190.00', '1190.01', 'amount') && same('A@example.com', 'a@example.com', 'mail'));
  assert.equal(back('1.190,00 €', { type: 'amount', form: { dec: ',' } }), '1190.00');
});

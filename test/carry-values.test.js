'use strict';
// "Carry over" reads papers without the model. The promise is that nothing which looks sure is wrong, so every paper here
// has its key, and a value that he cannot prove has to say so.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PAPERS, PEOPLE, DATES, ROLES, source } = require('./carry-over/sources');
const { FRESH } = require('./carry-over/fresh');
const { NOW, text } = require('./carry-over/pieces');
const { fieldsOf } = require('../src/main/carry-over/match');
const Values = require('../src/main/carry-over/values');
const Plan = require('../src/main/carry-over/plan');
const dates = require('../src/main/carry-over/dates');
const { readAmount, amountsIn } = require('../src/main/carry-over/numbers');
const { splitName } = Values;

const roles = Object.keys(ROLES), target = { kind: 'excel', name: 'All', many: true, ...fieldsOf({ heads: Object.values(ROLES), rows: [], formats: [] }) };
/** @returns { wrong: [text], found, of } */
function score(papers) {
  const out = { wrong: [], missed: [], found: 0, of: 0 };
  for (const p of papers) {
    const s = source(p), plan = Plan.make(s, Values.find(s, { near: '2026-06-01' }), target, { now: NOW });
    (plan.rows[0]?.cells || []).forEach((c, i) => {
      const role = roles[target.fields.findIndex((f) => f.key === c.key)], key = p.key[role], open = Array.isArray(key), want = [key || []].flat();
      if (key !== undefined && key !== '') {
        out.of++;
        if (want.includes(c.value) || c.options.some((o) => want.includes(o.value))) out.found++;
        else out.missed.push(`${p.name}: ${role}`);
      }
      if (c.state === 'sure' && (key === undefined || open || key !== c.value)) out.wrong.push(`${p.name}: ${role} ${c.value}, not ${key}`);
      if (c.state === 'doubt') assert.ok(c.why && c.why.length <= 90, `${p.name}: ${role} says why, in short`);
      assert.ok(i < target.fields.length);
    });
    assert.ok(plan.rows.length, p.name);
  }
  return out;
}
const values = (t, more) => Values.find(text(t, more), { near: '2026-06-01' }).rows[0] || [];
const one = (t, role, more) => values(t, more).find((v) => v.role === role);

test('sixty papers in six languages: nothing sure is wrong, and nearly everything is found', () => {
  assert.equal(PAPERS.length, 60);
  assert.equal(PAPERS.filter((p) => p.scan).length, 20);
  assert.equal(new Set(PAPERS.map((p) => p.lang)).size, 6);
  const { wrong, found, of, missed } = score(PAPERS);
  assert.deepEqual(wrong, []);
  assert.ok(found / of >= 0.85, `${found} of ${of}: ${missed}`);
});
test('and the papers that were written after the reader', () => {
  const { wrong, found, of, missed } = score(FRESH);
  assert.deepEqual(wrong, []);
  assert.ok(found / of >= 0.85, `${found} of ${of}: ${missed}`);
});

test('amounts: signs, brackets, and points and commas of both kinds', () => {
  for (const [raw, value] of [['1.190,00', '1190.00'], ['1,190.00', '1190.00'], ["1'190.00", '1190.00'], ['1 190,00', '1190.00'], ['-59,50 €', '-59.50'], ['59,50- €', '-59.50'], ['(120.00)', '-120.00'], ['€ 12', '12.00'], ['0.5', '0.50']]) assert.equal(readAmount(raw, {}).value, value, raw);
  assert.equal(readAmount('1.190', { dec: ',' }).value, '1190.00', 'the rest of the paper says what a point is');
  const open = readAmount('1.190', { dec: '.' });
  assert.deepEqual([open.value, open.options.map(Number)], ['', [1190, 1.19]]);
  assert.equal(amountsIn('Call 10:30, A-1042', {}).length, 0);
  // The same sum in other money, in brackets behind it, takes nothing away. A bracket alone does.
  assert.deepEqual(one('Tallow Ltd\nInvoice 3\nTotal 45.00 (EUR 41.20)', 'total').options.filter((v) => v.startsWith('-')), []);
  assert.equal(one('Tallow Ltd\nInvoice 3\nTotal: (41.20)', 'total').value, '-41.20');
});

test('what was handed over, given back or left to pay is no total', () => {
  const till = 'Corner Cafe\n22/02/2026\nSubtotal 11.00\nTip 1.50\nTotal 12.50\nCash 20.00\nChange 7.50';
  assert.equal(one(till, 'total').value, '12.50');
  const two = one('Tallow Ltd\nInvoice 3\nTotal 80.00\nGrand total 96.00', 'total');
  assert.deepEqual([two.value, two.options], ['', ['80.00', '96.00']], 'two totals, and nothing that settles it');
  assert.ok(two.doubt);
  assert.equal(one('Tallow Ltd\nInvoice 3\nNet 80.00\nVAT 16.00\nTotal 80.00\nGrand total 96.00', 'total').value, '96.00', 'the sum settles it');
  const four = values('Shop\nReceipt 4\nSubtotal 180.00\nDiscount -20.00\nNet 180.00\nVAT 36.00\nShipping 6.00\nTotal 222.00');
  assert.ok(four.find((v) => v.role === 'total').proof.includes('sum'));
  assert.equal(one('Inn\nInvoice 5\nCity tax 4.00\nTotal 218.00', 'tax'), undefined);
});

test('a date that can be read in two ways stays open until the paper settles it', () => {
  const open = one('Fern Ltd\nInvoice 5\nDate 03/04/2026\nTotal 9.00', 'date');
  assert.deepEqual([open.value, new Set(open.options)], ['', new Set(['2026-04-03', '2026-03-04'])]);
  assert.equal(one('Fern Ltd\nInvoice 5\nDate 03/04/2026\nDue 23/04/2026', 'date').value, '2026-04-03', 'by the other date');
  assert.equal(one('Fern Ltd\nInvoice 5\nDate 04/03/2026\nDue 04/23/2026', 'date').value, '2026-04-03', 'by the other date, month first');
  assert.equal(one('Fern Ltd\nInvoice 5\nDate Friday 03/04/2026', 'date').value, '2026-04-03', 'by the weekday');
  assert.equal(one('Fern Ltd\nInvoice 5\nDate 05/03/2026\nDue 04/04/2026', 'date').value, '2026-03-05', 'by the day it is due');
  assert.equal(one('Fern GmbH\nRechnung 5\nDatum 03.04.2026', 'date').value, '2026-04-03', 'with points the day comes first');
  assert.equal(dates.readings('31/02/2026').value, '');
  assert.deepEqual(dates.readings('2026-04-03').value, '2026-04-03');
  assert.equal(dates.spoken('the fifth', { near: '2026-03-14' }).value, '2026-03-05');
});

test('names apart, and whole where it cannot be told', () => {
  assert.deepEqual([splitName('Fox, Dana').first, splitName('Fox, Dana').last], ['Dana', 'Fox']);
  assert.deepEqual([splitName('Dr. Dana Fox').first, splitName('Dr. Dana Fox').last], ['Dana', 'Fox']);
  for (const n of ['Dana', 'Dana Maria Elena Fox Reed']) assert.ok(splitName(n).why, n);
});

test('people and dates: one row for each', () => {
  for (const p of PEOPLE) {
    const { rows } = Values.find(source(p), { want: p.want, near: '2026-06-01' });
    const got = rows.map((r) => { const name = splitName(r.find((v) => v.role === 'person').value); return [name.first, name.last, r.find((v) => v.role === 'mail').value]; });
    assert.deepEqual(got, p.people, p.name);
  }
  for (const p of DATES) {
    const { rows } = Values.find(source(p), { want: p.want, near: '2026-06-01' }), of = (r, role) => r.find((v) => v.role === role)?.value || '';
    assert.deepEqual(rows.map((r) => [of(r, 'date'), of(r, 'title'), of(r, 'start')]), p.dates, p.name);
  }
});

test('secrets become no value and no quote, and are only counted', () => {
  const secret = ['Password: hunter-2222', 'IBAN: DE00 0000 0000 0000 0000 00', 'Card number: 4000 0000 0000 0000', 'Passport no.: C00000000', 'PIN: 0000'];
  const s = text(`Membership form\nFirst name: Dana\n${secret.join('\n')}\nTown: Northwick`), { rows, held } = Values.find(s), all = JSON.stringify([rows, Values.linesOf(s), Values.labelsOf(s)]);
  assert.equal(held, secret.length);
  for (const bit of ['hunter', 'DE00', '4000', 'C00000000', '0000']) assert.ok(!all.includes(bit), bit);
  assert.equal(rows[0].find((v) => v.role === 'town').value, 'Northwick');
});

test('a quote is a line of the paper, and the raw words stand in it', () => {
  for (const p of PAPERS) for (const v of Values.find(source(p), { near: '2026-06-01' }).rows[0]) {
    assert.ok(v.from.quote.length <= 200);
    if (v.role !== 'address') assert.ok(p.text.replace(/\s+/g, ' ').includes(v.raw), `${p.name}: ${v.raw}`);
    assert.equal(v.from.where, 'page 1');
  }
});

test('odd and very long sources neither break him nor take long', () => {
  for (const s of [text(''), text('\n\n\t'), text('::::\n(((\n€€€'), { passages: [], tables: [], fields: [] }, text('x'.repeat(5000))]) assert.ok(Array.isArray(Values.find(s).rows));
  const long = text(Array.from({ length: 4000 }, (_, i) => `Line ${i} about nothing 12.50 and 03/04/2026 of Harbour Print`).join('\n')), at = Date.now();
  Values.find(long);
  assert.ok(Date.now() - at < 5000, `${Date.now() - at} ms`);
});

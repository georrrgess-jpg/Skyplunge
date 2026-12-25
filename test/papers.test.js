'use strict';
// What a rule reads from an invoice or a receipt by itself: date, total and sender, in many layouts, languages and
// currencies. What can be read in two ways is left open, for a wrong name on a file is worse than a question.
const test = require('node:test');
const assert = require('node:assert/strict');
const { found, dateIn, money } = require('../src/main/rules/fields');
const { Reading } = require('../src/main/rules/reading');
const { shortName } = require('../src/main/rules/papers');
const { parse } = require('../src/main/rules/rule');
const papers = require('./papers');

test('thirty papers: nothing is read wrong, and hardly anything is left open', () => {
  const open = { vendor: 0, date: 0, amount: 0 };
  for (const [text, ...want] of papers) {
    const got = found(text);
    ['vendor', 'date', 'amount'].forEach((k, i) => {
      const v = got[k] || '';
      if (!v && want[i]) open[k]++;
      else assert.equal(v, want[i], `${k} of ${text.slice(0, 60)}`);
    });
  }
  assert.ok(open.date + open.amount === 0 && open.vendor <= 2, JSON.stringify(open)); // 15, 13 and 28 of 32 before
});

test('what is not the total or the day of the paper is not taken for it', () => {
  assert.equal(found('Invoice\nDue date: 2027-01-14\nDate: 2026-12-15\nTotal 5.00').date, '2026-12-15');
  assert.equal(found('Invoice\nTotal $139.64 3 ITEMS').amount, '139.64', 'not 139643');
  assert.equal(found('Invoice\nTotal: see page 2\nDate 5 April 2026').amount, undefined, 'a page is no sum');
  assert.equal(found('Invoice\nTotal: 3 items\nTotal: $12.00').amount, '12.00');
  assert.equal(found('Credit note\nTotal -£640.00').amount, undefined);
  assert.equal(found('Total €1,400.00\nBalance due €1,000.00').amount, undefined);
  assert.equal(found('Invoice\nDate: 03/04/2026\nTotal 80.00').date, undefined);
  assert.equal(found('Invoice\nDate: 03/04/2026\nVAT 8.00\nTotal £80.00').date, '2026-04-03');
  assert.equal(found('Invoice\nBill to\nHarper & Cole Inc.\nTotal 80.00').vendor, undefined, 'that is who pays');
  assert.deepEqual(['ACME TOOLS CORP.', 'Nordlicht Strom GmbH', 'Bergmann Elektro GmbH & Co. KG', 'IBM', 'Meera Textiles Pvt Ltd'].map(shortName), ['Acme Tools', 'Nordlicht Strom', 'Bergmann Elektro', 'IBM', 'Meera Textiles']);
  assert.deepEqual(['12 décembre 2026', '4 de diciembre de 2026', '07-Dec-2026', '2026/12/10', 'yesterday'].map((s) => dateIn(s)), ['2026-12-12', '2026-12-04', '2026-12-07', '2026-12-10', '']);
  assert.deepEqual(['₹1,18,000.00', "CHF 1'299.50", '2 952,00 PLN'].map(money), ['118000.00', '1299.50', '2952.00']);
});

test('with all of it read here, nothing goes to the model, unless the paper may be something else', async () => {
  const rule = parse('Bills ; when file in Downloads about invoice ; rename {date} {vendor} {amount}'), asked = [];
  const reading = new Reading({ once: { data: async (brief) => (asked.push(brief), { fits: false }) } }), given = { name: 'scan', today: '2026-12-20', when: '2026-12-20' };
  const got = await reading.settle(rule, given, `scan\n${papers[0][0]}`, ['date', 'vendor', 'amount']);
  assert.deepEqual([got.values.date, got.values.vendor, got.values.amount, asked.length], ['2026-12-05', 'Brightleaf Studio', '1296.00', 0]);
  const letter = 'Letter\nFrom: Kestrel Hosting Ltd\nDear Lena,\nwe write about\nyour garden and\nmany things.\nThe invoice of last year was wrong. Total 24.00, date 2026-12-01.';
  assert.equal((await reading.settle(rule, given, `letter\n${letter}`, ['date', 'vendor', 'amount'])).fits, false);
  assert.equal(asked.length, 1, 'whether it is one is asked');
});

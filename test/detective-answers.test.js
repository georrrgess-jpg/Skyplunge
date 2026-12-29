'use strict';
// Untouched local query path. These 40 answers are explicit expected values,
// not computed from our parser or a model. No user files or account involved.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { writeXlsx } = require('../src/main/toolkit/sheets');
const { sample } = require('../src/main/detective/read');
const { Room } = require('../src/main/detective/room');
const { local } = require('../src/main/detective/questions');

const csv = (name, s) => ({ name, kind: 'csv', data: Buffer.from(s) });
const groups = [
  [sample(), [
    ['Total amount', 2060], ['Average amount', 2060 / 9], ['Minimum amount', -65], ['Highest amount', 530],
    ['Count distinct customer id', 4], ['Count rows', 9], ['Count rows in 2025', 2], ['Total amount without returns', 2125],
    ['Total amount by region', { North: 755, South: 395, West: 590, East: 320 }],
    ['Total amount by region in 2026 without returns', { North: 530, South: 395, West: 440, East: 320 }],
    ['Top 2 total amount by region', { North: 755, West: 590 }],
    ['Bottom 1 total amount by region', { East: 320 }],
    ['Total amount by month', { '2025-11': 150, '2025-12': 290, '2026-01': 435, '2026-02': 465, '2026-03': 720 }],
    ['Count rows by year', { 2025: 2, 2026: 7 }],
    ['Total amount by type', { Sale: 2125, Return: -65 }],
    ['Average amount by region', { North: 755 / 3, South: 197.5, West: 590 / 3, East: 320 }],
  ]],
  [[{ name: 'Studio.xlsx', kind: 'xlsx', data: writeXlsx([{ name: 'Three projects', rows: [
    ['Start', 'Hours', 'Rate USD', 'Team', 'Code'],
    ['2025-12-05', '6', '40', 'Support', '001'], ['2026-03-01', '3', '65', 'Support', '002'],
    ['2026-03-01', '9', '35', 'Design', '003'], ['2026-04-10', '2', '35', 'Design', '001'],
  ] }]) }], [
    ['Total hours', 20], ['Mean rate', 43.75], ['Sum of hours by team', { Design: 11, Support: 9 }],
    ['Total hours by code', { '001': 8, '002': 3, '003': 9 }],
    ['Maximum rate by team', { Design: 35, Support: 65 }],
    ['How many different code', 3], ['Average hours in 2026', 14 / 3],
    ['Count rows by month', { '2025-12': 1, '2026-03': 2, '2026-04': 1 }],
    ['Minimum rate for 2026', 35], ['Count distinct team in 2025', 1],
  ]],
  [[csv('Feb.csv', 'Product;Cost EUR;Year;Returned\nTea;12,50;2026;No\nMilk;3,15;2026;No\nCoffee;-6,50;2026;Yes'),
    csv('Jan.csv', 'Year;Returned;Cost EUR;Product\n2025;No;16,50;Tea\n2025;Yes;-3,15;Milk')], [
    ['Total cost', 22.5], ['Average cost without returns', 32.15 / 3], ['Total cost in 2026', 9.15],
    ['Total cost by product', { Tea: 29, Coffee: -6.5, Milk: 0 }], ['Count unique product', 3],
    ['Count rows by returned', { Yes: 2, No: 3 }], ['Maximum cost in 2025', 16.5], ['Total cost in 2026 without returns', 15.65],
  ]],
  [[csv('Stock.tsv', 'Depot\tSKU\tWeight kg\tPacks\nLondon\tA\t15\t2\nBerlin\tB\t5\t3\nLondon\tB\t10\t7\nParis\tC\t8\t4\nParis\tC\tunknown\t4\nBerlin\textra\t1\t3\t4')], [
    ['Sum weight by depot', { London: 25, Berlin: 5, Paris: 8 }], ['Total packs', 16],
    ['Count rows by SKU', { A: 1, B: 2, C: 1 }], ['Average weight', 9.5], ['Count rows by depot', { London: 2, Berlin: 1, Paris: 1 }],
    ['Max packs by depot', { London: 7, Berlin: 3, Paris: 4 }],
  ]],
];

test('40 questions with known answers on CSV, TSV, Excel and joined files', async (t) => {
  assert.equal(groups.reduce((n, [, qs]) => n + qs.length, 0), 40);
  for (const [files, checks] of groups) {
    const room = new Room(files);
    try {
      const { report } = await room.ask({ open: true }, t.signal);
      for (const [text, expected] of checks) await t.test(text, async (t) => {
        const plan = local(report, text);
        assert.ok(plan, 'recognized locally');
        const got = await room.ask({ plan }, t.signal);
        if (typeof expected === 'number') assert.ok(Math.abs(got.value - expected) < 1e-9, got.value + ' rather than ' + expected);
        else {
          assert.equal(got.series.length, Object.keys(expected).length);
          for (const [i, { label, result }] of got.series.entries()) {
            assert.ok(Math.abs(result - expected[label]) < 1e-9, label + ' = ' + result);
            if (plan.limit) assert.equal(label, Object.keys(expected)[i]);
          }
        }
        if (/by region/.test(text)) {
          assert.equal(got.joins.length, 1);
          assert.equal(got.joins[0].before.n, 9);
          assert.equal(got.joins[0].after.n, 9);
          assert.equal(got.joins[0].after.total, 2060);
        }
        if (files[0].name === 'Stock.tsv') assert.equal(got.excluded, 2);
      });
    } finally { room.close(); }
  }
});

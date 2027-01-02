'use strict';
// Small things that are wrong beside what was asked for: a price that still stands on another slide, a total that leaves an amount out.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { placesIn } = require('../src/main/office/places');
const { missed } = require('../src/main/office/missed');
const told = require('../src/main/office/slides-told');

test('a number is changed where it stands alone, and not inside of another one', () => {
  for (const [text, find, n, apart] of [['39 euros, before 39.90', '39', 1, ['39.90']], ['1,390 and 39', '39', 1, ['1,390']], ['2039', '39', 0, ['2039']], ['Row 39. Next', '39', 1, []], ['39,90 €', '39', 0, ['39,90']], ['39%, 39-41, (39)', '39', 3, []],
    ['139 euros', '39 euros', 0, ['139 euros']], ['v2 and v20', 'v2', 1, ['20']], ['cat, concat', 'cat', 2, []]]) {
    const got = placesIn(text, find);
    assert.equal(got.at.length, n, text);
    if (find !== 'v2' && find !== '39 euros') assert.deepEqual(got.apart, apart, text);
  }
});

test('a sum that ends above an amount is named with what it leaves out; a right one and one over years are not', () => {
  const letters = (n) => String.fromCharCode(64 + n), sheet = (rows) => missed(rows.map((r) => r.map((c) => (typeof c === 'string' && c.startsWith('=') ? 1 : c))), rows.map((r) => r.map(String)), { top: 1, left: 1, letters });
  const rows = [['Position', 'Amount'], ['Planning', 340], ['Material', 128.5], ['Travel', 96], ['Extra hours', 75], ['Net', '=SUM(B2:B4)'], ['Tax', '=B6*0.2']];
  assert.deepEqual(sheet(rows), [{ at: 'B6', adds: 'B2 to B4', left: [{ at: 'B5', name: 'Extra hours', value: 75 }] }]);
  assert.deepEqual(sheet(rows.map((r) => (r[0] === 'Net' ? ['Net', '=SUM(B2:B5)'] : r))), []);
  assert.deepEqual(sheet([['', 2026], ['A', 3], ['B', 4], ['Sum', '=SUM(B2:B3)']]), [], 'a year above is a heading');
  assert.equal(sheet([['x', 5], ['A', 3], ['B', 4], ['Sum', '=SUM(B2:B3)']])[0].left[0].at, 'B1');
  assert.deepEqual(sheet([['A', 3], ['B', 4], ['Sub', '=SUM(B1:B2)'], ['C', 5], ['D', 6], ['Sub', '=SUM(B4:B5)']]), [], 'two blocks with a sum each');
});

test('what is told of a change on one slide names the slides where the old words still stand, and the notes', () => {
  assert.match(told.told ? told.told('replace', { count: 2, slides: 1, n: 2, notes: 1, still: [3], apart: [] }, { find: '39' }, 'x') : told('replace', { count: 2, slides: 1, n: 2, notes: 1, still: [3], apart: [] }, { find: '39' }, 'x'), /slide 2, 1 of them in the notes\. “39” still stands on slide 3/);
});

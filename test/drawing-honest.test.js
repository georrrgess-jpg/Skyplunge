'use strict';
// What a diagram says must be true: numbers against the right whole, lines that lead where they
// were said to, and pictures that mean what the words mean.
const test = require('node:test');
const assert = require('node:assert/strict');
const { render } = require('../src/main/drawing');
const { widthOf } = require('../src/main/drawing/text');
const { guessPic } = require('../src/main/drawing/pics');

const draw = (head, body, options) => render(head, body.split('\n').filter(Boolean), options);
const said = (made) => made.scene.items.flatMap((it) => it.els.filter((e) => e.t === 'text').map((e) => e.v));
const item = (made, id) => made.scene.items.find((it) => it.id === id);

test('diagrams are set in the typeface of the rest of Bob, and measured in it', () => {
  const made = draw('bar Sales', 'North: 10\nSouth: 20');
  assert.match(made.svg, /font-family="?[^"]*Onest/);
  assert.doesNotMatch(made.svg, /Nunito/);
  // The round face it had before was narrower: 832 for this one.
  assert.ok(Math.abs(widthOf('Quarterly revenue', 100, 600) - 860) < 6, widthOf('Quarterly revenue', 100, 600));
});

test('a goal in the name is the whole: 18 of 24 books are three quarters, not 18 percent', () => {
  const made = draw('progress Goals', 'Read 24 books: 18\nSave $5,000: $2,250\nRun: 72%\nSteps: 8,400');
  assert.ok(said(made).includes('18 of 24') && said(made).includes('$2,250 of $5,000') && said(made).includes('72%'), said(made).join(' | '));
  assert.ok(!said(made).includes('18%'));
  assert.match(made.problems.join(), /Steps.*of how much/, 'a number without a whole is not drawn as a full bar');
  assert.ok(!said(made).includes('100%'));
  assert.ok(said(draw('progress Year', 'Plan 2030: 40')).includes('40%'), 'a year is no goal');
});

test('percentages change in points, and more on time is good news', () => {
  const made = draw('before New process', 'On time: 71% -> 96%\nDelivery time: 9 days -> 4 days\nCost: $10 -> $5');
  assert.ok(said(made).includes('+25 pts'), said(made).join(' | '));
  assert.ok(!said(made).includes('+35%'));
  const { better } = require('../src/main/drawing/page');
  assert.equal(better('On time', 25), true);
  assert.equal(better('Delivery time', 25), false);
  assert.equal(better('Quality', -3), false);
});

test('a line says its highest, lowest and last number, none on top of another', () => {
  const made = draw('line Price, $', 'Jan: 42,580\nFeb: 61,200\nMar: 71,300\nApr: 60,600\nMay: 67,500\nJun: 62,700\nJul: 64,600\nAug: 59,000\nSep: 63,300\nOct: 70,300\nNov: 96,400\nDec: 93,400');
  for (const v of ['96,400', '93,400', '42,580']) assert.ok(said(made).includes(v), v);
  const at = (v) => made.scene.items.find((it) => it.els.some((e) => e.v === v));
  assert.ok(Math.abs(at('96,400').y - at('93,400').y) > 20);
  const dip = draw('line Visitors', 'Mon: 40\nTue: 22\nWed: 35\nThu: 41\nFri: 48');
  assert.ok(item(dip, 'p:dip') && said(dip).includes('22'));
});

test('points that lean together get a line through them, and scattered ones none', () => {
  const lean = draw('scatter Hours and score', 'x: Hours\ny: Score\nA: 2, 55\nB: 4, 62\nC: 5, 70\nD: 6, 68\nE: 8, 81\nF: 9, 85\nG: 10, 92');
  assert.ok(item(lean, 'trend'));
  const loose = draw('scatter Shoe size and score', 'x: Size\ny: Score\nA: 2, 90\nB: 4, 55\nC: 5, 85\nD: 6, 52\nE: 8, 88\nF: 9, 57\nG: 10, 84');
  assert.ok(!item(loose, 'trend'));
  assert.ok(!item(draw('scatter Few', 'x: Hours\ny: Score\nA: 2, 55\nB: 4, 62\nC: 5, 70'), 'trend'), 'three points prove nothing');
});

test('whole numbers stay whole beside a few halves', () => {
  const made = draw('stacked Hours', 'Day: Meetings, Email\nMon: 3, 1.5\nTue: 2, 1\nWed: 5, 2');
  assert.ok(said(made).includes('3') && said(made).includes('1.5') && !said(made).includes('3.0'), said(made).join(' | '));
});

test('the ends of an axis are what was written, not "Low" and "High"', () => {
  const made = draw('matrix Which first', 'x: Not urgent, Urgent\ny: Not important, Important\nTax return: 90, 90\nExercise: 20, 80');
  for (const v of ['Not urgent', 'Urgent', 'Not important', 'Important']) assert.ok(said(made).includes(v), said(made).join(' | '));
  assert.ok(!said(made).includes('Low'));
});

test('a dash between two names is a line without an arrow, and people are no parcels', () => {
  const made = draw('net Who knows whom', 'Anna - Ben: school\nAnna - Cara: work\nBen - Dan\nCara - Eve\nEve - Finn: gym');
  assert.equal(made.scene.items.filter((it) => it.id.startsWith('n:')).length, 6);
  assert.equal(made.scene.items.filter((it) => it.id.startsWith('e:')).length, 5);
  assert.ok(said(made).includes('school') && said(made).includes('gym'));
  for (const it of made.scene.items.filter((q) => q.id.startsWith('e:'))) assert.equal(it.els.length, 1, 'no arrow head');
  assert.ok(!made.scene.items.some((it) => it.els.some((e) => e.t === 'g' && e.pic)), 'no pictures for some of them only');
  // A sentence with a dash in it stays a box.
  assert.equal(draw('flow Day', 'Wake up - early -> Coffee\nCoffee -> Work').scene.items.filter((it) => it.id.startsWith('n:')).length, 3);
});

test('verbs are not taken for the things that share their letters', () => {
  assert.notEqual(guessPic('you press Enter'), 'news');
  assert.notEqual(guessPic('the page starts to load'), 'weight');
  assert.equal(guessPic('It matches'), 'check');
  assert.equal(guessPic('Press and media'), 'news');
  const code = draw('flow FizzBuzz', 'Set i = 1 -> i <= 100?\ni <= 100? yes -> Print Fizz\ni <= 100? no -> End\nPrint Fizz -> i = i + 1\ni = i + 1 -> i <= 100?');
  assert.ok(!code.scene.items.some((it) => it.els.some((e) => e.pic)), 'no printer for a line of a program');
});

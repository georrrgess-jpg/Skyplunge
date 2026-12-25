'use strict';
// What the pages for learning share: formulas, words without marks, the look of a subject and drawings among the words.
const test = require('node:test');
const assert = require('node:assert/strict');
const { subject, figure } = require('../src/main/learn/look');
const { plain, spoken } = require('../src/main/learn/words');

const shape = (n) => (n.text !== undefined ? n.text : `${n.tag}[${n.kids.map(shape).join(' ')}]`);
test('formulas are read as they are written, in plain signs and in those of LaTeX', async () => {
  const { read } = await import('../src/renderer/home/maths.js');
  const is = (f, want) => assert.equal(shape(read(f)), `mrow[${want}]`, f);
  is('x^2 + 3/4', 'msup[x 2] + mfrac[3 4]');
  is('(a+b)/(2c)', 'mfrac[mrow[a + b] mrow[2 c]]');
  is('\\frac{1}{2} \\times 10^{23}', 'mfrac[1 2] × msup[10 23]');
  is('sqrt(b^2-4ac)', 'msqrt[mrow[msup[b 2] − 4 mrow[a c]]]');
  is('H_2O -> H^+', 'msub[H 2] O → msup[H +]');
  is('v = 5 m/s', 'v = 5 mfrac[m s]');
  for (const f of ['((((', '}^_/', '/', '^', '\\frac', '{', '\\', '_'.repeat(50), '('.repeat(400)]) assert.ok(read(f), f);
});
test('for the ear and for plain places nothing of the marks is left', () => {
  assert.equal(plain('Solve $x^2 + 3/4 = 2$ **now**'), 'Solve x² + 3/4 = 2 now');
  assert.equal(plain('From $5 to $10 a day'), 'From $5 to $10 a day');
  assert.equal(plain('$\\frac{a}{b}$ and $H_2O$'), 'a/b and H₂O');
  assert.equal(spoken('$x^2 - 1 = 3/4$'), 'x squared minus 1 equals 3 over 4');
  assert.equal(spoken('The ___ makes energy'), 'The blank makes energy');
});
test('a subject has a colour and a picture, and a drawing never breaks a page', () => {
  assert.equal(subject('Algebra').hue, 'violet');
  assert.equal(subject('Spanish vocabulary').hue, 'pink');
  for (const n of ['', 'Qwxyz', 'Chemistry']) for (const look of ['light', 'dark']) assert.match(subject(n).art[look], /^<svg[^]*<g[^]*<\/svg>$/);
  const f = figure({ kind: 'cycle', title: 'The water cycle', lines: '| Evaporation: the sun warms the sea\n| Rain: it falls\n| Rivers: they run back' });
  assert.ok(f.w > 100 && f.light.includes('Evaporation') && f.dark !== f.light);
  assert.equal(figure({ kind: 'nonsense', lines: ['a'] }), null);
  assert.equal(figure({ kind: 'bar', lines: [] }), null);
  assert.equal(figure(), null);
  const ids = (s) => [...s.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]), [a, b] = [figure({ kind: 'pie', lines: ['A: 1', 'B: 2'] }), figure({ kind: 'pie', lines: ['A: 1', 'B: 2'] })];
  assert.ok(!ids(a.light).some((x) => ids(b.light).includes(x)), 'two drawings do not share the names of their colours');
});

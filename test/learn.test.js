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

test('formulas of chemistry have small numbers, the same ones on the pages and in drawings', async () => {
  const { rich } = await import('../src/renderer/home/maths.js'), { small } = require('../src/main/drawing/text');
  const doc = { createElement: (tag) => ({ tag, kids: [], append(...k) { this.kids.push(...k); } }) };
  const LOW = '₀₁₂₃₄₅₆₇₈₉', HIGH = { 2: '²', 3: '³', '+': '⁺' };
  const flat = (t) => rich(t, { doc }).map((x) => (typeof x === 'string' ? x : [...x.kids.join('')].map((c) => (x.tag === 'sub' ? LOW[c] : HIGH[c])).join(''))).join('');
  for (const [from, to] of [['CO2 and 6H2O', 'CO₂ and 6H₂O'], ['C6H12O6 + 6O2', 'C₆H₁₂O₆ + 6O₂'], ['Ca2+ flows in', 'Ca²⁺ flows in'], ['H2SO4, NaHCO3', 'H₂SO₄, NaHCO₃'], ['H1N1, B2B, PS5, C4 and A4', 'H1N1, B2B, PS5, C4 and A4'], ['in 2024', 'in 2024']]) {
    assert.equal(flat(from), to);
    assert.equal(small(from), to);
  }
});

test('a drawing among words wears the colour of its subject and has nothing darker or lighter than its page', () => {
  const lines = ['Light -> Leaf', 'Water -> Leaf', 'Leaf -> Sugar'], [green, blue] = ['green', 'blue'].map((hue) => figure({ kind: 'flow', lines, hue }));
  assert.notEqual(green.light, blue.light);
  for (const f of [green, blue]) assert.ok(!f.light.includes('#33275a') && !f.dark.includes('#efedf8'), 'no dark pills on white and no white ones on the dark');
  const css = require('fs').readFileSync(require('path').join(__dirname, '../src/renderer/home/learn.css'), 'utf8'), { makeTheme } = require('../src/main/drawing/theme');
  const ground = [...css.matchAll(/--figure: (#[0-9a-f]+)/g)].map((m) => m[1]);
  assert.deepEqual(ground.map((c) => (c.length === 4 ? `#${[...c.slice(1)].map((x) => x + x).join('')}` : c)), [makeTheme({ dark: true, quiet: 'green' }).paper, makeTheme({ quiet: 'green' }).paper], 'the plate below it is the paper it was drawn for');
});

test('a place to fill in is a box and no question', () => {
  const [open, asked] = ['2 ?', 'Is it hot?'].map((label) => figure({ kind: 'flow', lines: [`Read -> ${label}`, `${label} -> Check`] }).light);
  assert.ok(open.length !== asked.length && !/<path d="M0 -[\d.]+L[\d.]+ 0L0/.test(open));
});

test('the numbers beside a chart can be read in the narrow column of a worksheet', () => {
  for (const kind of ['line', 'area', 'bar', 'stacked']) {
    const lines = kind === 'stacked' ? ['| | A | B', '| Mon | 4 | 5', '| Tue | 6 | 7'] : ['0 s: 0', '1 s: 15', '2 s: 20', '3 s: 15', '4 s: 0'], f = figure({ kind, lines });
    const least = Math.min(...[...f.light.matchAll(/font-size="([\d.]+)"/g)].map((m) => +m[1]));
    assert.ok((least * 408) / f.w >= 10.5, `${kind}: ${((least * 408) / f.w).toFixed(1)} px of ${f.w}`);
  }
});

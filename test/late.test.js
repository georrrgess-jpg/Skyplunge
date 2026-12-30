'use strict';
// What is only read when it is needed (src/main/late.js) works as if it had been there all along, and Bob starts without it.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { late, LateMap } = require('../src/main/late');
const MAIN = path.join(__dirname, '../src/main');

test('a file is read at the first call and only once, also for a class', () => {
  let read = 0;
  const { twice, Box } = late(() => (read++, { twice: (n) => n * 2, Box: class { constructor(n) { this.n = n; } } }));
  assert.equal(read, 0);
  assert.equal(twice(4), 8);
  assert.equal(new Box(3).n, 3);
  assert.equal(read, 1);
});

test('a late map knows its keys without reading, and reads what is asked for', () => {
  const read = [], m = new LateMap({ a: () => (read.push('a'), 1), b: () => (read.push('b'), 2) });
  assert.ok(m.has('a') && !m.has('c') && m.size === 2);
  assert.deepEqual([...m.keys()], ['a', 'b']);
  assert.deepEqual(read, []);
  assert.equal(m.get('a') + m.get('a'), 2);
  assert.deepEqual(read, ['a']);
  m.set('c', 3);
  assert.deepEqual([...m], [['a', 1], ['b', 2], ['c', 3]]);
  m.delete('c'); m.delete('b');
  assert.deepEqual([...m.keys()], ['a']);
});

test('only functions and classes are taken late, and all of them are there', () => {
  const files = fs.readdirSync(MAIN, { recursive: true }).filter((f) => f.endsWith('.js') && f !== 'late.js');
  let seen = 0;
  for (const f of files) {
    const text = fs.readFileSync(path.join(MAIN, f), 'utf8');
    for (const [, taken, whole, from] of text.matchAll(/(?:\{([^{}]*)\}|(\w+)) = late\(\(\) => require\('([^']+)'\)\)/g)) {
      const there = require(path.resolve(MAIN, path.dirname(f), from));
      const names = taken ? taken.split(',').map((n) => n.split(':')[0].trim()).filter(Boolean) : [...text.replace(/'[^'\n]*'/g, "''").matchAll(new RegExp(`(?<![\\w'/$-]|(?<!\\.\\.)\\.)${whole}\\.(\\w+)`, 'g'))].map((m) => m[1]);
      if (whole) for (const [, more] of text.matchAll(new RegExp(`\\{([^{}]*)\\} = ${whole}[;,]`, 'g'))) names.push(...more.split(',').map((n) => n.split(':')[0].trim()).filter(Boolean));
      assert.ok(names.length, `${f}: ${from}`);
      for (const n of names) assert.equal(typeof there[n], 'function', `${f} takes ${n} from ${from}`);
      if (taken) for (const n of taken.split(',').map((x) => x.split(':').at(-1).trim()).filter(Boolean)) assert.doesNotMatch(text, new RegExp(`instanceof ${n}\\b|(?<![\\w.])${n}\\.[A-Za-z]`), `${f}: ${n} is asked for more than a call`);
      seen++;
    }
  }
  assert.ok(seen > 5);
});

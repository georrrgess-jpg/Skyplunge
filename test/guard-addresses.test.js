'use strict';
// Addresses that must be warned about, and ordinary ones that must not, side by side: a check that only counts
// one of the two gets better by getting worse. "node test/guard-addresses.test.js --count" prints the totals.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { check } = require('../src/main/guard/check');
const { read } = require('../src/main/guard/read');
const table = require('./guard-addresses.json');

function level([url, how]) {
  if (!how) return check(read(url)?.data || {}).level;
  return check({ url, password: how.includes('p'), card: how.includes('c'), signin: how.includes('m'), text: how.includes('m') ? 'Sign in\nNext' : '' }).level;
}
const all = (side) => Object.values(table[side]).flat();
if (process.argv.includes('--count')) {
  for (const side of ['fake', 'real']) {
    const n = [0, 0, 0];
    for (const row of all(side)) n[level(row)]++;
    console.log(`${side}: nothing ${n[0]}, second look ${n[1]}, stop ${n[2]}, of ${all(side).length}`);
    if (process.argv.includes('--names')) console.log(all(side).filter((r) => !!level(r) === (side === 'real')).map((r) => r.join('  ')).join('\n'));
  }
} else {
  test('there are enough addresses of both kinds', () => {
    assert.ok(all('fake').length >= 60 && all('real').length >= 100, `${all('fake').length} and ${all('real').length}`);
  });
  for (const [kind, rows] of Object.entries(table.fake)) {
    test(`warned about: ${kind}`, () => assert.deepEqual(rows.filter((r) => !level(r)), []));
  }
  for (const [kind, rows] of Object.entries(table.real)) {
    test(`left alone: ${kind}`, () => assert.deepEqual(rows.filter(level), []));
  }
}

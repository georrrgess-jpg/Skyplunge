'use strict';
// Spoken predictions should keep the uncertainty of the fit without losing a minute to rounding.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Pace } = require('../src/main/crew/pace');
const { estimate, spoken } = require('../src/main/crew/times');
const { played, judge, add } = require('./times-bench');

test('both endpoints are rounded out, even where units change or the middle is rounded', () => {
  for (const s of [0.8, 1, 5, 9, 10, 16, 29, 41, 54, 55, 59, 60, 77, 89, 90, 105, 119, 120, 150, 180, 299, 900]) {
    for (const spread of [1.05, 1.2, 1.5, 2, 3.5]) {
      const mid = s * 1000, from = mid / spread, to = mid * spread, w = spoken({ from, to, mid });
      assert.ok(w.from <= from && w.to >= to, JSON.stringify({ from, to, w }));
    }
  }
  for (const [lo, hi, text, a, b] of [
    [3.8, 7.1, '3 to 8 seconds', 3, 8],
    [18.5, 96, '18 to 100 seconds', 18, 100],
    [59, 147, '50 seconds to 2 and a half minutes', 50, 150],
    [154, 298, '2 and a half minutes to 5 minutes', 150, 300],
    [191, 340, '3 to 6 minutes', 180, 360],
  ]) {
    const w = spoken({ from: lo * 1000, to: hi * 1000, mid: Math.sqrt(lo * hi) * 1000 });
    assert.deepEqual(w, { text, from: a * 1000, to: b * 1000 });
  }
});

test('a shared slowdown moves the time prediction but not the price or the saved format', () => {
  const pace = new Pace();
  for (let i = 0; i < 40; i++) {
    for (const kind of ['web', 'research', 'writing']) pace.learn(kind, i < 32 ? 20000 : 40000, { usd: 0.05 });
  }
  const saved = JSON.parse(JSON.stringify(pace.kept)), reloaded = new Pace(saved);
  const current = estimate(pace, { kind: 'web' }), previous = estimate(reloaded, { kind: 'web' });
  assert.ok(current.ms.mid > previous.ms.mid);
  assert.deepEqual(current.cents, previous.cents);
  assert.deepEqual(saved.web.at(-1), [40, 5, '', '']);
  pace.forget();
  assert.deepEqual(pace.all(), []);
  assert.deepEqual(pace.recent, []);
  assert.equal(estimate(pace, { kind: 'web' }), null);
});

test('on fresh job histories narrower ranges still cover nine out of ten, with the same warm-up', () => {
  const runs = Array.from({ length: 12 }, (_, i) => judge(played(50001 + i, 240)));
  const { said, within, silent, widths } = add(runs);
  assert.equal(silent, runs.length * 8 * 3); // eight kinds of jobs, and the first three of each say nothing
  assert.ok(within / said >= 0.9, within / said);
  assert.ok(widths.sort((a, b) => a - b)[said >> 1] < 6);
});

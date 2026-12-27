'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { costPeriods } = require('../src/main/cost-periods');

test('local periods include today and exclude future entries, even across year and month boundaries', () => {
  const days = {
    '2025-12-01':21, '2025-12-02':3, '2025-12-03':1,
    '2025-12-19':99, '2025-12-20':5, '2025-12-26':2, '2025-12-27':3, '2025-12-31':2,
    '2026-01-01':4, '2026-01-02':3, '2026-01-03':77,
  };
  const kinds = Object.fromEntries(Object.entries(days).map(([day, usd]) => [day, { speak:usd }]));
  const saved = { days, kinds }, before = structuredClone(saved);
  const p = costPeriods(saved, new Date(2026, 0, 2, 0, 0));
  assert.equal(p.today, 3);
  assert.equal(p.month, 7);
  assert.deepEqual(p.days.map((d) => d.usd), [3, 0, 0, 0, 2, 4, 3]);
  assert.deepEqual(p.categories.week, [{ kind:'speak', usd:12 }]);
  assert.deepEqual(p.days[0], { day:'2025-12-27', usd:3, rows:[{ kind:'speak', usd:3 }] });
  const { today, week, month } = p.prior;
  assert.deepEqual([today.from, today.through, today.usd], ['2026-01-01', '2026-01-01', 4]);
  assert.deepEqual([week.from, week.through, week.usd], ['2025-12-20', '2025-12-26', 7]);
  assert.deepEqual([month.from, month.through, month.usd], ['2025-12-01', '2025-12-02', 24]);
  assert.deepEqual(today.driver, { kind:'speak', delta:-1 });
  assert.deepEqual(week.driver, { kind:'speak', delta:5 });
  assert.deepEqual(month.driver, { kind:'speak', delta:-17 });
  assert.deepEqual(saved, before);
});

test('a prior month stops on its last calendar day, and local weeks do not skip or repeat a day with DST', () => {
  for (const [year, last] of [[2024,29],[2025,28]]) {
    const p = costPeriods({ days:{ [year + '-02-' + last]:1, [year + '-03-01']:3 } }, new Date(year, 2, 31));
    assert.equal(p.prior.month.through, year + '-02-' + last);
    assert.equal(p.prior.month.usd, 1);
    assert.equal(p.month, 3);
  }
  for (const [month, text, end] of [[2, '03', 10], [10, '11', 6]]) {
    const dates = Array.from({ length:7 }, (_, i) => end + i === 6 ? '2026-10-31' : '2026-' + text + '-' + String(end - 6 + i).padStart(2, '0'));
    for (const hour of [0,23]) {
      const p = costPeriods({}, new Date(2026, month, end, hour));
      assert.deepEqual(p.days.map((d) => d.day), dates);
      assert.deepEqual(p.categories.today, []);
      assert.equal(p.prior.week.usd, 0);
      assert.equal(p.prior.week.driver, undefined);
    }
  }
});

test('largest category movement follows the sign of the change and is omitted for incomplete receipts', () => {
  const at = new Date(2026, 3, 2), prior = '2026-04-01', now = '2026-04-02';
  const saved = { days:{ [prior]:10, [now]:12 }, kinds:{ [prior]:{ think:10 }, [now]:{ think:2, search:4, speak:6 } } };
  assert.deepEqual(costPeriods(saved, at).prior.today.driver, { kind:'speak', delta:6 });
  saved.kinds[prior] = { think:9 };
  const p = costPeriods(saved, at);
  assert.deepEqual(p.prior.today.rows, [{ kind:'think', usd:9 }, { kind:'other', usd:1 }]);
  assert.equal(p.prior.today.driver, undefined, 'the missing attribution could change the result');
  delete saved.kinds[now];
  assert.deepEqual(costPeriods(saved, at).categories.today, [{ kind:'other', usd:12 }]);
});

test('only known numeric receipt categories reach Home and the totals cannot double count overspecified records', () => {
  const p = costPeriods({
    days:{ '2026-04-01':1, '2026-04-02':4, '2026-04-03':1e-7, '2026-04-04':Infinity, '2026-04-05':'bad' },
    kinds:{
      '2026-04-01':{ think:4, search:1 },
      '2026-04-02':{ speak:1, 'private text':3, picture:'3', listen:NaN },
      '2026-04-04':{ search:100 },
    },
  }, new Date(2026, 3, 5));
  assert.deepEqual(p.categories.month, [{ kind:'other', usd:4.0000001 }, { kind:'speak', usd:1 }]);
  assert.equal(p.month, 5.0000001);
  assert.equal(p.today, 0);
  assert.equal(JSON.stringify(p).includes('private text'), false);
});

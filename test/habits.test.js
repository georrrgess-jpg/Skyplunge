'use strict';
// What Bob finds out by himself about how he is used, to save money.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Habits, KNOWN, TRIES, LOOK_AGAIN, REST } = require('../src/main/habits');
const { Thrift, TERRA } = require('../src/main/thrift');

const HOUR = 3600e3, MINUTE = 60e3;
const morning = new Date(2026, 11, 1, 8).getTime();
const kept = (values = {}) => ({ values, get: (k) => values[k], set: (patch) => Object.assign(values, patch) });

/** Replies one after the other, at whatever speed he picks. @returns the speeds */
function replies(h, times, n) {
  return Array.from({ length: n }, () => {
    const tier = h.hurry('job') ? 'fast' : 'standard';
    h.took('job', tier === 'fast' ? 'fast' : 'default', times[tier]);
    return tier;
  });
}
const dear = (list) => list.filter((t) => t === 'fast').length;

test('the dear speed is never bought where the standard one is quick', () => {
  assert.equal(dear(replies(new Habits(kept()), { standard: 1200, fast: 500 }, 100)), 0);
});

test('where the standard speed is slow and the dear one clearly quicker, he pays for it, and keeps looking whether he still has to', () => {
  const h = new Habits(kept()), list = replies(h, { standard: 4000, fast: 1200 }, KNOWN + TRIES + 30);
  assert.equal(dear(list.slice(0, KNOWN)), 0);
  assert.equal(dear(list.slice(KNOWN, KNOWN + TRIES)), TRIES);
  assert.ok(h.lanes.job.worth);
  assert.ok(list.slice(KNOWN + TRIES).includes('standard'), 'now and then the cheap one is tried');
  assert.ok(!h.hurry('talk'), 'what answers in words has times of its own');
  const later = replies(h, { standard: 900, fast: 700 }, 3 * LOOK_AGAIN);
  assert.equal(dear(later.slice(-LOOK_AGAIN / 2)), 0, 'the line has got better, so back to the cheap one');
});

test('where the dear speed is no quicker, he stops paying for it, for a good while', () => {
  const h = new Habits(kept()), list = replies(h, { standard: 4000, fast: 3600 }, KNOWN + TRIES + REST - 1);
  assert.equal(dear(list), TRIES);
  assert.ok(!h.lanes.job.worth);
});

test('the pace that is meant to be fast stays fast, and only Smart decides by itself', () => {
  const by = (pace) => {
    const t = new Thrift({ pace: () => pace }, () => morning);
    for (let i = 0; i < 20; i++) t.heard({ asked: 'open the budget', tier: 'default', ms: 9000, lane: 'job' });
    return t.pick({ asked: 'open the budget', stuck: 0, lane: 'job' }).tier;
  };
  assert.equal(by({ effort: 'none', tier: 'fast' }), 'fast');
  assert.equal(by({ effort: 'none', tier: 'default' }), 'default');
  assert.equal(by({ effort: 'none', tier: 'default', adapts: true }), 'fast');
  const t = new Thrift({ pace: () => ({ effort: 'none', tier: 'default', adapts: true }) }, () => morning);
  assert.equal(t.pick({ asked: 'open the budget', stuck: 0, lane: 'job' }).tier, 'default');
});

test('what he has found out is there again after a restart, and holds nothing that was said', () => {
  const settings = kept(), t = new Thrift({ ...settings, pace: () => ({ effort: 'none', tier: 'default', adapts: true }) }, () => morning);
  for (let i = 0; i < 8; i++) t.heard({ asked: 'open the budget', tier: t.pick({ asked: 'open the budget', stuck: 0, lane: 'job' }).tier, ms: i < 4 ? 5000 : 900, lane: 'job' });
  t.ledger.turns = 3;
  t.end('open the secret budget');
  assert.doesNotMatch(JSON.stringify(settings.values), /secret|budget/);
  const h = new Habits(settings);
  assert.ok(h.hurry('job'));
  assert.ok(h.goesOn.open > 0.4);
  assert.deepEqual(new Habits(kept({ habits: { quick: 7, goesOn: null, day: { from: 'x' } } })).day, {}, 'a broken file does no harm');
});

test('after a day with several sittings the instructions are kept for half a day at once, and otherwise for half an hour', () => {
  let now = morning;
  const h = new Habits(kept(), () => now), at = (day, hour) => ((now = morning + day * 24 * HOUR + hour * HOUR), h.used());
  assert.equal(h.lifetime(), '', 'the first day tells nothing yet');
  for (const hour of [0, 1, 3, 6, 9]) at(0, hour);
  now = morning + 24 * HOUR;
  assert.equal(h.lifetime(), '12h');
  at(1, 0);
  now += 10 * MINUTE;
  assert.equal(h.lifetime(), '12h');
  now = morning + 48 * HOUR; // yesterday he was needed once
  assert.equal(h.lifetime(), '30m');
  at(2, 0);
  at(2, 1);
  now = morning + 50 * HOUR;
  assert.equal(h.lifetime(), '12h', 'a busier day than the last');
  now = morning + 58 * HOUR;
  assert.equal(h.lifetime(), '30m', 'too late in the day for that');
  const t = new Thrift({ ...kept({ habits: { day: { from: morning, times: 5 } } }), pace: () => ({ effort: 'none', tier: 'default' }) }, () => morning + 24 * HOUR);
  assert.deepEqual(t.opening('x', TERRA).content[0].prompt_cache_breakpoint, { mode: 'explicit', ttl: '12h' });
});

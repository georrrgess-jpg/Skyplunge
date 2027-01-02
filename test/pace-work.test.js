'use strict';
// How much he does for one sentence, counted and not timed, so that it says the same on every PC: how often the parts are asked about it, and
// what goes to the model early. What a user waits for in ms is in pace-bench.js, which has limits as well.
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone, sleep } = require('./all-parts');
const { SAY, HELD, SEVERAL } = require('./pace-bench');

const ROUNDS = 5; // how often all parts together may be asked about one sentence; it was 9 in 9.2

test('the parts are not asked the same thing again after he has waited', async (t) => {
  t.mock.method(console, 'error', () => {});
  const rounds = [], after = [];
  for (const text of HELD) {
    const { talk } = await everyone(t, { budget: 100, real: true });
    let calls = 0;
    for (const s of talk.skills) {
      const { match } = s;
      s.match = function (...a) { calls++; return match.apply(this, a); };
    }
    const { begin } = talk;
    let sure = 0;
    talk.begin = function (...a) { sure = calls; return begin.apply(this, a); };
    talk.lastTalk = Date.now();
    talk.speechStart();
    talk.sounded({ quiet: 0, held: 0, bends: 0, sinks: 0 });
    talk.speechEnd(true);
    calls = 0;
    talk.onFinal(text);
    for (let i = 0; i < 400 && !sure; i++) await sleep(5);
    await sleep(5);
    rounds.push(calls / talk.skills.length);
    after.push((calls - sure) / talk.skills.length);
    talk.end();
  }
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
  t.diagnostic(`rounds: ${rounds.map((x) => x.toFixed(1)).join(' ')}; of these after he was sure: ${after.map((x) => x.toFixed(1)).join(' ')}`);
  assert.ok(mean(rounds) < ROUNDS, String(mean(rounds)));
  assert.ok(mean(after) < 1.2, String(mean(after)));
});

test('of several wishes in one, no piece is asked about again by everybody who reads the sentence', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const text of SEVERAL) {
    const { talk } = await everyone(t, { budget: 100, real: true }), { skillFor } = talk, asked = new Map();
    talk.skillFor = function (p, about) {
      if (p !== text && !this.passing) { const key = `${about?.brief ? 'brief ' : ''}${p}`; asked.set(key, (asked.get(key) || 0) + 1); }
      return skillFor.call(this, p, about);
    };
    talk.lastTalk = Date.now();
    talk.speechStart();
    talk.sounded({ quiet: 0, held: 0, bends: 0, sinks: 0 });
    talk.speechEnd(true);
    talk.onFinal(text);
    talk.skillFor = skillFor;
    const often = [...asked].filter(([, n]) => n > 2);
    t.diagnostic([...asked].map(([p, n]) => `${n} ${p.slice(0, 50)}`).join(' | '));
    assert.deepEqual(often, [], 'asked about more than twice');
    talk.end();
  }
});

test('for somebody who talks straight on, the model is asked while he still waits, and with exactly what it is asked then', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const text of [...SAY.question, ...SAY.work]) {
    let b, held = null;
    // On a busy PC the short wait can be over before he has got to it. Then there is nothing to see, and it is said again.
    for (let i = 0; i < 4 && !held; i++) {
      b?.talk.end();
      b = await everyone(t, { budget: 100, real: true });
      const { talk } = b, { waitForMore } = talk;
      talk.waitForMore = function (what) { held = what; return waitForMore.call(this, what, 60e3); }; // until it is seen below what he has begun
      talk.stops.often = 0;
      talk.weigh(() => (talk.knownAs(text), talk.personal(text)));
      talk.foresee(text);
      talk.lastTalk = Date.now();
      talk.speechStart();
      talk.sounded({ quiet: 0, held: 0, bends: 0, sinks: 0 });
      talk.speechEnd(true);
      talk.onFinal(text);
    }
    const { talk } = b, sent = () => b.requests.length + b.asides.length;
    assert.ok(held, text);
    for (let i = 0; i < 1000 && !sent(); i++) await sleep(5);
    assert.equal(sent(), 1, text);
    assert.ok(talk.held, 'he still waits');
    talk.noMore(held);
    for (let i = 0; i < 1000 && !talk.head.told.used; i++) await sleep(5);
    await sleep(40);
    assert.deepEqual(talk.head.told, { early: 1, used: 1, vain: 0 }, text);
    talk.end();
  }
});

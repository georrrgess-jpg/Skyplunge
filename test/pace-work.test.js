'use strict';
// How much he does for one sentence, counted and not timed, so that it says the same on every PC: how often the parts are asked about it, and
// what goes to the model early. What a user waits for in ms is in pace-bench.js, which has limits as well.
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone, sleep } = require('./all-parts');
const { SAY, HELD } = require('./pace-bench');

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

test('for somebody who talks straight on, the model is asked while he still waits, and with exactly what it is asked then', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const text of [...SAY.question, ...SAY.work]) {
    const b = await everyone(t, { budget: 100, real: true }), { talk } = b;
    talk.stops.often = 0;
    talk.weigh(() => (talk.knownAs(text), talk.personal(text)));
    talk.foresee(text);
    talk.lastTalk = Date.now();
    talk.speechStart();
    talk.sounded({ quiet: 0, held: 0, bends: 0, sinks: 0 });
    talk.speechEnd(true);
    talk.onFinal(text);
    for (let i = 0; i < 400 && (talk.held || !(b.requests.length + b.asides.length)); i++) await sleep(5);
    await sleep(40);
    assert.deepEqual(talk.head.told, { early: 1, used: 1, vain: 0 }, text);
    talk.end();
  }
});

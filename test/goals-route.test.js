'use strict';
// Who gets a sentence, with every part of Bob listening: large wishes become goals, and all others go where they went before there
// were goals, also with three of them open. `before` is the same Bob without that part.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');
const { LARGE, LARGE_FRESH, SMALL, SMALL_FRESH } = require('./goals-sentences');
const example = require('./goals-example');

const text = (x) => (Array.isArray(x) ? x[0] : x);
/** Who takes it, by looking only: the ways of a sentence in session.js, without anything being done. */
function who({ talk, ctx }, said) {
  const { direct } = require('../src/main/daily/common'), { all } = require('../src/main/sense/covers');
  const daily = all(said, (t) => direct(talk, t, 'typed'));
  if (daily) { const [name] = Object.entries(talk.daily).find(([, s]) => s.match(said, { wasAsked: talk.asked, direct: 'typed' })) || ['desktop']; return `daily ${name}`; }
  const first = talk.skillsFor(said, { spoken: false, direct: 'typed' }).next().value;
  return first ? `skill ${first.by || first.part || ''}` : ctx.parts.craft?.craft?.wanted?.(said) ? 'craft' : 'the rest';
}

test('large wishes become goals, and small ones go where they went, with and without goals open', async (t) => {
  // On the day of the example, as “by the end of the year” is no large thing on New Year’s Eve.
  const b = await everyone(t, { without: ['goals'] }), goals = (b.parts.goals = require('../src/main/parts/goals')(b.ctx, { now: () => example.NOW })), { store } = goals.inside, own = b.talk.daily.goals, at = b.talk.skills.indexOf(own);
  const missed = [...LARGE, ...LARGE_FRESH].map(text).filter((s) => who(b, s) !== 'daily goals');
  assert.deepEqual(missed, []);
  // The same Bob without it.
  const small = [...SMALL, ...SMALL_FRESH].map(text), { goals: _, ...rest } = b.talk.daily, both = b.talk.daily, skills = b.talk.skills.slice();
  b.talk.daily = rest;
  b.talk.skills.splice(at, 1);
  const before = small.map((s) => who(b, s));
  b.talk.daily = both;
  b.talk.skills.splice(0, b.talk.skills.length, ...skills);
  assert.equal(at >= 0, true);
  const now = small.map((s) => who(b, s));
  assert.deepEqual(now.map((w, n) => [small[n], w]).filter(([, w], n) => w !== before[n]), []);
  for (const g of example.goals) store.add({ ...structuredClone(g) });
  assert.equal(store.list().length, 3);
  const open = small.map((s) => who(b, s));
  assert.deepEqual(open.map((w, n) => [small[n], w]).filter(([, w], n) => w !== before[n]), []);
});

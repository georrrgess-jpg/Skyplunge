'use strict';
// What ten tasks in somebody's own code take, before and now:  node test/projects/bench.js
// "Now" is measured: every task is really carried out on a pretend project with real git and real node, with answers of the
// model that are written down, and what went to it is counted. "Before" is estimated from the steps in ./tasks.js.
require('../own-home');
const { INSTRUCTIONS } = require('../../src/main/prompt');
const { TASKS } = require('./tasks');
const { perform } = require('./desk');

const PICTURE = 1100, GUIDE = 90; // tokens: a full picture; the lines about VS Code that go along once
const tokens = (letters) => Math.round(letters / 4);

/** @returns [{ name, before: { turns, tokens }, now: { turns, tokens, questions, ms } }] */
async function measure() {
  const rows = [], log = console.error;
  for (const task of TASKS) {
    const after = [], t = { after: (f) => after.push(f), mock: null };
    try {
      const r = await perform(t, task), { turns, pictures, letters } = task.before;
      rows.push({ name: task.name, before: { turns, tokens: turns * tokens(INSTRUCTIONS.length) + pictures * PICTURE + GUIDE + tokens(letters) }, now: { turns: r.turns, tokens: tokens(r.letters), questions: r.questions.length, ms: r.ms } });
    } finally { for (const f of after.reverse()) await f(); }
  }
  console.error = log;
  return rows;
}

function table(rows) {
  const n = (x) => x.toLocaleString('en-US'), sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  return ['| Task | Before: turns (est.) | Before: tokens (est.) | Now: turns (measured) | Now: tokens (letters/4) | Questions | Seconds here |', '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...rows.map((r) => `| ${r.name} | ${r.before.turns} | ${n(r.before.tokens)} | ${r.now.turns} | ${n(r.now.tokens)} | ${r.now.questions} | ${(r.now.ms / 1000).toFixed(1)} |`),
    `| **All ten** | **${sum((r) => r.before.turns)}** | **${n(sum((r) => r.before.tokens))}** | **${sum((r) => r.now.turns)}** | **${n(sum((r) => r.now.tokens))}** | ${sum((r) => r.now.questions)} | ${(sum((r) => r.now.ms) / 1000).toFixed(1)} |`].join('\n');
}

if (require.main === module) measure().then((rows) => { console.log(table(rows)); process.exit(0); }, (e) => { console.error(e); process.exit(1); });
module.exports = { measure, table };

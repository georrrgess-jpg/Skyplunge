'use strict';
// How well Bob knows which earlier task is meant: node test/recall-bench.js [-v]
// Two numbers count, and the second one more: what was recognised of what it should be, and what was wrongly taken for something earlier.
const { NOW, JOBS, MEANT, NOT, LATER = [], LATER_NOT = [], LAST = [], LAST_NOT = [] } = require('./recall-world');
const { picture } = require('../src/main/recall/picture');
const { recognise } = require('../src/main/recall/match');

/** @returns { right, wrong: taken for another task, missed, faults: [line] } */
function run(meant = MEANT, not = NOT) {
  const tasks = picture({ jobs: JOBS }), out = { right: 0, wrong: 0, missed: 0, of: meant.length, falsely: 0, mentioned: 0, not: not.length, faults: [], ms: 0 }, from = process.hrtime.bigint();
  const tell = (r) => (r ? `${r.how} ${(r.tasks || [r.task]).map((t) => t?.id).join(', ')}` : 'nothing');
  for (const [text, how, which] of meant) {
    const got = recognise(text, tasks, { now: NOW });
    const fine = how === 'open ones' ? got?.how === 'unfinished' : how === 'which' ? got?.how === 'which' && [...got.tasks.map((t) => t.id)].sort().join() === [...which].sort().join() : got?.how === how && got.task.id === which;
    if (fine) out.right++;
    else if (!got || got.how === 'which') out.missed++; // it costs a question, or the model finds out
    else out.wrong++;
    if (!fine) out.faults.push(`“${text}” should be ${how} ${which}, is ${tell(got)}`);
  }
  for (const text of not) {
    const got = recognise(text, tasks, { now: NOW });
    if (!got) continue;
    if (got.how === 'like') out.mentioned++;
    else out.falsely++;
    out.faults.push(`“${text}” is nothing earlier, but was taken for ${tell(got)}`);
  }
  out.ms = Number(process.hrtime.bigint() - from) / 1e6 / (meant.length + not.length);
  return out;
}

if (require.main === module) {
  for (const [name, a, b] of [['The sentences it was built with', MEANT, NOT], ['Sentences written afterwards', LATER, LATER_NOT], ['And a third lot', LAST, LAST_NOT]]) {
    if (!a.length) continue;
    const r = run(a, b);
    console.log(`${name}: ${r.right} of ${r.of} recognised, ${r.missed} missed or asked about, ${r.wrong} taken for another; ${r.falsely} of ${r.not} wrongly taken for something earlier, ${r.mentioned} mentioned for nothing. ${r.ms.toFixed(2)} ms each.`);
    if (process.argv.includes('-v')) r.faults.forEach((f) => console.log(`  ${f}`));
  }
}
module.exports = { run };

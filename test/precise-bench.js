'use strict';
// Counts how often the right thing is hit the first time on awkward screens, what else is set off, and how many clicks were for
// nothing: node test/precise-bench.js [words]
const { cases, play } = require('./precise-world');

(async () => {
  const only = process.argv[2] && new RegExp(process.argv[2], 'i'), sums = {}, after = [], blank = () => ({ all: 0, hit: 0, wrong: 0, missed: 0, held: 0, needless: 0 });
  for (const c of cases.filter((k) => !only || only.test(`${k.group}: ${k.name}`))) {
    const at = performance.now(), r = await play({ after: (fn) => after.push(fn) }, c).catch((e) => ({ hit: false, wrong: false, missed: true, hits: [], log: [], broke: e }));
    const sum = (sums[c.group] ||= blank());
    sum.all++;
    for (const k of ['hit', 'wrong', 'missed', 'needless']) sum[k] += Number(r[k] || 0);
    sum.held += r.missed && r.held; // he said what is there instead, at the price of a request
    console.log(`${r.hit ? (r.needless ? 'spare ' : 'hit   ') : r.wrong ? 'WRONG ' : r.held ? 'held  ' : 'missed'} ${c.group}: ${c.name} (${Math.round(performance.now() - at)} ms)${r.hit && !r.needless && !only ? '' : `\n         set off [${r.hits.join(', ')}], sent [${r.log.join(', ')}]`}${r.broke ? `\n${r.broke.stack}` : ''}`);
    if (only && r.told) console.log(`         told ${r.told.slice(0, 1500)}`);
  }
  const total = Object.values(sums).reduce((a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] + b[k]])), blank());
  for (const [k, s] of [...Object.entries(sums), ['ALL', total]]) console.log(`${k.padEnd(16)} ${String(s.hit).padStart(3)} of ${String(s.all).padStart(3)} right the first time, ${s.wrong} wrong, ${s.missed} missed (${s.held} of them told), ${s.needless} needless clicks`);
  after.forEach((fn) => fn());
  process.exit(0);
})();

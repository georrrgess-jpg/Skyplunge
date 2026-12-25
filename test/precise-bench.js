'use strict';
// Counts how often the right thing is hit the first time on awkward screens: node test/precise-bench.js [words]
const { cases, play } = require('./precise-world');

(async () => {
  const only = process.argv[2] && new RegExp(process.argv[2], 'i'), sums = {}, after = [];
  for (const c of cases.filter((k) => !only || only.test(`${k.group}: ${k.name}`))) {
    const at = performance.now(), r = await play({ after: (fn) => after.push(fn) }, c).catch((e) => ({ hit: false, wrong: false, hits: [], log: [], broke: e }));
    const sum = (sums[c.group] ||= { all: 0, hit: 0, wrong: 0 });
    sum.all++;
    sum.hit += r.hit;
    sum.wrong += r.wrong;
    console.log(`${r.hit ? 'hit   ' : r.wrong ? 'WRONG ' : 'missed'} ${c.group}: ${c.name} (${Math.round(performance.now() - at)} ms)${r.hit && !only ? '' : `\n         set off [${r.hits.join(', ')}], sent [${r.log.join(', ')}]`}${r.broke ? `\n${r.broke.stack}` : ''}`);
    if (only && r.told) console.log(`         told ${r.told.slice(0, 1500)}`);
  }
  const total = Object.values(sums).reduce((a, b) => ({ all: a.all + b.all, hit: a.hit + b.hit, wrong: a.wrong + b.wrong }));
  for (const [k, s] of [...Object.entries(sums), ['ALL', total]]) console.log(`${k.padEnd(12)} ${s.hit} of ${s.all} right the first time, ${s.wrong} wrong`);
  after.forEach((fn) => fn());
  process.exit(0);
})();

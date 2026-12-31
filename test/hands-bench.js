'use strict';
// Counts how often Bob's hands do what was meant: node test/hands-bench.js [regexp]
// Wrong is worst; told is that he did nothing and said why; each request more than two is another trip to the model.
const { cases, play } = require('./hands-world');

(async () => {
  const only = process.argv[2] && new RegExp(process.argv[2], 'i'), after = [], sums = {}, t = { after: (f) => after.push(f) };
  for (const c of cases) {
    if (only && !only.test(`${c.group}: ${c.name}`)) continue;
    const { res, r, ms } = await play(t, c), sum = (sums[c.group] ||= { all: 0, hit: 0, WRONG: 0, told: 0, missed: 0, requests: 0 });
    sum.all++;
    sum[res]++;
    sum.requests += r.requests.length;
    console.log(`${res.padEnd(6)} ${c.group}: ${c.name} (${ms} ms, ${r.requests.length} requests)`);
    if (res === 'hit') continue;
    console.log(`       did ${JSON.stringify(r.log.slice(-20))} set off ${JSON.stringify(r.hits)} dropped ${JSON.stringify(r.dropped)} values ${JSON.stringify(r.things.filter((e) => e.value !== undefined).map((e) => e.value))}`);
    console.log(`       told ${[...r.told.matchAll(/"output":\[\{"type":"input_text","text":"([^]*?)"\}/g)].map((m) => m[1].slice(0, 420)).join(' // ')}`);
  }
  const all = Object.values(sums).reduce((a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] + b[k]])));
  for (const [k, s] of [...Object.entries(sums), ['ALL', all]]) console.log(`= ${k.padEnd(8)} ${s.hit} of ${s.all} right, ${s.WRONG} wrong, ${s.told} told, ${s.missed} missed, ${s.requests} requests`);
  after.forEach((f) => f());
  process.exit(0);
})();

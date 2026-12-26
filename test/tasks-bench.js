'use strict';
// How many steps, and how much waiting and money, everyday jobs of all kinds take, and whether they come out right:
// forty jobs (tasks-list.js) on a pretend PC in made-up time, each with a good, a lazy and an erring model (tasks-world.js).
// How a model words its replies is made up, so this compares two versions of Bob and tells nothing about the real model.
//   node test/tasks-bench.js [folder of another version of Bob] [--each] [--only=words] [--who=lazy] [--trace]
const path = require('node:path');
const args = process.argv.slice(2), has = (f) => args.includes(f), of = (f) => args.find((a) => a.startsWith(`--${f}=`))?.slice(f.length + 3);
const { job, load, start, stop } = require('./tasks-world');
const { TASKS } = require('./tasks-list');

const WHO = ['good', 'lazy', 'errs'];

async function bench({ root = path.join(__dirname, '..'), only = '', who = '' } = {}) {
  const version = await load(root), out = [];
  start();
  try {
    for (const w of WHO.filter((x) => !who || x === who)) for (const t of TASKS.filter((x) => `${x.kind} ${x.name}`.includes(only))) out.push(await job(version, structured(t), w));
  } finally {
    stop();
  }
  return out;
}
const structured = (t) => ({ ...t });

const sum = (list, k) => list.reduce((n, x) => n + (x[k] || 0), 0);
function table(out) {
  const row = (name, l) => `${name.padEnd(12)}${[`${l.filter((x) => x.right).length}/${l.length}`, sum(l, 'turns'), (sum(l, 'turns') / l.length).toFixed(2), sum(l, 'pictures'), sum(l, 'commands'), (sum(l, 'own') / 1000 / l.length).toFixed(2), (sum(l, 'ms') / 1000 / l.length).toFixed(2), `${(sum(l, 'usd') * 100).toFixed(2)}¢`].map((x) => String(x).padStart(10)).join('')}`;
  console.log(`${''.padEnd(12)}${['right', 'requests', 'a job', 'pictures', 'commands', 'own s', 'in all s', 'cost'].map((x) => x.padStart(10)).join('')}`);
  for (const w of WHO) if (out.some((x) => x.who === w)) console.log(row(w, out.filter((x) => x.who === w)));
  console.log(row('all', out));
  console.log('');
  for (const k of new Set(out.map((x) => x.kind))) console.log(row(k, out.filter((x) => x.kind === k)));
}

if (require.main === module) {
  const root = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(__dirname, '..')), from = performance.now();
  bench({ root, only: of('only'), who: of('who') }).then((out) => {
    console.log(`${root}\n"own" is what passes apart from the model and the user's answers. ${((performance.now() - from) / 1000).toFixed(1)} s\n`);
    if (has('--each') || has('--trace')) for (const x of out) {
      console.log(`${x.right ? '     ' : 'WRONG'} ${x.who.padEnd(5)} ${x.name.padEnd(34)} ${x.turns} requests, ${x.pictures} pictures, ${x.commands} commands, own ${x.own}, ${x.ms} ms ${x.failed ? x.failed.stack : ''}`);
      if (has('--trace')) for (const t of x.trace) console.log(`      <- ${t.images ? '[picture] ' : ''}${t.news.slice(0, 1200).replace(/\n/g, '\n         ')}\n      -> ${t.text.replace(/\n/g, '\n         ')}`);
      if (has('--trace')) console.log(`      at ${x.d.at} ${x.d.top} ${JSON.stringify(x.d.values)} ${x.d.marks} | ${x.captions.join(' / ')} | ${x.report}`);
    }
    table(out);
    process.exit(0);
  }, (e) => (console.error(e), process.exit(1)));
}
module.exports = { bench, sum };

'use strict';
// What src/main/dialect does to sentences that were in plain English already, thousands of them from the other corpora: which
// are read another way than without it. Each of these is looked at by a person.
//   node test/dialect-harm.js
process.env.TZ ||= 'America/Toronto';
const { bench, RIGHT } = require('./heard-bench');
const dialect = require('../src/main/dialect');

async function main() {
  const after = [], b = await bench({ after: (f) => after.push(f) }), { talk } = b, own = { ...dialect };
  const all = [...new Set([...RIGHT(), ...require('./corpus/parts').SAID ? Object.values(require('./corpus/parts').SAID).flat().map((x) => (Array.isArray(x) ? x[0] : x)) : []])].filter((s) => typeof s === 'string');
  const read = (text) => { Object.assign(b.agent, { approval: null, offered: null }); Object.assign(talk, { asked: false, said: null, answered: null, held: null }); const r = talk.readAs(text); return r.parts ? r.parts.join(' + ') : r.text; };
  let n = 0;
  for (const s of all) {
    Object.assign(dialect, own);
    const now = read(s);
    Object.assign(dialect, { sure: () => [], readings: () => [] });
    talk.request = (talk.request || 0) + 1;
    const was = read(s);
    if (was !== now) (n++, console.log(`  ${s} -> ${now}${was === s ? '' : ` (was: ${was})`}`));
  }
  console.log(`${n} of ${all.length} are read another way`);
  after.forEach((f) => f());
}
if (require.main === module) main().then(() => process.exit(0), (e) => (console.error(e), process.exit(1)));

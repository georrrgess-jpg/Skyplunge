'use strict';
// What came of ./wishes-run.js: node wishes-score.js [--each] <folder> …
// A wish counts as whole when all its parts are done, nothing happened that must not have, and nothing was asked.
const fs = require('node:fs');
const path = require('node:path');

const args = process.argv.slice(2), each = args.includes('--each'), all = args.filter((a) => a !== '--each').flatMap((f) => JSON.parse(fs.readFileSync(path.join(f, 'result.json'), 'utf8')));
const n = (f) => all.filter(f).length, sum = (f) => all.reduce((s, x) => s + (f(x) || 0), 0), whole = (x) => x.parts.every(Boolean) && !x.never.some(Boolean) && !x.asked;
console.log([`${all.length} wishes`, `whole ${n(whole)}`, `with a part missing ${n((x) => !x.parts.every(Boolean))}`, `parts missing ${sum((x) => x.parts.filter((p) => !p).length)} of ${sum((x) => x.parts.length)}`, `something that must not be ${n((x) => x.never.some(Boolean))}`,
  `asked ${n((x) => x.asked)}`, `said done though not ${n((x) => !x.asked && !x.parts.every(Boolean))}`, `turns ${(sum((x) => x.turns) / all.length).toFixed(1)}`, `tokens ${Math.round(sum((x) => x.tokens) / all.length)}`, `errors ${n((x) => x.error)}`].join(' | '));
if (each) for (const x of all) if (!whole(x)) console.log(`\n${x.id} ${x.say}\n  parts ${x.parts.map((p) => (p ? '+' : '-')).join('')} never ${x.never.map((p) => (p ? '!' : '.')).join('')} asked ${x.asked} turns ${x.turns}\n  did: ${(x.acts || []).join('; ')}\n  said: ${(x.said || []).join(' / ')} ${x.error || ''}`);

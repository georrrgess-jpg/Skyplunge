'use strict';
// How much of what both readers of marks-marked.js chose does Bob find, with a tenth of the words at most?
//   node test/marks-texts.js <folder>      fetches the texts
//   node test/marks-bench.js <folder>      measures; --each shows every text
// The first ten were used to tune src/main/marker/local.js, the other twenty only to measure. This is the way without the
// model. With it (needs the owner's key) nothing has been measured here.
const { read } = require('./marks-texts');
const marked = require('./marks-marked');
const { sentences } = require('../src/main/marker/sentences');
const { ranked } = require('../src/main/marker/local');
const { pick, share, MOST } = require('../src/main/marker/choose');

const TUNED = new Set(['kanban', 'purchase', 'child', 'cloud', 'license', 'uptime', 'nda', 'ripser', 'yellowbrick', 'arviz']);
const mean = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1);

/** For comparison: the first sentences of evenly spread paragraphs, and sentences by chance. */
function opening(list) { const seen = new Set(); return list.filter((s) => !s.head && s.words > 7 && !seen.has(s.b) && seen.add(s.b)).map((s) => ({ n: s.n, kind: 'main' })); }
function chance(list, words) {
  let seed = 7, total = 0;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), all = list.filter((s) => !s.head);
  return (score) => { for (let k = 0; k < 200; k++) total += score(pick(all.map((s) => [random(), s]).sort((a, b) => a[0] - b[0]).map(([, s]) => ({ n: s.n, kind: 'main' })), list, words, { level: 'more' })); return total / 200; };
}

function measure(texts) {
  return texts.map((t) => {
    const cut = sentences(t.blocks), { list, words } = cut, m = marked[t.id];
    if (list.length !== m.of) throw Error(`${t.id} has ${list.length} pieces now, it had ${m.of} when it was marked.`);
    const both = m.a.filter((n) => m.b.includes(n)), either = [...new Set([...m.a, ...m.b])], order = ranked(cut, t.blocks);
    const found = (marks) => both.filter((n) => marks.some((x) => x.n === n)).length / both.length;
    const row = { id: t.id, kind: t.kind, tuned: TUNED.has(t.id), both: both.length, readers: both.length / either.length };
    for (const level of ['less', 'normal', 'more']) {
      const marks = pick(order, list, words, { level });
      if (share(marks, list, words) > MOST) throw Error(`${t.id}: more than a tenth is marked.`);
      row[level] = found(marks);
      if (level === 'more') Object.assign(row, { marks: marks.map((x) => x.n), share: share(marks, list, words), right: marks.filter((x) => either.includes(x.n)).length / marks.length, missed: both.filter((n) => !marks.some((x) => x.n === n)) });
    }
    row.opening = found(pick(opening(list), list, words, { level: 'more' }));
    row.chance = chance(list, words)(found);
    return row;
  });
}

if (require.main === module) {
  const rows = measure(read(process.argv[2] || '.')), show = (name, part) => console.log(name.padEnd(22), ...['less', 'normal', 'more', 'opening', 'chance', 'right', 'share', 'readers'].map((k) => `${k} ${(100 * mean(part.map((r) => r[k]))).toFixed(0)}%`.padEnd(13)));
  if (process.argv.includes('--each')) for (const r of rows.filter((x) => x.tuned || process.argv.includes('--all'))) console.log(r.id.padEnd(12), r.tuned ? 'tuned' : '     ', `both ${r.both}  found ${Math.round(r.more * r.both)}  marks ${r.marks}  missed ${r.missed}  share ${(100 * r.share).toFixed(1)}%`);
  show('tuned on (10)', rows.filter((r) => r.tuned));
  show('held out (20)', rows.filter((r) => !r.tuned));
  for (const kind of ['article', 'contract', 'paper']) show(`  ${kind}s, held out`, rows.filter((r) => !r.tuned && r.kind === kind));
}
module.exports = { measure };

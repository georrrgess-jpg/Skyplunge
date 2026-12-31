'use strict';
// How often the right thing happens when somebody says it the way it is said where they live, or the way their trade does.
// A sentence counts as right when it goes the same way, to the same end, as the one in plain English beside it; one with a
// dash when it stays exactly as it was said and nobody on this PC takes it for a command.
//   node test/dialect-bench.js [tuned] [held] [fresh] [wrong]     "wrong" lists what did not come out right
process.env.TZ ||= 'America/Toronto';
const { bench, flat } = require('./heard-bench');
const { TUNED } = require('./corpus/dialect-tuned');
const { HELD } = require('./corpus/dialect-held');
const { FRESH } = require('./corpus/dialect-fresh');

/** @returns [{ of, said, means }], where `means` is '' for what has to stay as it is */
function rows(text) {
  let of = '';
  return text.split('\n').map((l) => l.trim()).filter(Boolean).flatMap((l) => {
    if (l[0] === '#') return (of = l.slice(2)), [];
    const [said, means] = l.split(' | ');
    return [{ of, said, means: means === '-' ? '' : means }];
  });
}
const CORPORA = { tuned: rows(TUNED), held: rows(HELD), fresh: rows(FRESH) };

const MODEL = /^(?:model|agent|question|alongside|web|art|nobody)$/;
/** "Move the window", "7:30" and "7:30 am" of the same task are the same end. */
const end = (s) => flat(String(s || '')).replace(/^open(?:ed|ing)?(?: the)? /, 'open ').replace(/^i ll remind you (\d)/, 'i ll remind you today at $1');

/** @returns { right: [], wrong: [{ row, got, how }], caught: [] } */
async function measure(b, list) {
  const { talk } = b, right = [], wrong = [], caught = [], open = [...b.input.windows], known = new Map();
  // Each one on a PC as it was: no task of the one before, no window that it closed, and nothing of it on hand or to be undone.
  const anew = () => {
    const { hand, last } = b.parts;
    if (hand) hand.hand.noted = [], hand.hand.times.clear(), (hand.pick.open = null);
    if (last) last.last.own = [], (last.last.undone = null);
  };
  const goes = async (text) => {
    if (!known.has(text)) {
      for (const x of [...b.list.items]) b.list.remove(x.id);
      b.input.windows = [...open];
      anew();
      known.set(text, await b.goes(text));
    }
    return known.get(text);
  };
  const read = (text) => {
    anew();
    Object.assign(b.agent, { approval: null, offered: null, running: false });
    Object.assign(talk, { asked: false, chatted: false, last: null, held: null, answered: null, said: null });
    const { text: heard, ask } = talk.heardAs(text), r = talk.reading(heard);
    return { text: r.parts ? r.parts.join(' and ') : r.text, ask };
  };
  for (const row of list) {
    const got = read(row.said);
    if (!row.means) {
      const c = await goes(got.text), was = got.text !== row.said || !(MODEL.test(c.who) || c.who === 'dictation'); // typing it just as it was said is right
      (was ? caught : right).push({ row, got: got.text, how: `${c.who} ${c.said}`.slice(0, 60) });
      continue;
    }
    const meant = read(row.means).text, a = await goes(meant), c = flat(got.text) === flat(meant) ? a : await goes(got.text);
    // What takes the model in plain English takes it in any other: it knows them all.
    const ok = flat(got.text) === flat(meant) || (MODEL.test(a.who) && MODEL.test(c.who)) || (a.who === c.who && end(a.said) === end(c.said));
    (ok ? right : wrong).push({ row, got: got.text, how: `${c.who} ${c.said}`.slice(0, 60), a: `${a.who} ${a.said}`.slice(0, 60) });
  }
  return { right, wrong, caught };
}

module.exports = { CORPORA, measure, bench };

async function main() {
  const after = [], ask = process.argv.slice(2), names = Object.keys(CORPORA).filter((n) => ask.includes(n) || !ask.some((a) => a in CORPORA));
  const b = await bench({ after: (f) => after.push(f) });
  for (const name of names) {
    const list = CORPORA[name], { wrong, caught } = await measure(b, list), n = list.filter((r) => r.means).length, m = list.length - n;
    console.log(`${name}: ${n - wrong.length} of ${n} go where they should (${(((n - wrong.length) / n) * 100).toFixed(1)}%), ${caught.length} of ${m} wrongly caught`);
    if (!ask.includes('wrong')) continue;
    wrong.forEach((w) => console.log(`  [${w.row.of}] ${w.row.said} -> ${w.got} | ${w.how} | meant ${w.row.means}: ${w.a}`));
    caught.forEach((w) => console.log(`  CAUGHT ${w.row.said} -> ${w.got} | ${w.how}`));
  }
  after.forEach((f) => f());
}
if (require.main === module) main().then(() => process.exit(0), (e) => (console.error(e), process.exit(1)));

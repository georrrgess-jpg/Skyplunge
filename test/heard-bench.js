'use strict';
// How often the right thing happens when the transcriber has written something down that only sounds like what was
// said, and whether what was written right stays right. A sentence counts as right when it goes the same way, to the
// same end, as the one that was meant; what the model gets counts when the words are the ones that were meant.
//   node test/heard-bench.js [all]     every third line of corpus/misheard.json is only looked at with "all"
const { INSTALLED, TABS, world, rows, brain } = require('./corpus/world');
const lines = require('./corpus/misheard.json');

const flat = (t) => t.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
/** "Opened Task Manager", "Opening Task Manager" and "open Task Manager" are the same end, whoever gets there. */
const end = (said) => flat(said).replace(/^open(?:ed|ing)?(?: the)? /, 'open ');
const HELD = 3;
const parts = { work: lines.filter((_, i) => i % HELD !== HELD - 1), held: lines.filter((_, i) => i % HELD === HELD - 1) };
/** Sentences that were written down right: commands, look-alikes, requests for the model, talk. */
const RIGHT = () => [...new Set([
  ...['tuned', 'held', 'fresh'].flatMap((f) => rows(f).filter((r) => r.group !== 'slips').map((r) => r.say)),
  ...require('./corpus/everyday.json').map(([s]) => s), ...require('./corpus/traps.json'), ...lines.map(([, said]) => said),
  ...Object.values(require('./corpus/text.json')).flat().map((x) => (Array.isArray(x) ? x[0] : x)),
  ...Object.values(require('./corpus/sense.json')).flat().map((x) => (Array.isArray(x) ? x[0] : x?.say || x)),
].filter((s) => typeof s === 'string' && s.length < 300))];

async function bench(t) {
  const { everyone } = require('./all-parts');
  const b = await everyone(t), { talk, agent } = b;
  const { Apps } = require('../src/main/apps'), own = new Apps();
  b.apps.list = INSTALLED.map((name) => ({ name, cmd: ['x'] }));
  b.apps.find = (n, min) => ((own.list = b.apps.list), own.find(n, min));
  b.input.windows = world().map((w, i) => ({ ...w, id: i + 1 }));
  agent.strip = { title: b.input.windows[0].title, names: Object.values(TABS) };
  const clean = () => { talk.asked = talk.chatted = false; talk.last = null; agent.offered = null; agent.approval = null; talk.held = null; };
  const kit = brain({ local: require('../src/main/local'), quick: require('../src/main/quick'), facts: require('../src/main/facts'), apps: require('../src/main/apps') }), known = new Map();
  const goes = async (text) => {
    clean();
    if (!known.has(text)) {
      const skill = talk.skillFor(text), here = skill ? 'model' : kit.decide(text);
      known.set(text, here !== 'model' ? { who: 'here', said: here } : skill ? await b.route(text).then(({ who, said }) => ({ who, said: String(said?.answer ?? said ?? '') })) : { who: 'model', said: '' });
    }
    return known.get(text);
  };
  /** @param mend what happens to a sentence first */
  async function right([heard, said], mend) {
    clean();
    const read = mend(heard), got = read.text, a = await goes(said), c = await goes(got);
    const asked = !!read.ask?.some((x) => flat(x.text) === flat(said)); // "did you mean ...?", and it is
    const words = flat(got) === flat(said), model = /^(?:model|agent|question|alongside|web|art)$/.test(a.who);
    return { ok: words || (!model && a.who !== 'nobody' && ((a.who === c.who && a.said === c.said) || (/^open /.test(end(a.said)) && end(a.said) === end(c.said)))), asked, got, a, c };
  }
  return { ...b, right, goes };
}

module.exports = { bench, parts, RIGHT, flat };

async function main() {
  const after = [], b = await bench({ after: (f) => after.push(f) });
  let put = null;
  try { require('../src/main/heard'); put = (t) => b.talk.heardAs(t); } catch {}
  for (const name of process.argv.includes('harm') ? [] : process.argv.includes('all') ? ['work', 'held'] : ['work']) {
    for (const [how, mend] of [['before', (text) => ({ text })], ...(put ? [['now', put]] : [])]) {
      const wrong = [];
      for (const line of parts[name]) { const r = await b.right(line, mend); if (!r.ok) wrong.push([line, r]); }
      const n = parts[name].length;
      console.log(`${name}, ${how}: ${n - wrong.length} of ${n} right (${(((n - wrong.length) / n) * 100).toFixed(1)}%), and for ${wrong.filter(([, r]) => r.asked).length} he asks whether it was that`);
      if (process.argv.includes(how) && name === 'work') wrong.forEach(([[h, s], r]) => console.log(`  ${h} -> ${r.got} | meant ${s} | ${r.c.who}: ${r.c.said.slice(0, 40)} | ${r.a.who}: ${r.a.said.slice(0, 40)}`));
    }
  }
  if (put) {
    const right = RIGHT(), changed = right.filter((s) => put(s).text !== s || put(s).ask);
    // What it takes beyond finding out whether the sentence makes sense, which he has to do anyway.
    const cpu = (f) => { const at = process.cpuUsage(); right.forEach(f); const d = process.cpuUsage(at); return (d.user + d.system) / 1000 / right.length; };
    const sense = cpu((s) => b.talk.sense(s)), all = cpu((s) => put(s));
    console.log(`${changed.length} of ${right.length} right sentences changed or asked about; ${(all - sense).toFixed(2)} ms more a sentence, of ${all.toFixed(2)}`);
    if (process.argv.includes('harm')) changed.forEach((s) => console.log(`  ${s} -> ${put(s).ask ? `asks: ${put(s).ask.map((x) => x.text).join(' or ')}` : put(s).text}`));
  }
  after.forEach((f) => f());
}
if (require.main === module) main().then(() => process.exit(0), (e) => (console.error(e), process.exit(1)));

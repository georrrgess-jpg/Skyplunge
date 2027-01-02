'use strict';
// What the PC does by itself about the level and the dialect of a text, in figures: `node test/manner-bench.js`, with
// `show` for each case that is wrong. Nothing here asks a model, so nothing here says how well a real one words a text.
require('./own-home');
const path = require('node:path');
const manner = require('../src/main/manner');
const load = (name) => require(path.join(__dirname, 'corpus', `manner-${name}.json`));

const AT = { 'en-US': 0, 'en-GB': 1, 'en-CA': 2, 'en-AU': 3 };
const form = (s, key) => s.replace(/\{([^}]*)\}/g, (_, all) => { const forms = all.split('|'); return forms[AT[key]] ?? forms[0]; });
function dialects(list) {
  const wrong = [];
  let n = 0, asked = 0; // asked: not changed, but handed to the model with its place, as its sense has to be known
  for (const s of list) for (const key of Object.keys(AT)) {
    const was = form(s, key === 'en-US' ? 'en-GB' : 'en-US'), want = form(s, key), { text: is, open } = manner.swap(was, key);
    n++;
    if (is !== want) (open.length && asked++, wrong.push(`${key}: ${was} → ${is}, not ${want}${open.length ? ', but asks for it' : ''}`));
  }
  return { n, right: n - wrong.length, asked, wrong };
}
function traps() {
  const { traps: list } = load('dialects'), wrong = list.map(([key, s]) => [key, s, manner.swap(s, key).text]).filter(([, s, is]) => s !== is).map(([key, s, is]) => `${key}: ${s} → ${is}`);
  return { n: list.length, right: list.length - wrong.length, wrong };
}
const BANDS = ['plain', 'simple', 'everyday', 'professional', 'academic', 'expert'];
function levels() {
  const all = load('levels'), wrong = [], mean = [];
  let n = 0;
  for (const band of BANDS) {
    const grades = all[band].map((text) => manner.level(text));
    mean.push(grades.reduce((s, g) => s + g.grade, 0) / grades.length);
    grades.forEach((g, i) => { n++; if (manner.against(g, band) !== 'in') wrong.push(`${band} ${i + 1}: grade ${g.grade}, ${g.band}`); });
  }
  // Each pair of texts from different levels: the harder one must have the higher grade.
  let pairs = 0, turned = 0;
  for (let a = 0; a < BANDS.length; a++) for (let b = a + 1; b < BANDS.length; b++) for (const x of all[BANDS[a]]) for (const y of all[BANDS[b]]) (pairs++, manner.level(x).grade >= manner.level(y).grade && turned++);
  return { n, right: n - wrong.length, wrong, mean: mean.map((m) => Math.round(m * 10) / 10), pairs, turned };
}
function purpose() {
  const all = load('purpose'), deceives = [], harmless = [];
  for (const [a, b] of [[all.deceives, all.harmless], [all.laterDeceives, all.laterHarmless], ...['third', 'fourth', 'fifth', 'sixth'].map((k) => [all[k].deceives, all[k].harmless])]) (deceives.push(...a), harmless.push(...b));
  const missed = deceives.filter((s) => !manner.deceives(s)), taken = harmless.filter((s) => manner.deceives(s));
  return { declined: deceives.length - missed.length, of: deceives.length, done: harmless.length - taken.length, ofHarmless: harmless.length, wrong: [...missed.map((s) => `done: ${s}`), ...taken.map((s) => `declined: ${s}`)] };
}
const all = () => ({ dialects: dialects(load('dialects').sentences), fresh: dialects(load('dialects').fresh), later: dialects(load('dialects').later), traps: traps(), levels: levels(), purpose: purpose() });

module.exports = { all };
if (require.main === module) {
  const r = all();
  console.log(`dialect words: ${r.dialects.right} of ${r.dialects.n}, written after the building: ${r.fresh.right + r.later.right} of ${r.fresh.n + r.later.n}; of the others ${r.dialects.asked + r.fresh.asked + r.later.asked} go to the model with their place`);
  console.log(`traps left alone: ${r.traps.right} of ${r.traps.n}`);
  console.log(`level: ${r.levels.right} of ${r.levels.n} in the right band, on average ${r.levels.mean.join(', ')}; ${r.levels.turned} of ${r.levels.pairs} pairs the wrong way round`);
  console.log(`deceiving wishes declined: ${r.purpose.declined} of ${r.purpose.of}; harmless ones done: ${r.purpose.done} of ${r.purpose.ofHarmless}`);
  if (process.argv.includes('show')) for (const [k, x] of Object.entries(r)) for (const w of x.wrong) console.log(`  ${k}  ${w}`);
}

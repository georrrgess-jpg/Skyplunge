'use strict';
// What wishes for several things in several programs take and cost: in the version before (what is written goes on beside the
// mouse, everything else is clicked together in its program, one after the other) and now (each thing is made by its tool, side
// by side, and handed on). The session, the coordinator, the jobs, the tools' part, the critic and the prices are real; the
// programs, their times and what a model writes are not, see ./made-world.js, which also says what is assumed.
//
//   node test/together-bench.js                 all wishes, balanced
//   node test/together-bench.js levels          the first one at each level of cost
//   node test/together-bench.js 4               only the fourth
const { world } = require('./made-world');

// [name, parts, what is wished for, what has to be there before]
const WISHES = [
  ['Essay, model, render into the essay', 3, 'write an essay about foxes, build a low-poly fox in Blender and put a render of it into the essay'],
  ['Essay, model, beat', 3, 'write an essay about foxes while you build a low-poly fox in Blender and make a lo-fi beat'],
  ['Essay and beat', 2, 'write an essay about the moon landing and make a lo-fi beat'],
  ['Model, poster, jingle', 3, 'build a chess knight in Blender, design a poster for the chess club and make a jingle for it'],
  ['Essay, slides from it, beat', 3, 'write an essay about bees, make slides from it and a beat for the intro'],
  ['Research, chart, poster', 3, 'research the three best e-bikes, make a chart of their prices and a poster about the winner'],
  ['Beat, video with it', 2, 'make a lo-fi beat, then make a short video with it'],
  ['Model, poster with it, caption', 3, 'build a lighthouse in Blender, design a poster with it and write a caption for the poster'],
  ['Story, model, cover, music', 4, 'write a short story about a dragon, model the dragon in Blender, design a cover for it and compose a soundtrack'],
  ['Report, model, chart, slides, music', 5, 'write a report about volcanoes, build a volcano in Blender, make a chart of the largest eruptions, make slides from the report and compose a soundtrack for the talk'],
  ['Beat, into FL Studio', 2, 'make a lo-fi beat and import it into FL Studio'],
  ['Two changes to what is there', 2, 'make the fox red and the beat slower', 'build a low-poly fox in Blender and make a lo-fi beat'],
];

/** @returns { s, requests, screen, in, cached, out, usd, made, told, last } */
async function one(wish, first, o) {
  const w = await world(null, o);
  try {
    if (first) {
      await w.tell(first);
      await w.over();
      await w.pass(() => false, 5000);
    }
    const from = Date.now(), n = w.asked.length, usd = w.usd(), t = w.tokens(), m = w.made.length, said = w.told.length;
    await w.tell(wish);
    await w.over();
    const now = w.tokens(), asked = w.asked.slice(n), told = w.told.slice(said);
    return {
      s: (Math.max(...asked.map((a) => a.to || 0), ...told.map((c) => c.at)) - from) / 1000, requests: asked.length, screen: asked.filter((a) => !a.aside).length,
      in: now.in - t.in, cached: now.cached - t.cached, out: now.out - t.out, usd: w.usd() - usd, made: w.made.length - m, told: told.filter((c) => c.kind === 'done').length, last: told.at(-1)?.text || '',
    };
  } finally { await w.end(); }
}

const cell = (v, n) => String(v).padStart(n);
const HEAD = `${' '.repeat(37)}   time  req screen  input cached output    price`;
function row(name, a) {
  const cached = Math.round((100 * a.cached) / (a.in || 1));
  console.log(`${name.padEnd(37)}${cell(`${Math.round(a.s)} s`, 7)}${cell(a.requests, 5)}${cell(a.screen, 7)}${cell(Math.round(a.in / 1000), 6)}k${cell(`${cached}%`, 7)}${cell((a.out / 1000).toFixed(1), 6)}k${cell(`$${a.usd.toFixed(3)}`, 9)}`);
}

async function main([what = '']) {
  console.error = () => {}; // what goes wrong on the pretend screen is no news here
  if (what === 'levels') {
    console.log(`${WISHES[0][2]}\n\n${HEAD}`);
    for (const level of ['cheapest', 'balanced', 'best']) {
      row(`${level}, before`, await one(WISHES[0][2], '', { level, before: true }));
      row(`${level}, now`, await one(WISHES[0][2], '', { level }));
    }
    return;
  }
  const all = { before: [], now: [] };
  console.log(HEAD);
  for (const [i, [name, parts, wish, first]] of WISHES.entries()) {
    if (Number(what) && Number(what) !== i + 1) continue;
    const before = await one(wish, first, { before: true }), now = await one(wish, first, {});
    all.before.push(before);
    all.now.push(now);
    console.log(`${i + 1}. ${name} (${parts})`);
    row('   before', before);
    row('   now', now);
    if (Number(what)) console.log(`\n   before: ${before.last}\n   now: ${now.last}`);
  }
  const of = (list) => Object.fromEntries(['s', 'requests', 'screen', 'in', 'cached', 'out', 'usd'].map((k) => [k, list.reduce((n, x) => n + x[k], 0)]));
  console.log('All of them');
  row('   before', of(all.before));
  row('   now', of(all.now));
}

module.exports = { WISHES, one };
if (require.main === module) main(process.argv.slice(2)).then(() => process.exit(0), (e) => { process.stderr.write(`${e.stack}\n`); process.exit(1); });

'use strict';
// Counts how many of the sentences of corpus/visual.js end where they should, with a whole Bob and all his parts,
// and with stand-ins for the photos and the build plans of parts/refs.js and parts/buildplan.js:
//   BENCH=main node --test test/visual-bench.js        BENCH=held or more for visual-held.js, visual-more.js; BENCH_JSON=FILE for each of them
// `right` is that form, `near` the model with the instructions for that form in hand, `words` nothing to see.
const { test } = require('node:test');
const fs = require('node:fs');
const { rows } = require('./corpus/visual');
const { saidAll } = require('./visual-moments');

/** What of the model's instructions would be the right ones for a form. */
const PACK = { explain: ['explain'], diagram: ['drawing', 'pictures', 'explain'], holo: ['holo'], build: ['holo'], picture: ['art'], sketch: ['drawing', 'art'], refs: [], example: ['explain', 'drawing'], marks: ['items', 'drawing'] };
/** Parts of him that show something. */
const VISUAL = new Set(['explain', 'diagram', 'holo', 'build', 'picture', 'sketch', 'refs', 'example', 'marks']);

/** What "that" is in each moment. */
const IS = { told: /heat pump/i, tower: /eiffel/i, money: /saving 200/i, board: /heat pump/i, picture: /fox/i, sketch: /cat/i, diagram: /coffee/i, holo: /rocket/i, refs: /craftsman/i, plan: /bookshelf/i };
const about = (row, got) => got.subject === undefined || (row.moment ? IS[row.moment].test(got.subject) : row.subject === undefined || got.subject.toLowerCase() === row.subject.toLowerCase());

/** 'right' (that form), 'near' (the model gets it with that form's instructions in hand), 'other' (another form), 'words' (nothing to see). */
function judge(row, got) {
  if (/^broken/.test(got.who)) return 'broken';
  const fits = (f) => row.forms.includes(f) || (row.forms.includes('sketch') && f === 'picture' && !got.all.includes('visual')) || (row.forms.includes('refs') && /google images/.test(got.said || ''));
  if (got.form && got.form !== 'words' ? fits(got.form) : fits('')) return about(row, got) ? 'right' : 'another thing';
  if (row.forms.includes('marks') && got.who === 'agent') return 'right'; // he draws on the screen himself
  if (got.who === 'agent' && !got.all.includes('visual')) return row.forms.some((f) => PACK[f].some((p) => got.packs.includes(p))) ? 'near' : 'words';
  return VISUAL.has(got.form) ? 'other' : 'words';
}

/** Sentences for what is up already are its own: "close it" goes to the hologram. */
const OWN = { board: ['explain', 'diagram'], picture: ['picture', 'diagram'], sketch: ['picture', 'diagram'], diagram: ['diagram'], holo: ['holo'] };
const pulled = (row, got) => /^broken/.test(got.who) || (VISUAL.has(got.form) && !(OWN[row.moment]?.includes(got.form) && !got.all?.includes('visual')));

module.exports = { judge, pulled, VISUAL };

if (require.main === module || process.env.BENCH) test('the count', { timeout: 1200000 }, async (t) => {
  const { MEANT, NOT } = ['held', 'more'].includes(process.env.BENCH) ? require(`./corpus/visual-${process.env.BENCH}`) : require('./corpus/visual'), { yes, no } = rows(MEANT, NOT);
  const got = await saidAll(t, [...yes, ...no]), count = {}, forms = {}, out = [];
  yes.forEach((r, i) => {
    const g = got[i], j = judge(r, g), f = (forms[r.forms[0]] ||= { all: 0, right: 0 });
    count[j] = (count[j] || 0) + 1;
    f.all++;
    if (j === 'right') f.right++;
    out.push({ ...r, j, who: g.who, form: g.form, got: g.subject, packs: g.packs, said: g.said, sent: g.sent });
  });
  let drawn = 0;
  no.forEach((r, i) => {
    const g = got[yes.length + i], bad = pulled(r, g);
    if (bad) drawn++;
    out.push({ ...r, j: bad ? 'PULLED IN' : 'left alone', who: g.who, form: g.form, said: g.said, sent: g.sent });
  });
  if (process.env.BENCH_JSON) fs.writeFileSync(process.env.BENCH_JSON, JSON.stringify(out, null, 1));
  console.log(`${yes.length} that mean it: ${JSON.stringify(count)}\n${JSON.stringify(forms)}\n${no.length} that do not: ${drawn} pulled in`);
});

'use strict';
// What a supervisor would strike out in a notebook, as far as it can be counted: numbers that no output shows, a test without
// its effect size, bars that do not begin at zero, charts without names, invented data that is not called so.
const { wordsOf, codeOf } = require('../../craft/notebook/cells');

const OPEN = /\bto be written\b/i;
const TESTS = /\b(?:ttest_\w+|f_oneway|mannwhitneyu|wilcoxon|kruskal|chi2_contingency|fisher_exact|pairwise_tukeyhsd|tukey_hsd|t\.test|aov|wilcox\.test|chisq\.test)\b/;
const EFFECT = /\b(?:cohen|hedges|eta|omega|cram[eé]r|odds|risk ratio|rank[- ]?biserial|effect size|difference (?:of|in|between) (?:the )?(?:means|medians)|mean difference|r ?squared|r²|rsquared|confidence_interval|conf_int|conf\.int)/i;
const NUMBER = /(?<![\w.])[-−–]?\d+(?:[.,]\d+)*(?:e[-+]?\d+)?(?![\w])/gi;
const toNumber = (s) => Number(s.replace(/[−–]/g, '-').replace(/,(?=\d{3}\b)/g, '').replace(',', '.'));
const places = (s) => (/[.,](\d+)$/.exec(s.replace(/,(?=\d{3}\b)/g, ''))?.[1].length || 0);
const cut = (s, n = 70) => (s.length > n ? `${s.slice(0, n)}…` : s);

/** The numbers in the text that stand in no output, nor in the wish, the data or the code. */
function unproven(cells, ran, known) {
  const shown = (ran.cells || []).flatMap((c) => c.outputs.map((o) => (o.type === 'stream' ? o.text : `${o.data['text/plain'] || ''} ${(o.data['text/html'] || '').replace(/<[^>]+>/g, ' ')}`))).join(' ');
  const have = [...`${shown} ${known}`.replace(/(?<=\d)(?=[a-z])/gi, ' ').matchAll(NUMBER)].map((m) => toNumber(m[0])).filter(Number.isFinite), out = [];
  const last = cells.map((c) => c.kind).lastIndexOf('code');
  cells.forEach((c, i) => {
    if (c.kind !== 'text') return;
    // Before the first result there is mostly what is asked and how; the end is what people believe.
    const text = c.text.replace(/^#+.*$/gm, (h) => (i > last ? '' : h)).replace(/`[^`]*`|\$[^$]*\$|https?:\S+|\b(?:19|20)\d\d\b|\b\d+(?:st|nd|rd|th)\b|\b(?:[A-Za-z]+[-_]?\d[\w.]*)\b/g, ' ');
    for (const m of text.matchAll(NUMBER)) {
      const said = toNumber(m[0]), at = places(m[0]), step = 10 ** -at, next = text.slice(m.index + m[0].length, m.index + m[0].length + 2);
      if (!Number.isFinite(said) || (Number.isInteger(said) && Math.abs(said) <= 12 && at === 0) || [95, 99, 90, 100, 0.05, 0.01, 0.001, 0.1, 0.5, 0.8, 0.2].includes(Math.abs(said))) continue;
      const near = (x) => Math.abs(Math.abs(x) - Math.abs(said)) <= step * 0.51 + 1e-12;
      if (have.some((x) => near(x) || (next.trim().startsWith('%') && near(x * 100)) || (x >= 1000 && (near(x / 1000) || near(x / 1e6))))) continue;
      out.push({ n: c.n, said: m[0], at: cut(text.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\s+/g, ' ').trim()) });
    }
  });
  return out;
}

function measure({ request = '', made, ready = {} }) {
  const out = [], { cells = [], ran = null, language } = made, add = (what, fix = '', grave = false) => out.push({ what, fix, grave });
  if (language === 'matlab' || language === 'octave') return out;
  const text = wordsOf(cells), code = codeOf(cells), end = cells.filter((c) => c.kind === 'text').at(-1)?.text || '';
  if (OPEN.test(text)) add('Sentences are still “(to be written)”', ran ? 'Write each of them now, from the outputs above and only from them' : 'It cannot be run here, so say in each place what to look at and what it would mean', true);
  if (!/^#{1,3}\s*(?:\d+\W*)?(?:conclusions?|what (?:we|this)|result|in short|summary|fazit|schluss|zusammenfassung|conclusi[oó]n|conclusión)/im.test(text)) add('There is no conclusion', 'End with “## Conclusion”: the answer in plain words first', true);
  if (!/\blimit|cannot tell|can’t tell|cannot say|caution|caveat/i.test(text)) add('Nothing is said about the limits', 'Add two honest sentences on what the data cannot tell');
  const first = cells[0];
  if (first?.kind !== 'text' || !/^#\s+\S/.test(first.text)) add('It does not begin with a title and what is asked', 'Begin with a text cell “# …” that says the question, the data and the way');
  if (language === 'python' && !ready.data?.length && /\b(?:default_rng|np\.random|random\.|make_(?:classification|blobs|regression))/.test(code) && !/\b(?:simulat\w+|example data|made[- ]up|synthetic|artificial|invented|random(?:ly)? generated|toy data|monte carlo)\b/i.test(text)) add('The data are made up in the code, but the text does not say so', 'Say “simulated example data, not measurements” at the start and in the conclusion', true);
  const lists = [...code.matchAll(/=\s*\[(?:\s*-?\d+(?:\.\d+)?\s*,){11,}/g)].length;
  if (lists && !ready.data?.length && !/\b(?:example data|made[- ]up|simulat\w+|from (?:the )?(?:table|text|exercise|task|wish)|you (?:gave|named)|given)\b/i.test(text) && !/\d+(?:[.,]\d+)?(?:\s*[,;]\s*|\s+)\d+(?:[.,]\d+)?(?:\s*[,;]\s*|\s+)\d+/.test(request)) add('There are rows of numbers in the code that nobody gave', 'Take out numbers without a source, or call them example data', true);
  if (/\b(?:proves?|proven|proved)\b/i.test(end)) add('“Proves” is too much for a statistic', 'Write “the data speak for” or “we found”');
  if (/\bp\s*=\s*0(?:[.,]0+)?(?!\d|[.,]\d)/i.test(text)) add('A p-value is never 0', 'Write p < 0.001');
  if (/\b(?:there is|shows?|showed) no (?:difference|effect|relation(?:ship)?|correlation)\b/i.test(end)) add('“There is no difference” does not follow from a large p', 'Write “no clear difference was found” and give the interval');
  // R tells the interval with these by itself.
  if (TESTS.test(code) && !EFFECT.test(code) && !(language === 'r' && /\b(?:t\.test|TukeyHSD|cor\.test|fisher\.test)\(/.test(code))) add('There is a test, but no effect size and no interval', 'Add the size of the difference with its 95% interval', true);
  if (/\bttest_ind\s*\((?![^\n]*equal_var\s*=\s*False)/.test(code) && !/permutation|equal_var/.test(code)) add('The t-test takes equal spread for granted', 'Use equal_var=False (Welch)');
  if (!ran) return out;
  const gone = unproven(cells, ran, `${request} ${ready.given || ''} ${code}`);
  if (gone.length) add(`These numbers are in the text, but in no output: ${gone.slice(0, 5).map((g) => `${g.said} (cell ${g.n}: “${g.at}”)`).join('; ')}`, 'Take the number from the output, or let the code show it', true);
  for (const [i, f] of ran.figures.entries()) {
    const which = `Chart ${i + 1} (cell ${f.cell})`;
    if (f.axes.length && f.axes.every((a) => a.empty)) { add(`${which} is empty`, 'Draw into it, or take it out', true); continue; }
    if (!f.title && !f.axes.some((a) => a.title)) add(`${which} has no title`, 'Say what is to be seen');
    for (const a of f.axes) {
      if (a.pie) { if (a.pie > 4) add(`${which} is a pie with ${a.pie} parts`, 'Use sorted bars'); continue; }
      const named = (s) => s && !/^(?:None|0|index)$/.test(s), sideways = a.bars && a.xticks?.length && !a.y;
      if (!a.images && ((!named(a.y) && !f.axes.some((b) => named(b.y)) && !sideways && !(a.bars && named(a.x))) || (!named(a.x) && !f.axes.some((b) => named(b.x)) && !(a.bars || a.xticks?.some((t) => /\p{L}{2}/u.test(t)))))) add(`${which} has an axis without a name`, 'Name both axes, with the unit');
      if (/_/.test(`${a.x}${a.y}${a.title}`)) add(`${which} has the raw name of a column on it (${cut([a.x, a.y, a.title].find((s) => /_/.test(s)), 30)})`, 'Write it as a person would, with the unit');
      if (a.bars > 1 && a.low > 0 && !a.log) add(`The bars in ${which.toLowerCase()} do not begin at zero`, 'Let the axis begin at 0, or use points', true);
      if (a.overlap > 1) add(`Names on the axis of ${which.toLowerCase()} lie on each other`, 'Turn it into a horizontal chart, or show fewer', true);
      if (a.hidden > 4) add(`The legend of ${which.toLowerCase()} covers ${a.hidden}% of the data`, 'Write the names at the ends of the lines, or put it beside: ax.legend(loc="upper left", bbox_to_anchor=(1.01, 1))');
      if (a.clash?.length) add(`Words in ${which.toLowerCase()} lie on something: ${cut(a.clash.join(', '), 80)}`, 'Move them (ha, va, xytext), name fewer points, or leave more room with ax.margins', true);
      if (a.three) add(`${which} is in 3-D`, 'Show it flat');
      if (a.legend > 10) add(`${which} has ${a.legend} entries in its legend`, 'Show fewer, or grey with one in colour');
    }
  }
  if (ready.data?.length && !ran.figures.length && !/\bno (?:charts?|plots?)\b/i.test(request)) add('There is no chart', 'Show the data that answer the question');
  if ((ran.cells || []).some((c) => c.outputs.some((o) => o.type === 'stream' && o.name === 'stderr' && /Warning/.test(o.text)))) add('A cell shows a warning', 'Put right what causes it, or say in the text why it does no harm');
  if ((ran.cells || []).some((c) => c.outputs.some((o) => /\bnp\.(?:float|int)\d+\(/.test(o.text || '')))) add('An output shows np.float64(…) instead of a plain number', 'Print it with an f-string, or make a list of float(x)');
  const long = cells.filter((c) => c.kind === 'code' && c.text.split('\n').length > 45);
  if (long.length) add(`Cell ${long[0].n} has ${long[0].text.split('\n').length} lines`, 'Split it into steps');
  return out;
}

const rubric = `Read it as the supervisor who has to sign it. Is the question answered in the first sentence of the conclusion? Does every sentence follow from an output above, with the right direction, unit and rounding? Is it the right test for how the data were gathered (independent or paired, how many groups, kinds of numbers), are its conditions looked at and is the consequence drawn? Effect size and interval beside p? Rows that were left out counted and justified? Could somebody misread a chart: names and units, zero for bars, readable labels, nothing cut off or covered, colours that can be told apart? Is anything claimed that the data cannot tell, a cause above all? Would a beginner understand each step, and is there nothing in it that is not needed?`;

module.exports = { measure, rubric, unproven };

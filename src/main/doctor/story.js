'use strict';
// "Explain this sheet": what goes in, what is calculated and what comes out, in about a minute. It is told from the
// sheet itself, on this PC, without the model.
const { walk } = require('./formula');
const { spans, name } = require('./refs');
const { ends } = require('./weigh');
const { KINDS } = require('./checks');

const DOES = [
  [/^(VLOOKUP|HLOOKUP|XLOOKUP|LOOKUP|INDEX|MATCH)$/, 'looks values up'], [/^(SUMIFS?|COUNTIFS?|AVERAGEIFS?|MAXIFS|MINIFS)$/, 'adds up or counts by condition'], [/^(SUM|SUBTOTAL|SUMPRODUCT|AGGREGATE)$/, 'adds up'], [/^(AVERAGE|MEDIAN|STDEV.*|VAR.*)$/, 'takes averages'], [/^(IF|IFS|SWITCH|CHOOSE|AND|OR)$/, 'decides between cases'],
  [/^ROUND/, 'rounds'], [/^(PMT|FV|PV|NPV|IRR|IPMT|PPMT|RATE|XNPV|XIRR)$/, 'works out interest or payments'], [/^(DATE|EDATE|EOMONTH|YEAR|MONTH|DAY|DATEDIF|NETWORKDAYS|WORKDAY|TODAY|NOW|WEEKDAY|DAYS)$/, 'calculates with dates'], [/^(CONCAT.*|TEXT.*|LEFT|RIGHT|MID|SUBSTITUTE|TRIM)$/, 'puts text together'],
];
const list = (l, most = 4) => { const a = l.slice(0, most), rest = l.length - a.length; return a.length < 2 ? a.join('') : rest > 0 ? `${a.join(', ')} and ${rest} more` : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`; };
const one = (l) => [...new Set(l.filter(Boolean))];
const how = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

/** Columns or rows of cells that belong together, named by their heading. */
function groups(session, cells) {
  const by = new Map(), rows = new Set(cells.map((c) => c.r)).size, cols = new Set(cells.map((c) => c.c)).size, down = rows >= cols;
  for (const c of cells) {
    const label = down ? session.labels.head(c.n, c.r, c.c) || session.labels.row(c.n, c.r, c.c) : session.labels.row(c.n, c.r, c.c) || session.labels.head(c.n, c.r, c.c), l = by.get(label) || by.set(label, []).get(label);
    l.push(c);
  }
  return [...by].map(([label, l]) => ({ label, cells: l, where: spans(l.map((c) => [c.r, c.c]), 2) })).sort((a, b) => b.cells.length - a.cells.length);
}

/** The first of each name, and no more of them than are told. */
function named(labels, cells, most = 6) {
  const seen = new Set(), out = [];
  for (const c of cells) { const l = labels.of(c); if (!seen.has(l) && (seen.add(l), out.push(c) >= most)) break; }
  return out;
}

function sheetStory(session, n) {
  const { model, labels } = session, s = model.sheets[n], cells = [...s.cells.values()], formulas = cells.filter((c) => c.f !== undefined), numbers = cells.filter((c) => c.f === undefined && typeof c.v === 'number'), used = numbers.filter((c) => model.users(c).size), does = new Map(), from = new Map();
  for (const c of formulas) {
    const own = new Set();
    const signs = new Set();
    if (c.tree) walk(c.tree, (t) => { if (t.k === 'fn') for (const [re, words] of DOES) if (re.test(t.name)) own.add(words); if (t.k === 'bin' && '+-*/'.includes(t.op)) signs.add(t.op); });
    if (!own.size) for (const [op, words] of [['*', 'multiplies'], ['/', 'divides'], ['-', 'subtracts'], ['+', 'adds up']]) if (signs.has(op)) own.add(words);
    for (const w of own) does.set(w, (does.get(w) || 0) + 1);
    for (const p of model.reads(c)) { const key = p.link !== undefined ? 'another file' : p.n !== undefined && p.n !== n ? `“${model.sheets[p.n].name}”` : ''; if (key) from.set(key, (from.get(key) || 0) + 1); }
  }
  const out = named(labels, ends(model, labels, formulas)), inputs = groups(session, used.length ? used : numbers), steps = [...does].sort((a, b) => b[1] - a[1]).map(([w]) => w), calc = groups(session, formulas), to = new Set();
  for (const c of cells) if (to.size < 5) for (const u of model.users(c)) if (u.n !== n) to.add(`“${model.sheets[u.n].name}”`);
  const about = !formulas.length ? (numbers.length ? 'It is a list of typed entries; nothing is calculated here.' : 'There is only text here.') : '';
  return {
    n, name: s.name, hidden: s.hidden,
    in: { words: numbers.length || from.size ? [numbers.length ? `${how(numbers.length, 'number')} ${numbers.length === 1 ? 'is' : 'are'} typed in${inputs.some((g) => g.label) ? `, mainly ${list(one(inputs.map((g) => g.label)), 4)}` : ''}.` : '', from.size ? `More comes from ${list([...from.keys()], 3)}.` : ''].filter(Boolean).join(' ') : 'No numbers are typed in.', cells: inputs.slice(0, 5).map((g) => ({ name: g.label || g.where, where: g.where, n: g.cells.length })) },
    calc: { words: formulas.length ? `${how(formulas.length, 'formula')}: the sheet ${list(steps, 3) || 'takes over values from other cells'}${calc.some((g) => g.label) ? `, for ${list(one(calc.map((g) => g.label)), 4)}` : ''}.` : about, cells: calc.slice(0, 5).map((g) => ({ name: g.label || g.where, where: g.where, n: g.cells.length })) },
    out: { words: out.length ? `At the end stands ${list(out.slice(0, 4).map((c) => `${labels.of(c) || name(c.r, c.c)} with ${session.shown(c)}`), 4)}.${to.size ? ` ${list([...to], 3)} ${to.size > 1 ? 'go' : 'goes'} on with it.` : ''}` : to.size ? `${list([...to], 3)} ${to.size > 1 ? 'go' : 'goes'} on with these numbers.` : 'Nothing is worked out here.', cells: out.slice(0, 5).map((c) => ({ name: labels.of(c) || name(c.r, c.c), where: name(c.r, c.c), value: session.shown(c) })) },
  };
}

function explain(session, only = null) {
  const { model } = session, real = model.sheets.map((s, n) => ({ s, n })).filter(({ s, n }) => s.cells.size && (only === null ? !s.hidden : n === only)), sheets = real.slice(0, 6).map(({ n }) => sheetStory(session, n));
  const biggest = [...sheets].sort((a, b) => model.formulaCells.filter((c) => c.n === b.n).length - model.formulaCells.filter((c) => c.n === a.n).length)[0], hidden = model.sheets.filter((s) => s.hidden).length;
  const near = session.found?.filter((f) => only === null || f.n === only).slice(0, 1).map((f) => `Mind ${spans(f.cells.map((c) => [c.r, c.c]), 2)}${f.n === biggest?.n ? '' : ` on “${model.sheets[f.n].name}”`}: ${KINDS[f.kind] ? f.title.charAt(0).toLowerCase() + f.title.slice(1) : f.title}.`)[0] || '';
  const spoken = !biggest ? 'The workbook is empty.' : [sheets.length > 1 ? `The workbook has ${model.sheets.length} sheets${hidden ? `, ${hidden} of them hidden` : ''}. The main one is “${biggest.name}”.` : `“${biggest.name}” is what this is about.`, `What goes in: ${biggest.in.words}`, `What is calculated: ${biggest.calc.words}`, `What comes out: ${biggest.out.words}`, near].filter(Boolean).join(' ');
  return { sheets, spoken, main: biggest?.n ?? 0, words: spoken.split(/\s+/).length };
}
module.exports = { explain, list };

'use strict';
// What a cell is called by the words around it: the heading above and the name at the front of its row.
const { name, quoted } = require('./refs');
const { show } = require('./styles');

const clean = (s) => String(s).replace(/\s+/g, ' ').trim().slice(0, 60);
const WORD = /\p{L}/u, TOTAL = /\b(?:totals?|sub-?totals?|sum|gesamt|summe|balance|net|gross|profit|result|grand|average|avg|mean|overall|ytd)\b/i;

// "Net" and "Gross" over a column name every line in it, and only at the front of a row a result.
const OVER = /\b(?:totals?|sub-?totals?|sum|summe|gesamt|overall|grand|ytd|whole year)\b/i;

class Labels {
  constructor(model) { this.model = model; this.seen = new Map(); this.lines = new Map(); }
  date(cell) { return show(cell.v, cell.look, { late: this.model.late }); }
  words(n, r, c) { const v = this.model.cell(n, r, c); return v && typeof v.v === 'string' && WORD.test(v.v) ? clean(v.v) : ''; }
  /** All that could be a heading in a column, from top to bottom: words, and years or days over numbers. */
  column(n, c) {
    const key = `${n}:${c}`;
    if (this.seen.has(key)) return this.seen.get(key);
    if (!this.lines.has(n)) { const by = new Map(); for (const x of this.model.sheets[n].cells.values()) { const l = by.get(x.c); l ? l.push(x) : by.set(x.c, [x]); } this.lines.set(n, by); }
    const words = [], years = [];
    for (const x of [...(this.lines.get(n).get(c) || [])].sort((a, b) => a.r - b.r)) {
      if (typeof x.v === 'string') { if (WORD.test(x.v)) words.push([x.r, clean(x.v)]); continue; }
      if (typeof x.v !== 'number' || this.number(n, x.r - 1, c)) continue;
      if (x.look.kind === 'date' && x.f === undefined) years.push([x.r, this.date(x)]);
      else if (x.v >= 1950 && x.v <= 2100 && Number.isInteger(x.v)) years.push([x.r, String(x.v)]);
    }
    const got = { words, years };
    this.seen.set(key, got);
    return got;
  }
  /** The heading of a cell: the nearest words above it, or a year. */
  head(n, r, c) {
    const { words, years } = this.column(n, c), above = (l) => { let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1; l[m][0] < r ? (a = m + 1) : (b = m); } return l[a - 1]?.[1] || ''; };
    return above(words) || above(years);
  }
  number(n, r, c) { return typeof this.model.cell(n, r, c)?.v === 'number'; }
  /** The name of a row: the first words in it, before the cell. */
  row(n, r, c) {
    // A name right beside its value, away from the table, belongs to this value alone.
    const beside = c > 2 && !this.model.cell(n, r, c - 2) && this.words(n, r, c - 1);
    if (beside) return beside;
    for (let i = 1; i < c; i++) { const w = this.words(n, r, i); if (w) return w; }
    const first = this.model.cell(n, r, 1);
    return c > 1 && first?.look.kind === 'date' && typeof first.v === 'number' ? this.date(first) : '';
  }
  total(cell) { return TOTAL.test(this.row(cell.n, cell.r, cell.c)) || OVER.test(this.head(cell.n, cell.r, cell.c)); }
  /** "Total, March" */
  of(cell) {
    const a = this.row(cell.n, cell.r, cell.c), b = this.head(cell.n, cell.r, cell.c);
    return a && b && a !== b ? `${a}, ${b}` : a || b;
  }
  /** B12, or Prices!B12 when it lies on another sheet than the one meant. */
  at(cell, home = cell.n) { return (cell.n === home ? '' : `${quoted(this.model.sheets[cell.n].name)}!`) + name(cell.r, cell.c); }
}
module.exports = { Labels, TOTAL, clean };

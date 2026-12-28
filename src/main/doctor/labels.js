'use strict';
// What a cell is called by the words around it: the heading above and the name at the front of its row.
const { name, quoted } = require('./refs');

const clean = (s) => String(s).replace(/\s+/g, ' ').trim().slice(0, 60);
const WORD = /\p{L}/u, TOTAL = /\b(?:totals?|sub-?totals?|sum|gesamt|summe|balance|net|gross|profit|result|grand|average|avg|mean|overall|ytd)\b/i;

class Labels {
  constructor(model) { this.model = model; this.seen = new Map(); }
  words(n, r, c) { const v = this.model.cell(n, r, c); return v && typeof v.v === 'string' && WORD.test(v.v) ? clean(v.v) : ''; }
  /** The heading of a column: the nearest words above that are not part of the data. */
  head(n, r, c) {
    const key = `h${n}:${r}:${c}`;
    if (this.seen.has(key)) return this.seen.get(key);
    let got = '', year = '';
    for (let i = r - 1; i >= Math.max(1, r - 4000); i--) {
      const cell = this.model.cell(n, i, c);
      if (!cell || cell.v === null) continue;
      // Text in a column of text is an entry, not a heading: the row of headings has words beside it too, and no numbers.
      if (typeof cell.v === 'string' && WORD.test(cell.v)) { got = clean(cell.v); break; }
      if (cell.look.kind === 'date' && cell.f === undefined) { year ||= this.model.cell(n, i - 1, c)?.look.kind === 'date' ? '' : require('./styles').show(cell.v, cell.look); }
      if (typeof cell.v === 'number' && cell.v >= 1950 && cell.v <= 2100 && Number.isInteger(cell.v) && !this.number(n, i - 1, c)) year ||= String(cell.v);
    }
    this.seen.set(key, (got = got || year));
    return got;
  }
  number(n, r, c) { return typeof this.model.cell(n, r, c)?.v === 'number'; }
  /** The name of a row: the first words in it, before the cell. */
  row(n, r, c) {
    for (let i = 1; i < c; i++) { const w = this.words(n, r, i); if (w) return w; }
    const first = this.model.cell(n, r, 1);
    return c > 1 && first?.look.kind === 'date' && typeof first.v === 'number' ? require('./styles').show(first.v, first.look) : '';
  }
  total(cell) { return TOTAL.test(this.row(cell.n, cell.r, cell.c)) || TOTAL.test(this.head(cell.n, cell.r, cell.c)); }
  /** "Total, March" */
  of(cell) {
    const a = this.row(cell.n, cell.r, cell.c), b = this.head(cell.n, cell.r, cell.c);
    return a && b && a !== b ? `${a}, ${b}` : a || b;
  }
  /** B12, or Prices!B12 when it lies on another sheet than the one meant. */
  at(cell, home = cell.n) { return (cell.n === home ? '' : `${quoted(this.model.sheets[cell.n].name)}!`) + name(cell.r, cell.c); }
}
module.exports = { Labels, TOTAL, clean };

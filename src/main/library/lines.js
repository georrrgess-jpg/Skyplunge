'use strict';
// A document with its lines and tables as they stand on the page. For searching, lines are joined into paragraphs; who takes
// values out of a paper needs "Total" and "198.60" on the line on which they are printed ("Carry over").
const { Reader } = require('./passages');

class Lines extends Reader {
  constructor() {
    super();
    this.lines = true; // see ./pdf.js
    this.tables = [];
    this.open = null; // the table whose rows are coming in
  }

  where(place) {
    this.open = null;
    super.where(place);
  }

  head(text) {
    this.open = null;
    super.head(text);
  }

  para(text) {
    if (text.trim()) this.open = null;
    super.para(text);
  }

  rowText(cells) {
    if (!this.open) this.tables.push((this.open = { where: this.at, rows: [] }));
    if (!this.full) this.open.rows.push(cells), (this.letters += cells.join('').length);
    return '';
  }

  table(rows) {
    this.open = null;
    rows.forEach((r) => this.rowText(r));
    this.open = null;
  }

  /** @returns [{ where, text }], one for each page or sheet; what stood apart on a line is parted by a tab */
  pages() {
    const out = [];
    for (const b of this.blocks) {
      if (!out.length || out.at(-1).where !== b.where) out.push({ where: b.where, text: [] });
      out.at(-1).text.push((b.text || b.head).replace(/ \| /g, '\t'));
    }
    return out.map((p) => ({ where: p.where, text: p.text.join('\n') }));
  }
}

/**
 * The words of a page of a PDF by where they stand, whatever the order in which the program wrote them there: many write all
 * labels of an invoice first and then all that belongs to them.
 */
function printed(items) {
  const lines = [];
  for (const it of items) {
    if (typeof it.str !== 'string' || !it.str.trim() || Math.abs(it.transform[1]) > Math.abs(it.transform[0])) continue; // what stands upright at the margin
    const size = it.height || Math.abs(it.transform[3]) || 10, x = it.transform[4], y = it.transform[5];
    let line = lines.at(-1);
    if (!line || Math.abs(line.y - y) > Math.max(1.5, Math.min(size, line.size) * 0.4)) line = lines.find((l) => Math.abs(l.y - y) <= Math.max(1.5, Math.min(size, l.size) * 0.4)) || null;
    if (!line) lines.push((line = { y, size, items: [] }));
    line.items.push({ text: it.str, x, end: x + it.width, size });
  }
  return lines.sort((a, b) => b.y - a.y).map((l) => {
    let text = '', end = 0;
    for (const w of l.items.sort((a, b) => a.x - b.x)) {
      const gap = w.x - end;
      if (text && gap > w.size * 1.2) text = `${text.trimEnd()} | `;
      else if (text && gap > w.size * 0.15 && !/\s$/.test(text) && !/^\s/.test(w.text)) text += ' ';
      // Spaces as wide as a column are one.
      text += w.text.replace(/ {4,}/g, ' | ');
      end = w.end;
    }
    return text.trim();
  }).filter(Boolean);
}

module.exports = { Lines, printed };

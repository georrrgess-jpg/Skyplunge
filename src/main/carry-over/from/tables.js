'use strict';
// Rows of cells as a source holds them: what stands under headings becomes a table, and all the rest lines of text.
const { clear } = require('../to/common');
const { roleOf } = require('../labels');

/** A cell in words that can be read in only one way: 1.234 as a number would be taken for a thousand. */
function cellText(v) {
  if (v === null || v === undefined) return '';
  if (v.date) return String(v.date).slice(0, 10);
  if (typeof v !== 'number') return clear(v);
  if (!Number.isFinite(v)) return '';
  if (Number.isInteger(v)) return String(v);
  const n = Number(v.toPrecision(12)), places = (String(n).split('.')[1] || '').length;
  return /e/i.test(String(n)) ? n.toFixed(12).replace(/0+$/, '') : places < 2 ? n.toFixed(2) : places === 3 ? `${n}0` : String(n);
}

/** @param grid { sheet, values, at, tables } of ../../rules/sheet  @returns { tables, passages } */
function sheetParts({ sheet, values, at, tables }) {
  const inside = new Set(), out = [], lines = [], where = (i) => (sheet ? `${sheet}, row ${at[i]}` : `line ${at[i]}`);
  for (const t of tables) {
    if (t.top < 0 || t.last < t.first || t.right === t.left) continue;
    const cut = (i) => Array.from({ length: Math.min(40, t.right - t.left + 1) }, (_, j) => cellText(values[i][t.left + j])), rows = [];
    // Words above figures are headings, but "Total | 198.60" under them is a paper that is written into cells.
    const names = values.slice(t.first, t.last + 1).map((r) => cellText(r[t.left])).filter(Boolean);
    if (t.right - t.left === 1 && names.filter((n) => roleOf(n).role).length * 2 >= names.length) continue;
    for (let i = t.first; i <= t.last; i++) { const cells = cut(i); if (cells.some(Boolean)) rows.push({ where: where(i), cells }); }
    for (let i = t.top; i <= t.last; i++) inside.add(`${i}|${t.left}`);
    out.push({ where: sheet, heads: cut(t.top), rows, left: t.left, right: t.right });
  }
  values.forEach((r, i) => {
    const taken = out.filter((t) => inside.has(`${i}|${t.left}`)), text = r.map((v, j) => (taken.some((t) => j >= t.left && j <= t.right) ? '' : cellText(v))).filter(Boolean).join('\t');
    if (text) lines.push({ where: where(i), text });
  });
  return { tables: out.map(({ where: w, heads, rows }) => ({ where: w, heads, rows })), passages: lines };
}

module.exports = { cellText, sheetParts };

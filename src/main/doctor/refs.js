'use strict';
// Cells by their names and numbers. Rows and columns count from one, as they do in Excel.
const LAST_ROW = 1048576, LAST_COLUMN = 16384;
const letters = (n) => (n > 26 ? letters(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));
const column = (s) => [...s.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
const name = (r, c) => letters(c) + r;
/** One number for a place on a sheet, so that a Map needs no strings. */
const spot = (r, c) => r * 16385 + c;
const at = (key) => ({ r: Math.floor(key / 16385), c: key % 16385 });
/** "B12" as { r, c }, or null */
function read(s) {
  const m = /^\$?([a-z]{1,3})\$?(\d{1,7})$/i.exec(String(s).trim());
  return m && column(m[1]) <= LAST_COLUMN && +m[2] >= 1 && +m[2] <= LAST_ROW ? { r: +m[2], c: column(m[1]) } : null;
}
/** What two places have in common, or null. */
function meet(a, b) {
  if (a.n !== b.n) return null;
  const p = { n: a.n, r1: Math.max(a.r1, b.r1), r2: Math.min(a.r2, b.r2), c1: Math.max(a.c1, b.c1), c2: Math.min(a.c2, b.c2) };
  return p.r1 <= p.r2 && p.c1 <= p.c2 ? p : null;
}
const quoted = (sheet) => (/^[\p{L}_][\p{L}\d_.]*$/u.test(sheet) && !/^[a-z]{1,3}\d+$/i.test(sheet) ? sheet : `'${sheet.replace(/'/g, "''")}'`);
/** [[5, 2], [6, 2], [7, 2], [9, 4]] as "B5:B7, D9" */
function spans(list, most = 6) {
  const all = [...list].sort((a, b) => a[1] - b[1] || a[0] - b[0]), out = [];
  for (const [r, c] of all) {
    const last = out.at(-1);
    if (last && last.c === c && last.to === r - 1) last.to = r;
    else out.push({ c, from: r, to: r });
  }
  // The same cells in one row side by side read as one piece as well.
  const wide = [];
  for (const s of out) {
    const was = wide.find((w) => w.from === s.from && w.to === s.to && w.end === s.c - 1);
    if (was) was.end = s.c;
    else wide.push({ ...s, end: s.c });
  }
  const words = wide.slice(0, most).map((s) => (s.from === s.to && s.c === s.end ? name(s.from, s.c) : `${name(s.from, s.c)}:${name(s.to, s.end)}`));
  return words.join(', ') + (wide.length > most ? ` and ${wide.length - most} more` : '');
}
module.exports = { letters, column, name, spot, at, read, meet, quoted, spans, LAST_ROW, LAST_COLUMN };

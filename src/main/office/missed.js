'use strict';
// Sums down a column that end above an amount, or begin below one: a row was put in at the edge, and the total never heard of it.
// Only plain figures count: a formula next to a sum is mostly the next total.
const SUM = /^=\s*(?:SUM|SUBTOTAL|AVERAGE)\(\s*(?:\d+\s*[,;]\s*)?\$?([A-Z]{1,3})\$?(\d+)\s*:\s*\$?([A-Z]{1,3})\$?(\d+)\s*\)$/i;
const number = (v) => typeof v === 'number' || (v && typeof v === 'object' && typeof v.value === 'number');
const MOST = 5;

/** @param values, formulas the cells of a range  @param top, left its first row and column  @param letters number -> name of a column
 *  @returns [{ at, adds, left: [{ at, name, value }] }] */
function missed(values, formulas, { top, left, letters }) {
  const out = [];
  formulas.forEach((row, i) => row.forEach((f, j) => {
    const m = SUM.exec(String(f ?? '').trim()), col = letters(left + j);
    if (!m || m[1].toUpperCase() !== col || m[3].toUpperCase() !== col || out.length >= MOST) return;
    const from = Number(m[2]) - top, to = Number(m[4]) - top, plain = (r) => r >= 0 && r < values.length && number(values[r]?.[j]) && !String(formulas[r][j] ?? '').startsWith('='), gone = [];
    if (from > to || !plain(to)) return; // it counts something else than amounts
    for (let r = to + 1; r < i && plain(r); r++) gone.push(r);
    for (let r = from - 1; r >= 0 && r !== i && plain(r); r--) gone.unshift(r);
    // A year in the heading is no amount, and a long stretch was left out on purpose.
    const some = gone.filter((r) => !(r < from && values[r][j] >= 1900 && values[r][j] <= 2100));
    if (!some.length || some.length > 3) return;
    out.push({ at: `${col}${top + i}`, adds: `${col}${m[2]} to ${col}${m[4]}`, left: some.map((r) => ({ at: `${col}${top + r}`, name: String(typeof values[r][0] === 'string' && j ? values[r][0] : '').slice(0, 30), value: values[r][j]?.value ?? values[r][j] })) });
  }));
  return out;
}

module.exports = { missed };

'use strict';
// A sheet as a picture that fits on a page: the heading, everything near a finding, what depends on it and the totals.
// Rows in between are folded, and it says how many.
const { name, letters, spot } = require('./refs');
const { show } = require('./styles');
const { isSum } = require('./checks');

const ROWS = 60, COLUMNS = 16;

/** Fills up a set of lines with its neighbors, as long as there is room. */
function keep(want, last, most, gap = 1) {
  const out = new Set([...want].filter((i) => i >= 1 && i <= last).slice(0, most));
  // A gap of one line is not worth a fold.
  for (const i of [...out]) for (let j = 1; j <= gap; j++) if (out.has(i + j + 1) && out.size < most) for (let k = 1; k <= j; k++) out.add(i + k);
  if (out.size < most) for (let i = 1; i <= last && out.size < most && last <= most; i++) out.add(i);
  return [...out].sort((a, b) => a - b);
}
function folds(lines, last) {
  const out = [];
  let was = 0;
  for (const i of [...lines, last + 1]) {
    if (i > was + 1) out.push({ after: was, count: i - was - 1 });
    was = i;
  }
  return out;
}

function map(session, n, focus) {
  const { model, found } = session, sheet = model.sheets[n];
  if (!sheet) throw new Error('no such sheet');
  const here = found.filter((f) => f.n === n), rows = new Set(), cols = new Set(), marks = new Map(), roles = new Map();
  const want = (c, far = 1) => { for (let i = -far; i <= far; i++) if (c.r + i > 0) rows.add(c.r + i); cols.add(c.c); };
  const lines = [], other = [];
  if (focus) {
    const cells = focus.n === n ? focus.cells : [];
    cells.slice(0, 12).forEach((c) => want(c, 2));
    (focus.near || []).filter((c) => c.n === n).slice(0, 10).forEach((c) => { want(c); roles.set(c, 'near'); });
    let i = 0;
    for (const c of focus.depends) {
      if (c.n !== n) { if (other.length < 8) other.push({ n: c.n, sheet: model.sheets[c.n].name, at: name(c.r, c.c), name: session.labels.of(c), value: session.shown(c) }); continue; }
      roles.set(c, 'after');
      if (i++ < 14) want(c, 0);
    }
  }
  for (let r = 1; r <= Math.min(sheet.h, 5); r++) rows.add(r);
  for (let c = 1; c <= Math.min(sheet.w, 3); c++) cols.add(c);
  for (const f of here) f.cells.slice(0, 6).forEach((c) => want(c));
  // The rows of totals, since that is what one looks for.
  for (const c of model.formulaCells) if (c.n === n && isSum(c) && rows.size < ROWS - 8 && session.labels.total(c)) rows.add(c.r);
  for (let r = 6; r <= sheet.h && rows.size < 26; r++) rows.add(r);
  for (let c = 4; c <= sheet.w && cols.size < COLUMNS; c++) cols.add(c);
  for (const f of here) for (const c of f.cells) if (!marks.has(c)) marks.set(c, f);
  const R = keep(rows, sheet.h, ROWS), C = keep(cols, sheet.w, COLUMNS), cells = [];
  for (const r of R) for (const c of C) {
    const cell = sheet.cells.get(spot(r, c));
    if (!cell) continue;
    const f = focus && focus.n === n && focus.cells.includes(cell) ? focus : marks.get(cell), role = roles.get(cell), text = session.shown(cell);
    cells.push({ r, c, t: text.slice(0, 40), ...(typeof cell.v === 'number' && { num: true }), ...(cell.f !== undefined && { f: `=${cell.f}`.slice(0, 300) }), ...(cell.v?.e && { bad: true }), ...(f && { id: f.id }), ...(role && { role }), ...((sheet.rows.has(r) || sheet.cols.has(c)) && { hidden: true }) });
  }
  // Lines from the finding to the formulas that read it, one step at a time, only between cells that can be seen.
  if (focus) {
    const seen = (c) => c.n === n && R.includes(c.r) && C.includes(c.c), from = (focus.kind === 'hidden' ? [...focus.near.slice(0, 4), ...focus.cells] : focus.cells).filter(seen).slice(0, 6), done = new Set(from), line = [...from];
    for (let i = 0; i < line.length && lines.length < 24; i++) for (const u of model.users(line[i])) if (seen(u) && u !== line[i] && lines.length < 24) {
      lines.push([[line[i].r, line[i].c], [u.r, u.c]]);
      if (!done.has(u)) done.add(u), line.push(u);
    }
  }
  return {
    n, name: sheet.name, hidden: sheet.hidden, rows: R.map((r) => ({ r, ...(sheet.rows.has(r) && { hidden: true }) })), cols: C.map((c) => ({ c, name: letters(c), wide: Math.round(sheet.wide.get(c) || 0), ...(sheet.cols.has(c) && { hidden: true }) })),
    foldRows: folds(R, sheet.h), foldCols: folds(C, sheet.w), cells, lines, other, height: sheet.h, width: sheet.w, focus: focus?.id || null,
  };
}
module.exports = { map };

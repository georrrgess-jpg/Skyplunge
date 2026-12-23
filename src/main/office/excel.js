'use strict';
// What Bob does in Excel, through its object model. Runs in ./worker.js. Excel forgets its own list of things
// to undo whenever a program changes something, so every change tells here what was there before.
const { ComError } = require('./com-error');

const MOST_KEPT = 5000; // cells whose old content is kept; for more he asks first
const MOST_ONE_BY_ONE = 400; // cells looked at one after the other when they differ in their look
const FILLED = 20; // that many cells with something in them are not written over without a question
const SHOWN = { rows: 80, columns: 26, letters: 7000, formulas: 25 };
const NAMES = { 2000: '#NULL!', 2007: '#DIV/0!', 2015: '#VALUE!', 2023: '#REF!', 2029: '#NAME?', 2036: '#NUM!', 2042: '#N/A', 2043: '#GETTING_DATA', 2045: '#SPILL!', 2046: '#CONNECT!', 2047: '#BLOCKED!', 2048: '#UNKNOWN!', 2049: '#FIELD!', 2050: '#CALC!' };
const CHARTS = { column: 51, bar: 57, line: 4, pie: 5, area: 1, scatter: -4169, doughnut: -4120 };
const NO_FILL = -4142, UP = 1, DOWN = 2, YES = 1, GUESS = 0, RANGE = 1, PDF = 0, XLSX = 51;

const letters = (n) => (n > 26 ? letters(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));
const number = (s) => [...s.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
const grid = (v) => (Array.isArray(v) ? v : [[v]]);
const show = (v) => (v === null || v === undefined ? '' : v.error ? NAMES[v.error] || '#ERROR!' : v.date ? v.date : v === true ? 'TRUE' : v === false ? 'FALSE' : typeof v === 'number' ? String(Number(v.toPrecision(12))) : v.replace(/[\t\r\n]+/g, ' '));
const size = (r) => [r.get('Rows.Count'), r.get('Columns.Count')];
const address = (r) => r.get('Address', false, false);
const quoted = (name) => (/^[\p{L}_][\p{L}\d_.]*$/u.test(name) && !/^[a-z]{1,3}\d+$/i.test(name) ? name : `'${name.replace(/'/g, "''")}'`);

/** Excel's newer property knows of formulas that fill several cells; older versions do not have it. */
function formulas(r) {
  try {
    return grid(r.get('Formula2'));
  } catch (e) {
    if (e.code !== 'unknown') throw e;
    return grid(r.get('Formula'));
  }
}
function setFormulas(r, rows) {
  const v = rows.length === 1 && rows[0].length === 1 ? rows[0][0] : rows;
  try {
    r.set('Formula2', v);
  } catch (e) {
    if (e.code !== 'unknown') throw e;
    r.set('Formula', v);
  }
}

function sheetOf(wb, name) {
  if (!name) return wb.get('ActiveSheet');
  const all = wb.get('Worksheets'), names = [];
  for (let i = 1, n = all.get('Count'); i <= n; i++) {
    const s = all.get('Item', i), is = s.get('Name');
    if (is.toLowerCase() === name.toLowerCase()) return s;
    names.push(is);
  }
  throw new ComError('nothing', `there is no sheet “${name}”; there is ${names.slice(0, 12).join(', ')}`);
}

/** "B2:C9", "Costs!A1" or "'My sheet'!B:B" as { sheet, range }; nothing means all that is filled in on the sheet in front. */
function place({ doc }, where = '') {
  const m = /^(?:(?:'((?:[^']|'')+)'|([^!']+))!)?(.*)$/.exec(where.trim()), named = m[1]?.replace(/''/g, "'") || m[2];
  const sheet = sheetOf(doc, named);
  let at = m[3].replace(/\$/g, '').trim();
  if (!at) return { sheet, range: used(sheet) };
  if (/^[a-z]{1,3}$/i.test(at)) at = `${at}:${at}`;
  let range;
  try {
    range = sheet.get('Range', at);
  } catch (e) {
    if (e.code !== 'failed') throw e;
    throw new ComError('nothing', `“${where}” is no range there`);
  }
  // A whole column is a million cells; what is filled in is what is meant.
  if (range.get('Rows.Count') > 100000 || range.get('Columns.Count') > 5000) {
    const app = doc.get('Application'), inUse = app.get('Intersect', range, used(sheet));
    if (!inUse) throw new ComError('nothing', `“${where}” is empty`);
    range = inUse;
  }
  return { sheet, range };
}
const used = (sheet) => {
  try {
    return sheet.get('UsedRange');
  } catch (e) {
    if (e.code !== 'unknown') throw e;
    throw new ComError('nothing', 'the sheet in front is a chart, not cells');
  }
};
const full = (sheet, range) => `${quoted(sheet.get('Name'))}!${address(range)}`;

/** What was typed, as Excel should take it. Numbers go as numbers, so that no language reads them another way. */
function typed(v) {
  const s = v.trim();
  if (/^-?(?:\d{1,15}|\d{0,14}\.\d{1,14})$/.test(s) && !/^-?0\d/.test(s)) return Number(s);
  return /^\+?0\d+$|^\+\d[\d ]{6,}$|^\d{16,}$/.test(s) ? `'${s}` : v; // phone numbers, article numbers and cards keep their zeros
}

/** Whether all of it can be put back cell by cell. */
function plainCells(r) {
  for (const p of ['HasArray', 'HasSpill']) {
    try {
      if (r.get(p) !== false) return false;
    } catch (e) {
      if (e.code !== 'unknown') throw e;
    }
  }
  return true;
}

/** One property of a range: { all } when it is the same everywhere, { each } by cell, or null when that would take too long. */
function keep(r, name) {
  const all = r.get(name);
  if (all !== null) return { all };
  const [h, w] = size(r);
  if (h * w > MOST_ONE_BY_ONE) return null;
  return { each: Array.from({ length: h * w }, (_, i) => r.get('Cells').get('Item', Math.floor(i / w) + 1, (i % w) + 1).get(name)) };
}
function putBack(r, name, kept) {
  if (!kept) return;
  if (kept.each) {
    const w = r.get('Columns.Count');
    kept.each.forEach((v, i) => r.get('Cells').get('Item', Math.floor(i / w) + 1, (i % w) + 1).set(name, v));
  } else r.set(name, kept.all);
}

/** Changes what is in cells, and tells how to take it back. */
function changing(ctx, sheet, range, work) {
  const [h, w] = size(range), at = full(sheet, range), can = h * w <= MOST_KEPT && plainCells(range);
  const before = can ? formulas(range) : null, format = can ? keep(range, 'NumberFormat') : null;
  try {
    work();
  } catch (e) {
    if (can) ctx.com.tidy(() => (setFormulas(range, before), putBack(range, 'NumberFormat', format)));
    throw /protected|read-only/i.test(e.message) ? new ComError('protected', 'the sheet is protected') : e;
  }
  return can ? { undo: { kind: 'cells', at, before, after: formulas(range), format } } : {};
}

/** Cells with something in them, as text: "B2 4". */
function filled(range, rows = null) {
  const now = formulas(range), out = [], top = range.get('Row'), left = range.get('Column');
  now.forEach((r, i) => r.forEach((v, j) => v !== '' && v !== null && !(rows && String(rows[i][j]) === String(v)) && out.push(`${letters(left + j)}${top + i} was ${String(v).slice(0, 40)}`)));
  return out;
}

/** The results of what was just written: formulas and what they come to, and every error. */
function results(range) {
  const top = range.get('Row'), left = range.get('Column'), values = grid(range.get('Value')), out = [], wrong = [];
  formulas(range).forEach((r, i) => r.forEach((f, j) => {
    const v = values[i]?.[j], cell = `${letters(left + j)}${top + i}`;
    if (v?.error) wrong.push(`${cell} is ${show(v)}`);
    else if (String(f).startsWith('=')) out.push(`${cell} = ${show(v)}`);
  }));
  return { results: out.slice(0, 12), errors: wrong.slice(0, 20), wrong: wrong.length };
}

/** Where the data is that the cell in use belongs to: a table, or the block of filled cells around it. */
function region({ app, win, doc }, sheet) {
  const mine = win || app.get('ActiveWorkbook.Name') === doc.get('Name'), here = mine && sheet.get('Name') === doc.get('ActiveSheet.Name') ? (win || app).get('ActiveCell') : null;
  const list = here?.get('ListObject') || (sheet.get('ListObjects.Count') === 1 ? sheet.get('ListObjects').get('Item', 1) : null);
  if (list) return { list, range: list.get('Range') };
  const around = here?.get('CurrentRegion');
  return { list: null, range: around && around.get('Cells.Count') > 1 ? around : used(sheet) };
}

/** A column by its letter or by what stands at its top: its number in the range, counted from one. */
function columnOf(range, name) {
  const head = grid(range.get('Rows').get('Item', 1).get('Value'))[0].map((v) => show(v).trim().toLowerCase()), n = head.indexOf(name.trim().toLowerCase());
  if (n >= 0) return n + 1;
  const at = /^[a-z]{1,3}$/i.test(name.trim()) ? number(name.trim()) - range.get('Column') + 1 : 0;
  if (at >= 1 && at <= range.get('Columns.Count')) return at;
  throw new ComError('nothing', `there is no column “${name}”; there is ${head.filter(Boolean).slice(0, 12).join(', ')}`);
}

function state({ doc }) {
  return { name: doc.get('Name'), full: doc.get('FullName'), folder: doc.get('Path'), readonly: !!doc.get('ReadOnly'), saved: !!doc.get('Saved') };
}

const JOBS = {
  state,

  read(ctx, { at = '' }) {
    const { doc } = ctx;
    const { sheet, range } = at === 'selection' ? chosen(ctx) : place(ctx, at);
    const [h, w] = size(range), top = range.get('Row'), left = range.get('Column');
    let rows = Math.min(h, SHOWN.rows);
    const columns = Math.min(w, SHOWN.columns), part = range.get('Resize', rows, columns), values = grid(part.get('Value')), lines = [`\t${Array.from({ length: columns }, (_, j) => letters(left + j)).join('\t')}`];
    let long = 0;
    for (let i = 0; i < rows; i++) {
      const line = `${top + i}\t${values[i].map((v) => show(v).slice(0, 200)).join('\t')}`.replace(/\t+$/, '');
      if ((long += line.length) > SHOWN.letters) rows = i;
      else if (line.includes('\t')) lines.push(line);
    }
    const f = [];
    formulas(part).slice(0, rows).forEach((r, i) => r.forEach((v, j) => String(v).startsWith('=') && f.push(`${letters(left + j)}${top + i} ${v}`)));
    const all = doc.get('Worksheets'), sheets = Array.from({ length: Math.min(all.get('Count'), 40) }, (_, i) => all.get('Item', i + 1).get('Name'));
    return {
      ...state(ctx), sheet: sheet.get('Name'), sheets, at: address(range), rows: h, columns: w, empty: lines.length === 1,
      text: lines.join('\n'), more: rows < h || columns < w ? `only ${address(part.get('Resize', Math.max(1, rows), columns))} is shown` : '',
      formulas: f.slice(0, SHOWN.formulas), formulasLeft: Math.max(0, f.length - SHOWN.formulas),
      head: values[0]?.map(show) || [],
    };
  },

  /** @param rows texts by cell  @param sure whether writing over a lot was agreed to */
  write(ctx, { at, rows, sure = false }) {
    const w = Math.max(...rows.map((r) => r.length)), all = rows.map((r) => Array.from({ length: w }, (_, j) => typed(r[j] ?? '')));
    const spot = at === 'selection' ? chosen(ctx) : place(ctx, at || 'A1'), { sheet } = spot;
    // One value for a whole range fills it, as with Ctrl+Enter.
    const fill = all.length === 1 && w === 1 && spot.range.get('Cells.Count') > 1;
    const range = fill ? spot.range : spot.range.get('Cells').get('Item', 1, 1).get('Resize', all.length, w);
    const [h, wide] = size(range), can = h * wide <= MOST_KEPT && plainCells(range), was = h * wide > MOST_KEPT ? [] : filled(range, fill ? null : all);
    if (!sure && was.length > FILLED) return { ask: `write over ${was.length} filled cells in ${full(sheet, range)} of ${ctx.doc.get('Name')}` };
    if (!sure && !can) return { ask: `write into ${h * wide} cells of ${ctx.doc.get('Name')}, which cannot be undone` };
    const undo = changing(ctx, sheet, range, () => setFormulas(range, all));
    return { at: full(sheet, range), replaced: was.slice(0, 8), replacedLeft: Math.max(0, was.length - 8), ...results(range.get('Resize', Math.min(h, 500), wide)), ...undo };
  },

  /** Adds a row below the data, in the look of what is above it. */
  row(ctx, { values, at = '' }) {
    const { doc } = ctx, { sheet } = place(ctx, at), { list, range } = region(ctx, sheet), row = [values.map(typed)];
    if (values.length > Math.max(range.get('Columns.Count'), 1) && range.get('Cells.Count') > 1) throw new ComError('nothing', `there are only ${range.get('Columns.Count')} columns`);
    if (list) {
      const made = list.get('ListRows').get('Add', undefined, true), r = made.get('Range').get('Cells').get('Item', 1, 1).get('Resize', 1, values.length);
      setFormulas(r, row);
      return { at: full(sheet, r), ...results(r), undo: { kind: 'row', at: `${quoted(sheet.get('Name'))}!`, table: list.get('Name'), n: made.get('Index'), cells: address(r), after: formulas(r) } };
    }
    const blank = range.get('Cells.Count') === 1 && formulas(range)[0][0] === '';
    const n = blank ? range.get('Row') : range.get('Row') + range.get('Rows.Count'), left = letters(range.get('Column'));
    const r = sheet.get('Range', `${left}${n}`).get('Resize', 1, values.length);
    if (filled(r).length) throw new ComError('nothing', `the row below, ${n}, is not empty`);
    const undo = changing({ ...ctx, doc }, sheet, r, () => setFormulas(r, row));
    return { at: full(sheet, r), ...results(r), ...undo };
  },

  /** What a column comes to; nothing is changed. @param how 'Sum', 'Average', 'Max', 'Min' or 'Count' */
  total(ctx, { column, how = 'Sum' }) {
    const { app, doc } = ctx, sheet = doc.get('ActiveSheet'), all = used(sheet);
    const n = columnOf(all, column), col = all.get('Columns').get('Item', n), f = formulas(col), last = f.length - 1;
    let h = f.length;
    // A total that stands below already must not be counted in.
    if (last > 0 && /^=(?:SUM|SUBTOTAL|AVERAGE|MAX|MIN|COUNTA?)\(/i.test(String(f[last][0]))) h = last;
    const r = col.get('Resize', h, 1), count = app.get('WorksheetFunction.Count', r);
    if (!count) throw new ComError('nothing', `there are no numbers in column ${column.toUpperCase()}`);
    return { at: full(sheet, r), count, value: app.get(`WorksheetFunction.${how}`, r) };
  },

  format(ctx, { at, looks }) {
    const { sheet, range } = at === 'selection' ? chosen(ctx) : place(ctx, at), { fit, ...rest } = looks, names = Object.keys(rest), kept = {};
    for (const name of names) {
      const p = name === 'Interior.Color' ? 'Interior.ColorIndex' : name, was = keep(range, p);
      // No colour at all is something else than white, and only the whole range can be asked for it at once.
      if (name === 'Interior.Color') kept[name] = was?.all === NO_FILL ? { all: NO_FILL, as: p } : was && 'all' in was ? keep(range, name) : null;
      else kept[name] = was;
    }
    for (const [name, v] of Object.entries(rest)) range.set(name, v);
    if (fit) range.get('Columns').get('AutoFit');
    return { at: full(sheet, range), ...(names.length && names.every((n) => kept[n]) ? { undo: { kind: 'look', at: full(sheet, range), before: kept, after: Object.fromEntries(names.map((n) => [n, range.get(n)])) } } : {}) };
  },

  sheet({ doc }, { name }) {
    const all = doc.get('Worksheets'), n = all.get('Count');
    for (let i = 1; i <= n; i++) if (all.get('Item', i).get('Name').toLowerCase() === name.toLowerCase()) throw new ComError('nothing', `there is a sheet “${name}” already`);
    const front = doc.get('ActiveSheet'), made = all.get('Add', undefined, all.get('Item', n));
    try {
      made.set('Name', name);
    } finally {
      front.get('Activate'); // a new one comes to the front, but whoever is looking at another goes on looking at it
    }
    return { undo: { kind: 'sheet', name: made.get('Name') } };
  },

  table(ctx, { at }) {
    const { sheet, range } = place(ctx, at), made = sheet.get('ListObjects').get('Add', RANGE, range, undefined, YES);
    return { at: full(sheet, range), name: made.get('Name'), undo: { kind: 'table', at: `${quoted(sheet.get('Name'))}!`, name: made.get('Name') } };
  },

  chart(ctx, { at, type = 'column', title }) {
    const { sheet, range } = place(ctx, at), beside = used(sheet), kind = CHARTS[type] ?? CHARTS.column;
    const spot = [beside.get('Left') + beside.get('Width') + 20, range.get('Top'), 420, 260], shapes = sheet.get('Shapes');
    let shape;
    try {
      shape = shapes.get('AddChart2', -1, kind, ...spot);
    } catch (e) {
      if (e.code !== 'unknown') throw e;
      shape = shapes.get('AddChart', kind, ...spot);
    }
    const chart = shape.get('Chart');
    chart.get('SetSourceData', range);
    if (title) {
      chart.set('HasTitle', true);
      chart.set('ChartTitle.Text', title);
    }
    return { at: full(sheet, range), undo: { kind: 'chart', at: `${quoted(sheet.get('Name'))}!`, name: shape.get('Name') } };
  },

  /** @param by [{ column, down }], at most three */
  sort(ctx, { at, by, sure = false }) {
    const spot = place(ctx, at), { sheet } = spot, range = at && /[:\d]/.test(at.split('!').pop()) ? spot.range : region(ctx, sheet).range;
    const [h, w] = size(range);
    if (!sure && (h * w > MOST_KEPT || !plainCells(range))) return { ask: `sort ${h} rows of ${ctx.doc.get('Name')}, which cannot be undone` };
    const keys = by.slice(0, 3).map((k) => [range.get('Columns').get('Item', columnOf(range, k.column)), k.down ? DOWN : UP]);
    const [a, b = [undefined, undefined], c = [undefined, undefined]] = keys;
    const undo = changing(ctx, sheet, range, () => range.get('Sort', a[0], a[1], b[0], undefined, b[1], c[0], c[1], GUESS));
    return { at: full(sheet, range), ...undo };
  },

  /** @param is what to show, as "Food", ">100" or "*tea*"; nothing shows everything again */
  filter(ctx, { at = '', column, is }) {
    const { sheet } = place(ctx, at), { list, range } = region(ctx, sheet);
    if (!column) {
      if (sheet.get('FilterMode')) sheet.get('ShowAllData');
      return { at: full(sheet, range) };
    }
    const had = list ? list.get('ShowAutoFilter') : sheet.get('AutoFilterMode'), n = columnOf(range, column);
    range.get('AutoFilter', n, is);
    return { at: full(sheet, range), undo: { kind: 'filter', at: full(sheet, range), n, had: !!had, list: !!list } };
  },

  save({ doc }, { as }) {
    if (as) doc.get('SaveAs', as, XLSX);
    else doc.get('Save');
    return state({ doc });
  },

  pdf({ doc }, { file }) {
    doc.get('ActiveSheet').get('ExportAsFixedFormat', PDF, file);
    return { file };
  },

  create({ app }) {
    return state({ doc: app.get('Workbooks').get('Add') });
  },

  /** @returns { done, left }: how many cells were changed by somebody else since and stay as they are */
  undo(ctx, { step, redo }) {
    const { app, doc } = ctx;
    if (step.kind === 'cells') {
      const { range } = place(ctx, step.at), now = formulas(range), [from, to] = redo ? [step.before, step.after] : [step.after, step.before], same = (i, j) => String(now[i]?.[j]) === String(from[i][j]);
      const moved = from.flatMap((r, i) => r.map((v, j) => (String(v) !== String(to[i][j]) ? same(i, j) : null))).filter((v) => v !== null), left = moved.filter((v) => !v).length;
      if (left && left === moved.length) throw new ComError('nothing', `${step.at} has been changed since, so I left it`);
      if (!left) setFormulas(range, to);
      else to.forEach((r, i) => r.forEach((v, j) => String(v) !== String(from[i][j]) && same(i, j) && setFormulas(range.get('Cells').get('Item', i + 1, j + 1), [[v]])));
      if (!redo) putBack(range, 'NumberFormat', step.format);
      return { done: true, left };
    }
    if (step.kind === 'look') {
      const { range } = place(ctx, step.at);
      if (redo) for (const [n, v] of Object.entries(step.after)) v !== null && range.set(n, v);
      else {
        for (const [n, v] of Object.entries(step.after)) if (JSON.stringify(range.get(n)) !== JSON.stringify(v)) throw new ComError('nothing', `${step.at} looks different by now, so I left it`);
        for (const [n, v] of Object.entries(step.before)) putBack(range, v.as || n, v);
      }
      return { done: true };
    }
    if (redo) throw new ComError('nothing', 'that can’t be brought back');
    if (step.kind === 'sheet') {
      const s = sheetOf(doc, step.name), r = used(s), alerts = app.get('DisplayAlerts');
      if (r.get('Cells.Count') > 1 || formulas(r)[0][0] !== '') throw new ComError('nothing', `there is something on the sheet “${step.name}” by now, so I left it`);
      app.set('DisplayAlerts', false);
      try {
        s.get('Delete');
      } finally {
        ctx.com.tidy(() => app.set('DisplayAlerts', alerts));
      }
      return { done: true };
    }
    const { sheet } = place(ctx, step.at);
    if (step.kind === 'table') {
      const list = sheet.get('ListObjects').get('Item', step.name);
      list.set('TableStyle', '');
      list.get('Unlist');
    }
    if (step.kind === 'chart') sheet.get('Shapes').get('Item', step.name).get('Delete');
    if (step.kind === 'row') {
      const row = sheet.get('ListObjects').get('Item', step.table).get('ListRows').get('Item', step.n);
      if (JSON.stringify(formulas(sheet.get('Range', step.cells))) !== JSON.stringify(step.after)) throw new ComError('nothing', `that row of “${doc.get('Name')}” has been changed since, so I left it`);
      row.get('Delete');
    }
    if (step.kind === 'filter') {
      const { range } = place(ctx, step.at);
      if (step.had || step.list) range.get('AutoFilter', step.n);
      else sheet.set('AutoFilterMode', false);
    }
    return { done: true };
  },
};

/** What is selected, if it is cells. */
function chosen({ app, win, doc }) {
  const sheet = doc.get('ActiveSheet'), s = (win || app).get('Selection');
  try {
    if (s?.get('Areas.Count') === 1) return { sheet, range: s.get('Cells.Count') > 100000 ? place({ doc }, address(s)).range : s };
  } catch (e) {
    if (e.code !== 'unknown') throw e;
  }
  throw new ComError('nothing', 'no single block of cells is selected there');
}

module.exports = { JOBS, letters, number, quoted, typed };

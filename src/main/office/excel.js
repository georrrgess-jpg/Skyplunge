'use strict';
// What Bob does in Excel, through its object model. Runs in ./worker.js. Excel forgets its own list of things
// to undo whenever a program changes something, so every change tells here what was there before.
const { ComError } = require('./com-error');
const { missed } = require('./missed');
const { neat, adds, hasHead, isTotal, titleOf } = require('./neat');

const MOST_KEPT = 5000; // cells whose old content is kept; for more he asks first
const MOST_ONE_BY_ONE = 400; // cells looked at one after the other when they differ in their look
const FILLED = 20; // that many cells with something in them are not written over without a question
const SHOWN = { rows: 80, columns: 26, letters: 7000, formulas: 25 };
const NAMES = { 2000: '#NULL!', 2007: '#DIV/0!', 2015: '#VALUE!', 2023: '#REF!', 2029: '#NAME?', 2036: '#NUM!', 2042: '#N/A', 2043: '#GETTING_DATA', 2045: '#SPILL!', 2046: '#CONNECT!', 2047: '#BLOCKED!', 2048: '#UNKNOWN!', 2049: '#FIELD!', 2050: '#CALC!' };
const CHARTS = { column: 51, bar: 57, line: 4, pie: 5, area: 1, scatter: -4169, doughnut: -4120 };
const DATA = -4121, UPWARDS = -4162, LOOKS_ONLY = 3, BY_FORMULA = -4123, WRONG = 16, LIKE_ABOVE = 0, LIKE_BELOW = 1; // xlShiftDown, xlFillFormats, xlCellTypeFormulas, xlErrors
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

/** The cells whose text Excel would take for a number, a date or a yes when it is put back, as a post code with a nought. */
function wordy(range) {
  const values = grid(range.get('Value')), out = [];
  values.forEach((r, i) => r.forEach((v, j) => typeof v === 'string' && AS_FIGURE.test(v) && out.push(`${i},${j}`)));
  return out;
}
const AS_FIGURE = /\d|^\s*(?:true|false)\s*$/i;
/** Rows of formulas, with those cells marked as text. */
const asText = (rows, texts = []) => (texts.length ? rows.map((r, i) => r.map((f, j) => (texts.includes(`${i},${j}`) && !String(f).startsWith('=') ? `'${f}` : f))) : rows);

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
  const before = can ? formulas(range) : null, format = can ? keep(range, 'NumberFormat') : null, text = can ? wordy(range) : [];
  try {
    work();
  } catch (e) {
    if (can) ctx.com.tidy(() => (setFormulas(range, asText(before, text)), putBack(range, 'NumberFormat', format)));
    throw /protected|read-only/i.test(e.message) ? new ComError('protected', 'the sheet is protected') : e;
  }
  return can ? { undo: { kind: 'cells', at, before, after: formulas(range), format, text: [text, wordy(range)] } } : {};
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

/** Every cell of the workbook that shows an error now, so that a change can tell what it broke elsewhere. */
function broken({ doc }) {
  const all = doc.get('Worksheets'), out = new Set();
  for (let i = 1, n = Math.min(all.get('Count'), 12); i <= n; i++) {
    const s = all.get('Item', i), at = quietly(() => s.get('UsedRange').get('SpecialCells', BY_FORMULA, WRONG)); // without any it is an error of its own
    if (!at || at.get('Cells.Count') > 200) continue;
    for (const a of address(at).split(',')) quietly(() => { const r = s.get('Range', a), top = r.get('Row'), left = r.get('Column'); grid(r.get('Value')).forEach((l, y) => l.forEach((v, j) => v?.error && out.add(`${quoted(s.get('Name'))}!${letters(left + j)}${top + y} (${show(v)})`))); });
  }
  return out;
}
/** What this program or this cell may not have is done without. */
function quietly(fn) {
  try {
    return fn();
  } catch (e) {
    if (e.code !== 'unknown' && e.code !== 'failed') throw e;
    return null;
  }
}
/** Does something and tells which cells show an error since, apart from those just written. */
function watching(ctx, work) {
  const before = broken(ctx), got = work(), mine = new Set(got.errors?.map((e) => e.split(' ')[0]) || []), sheet = got.at?.split('!')[0];
  const since = [...broken(ctx)].filter((c) => !before.has(c) && !(c.startsWith(`${sheet}!`) && mine.has(c.slice(sheet.length + 1).split(' ')[0])));
  return since.length ? { ...got, broke: since.slice(0, 8), brokeAll: since.length } : got;
}

/** Gives a block of cells the look of a finished sheet. @returns the steps to take it back, or null when it is no table */
function dress(ctx, sheet, range) {
  const plan = neat(grid(range.get('Value')), formulas(range));
  if (!plan) return null;
  const part = ({ rows, cols }) => range.get('Cells').get('Item', rows[0], cols[0]).get('Resize', rows[1] - rows[0] + 1, cols[1] - cols[0] + 1), steps = [];
  for (const l of plan.looks) {
    const at = part(l);
    // What somebody has chosen already stays: a format of their own, a colour of their own.
    if (l.looks.NumberFormat && at.get('NumberFormat') !== 'General') continue;
    const looks = { ...l.looks };
    if (looks['Interior.Color'] !== undefined && at.get('Interior.ColorIndex') !== NO_FILL) delete looks['Interior.Color'], delete looks['Font.Color'];
    const { undo } = JOBS.format(ctx, { at: full(sheet, at), looks });
    if (undo) steps.push(undo);
  }
  range.get('Columns').get('AutoFit');
  return { ...plan, steps };
}

/** A long list keeps its head in view. */
function held({ app, win }, row) {
  const w = win || app.get('ActiveWindow');
  if (w.get('FreezePanes') || w.get('ScrollRow') !== 1) return;
  w.set('SplitColumn', 0);
  w.set('SplitRow', row);
  w.set('FreezePanes', true);
}

/** Where the data is that the cell in use belongs to: a table, or the block of filled cells around it. */
function region({ app, win, doc }, sheet) {
  const mine = win || app.get('ActiveWorkbook.Name') === doc.get('Name'), here = mine && sheet.get('Name') === doc.get('ActiveSheet.Name') ? (win || app).get('ActiveCell') : null;
  const list = here?.get('ListObject') || (sheet.get('ListObjects.Count') === 1 ? sheet.get('ListObjects').get('Item', 1) : null);
  if (list) return { list, range: list.get('Range') };
  const around = here?.get('CurrentRegion');
  return { list: null, range: around && around.get('Cells.Count') > 1 ? around : used(sheet) };
}

/** The same, with the rows that empty ones cut off from it, as long as they are of its kind. */
function listed(ctx, sheet) {
  const { list, range } = region(ctx, sheet), all = used(sheet), [h, w] = size(range), rows = all.get('Rows.Count');
  if (list || all.get('Column') !== range.get('Column') || all.get('Columns.Count') !== w || rows > 20000) return range;
  const values = grid(all.get('Value')), at = range.get('Row') - all.get('Row'), empty = (r) => r.every((v) => v === null || v === ''), sort = (v) => (v?.date ? 'date' : typeof v);
  // What two rows have in the same column is of one kind; a head or another list is not.
  const alike = (a, b) => { const both = a.map((v, i) => [v, b[i]]).filter(([x, y]) => x !== null && x !== '' && y !== null && y !== ''); return both.length >= Math.ceil(w / 2) && both.every(([x, y]) => sort(x) === sort(y)); };
  let from = at, to = at + h;
  const sample = values[at + (h > 1 ? 1 : 0)];
  for (let i = to; i < rows; i++) if (!empty(values[i])) { if (i - to > 5 || !alike(sample, values[i]) || hasHead(values.slice(i, i + 3))) break; to = i + 1; }
  for (let i = at - 1; i >= 0; i--) if (!empty(values[i])) { if (from - i > 6 || (!alike(sample, values[i]) && !hasHead([values[i], sample]))) break; from = i; }
  return all.get('Rows').get('Item', from + 1).get('Resize', to - from, w);
}

/** A column by its letter or by what stands at its top: its number in the range, counted from one. */
function columnOf(range, name, ctx = null) {
  // The one the cursor is in, and "the second column".
  const cols = range.get('Columns.Count'), nth = /^(?:the )?(first|second|third|fourth|fifth|sixth|last|\d{1,2}(?:st|nd|rd|th)) column$/i.exec(name.trim())?.[1].toLowerCase();
  if (/^this column$/i.test(name) && ctx) {
    const at = (ctx.win || ctx.app).get('ActiveCell').get('Column') - range.get('Column') + 1;
    if (at >= 1 && at <= cols) return at;
    throw new ComError('nothing', 'the cell you are in is beside the list; click into the column first');
  }
  if (nth) {
    const at = nth === 'last' ? cols : parseInt(nth, 10) || ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'].indexOf(nth) + 1;
    if (at <= cols) return at;
    throw new ComError('nothing', `there are only ${cols} columns`);
  }
  const head = grid(range.get('Rows').get('Item', 1).get('Value'))[0].map((v) => show(v).trim().toLowerCase()), n = head.indexOf(name.trim().toLowerCase());
  if (n >= 0) return n + 1;
  const at = /^[a-z]{1,3}$/i.test(name.trim()) ? number(name.trim()) - range.get('Column') + 1 : 0;
  if (at >= 1 && at <= range.get('Columns.Count')) return at;
  throw new ComError('nothing', `there is no column “${name}”; there is ${head.filter(Boolean).slice(0, 12).join(', ')}`);
}

/** "#head" is the first row of the list, "#column Price" one of its columns. */
function partOf(ctx, at) {
  const m = /^#(head|column (.+))$/i.exec(at || '');
  if (!m) return null;
  const sheet = ctx.doc.get('ActiveSheet'), { range } = region(ctx, sheet);
  return { sheet, range: m[2] ? range.get('Columns').get('Item', columnOf(range, m[2], ctx)) : range.get('Rows').get('Item', 1) };
}

/** One row, where what stands as { r1c1 } is a formula as it reads in the row above. */
function put(r, cells) {
  setFormulas(r, [Array.from({ length: r.get('Columns.Count') }, (_, j) => (cells[j]?.r1c1 ? '' : cells[j] ?? ''))]);
  cells.forEach((c, j) => c?.r1c1 && r.get('Cells').get('Item', 1, j + 1).set('FormulaR1C1', c.r1c1));
}
/** What a new row takes over from the one above it: its look, and its formulas where nothing was given. */
function following(sheet, { n, w, left }, given) {
  const up = sheet.get('Range', `${left}${n - 1}`).get('Resize', 1, w), f = formulas(up)[0], own = grid(up.get('FormulaR1C1'))[0];
  const cells = Array.from({ length: w }, (_, j) => (given[j] === undefined || given[j] === '' ? (String(f[j]).startsWith('=') ? { r1c1: own[j] } : '') : given[j]));
  return { cells, carried: cells.filter((c) => c?.r1c1).length, looks: () => quietly(() => up.get('AutoFill', up.get('Resize', 2, w), LOOKS_ONLY)) };
}
/** Makes room above the total, puts the row in, and has the total count it. */
function above(ctx, sheet, { r, n, w, first, left, row }) {
  const { cells, carried } = following(sheet, { n, w, left }, row), whole = sheet.get('Range', `${left}${n}`).get('Resize', 1, w), can = plainCells(whole);
  if (!can) throw new ComError('nothing', 'the total there is of a kind that I can’t move');
  whole.get('Insert', DATA, LIKE_ABOVE);
  const made = sheet.get('Range', `${left}${n}`).get('Resize', 1, w), sums = sheet.get('Range', `${left}${n + 1}`).get('Resize', 1, w), was = formulas(sums);
  try {
    put(made, cells);
    // A range that ended with the last row goes on to the new one.
    const now = was.map((l) => l.map((f) => (String(f).startsWith('=') ? String(f).replace(new RegExp(`(:\\$?[A-Z]{1,3}\\$?)${n - 1}(?!\\d)`, 'gi'), `$1${n}`) : f)));
    if (JSON.stringify(now) !== JSON.stringify(was)) setFormulas(sums, now);
  } catch (e) {
    ctx.com.tidy(() => made.get('Delete', UPWARDS));
    throw e;
  }
  return { at: full(sheet, made), ...results(made), carried, total: `${left}${n + 1}`, sums: results(sums).results, undo: { kind: 'insert', at: full(sheet, made), after: formulas(made), first, sums: { from: was, to: formulas(sums) } } };
}

function state({ doc }) {
  return { name: doc.get('Name'), full: doc.get('FullName'), folder: doc.get('Path'), readonly: !!doc.get('ReadOnly'), saved: !!doc.get('Saved') };
}

/** What a chart is wanted of when nobody says so: the cells that are selected, or else the data around the cell in use. */
function figuresHere(ctx) {
  const sheet = ctx.doc.get('ActiveSheet'), picked = quietly(() => chosen(ctx).range), range = picked?.get('Cells.Count') > 2 ? picked : region(ctx, sheet).range, all = grid(range.get('Value'));
  if (range.get('Cells.Count') > MOST_KEPT * 4) throw new ComError('nothing', 'that is too much for one chart; select the part that matters');
  if (all.length < 2 || !all.some((l) => l.some((v) => typeof v === 'number'))) throw new ComError('nothing', 'there are no figures here to draw');
  return { sheet, range };
}

/**
 * The columns that can be drawn: one with nothing but words, after the first, would be a flat line.
 * @returns { cols: counted from nought, labels: whether the first one holds years or numbers, which Excel would draw as figures }
 */
function drawable(range, named, kind) {
  const [h, w] = size(range), all = Array.from({ length: w }, (_, c) => c);
  if (h * w > MOST_KEPT * 4 || w > 20) return { cols: all, labels: false };
  const body = grid(range.get('Value')).slice(named ? 1 : 0), figures = all.filter((c) => c && body.some((l) => typeof l[c] === 'number'));
  if (!figures.length) return { cols: all, labels: false };
  const labels = named && kind !== CHARTS.scatter && body.every((l) => typeof l[0] === 'number');
  return { cols: labels ? figures : [0, ...figures], labels };
}

const WIDE = 460, HIGH = 280, GAP = 18;
/** A place beside the data where no other chart or picture is: under those that are there. */
function free(sheet, range) {
  const filledIn = used(sheet), left = filledIn.get('Left') + filledIn.get('Width') + 20, shapes = sheet.get('Shapes'), others = [];
  for (let i = 1, n = Math.min(shapes.get('Count'), 60); i <= n; i++) others.push(['Left', 'Top', 'Width', 'Height'].map((k) => shapes.get('Item', i).get(k)));
  let top = range.get('Top');
  for (const [x, y, w, h] of others.sort((a, b) => a[1] - b[1])) if (x < left + WIDE && x + w > left && y < top + HIGH + GAP && y + h + GAP > top) top = y + h + GAP;
  return [left, top, WIDE, HIGH];
}
function drawn(sheet, kind, spot) {
  const shapes = sheet.get('Shapes');
  try {
    return shapes.get('AddChart2', -1, kind, ...spot);
  } catch (e) {
    if (e.code !== 'unknown') throw e;
    return shapes.get('AddChart', kind, ...spot);
  }
}

/** What a total of the sheet in front leaves out, before it is handed on. */
function leftOut(sheet) {
  const r = used(sheet), [h, w] = size(r), part = r.get('Resize', Math.min(h, 2000), Math.min(w, 60));
  return missed(grid(part.get('Value')), formulas(part), { top: part.get('Row'), left: part.get('Column'), letters });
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
  write(ctx, args) {
    return watching(ctx, () => JOBS.put(ctx, args));
  },

  put(ctx, { at, rows, sure = false }) {
    const w = Math.max(...rows.map((r) => r.length)), all = rows.map((r) => Array.from({ length: w }, (_, j) => typed(r[j] ?? '')));
    const spot = at === 'selection' ? chosen(ctx) : place(ctx, at || 'A1'), { sheet } = spot;
    // One value for a whole range fills it, as with Ctrl+Enter.
    const fill = all.length === 1 && w === 1 && spot.range.get('Cells.Count') > 1;
    const range = fill ? spot.range : spot.range.get('Cells').get('Item', 1, 1).get('Resize', all.length, w);
    const [h, wide] = size(range), can = h * wide <= MOST_KEPT && plainCells(range), was = h * wide > MOST_KEPT ? [] : filled(range, fill ? null : all);
    if (!sure && was.length > FILLED) return { ask: `write over ${was.length} filled cells in ${full(sheet, range)} of ${ctx.doc.get('Name')}` };
    if (!sure && !can) return { ask: `write into ${h * wide} cells of ${ctx.doc.get('Name')}, which cannot be undone` };
    const before = quietly(() => used(sheet)), empty = !!before && before.get('Cells.Count') === 1 && formulas(before)[0][0] === '';
    const undo = changing(ctx, sheet, range, () => setFormulas(range, all));
    // The first thing on an empty sheet gets the look that somebody would give it by hand.
    const made = empty && h > 1 && wide > 1 && h * wide <= MOST_KEPT ? quietly(() => dress(ctx, sheet, range)) : null;
    if (made && undo.undo) undo.undo.bare = true;
    if (made && h > 20) quietly(() => held(ctx, range.get('Row')));
    return { at: full(sheet, range), neat: !!made, replaced: was.slice(0, 8), replacedLeft: Math.max(0, was.length - 8), ...results(range.get('Resize', Math.min(h, 500), wide)), ...undo };
  },

  /** The look of a finished sheet for what is there already. */
  neat(ctx, { at = '' }) {
    const { sheet, range } = at === 'selection' ? chosen(ctx) : at ? place(ctx, at) : { sheet: ctx.doc.get('ActiveSheet'), range: region(ctx, ctx.doc.get('ActiveSheet')).range };
    if (range.get('Cells.Count') > MOST_KEPT * 4) throw new ComError('nothing', 'that is too much at once; name a smaller range');
    const made = dress(ctx, sheet, range);
    if (!made) throw new ComError('nothing', `${full(sheet, range)} has no row of headings at its top, so it is no table yet`);
    return { at: full(sheet, range), total: made.total, ...(made.steps.length ? { undo: { kind: 'several', steps: made.steps } } : {}) };
  },

  /** The row that the cell in use is in, with what stands over each of its cells. */
  here(ctx, { subjects } = {}) {
    if (subjects) return require('./subjects')(ctx.win, subjects);
    const sheet = ctx.doc.get('ActiveSheet'), cell = (ctx.win || ctx.app).get('ActiveCell'), { range } = region(ctx, sheet), [h, w] = size(range), at = cell.get('Row') - range.get('Row');
    if (at < 0 || at >= h || w < 1) return { sheet: sheet.get('Name'), head: [], row: [] };
    const line = (i) => grid(range.get('Rows').get('Item', i + 1).get('Resize', 1, Math.min(w, SHOWN.columns)).get('Value'))[0];
    const first = line(0), headed = at > 0 && first.every((v) => v === null || v === '' || typeof v === 'string');
    return { sheet: sheet.get('Name'), at: cell.get('Row'), head: headed ? first.map(show) : [], row: headed ? line(at).map(show) : [] };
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
    const first = range.get('Row'), h = range.get('Rows.Count'), w = range.get('Columns.Count'), left = letters(range.get('Column'));
    const tail = !blank && h > 2 ? range.get('Rows').get('Item', h) : null, total = tail && isTotal(grid(tail.get('Value'))[0], formulas(tail)[0]);
    const n = blank ? first : first + h - (total ? 1 : 0), r = sheet.get('Range', `${left}${n}`).get('Resize', 1, Math.max(values.length, blank ? 1 : w));
    if (total) return above(ctx, sheet, { r, n, w, first, left, row: row[0] });
    if (filled(r).length) throw new ComError('nothing', `the row below, ${n}, is not empty`);
    const like = !blank && h > 1 ? following(sheet, { n, w, left }, row[0]) : { cells: row[0], looks: () => {} };
    const undo = changing(ctx, sheet, r, () => (like.looks(), put(r, like.cells)));
    return { at: full(sheet, r), ...results(r), carried: like.carried || 0, ...undo };
  },

  /** What a column comes to; nothing is changed. @param how 'Sum', 'Average', 'Max', 'Min' or 'Count' */
  total(ctx, { column, how = 'Sum' }) {
    const { app, doc } = ctx, sheet = doc.get('ActiveSheet'), all = used(sheet);
    const n = columnOf(all, column, ctx), col = all.get('Columns').get('Item', n), f = formulas(col), last = f.length - 1;
    let h = f.length;
    // A total that stands below already must not be counted in.
    if (last > 0 && /^=(?:SUM|SUBTOTAL|AVERAGE|MAX|MIN|COUNTA?)\(/i.test(String(f[last][0]))) h = last;
    const r = col.get('Resize', h, 1), count = app.get('WorksheetFunction.Count', r);
    if (!count) throw new ComError('nothing', `there are no numbers in ${/ column$/.test(column) ? column : `column ${column.toUpperCase()}`}`);
    return { at: full(sheet, r), count, value: app.get(`WorksheetFunction.${how}`, r) };
  },

  format(ctx, { at, looks }) {
    const { sheet, range } = at === 'selection' ? chosen(ctx) : partOf(ctx, at) || place(ctx, at), { fit, ...rest } = looks, names = Object.keys(rest), kept = {};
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

  /** What stands at the top of the selection goes down: through the selection, or as far as the list beside it. */
  filldown(ctx, { sure = false }) {
    const { sheet, range } = chosen(ctx), [h, w] = size(range), row = range.get('Row'), left = range.get('Column'), top = range.get('Rows').get('Item', 1), what = grid(top.get('FormulaR1C1'))[0];
    if (what.some((f) => f === '' || f === null)) throw new ComError('nothing', 'the cell you are in is empty; click on the one that should go down');
    const all = region(ctx, sheet).range, rows = all.get('Rows.Count'), end = all.get('Row') + rows - 1, tail = rows > 2 && end > row ? all.get('Rows').get('Item', rows) : null;
    const last = h > 1 ? row + h - 1 : end - (tail && isTotal(grid(tail.get('Value'))[0], formulas(tail)[0]) ? 1 : 0), n = last - row;
    if (n < 1) throw new ComError('nothing', 'there is nothing beside it further down, so I can’t tell how far it should go; select as far as you want it');
    const to = sheet.get('Range', `${letters(left)}${row + 1}`).get('Resize', n, w), was = filled(to);
    if (!sure && was.length) return { ask: `write over ${was.length === 1 ? 'the filled cell' : `${was.length} filled cells`} in ${full(sheet, to)}` };
    const undo = changing(ctx, sheet, to, () => what.forEach((f, j) => {
      const col = to.get('Columns').get('Item', j + 1), look = quietly(() => top.get('Cells').get('Item', 1, j + 1).get('NumberFormat'));
      if (look) col.set('NumberFormat', look);
      col.set('FormulaR1C1', f);
    }));
    return { at: full(sheet, to), n, ...results(to), ...undo };
  },

  /** A column as it is now, on another sheet: with what its formulas come to, since there they would point at other cells. */
  copycolumn(ctx, { column, to = '' }) {
    const { doc } = ctx, sheet = doc.get('ActiveSheet'), from = sheet.get('Name'), all = doc.get('Worksheets'), names = Array.from({ length: all.get('Count') }, (_, i) => all.get('Item', i + 1).get('Name')).filter((n) => n !== from);
    if (!to && names.length !== 1) throw new ComError('nothing', names.length ? `there are ${names.length} other sheets, ${names.slice(0, 6).join(', ')}; say which one` : 'there is no other sheet yet');
    const other = sheetOf(doc, to || names[0]);
    if (other.get('Name') === from) throw new ComError('nothing', 'that is the sheet it is on');
    const { range } = region(ctx, sheet), n = columnOf(range, column, ctx), col = range.get('Columns').get('Item', n), h = col.get('Rows.Count'), top = col.get('Row'), f = formulas(col);
    if (h > MOST_KEPT) throw new ComError('nothing', 'that is too much at once');
    const values = grid(col.get('Value2')), marks = wordy(col), there = used(other), free = there.get('Cells.Count') === 1 && formulas(there)[0][0] === '';
    const spot = (c) => other.get('Range', `${letters(c)}${top}`).get('Resize', h, 1), same = spot(col.get('Column'));
    const dest = free || !filled(same).length ? same : spot(there.get('Column') + there.get('Columns.Count'));
    const undo = changing(ctx, other, dest, () => (setFormulas(dest, asText(f.map(([x], i) => [String(x).startsWith('=') ? values[i][0] ?? '' : x]), marks)), putBack(dest, 'NumberFormat', keep(col, 'NumberFormat'))));
    quietly(() => dest.get('Columns').get('AutoFit'));
    return { at: full(other, dest), title: show(values[0][0]) || column, rows: h - (hasHead(grid(range.get('Rows').get('Item', 1).get('Resize', Math.min(h, 4)).get('Value'))) ? 1 : 0), sheet: other.get('Name'), column: letters(dest.get('Column')), formulas: f.filter(([x]) => String(x).startsWith('=')).length, ...undo };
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
    const spot = at ? place(ctx, at) : figuresHere(ctx), { sheet } = spot, kind = CHARTS[type] ?? CHARTS.column, round = kind === CHARTS.pie || kind === CHARTS.doughnut;
    let { range } = spot;
    // A total among the figures would stand over all of them, and in a pie be half of it.
    const [h, w] = size(range), last = h > 2 ? range.get('Rows').get('Item', h) : null, less = !!last && isTotal(grid(last.get('Value'))[0], formulas(last)[0]);
    if (less) range = range.get('Resize', h - 1, w);
    const head = grid(range.get('Rows').get('Item', 1).get('Value'))[0], named = head.slice(1).some((v) => typeof v === 'string' && v), { cols, labels } = drawable(range, named, kind);
    const shape = drawn(sheet, kind, free(sheet, range)), chart = shape.get('Chart'), words = title || (named ? titleOf([head[0], ...cols.filter(Boolean).map((c) => head[c])].map(show)) : '');
    const [top, left, bottom] = [range.get('Row'), range.get('Column'), range.get('Row') + size(range)[0] - 1], part = (c, from = top) => `${letters(left + c)}${from}:${letters(left + c)}${bottom}`;
    chart.get('SetSourceData', cols.length === w ? range : sheet.get('Range', cols.map((c) => part(c)).join(',')), ...(labels ? [2] : [])); // 2: a column is a line of its own, however few rows
    if (labels) cols.forEach((_, i) => quietly(() => chart.get('SeriesCollection', i + 1).set('XValues', sheet.get('Range', part(0, top + 1)))));
    chart.set('HasTitle', !!words);
    if (words) chart.set('ChartTitle.Text', words);
    if (!round) quietly(() => chart.set('HasLegend', cols.filter(Boolean).length > 1)); // for one row of figures the title says it all
    else quietly(() => { const s = chart.get('SeriesCollection', 1); s.set('HasDataLabels', true); s.set('DataLabels.ShowPercentage', true); s.set('DataLabels.ShowValue', false); });
    return { at: full(sheet, range), title: words, less, undo: { kind: 'chart', at: `${quoted(sheet.get('Name'))}!`, name: shape.get('Name') } };
  },

  /** @param by [{ column, down }], at most three */
  sort(ctx, { at, by, sure = false }) {
    const spot = place(ctx, at), { sheet } = spot;
    let range = at && /[:\d]/.test(at.split('!').pop()) ? spot.range : region(ctx, sheet).range;
    const [all, w] = size(range), last = all > 3 ? range.get('Rows').get('Item', all) : null, h = last && isTotal(grid(last.get('Value'))[0], formulas(last)[0]) ? all - 1 : all;
    if (h < all) range = range.get('Resize', h, w); // the total stays where it is
    if (!sure && (h * w > MOST_KEPT || !plainCells(range))) return { ask: `sort ${h} rows of ${ctx.doc.get('Name')}, which cannot be undone` };
    const keys = by.slice(0, 3).map((k) => [range.get('Columns').get('Item', columnOf(range, k.column, ctx)), k.down ? DOWN : UP]);
    const [a, b = [undefined, undefined], c = [undefined, undefined]] = keys;
    const undo = changing(ctx, sheet, range, () => range.get('Sort', a[0], a[1], b[0], undefined, b[1], c[0], c[1], h * w <= MOST_KEPT * 4 && hasHead(grid(range.get('Value'))) ? YES : GUESS));
    return { at: full(sheet, range), ...undo };
  },

  /** A row with the sums below the data, for the columns where a sum says something. */
  totals(ctx) {
    const sheet = ctx.doc.get('ActiveSheet'), { list, range } = region(ctx, sheet), [h, w] = size(range), top = range.get('Row'), left = range.get('Column');
    if (h < 3 || h * w > MOST_KEPT * 20) throw new ComError('nothing', h < 3 ? 'there is no list of figures here to add up' : 'that is too much to go through at once');
    const values = grid(range.get('Value')), was = formulas(range.get('Rows').get('Item', h))[0], head = hasHead(values), body = values.slice(head ? 1 : 0), names = values[0].map((v, j) => (head ? show(v) : `Column ${letters(left + j)}`));
    if (list?.get('ShowTotals') || isTotal(values[h - 1], was)) throw new ComError('nothing', `there is a total already, in row ${top + h - 1}`);
    const cols = names.map((n, j) => j).filter((j) => (j || w === 1) && adds(names[j], body.map((r) => r[j])));
    if (!cols.length) throw new ComError('nothing', 'there are no figures here to add up');
    const row = sheet.get('Range', `${letters(left)}${top + h}`).get('Resize', 1, w), column = (j) => letters(left + j);
    if (list) {
      list.set('ShowTotals', true);
      names.forEach((_, j) => quietly(() => list.get('ListColumns').get('Item', j + 1).set('TotalsCalculation', cols.includes(j) ? 1 : 0))); // xlTotalsCalculationSum
    } else if (filled(row).length) throw new ComError('nothing', `there is something in row ${top + h} already, where the total would go`);
    const steps = [];
    if (!list) {
      const cells = names.map((_, j) => (cols.includes(j) ? `=SUM(${column(j)}${top + (head ? 1 : 0)}:${column(j)}${top + h - 1})` : j === 0 ? 'Total' : ''));
      steps.push(changing(ctx, sheet, row, () => setFormulas(row, [cells])).undo);
      for (const j of cols) {
        const format = range.get('Cells').get('Item', h, j + 1).get('NumberFormat');
        if (format && format !== 'General') steps.push(JOBS.format(ctx, { at: full(sheet, row.get('Cells').get('Item', 1, j + 1)), looks: { NumberFormat: format } }).undo);
      }
      steps.push(JOBS.format(ctx, { at: full(sheet, row), looks: { 'Font.Bold': true } }).undo);
    }
    const now = grid(row.get('Value'))[0];
    return { at: full(sheet, row), row: top + h, sums: cols.map((j) => [names[j], now[j]]), undo: list ? { kind: 'totals', at: `${quoted(sheet.get('Name'))}!`, name: list.get('Name') } : { kind: 'several', steps: steps.filter(Boolean) } };
  },

  /** The first row stays in view when the sheet is scrolled. */
  hold({ app, win, doc }) {
    const w = win || app.get('ActiveWindow');
    if (w.get('FreezePanes')) throw new ComError('nothing', 'a part of the sheet stays in view already');
    w.set('ScrollRow', 1);
    held({ app, win }, 1);
    return { undo: { kind: 'hold', at: `${quoted(doc.get('ActiveSheet.Name'))}!` } };
  },

  /**
   * Makes a list clean: words without spaces around them, no empty rows. Rows that are there twice only go when that is asked for.
   * @param twice whether they go  @param by the columns that make two rows the same; all of them when left out
   */
  clean(ctx, args) {
    return watching(ctx, () => JOBS.weed(ctx, args)); // a formula elsewhere may have pointed at a row that goes
  },

  weed(ctx, { at = '', twice = false, by = [], check = false, sure = false }) {
    const { sheet } = place(ctx, at), range = at && /[:\d]/.test(at.split('!').pop()) ? place(ctx, at).range : listed(ctx, sheet), [h, w] = size(range);
    if (sheet.get('FilterMode')) throw new ComError('nothing', 'some rows are hidden by a filter, so I left it; show them all first');
    if (h * w > MOST_KEPT * 20) throw new ComError('nothing', 'that is too much to go through at once; name a part of it');
    if (!sure && (h * w > MOST_KEPT || !plainCells(range))) return { ask: `clean up ${h} rows of ${ctx.doc.get('Name')}, which cannot be undone` };
    const values = grid(range.get('Value')), was = formulas(range), total = h > 2 && isTotal(values[h - 1], was[h - 1]), keys = by.map((c) => columnOf(range, c, ctx) - 1), seen = new Set(), gone = [], same = [];
    values.forEach((r, i) => {
      if (!r.some((v) => v !== null && v !== '')) return void (twice || gone.push(i));
      if (total && i === h - 1) return;
      const key = JSON.stringify((keys.length ? keys.map((k) => r[k]) : r).map((v) => show(v).replace(/[\s\u00a0]+/g, ' ').trim().toLowerCase()));
      if (seen.has(key)) same.push(i);
      seen.add(key);
    });
    if (twice) gone.push(...same);
    // Rows that are only the same in one column differ in the others, so they are shown before they go.
    if (check && !sure && same.length) return { ask: `take out ${same.length === 1 ? 'the row' : `${same.length} rows`} with the same ${keys.map((k) => `“${show(values[0][k]) || letters(range.get('Column') + k)}”`).join(' and ')} as one above` };
    const clean = was.map((r, i) => r.map((f, j) => (typeof values[i][j] === 'string' && typeof f === 'string' && !f.startsWith('=') ? f.replace(/[ \u00a0]+/g, ' ').trim() : f)));
    const cells = twice ? 0 : clean.flat().filter((f, n) => f !== was[Math.floor(n / w)][n % w]).length, text = wordy(range), format = h * w <= MOST_KEPT ? keep(range, 'NumberFormat') : null;
    const told = { at: full(sheet, range), rows: gone.length, cells, twice: same.length, left: h - gone.length - (hasHead(values) ? 1 : 0) - (total ? 1 : 0) };
    if (!gone.length && !cells) return told;
    const top = range.get('Row'), left = letters(range.get('Column')), row = (i, n = 1) => sheet.get('Range', `${left}${top + i}`).get('Resize', n, w);
    clean.forEach((r, i) => !twice && !gone.includes(i) && r.forEach((f, j) => f !== was[i][j] && setFormulas(range.get('Cells').get('Item', i + 1, j + 1), [[text.includes(`${i},${j}`) ? `'${f}` : f]])));
    for (let n = gone.length - 1; n >= 0; n--) {
      const to = gone[n];
      while (n > 0 && gone[n - 1] === gone[n] - 1) n--;
      row(gone[n], to - gone[n] + 1).get('Delete', UPWARDS);
    }
    const kept = row(0, h - gone.length);
    return { ...told, ...(h * w <= MOST_KEPT ? { undo: { kind: 'rows', at: full(sheet, kept), h, gone, before: was, after: formulas(kept), text, format, args: { at: full(sheet, range), twice, by } } } : {}) };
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

  /** The workbook as it is on the screen, unsaved entries and all, as a file of its own. The open one stays as it is. */
  copy({ app, doc, win }, { file }) {
    const cell = quietly(() => (win || app).get('ActiveCell'));
    doc.get('SaveCopyAs', file);
    return { ...state({ doc }), file, sheet: String(doc.get('ActiveSheet.Name')), at: cell ? letters(cell.get('Column')) + cell.get('Row') : '' };
  },

  pdf({ doc }, { file }) {
    const sheet = doc.get('ActiveSheet');
    sheet.get('ExportAsFixedFormat', PDF, file);
    return { file, missed: quietly(() => leftOut(sheet)) || [] };
  },

  create({ app }) {
    return state({ doc: app.get('Workbooks').get('Add') });
  },

  /** @returns { done, left }: how many cells were changed by somebody else since and stay as they are */
  undo(ctx, { step, redo }) {
    const { app, doc, win } = ctx;
    if (step.kind === 'lines') return LINES.undo(ctx, { step, redo });
    if (step.kind === 'cells') {
      const { range } = place(ctx, step.at), now = formulas(range), [from, to] = redo ? [step.before, step.after] : [step.after, step.before], same = (i, j) => String(now[i]?.[j]) === String(from[i][j]);
      const moved = from.flatMap((r, i) => r.map((v, j) => (String(v) !== String(to[i][j]) ? same(i, j) : null))).filter((v) => v !== null), left = moved.filter((v) => !v).length;
      if (left && left === moved.length) throw new ComError('nothing', `${step.at} has been changed since, so I left it`);
      const back = asText(to, step.text?.[redo ? 1 : 0]);
      if (!left) setFormulas(range, back);
      else to.forEach((r, i) => r.forEach((v, j) => String(v) !== String(from[i][j]) && same(i, j) && setFormulas(range.get('Cells').get('Item', i + 1, j + 1), [[back[i][j]]])));
      if (step.bare && redo && !left) quietly(() => dress(ctx, place(ctx, step.at).sheet, range));
      else if (!redo && step.bare && !left) range.get('ClearFormats'), quietly(() => (win || app.get('ActiveWindow')).set('FreezePanes', false)); // the sheet was empty before, also of any look
      else if (!redo) putBack(range, 'NumberFormat', step.format);
      return { done: true, left };
    }
    if (step.kind === 'several') {
      for (const s of redo ? step.steps : [...step.steps].reverse()) JOBS.undo(ctx, { step: s, redo });
      return { done: true };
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
    if (step.kind === 'rows') {
      if (redo) return JOBS.weed(ctx, { ...step.args, sure: true }), { done: true };
      const { sheet, range } = place(ctx, step.at), w = range.get('Columns.Count'), first = range.get('Row'), left = letters(range.get('Column')), row = (i, n = 1) => sheet.get('Range', `${left}${first + i}`).get('Resize', n, w);
      if (JSON.stringify(formulas(range)) !== JSON.stringify(step.after)) throw new ComError('nothing', `${step.at} has been changed since, so I left it`);
      for (const i of step.gone) row(i).get('Insert', DATA, i > 1 ? LIKE_ABOVE : LIKE_BELOW);
      const whole = row(0, step.h);
      setFormulas(whole, asText(step.before, step.text));
      putBack(whole, 'NumberFormat', step.format);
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
    if (step.kind === 'hold') (win || app.get('ActiveWindow')).set('FreezePanes', false);
    if (step.kind === 'totals') sheet.get('ListObjects').get('Item', step.name).set('ShowTotals', false);
    if (step.kind === 'table') {
      const list = sheet.get('ListObjects').get('Item', step.name);
      list.set('TableStyle', '');
      list.get('Unlist');
    }
    if (step.kind === 'insert') {
      const { range } = place(ctx, step.at);
      if (JSON.stringify(formulas(range)) !== JSON.stringify(step.after)) throw new ComError('nothing', `that row of “${doc.get('Name')}” has been changed since, so I left it`);
      const [w, spot] = [range.get('Columns.Count'), `${letters(range.get('Column'))}${range.get('Row')}`];
      range.get('Delete', UPWARDS); // from here on the range itself is gone
      const sums = sheet.get('Range', spot).get('Resize', 1, w);
      if (JSON.stringify(formulas(sums)) !== JSON.stringify(step.sums.from)) setFormulas(sums, step.sums.from);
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

// The table on a sheet wherever the cell in use is, and rows at its end.
const LINES = require('./lines').jobs({ used, sheetOf, grid, formulas, setFormulas, size, address, quoted, letters, number, plainCells, quietly, show });
Object.assign(JOBS, { lines: LINES.lines, append: LINES.append, goto: LINES.goto });

module.exports = { JOBS, letters, number, quoted, typed };

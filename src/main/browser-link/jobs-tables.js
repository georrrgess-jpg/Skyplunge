'use strict';
// A table can supply data and one numbered pager. All transformations are
// local and chosen by the user. No per-row action can be sent to a website.
const fs = require('node:fs');
const path = require('node:path');
const { writeXlsx, commasOf } = require('../toolkit/sheets');
const { safeParent } = require('../evidence/local');
const { write } = require('../safe-file');
const { discard, identical } = require('../save-once');

const MAX_PAGES = 30, MAX_ROWS = 10000, MAX_CELLS = 100000, MAX_TEXT = 2000000;
const NEXT = /^(?:go to )?(?:next|weiter|suivant|siguiente|avanti)(?: page)?\s*[›»→>]?$/i;
const limits = 'That table is too large. Choose fewer pages or a smaller table.';
function measure(rows) {
  if (!Array.isArray(rows) || !rows.length) throw Error('There is no table to read.');
  if (rows.length > MAX_ROWS) throw Error(limits);
  let cells = 0, text = 0;
  for (const row of rows) {
    if (!Array.isArray(row) || !row.length || row.length > 100) throw Error('I couldn’t read the columns of that table.');
    if ((cells += row.length) > MAX_CELLS) throw Error(limits);
    for (const item of row) {
      if (typeof item !== 'string' || item.length > 32767 || (text += item.length) > MAX_TEXT) throw Error(limits);
    }
  }
  return { cells, text };
}

/** next(current, ref) must authorize a single click and return a fresh read. */
async function collect(page, tableIndex = 0, { next, limit = 12, signal, deduplicate = false } = {}) {
  signal?.throwIfAborted();
  if (!Number.isInteger(tableIndex) || tableIndex < 0) throw Error('Choose a table first.');
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGES) throw Error('Choose between 1 and 30 pages.');
  const { origin, tabId, browser } = page, rows = [], seen = new Set(), docs = new Set(), batches = new Set();
  if (!Number.isSafeInteger(tabId) || tabId < 0 || typeof origin !== 'string' || !origin.startsWith('https://') ||
      !URL.canParse(origin) || new URL(origin).origin !== origin) throw Error('Read the table from a permitted tab first.');
  const first = page.tables?.[tableIndex], header = first?.header !== false;
  let pages = 0, overlaps = 0, duplicates = 0, cells = 0, text = 0;
  const done = (reason = '') => ({ rows, header, pages, overlaps, duplicates, complete: !reason, reason });
  while (true) {
    signal?.throwIfAborted();
    if (page?.origin !== origin || page?.tabId !== tabId || page?.browser !== browser || !page?.doc || docs.has(page.doc)) {
      return done('The tab changed or I couldn’t verify a new page.');
    }
    docs.add(page.doc);
    const table = page.tables?.[tableIndex];
    if (pages && !table?.rows?.length) return done('The next page no longer has that table.');
    const size = measure(table?.rows);
    if ((cells += size.cells) > MAX_CELLS || (text += size.text) > MAX_TEXT || rows.length + table.rows.length > MAX_ROWS) {
      return done(limits);
    }
    const [top] = table.rows;
    if (table.rows.some((r) => r.length !== top.length)) return done('The table contains rows with different numbers of columns.');
    if (pages && ((table.header !== false) !== header || top.length !== rows[0].length ||
        (header && JSON.stringify(top) !== JSON.stringify(rows[0])))) {
      return done('The table headings or columns changed.');
    }
    const batch = JSON.stringify(table.rows);
    if (batches.has(batch)) return done('A whole page repeated. I stopped before adding it again.');
    batches.add(batch);
    if (!pages && header) rows.push(top.slice());
    // Equal orders may be different transactions even across page breaks.
    // Report overlaps, and drop them only when explicitly asked.
    const data = table.rows.slice(header ? 1 : 0), keys = data.map((r) => JSON.stringify(r));
    for (const [i, row] of data.entries()) {
      if (seen.has(keys[i])) {
        overlaps++;
        if (deduplicate === true) { duplicates++; continue; }
      }
      rows.push(row.slice());
    }
    for (const key of keys) seen.add(key);
    pages++;
    if (table.ambiguous) return done('I couldn’t tell which control leads to the next page.');
    if (table.truncated) return done('A page was too large to read in full.');
    if (table.next == null) return done();
    if (pages === limit) return done('Reached the requested page limit. More rows may be available.');
    const controls = page.elements?.filter((e) => e.ref === table.next) || [];
    if (!Number.isInteger(table.next) || table.next < 1 || controls.length !== 1 || controls[0].disabled || controls[0].hidden ||
        !['button', 'link'].includes(controls[0].role) || !NEXT.test(controls[0].name) || typeof next !== 'function') {
      return done('I couldn’t verify a Next page control.');
    }
    signal?.throwIfAborted();
    page = await next(page, table.next);
  }
}

// Add decimal values as integers at a common precision. Don't guess whether
// an invalid or missing amount was zero, or mix currencies in one total.
function sum(values) {
  let unit, places = 0, total = 0n;
  for (const s of values) {
    const m = s.length < 64 && /^([-+]?)\s*([$£€]?)\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,6}))?$/.exec(s.trim());
    if (!m || (unit !== undefined && m[2] !== unit) || m[3].length > 22) {
      throw Error('Choose a column of numbers with the same currency and a dot for decimals.');
    }
    unit = m[2];
    const fraction = m[4] || '';
    places = Math.max(places, fraction.length, unit ? 2 : 0);
    const digits = m[3].replace(/,/g, '') + fraction.padEnd(6, '0');
    total += BigInt(digits) * (m[1] === '-' ? -1n : 1n);
  }
  const all = String(total < 0n ? -total : total).padStart(7, '0');
  const suffix = places ? '.' + all.slice(-6).slice(0, places) : '';
  return (total < 0n ? '-' : '') + unit + all.slice(0, -6) + suffix;
}

function applyRows(rows, { operation, column = 0, header = true } = {}) {
  measure(rows);
  if (!Number.isInteger(column) || column < 0 || rows.some((row) => column >= row.length)) {
    throw Error('Choose a column that is present in every row.');
  }
  if (header && rows.length < 2) throw Error('That table has headings but no data rows.');
  if (operation === 'extract') return { rows: rows.map((r) => [r[column]]) };
  if (operation === 'sum') {
    const value = sum(rows.slice(header ? 1 : 0).map((r) => r[column]));
    return { rows: [['Total'], [value]], value };
  }
  if (!['upper', 'lower', 'trim'].includes(operation)) throw Error('Choose a local operation for the rows.');
  return { rows: rows.map((row, i) => {
    const result = row.slice(), s = row[column];
    if (!header || i) result[column] = operation === 'upper' ? s.toUpperCase() : operation === 'lower' ? s.toLowerCase() : s.trim();
    return result;
  }) };
}

// Only the exact filename from Save As is authorized. Publish a finished
// file exclusively even if another program creates that name during export.
async function exportTable(destination, rows, { signal, guard } = {}) {
  const check = () => { signal?.throwIfAborted(); guard?.(); };
  check();
  if (typeof destination !== 'string' || path.extname(destination).toLowerCase() !== '.xlsx') {
    throw Error('Choose a new .xlsx file.');
  }
  measure(rows);
  // The workbook writer uses inline strings for all non-numeric text,
  // including formula-looking values. It never creates hyperlinks or macros.
  const bytes = writeXlsx([{ name: 'Table', rows, comma: commasOf(rows) }]);
  const file = await safeParent(destination, signal);
  check();
  const temp = path.join(await fs.promises.mkdtemp(path.join(path.dirname(file), '.bob-')), 'table.part');
  try {
    await safeParent(temp, signal);
    check();
    await write(temp, bytes, { signal });
    await safeParent(file, signal);
    check();
    try {
      fs.linkSync(temp, file);
    } catch (e) {
      if (e.code === 'EEXIST') throw Error('That file already exists. Choose a new name.');
      if (!['ENOTSUP', 'EOPNOTSUPP', 'EPERM', 'ENOSYS', 'EINVAL'].includes(e.code)) throw e;
      fs.copyFileSync(temp, file, fs.constants.COPYFILE_EXCL);
    }
    if (!await identical(file, bytes, bytes.length)) throw Error('I couldn’t verify the saved workbook.');
    return { path: file, rows: rows.length };
  } finally {
    await discard(temp);
  }
}

module.exports = { collect, applyRows, exportTable };

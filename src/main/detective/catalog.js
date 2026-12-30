'use strict';
// Turns the chosen files into tables whose columns have a kind and a unit. What can be read in two ways, or was never
// worked out in the file, is marked here, so that no total is built on it without a word.
const path = require('node:path');
const { readCsv, readXlsx, number, commaOf } = require('../toolkit/sheets');
const { daysOf } = require('./days');
const { book } = require('../rules/pages');
const { decode } = require('../library/texts');
const { moneyIn } = require('../doctor/styles');

const MAX_CELLS = 400000, MAX_ROWS = 100000, MAX_COLUMNS = 80;
const tooBig = () => { throw Error('Use at most 100,000 rows, 80 columns per table and 400,000 cells in all.'); };
const plain = (s) => s.replace(/[\p{Cf}\p{Cc}]/gu, ' ').replace(/\s+/g, ' ').trim();
const norm = (s) => plain(s).normalize('NFKC').toLowerCase().replace(/[_-]/g, ' ');
const date = /^\d{4}-\d{2}-\d{2}(?:[ T]\d\d:\d\d(?::\d\d)?)?$/;
const units = /\b(?:USD|EUR|GBP|CAD|AUD|JPY|INR|CNY|CHF|NZD|SEK|NOK|DKK|kg|g|mg|lbs?|oz|km|cm|mm|mi|m|ft|liters?|ml|hrs?|hours?|minutes?|mins?|seconds?|days?|pcs|kwh|gb|mb)\b|[$€£¥₹%]/gi;
const aliases = { '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR', lbs: 'lb', hours: 'hr', hour: 'hr', hrs: 'hr', mins: 'min', minutes: 'min', minute: 'min', days: 'day', seconds: 'second' };
const unitName = (s) => aliases[s.toLowerCase()] || (/^(?:USD|EUR|GBP|CAD|AUD|JPY|INR|CNY|CHF|NZD|SEK|NOK|DKK)$/i.test(s) ? s.toUpperCase() : s.toLowerCase());
const unitOf = (s) => [...new Set((s.match(units) || []).map(unitName))].join('/');
const words = (s) => norm(s.replace(units, ' ').replace(/[()[\]]/g, ' '));

function csv(data) {
  const s = decode(Buffer.from(data));
  // A missing closing quote would swallow all following records.
  let quoted = false, fields = 1, rows = 1;
  for (const ch of s) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && ch === '\n' && ++rows > MAX_ROWS + 2) tooBig();
    if (!quoted && ',;\t|'.includes(ch) && ++fields > MAX_CELLS * 2) tooBig();
  }
  if (quoted) throw Error('A quoted field has no closing quote. Fix the CSV before continuing.');
  return [readCsv(s)];
}

// How Excel shows them depends on the PC, so a heading that names another currency is believed first.
const BUILT = 'USD (built in)';
const DOLLARS = { US: 'USD', C: 'CAD', CA: 'CAD', A: 'AUD', AU: 'AUD', NZ: 'NZD', HK: 'HKD', S: 'SGD', SG: 'SGD', MX: 'MXN', R: 'BRL' };
const PLACES = { 1009: 'CAD', C0C: 'CAD', C09: 'AUD', 1409: 'NZD', C04: 'HKD', 1004: 'SGD', 4809: 'SGD', '80A': 'MXN' }; // the country behind the $
/** The money or the percent sign in the format of a cell. Canadian and American dollars are two units, whatever sign they share. */
function unitOfFormat(code) {
  const plainer = code.replace(/&quot;|\\/g, ''), place = /\[\$\$-(\w+)\]/.exec(plainer)?.[1].replace(/^0+/, '').toUpperCase();
  if (place && PLACES[place]) return PLACES[place];
  const s = plainer.replace(/\[\$([^\]-]*)(?:-[^\]]*)?\]/g, ' $1 '), dollar = /(?<![A-Z])([A-Z]{1,2})\$/.exec(s)?.[1];
  if (DOLLARS[dollar]) return DOLLARS[dollar];
  const sign = moneyIn(s) || (s.includes('%') ? '%' : '');
  return sign && unitName(sign);
}

// Toolkit returns displayed cell values. Track format units separately so a mix
// of formatted dollars and euros cannot turn into a plain column of numbers.
function excel(data) {
  const b = book(Buffer.from(data)), styles = b.get('xl/styles.xml');
  // 5 to 8, 42 and 44 are Excel's own money formats. The file does not spell them out, so they need their names here.
  const formats = new Map([[9, '%'], [10, '%'], ...[5, 6, 7, 8, 42, 44].map((id) => [id, BUILT])]);
  for (const x of styles.match(/<numFmt\b[^>]*>/g) || []) {
    const id = +/numFmtId="(\d+)"/.exec(x)?.[1];
    const unit = unitOfFormat(/formatCode="([^"]+)"/.exec(x)?.[1] || '');
    if (unit) formats.set(id, unit); else formats.delete(id);
  }
  const looks = ((/<cellXfs\b[^>]*>([^]*?)<\/cellXfs>/.exec(styles)?.[1] || '').match(/<xf\b[^>]*>/g) || []).map((x) => formats.get(+/numFmtId="(\d+)"/.exec(x)?.[1]));
  const marks = new Map();
  let cells = 0, size = 0;
  const sheets = b.names.filter((n) => /^xl\/worksheets\/[^/]+\.xml$/i.test(n));
  if (sheets.length > 40) tooBig();
  for (const name of sheets) {
    const xml = b.get(name), map = new Map(), words = new Set();
    if ((size += xml.length) > 48 << 20) tooBig();
    for (const [tag] of xml.matchAll(/<(?:c|row)\b[^>]*>/g)) {
      const ref = /\br="([A-Z]*)(\d+)"/.exec(tag);
      if (!ref) continue;
      const index = [...ref[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
      if (index > MAX_COLUMNS || +ref[2] > MAX_ROWS + 1 || ++cells > MAX_CELLS + MAX_ROWS) tooBig();
      const unit = looks[+/\bs="(\d+)"/.exec(tag)?.[1]];
      if (index && /\st="(?!n")/.test(tag)) words.add((+ref[2] - 1) * MAX_COLUMNS + index - 1);
      if (unit && index) map.set((+ref[2] - 1) * MAX_COLUMNS + index - 1, unit);
    }
    marks.set(name, { map, words });
  }
  const rels = b.get('xl/_rels/workbook.xml.rels').match(/<Relationship\b[^>]*>/g) || [];
  const tags = b.get('xl/workbook.xml').match(/<sheet\b[^>]*>/g) || [];
  if (tags.length > 40) tooBig();
  const used = new Set();
  const order = tags.map((tag) => {
    const id = /r:id="([^"]+)"/.exec(tag)?.[1];
    const rel = rels.find((r) => /\bId="([^"]+)"/.exec(r)?.[1] === id);
    const target = /\bTarget="([^"]+)"/.exec(rel)?.[1];
    const key = path.posix.normalize(target?.startsWith('/') ? target.slice(1) : 'xl/' + target);
    if (/\/chartsheets\//.test(key)) return { map: new Map(), words: new Set() }; // a chart on a page of its own has no rows
    if (used.has(key) || !marks.has(key)) throw Error('Save each table as a separate workbook or CSV first.');
    used.add(key);
    return marks.get(key);
  });
  return readXlsx(data).map((s, i) => ({ ...s, marks: order[i].map, typed: order[i].words }));
}

// 5E-7 and 1.23E+05 are figures. 1E5 without a sign or a point is as likely the name of a part.
const SHORT = /^[+-]?(?:\d+(?:[.,]\d+)?e[+-]\d{1,3}|\d+[.,]\d+e\d{1,3})$/i;
/** A figure as people and programs write it. The toolkit keeps +20 as text for the sake of phone numbers; those are longer. */
function figure(said, comma) {
  if (SHORT.test(said)) return Number(said.replace(',', '.'));
  const plus = /^\+\d[\d.,]*$/.test(said) && (/[.,]/.test(said) || said.length < 8);
  return number(plus ? said.slice(1) : said, comma)?.v;
}
/** Whether a figure shows by itself which sign stands before its decimals. */
const figureTells = (s) => /\d[.,]\d{3}[.,]\d|[.,]\d{1,2}$|[.,]\d{4,}$|^[-+]?0[.,]\d/.test(s);
const both = (s) => [s.replace(/[.,]/g, ''), s.replace(',', '.')].map((v) => Number(v.replace(/[^\d.-]/g, '')));

/** @param by the sign between the cells of a CSV. Where that is a semicolon, a comma stands before the cents. */
function profile(name, items, id, by = '') {
  const filled = items.filter(({ text }) => text);
  const label = words(name), unsaved = items.filter((x) => x.unsaved).length, base = { id, name, label, missing: items.length - filled.length, ...(unsaved && { unsaved }) };
  const asText = (kind) => ({ ...base, kind, parse: (s) => s || null });
  if (!filled.length) return asText('empty');
  if (/\b(?:id|identifier|key|ref|code|sku|zip|postal|postcode|account|invoice|phone|number|no\.?)$/.test(label)) return asText('identifier');
  const ratio = (fn) => filled.filter(fn).length / filled.length;
  const days = daysOf(filled.map((x) => x.text));
  if (days.hits / filled.length >= 0.65) return { ...base, kind: 'date', parse: days.parse, ...(days.vague && { vague: true,
    note: 'Day and month in “' + name + '” can be read either way round, as in ' + days.sample + '. I only go by the year there. With days written like 2026-03-04 I can go by month too.' }) };
  if (filled.every((x) => /^(true|false|yes|no)$/i.test(x.text))) return { ...base, kind: 'flag', parse: (s) => s ? (/^(true|yes)$/i.test(s) ? 'Yes' : 'No') : null };
  const clean = (s) => (/[^\d.,-]/.test(s) ? s.replace(units, '').trim() : s);
  // A cell that holds a number in Excel always has a point there. Only what was typed as text can be read in two ways.
  const typed = filled.filter((x) => !x.native).map((x) => clean(x.text));
  let comma = commaOf(typed);
  const either = typed.find((s) => /^[-+]?\d{1,3}[.,]\d{3}$/.test(s)), told = either && typed.some(figureTells);
  if (by === ';' && comma === false && either && !told) comma = null;
  if (comma === null) {
    const [whole, part] = either ? both(either) : [];
    return { ...asText('ambiguous'), note: 'The figures in “' + name + '” can be read in two ways' + (either ? ', ' + either + ' as ' + whole + ' or as ' + part : ', with a point or a comma before the decimals') + '. I don’t add them up like that. Write them all the same way first.' };
  }
  const numeric = (s, native) => { const n = native ? Number(s) : NaN; return Number.isFinite(n) ? n : figure(clean(s), comma); };
  if (ratio((x) => !date.test(x.text) && Number.isFinite(numeric(x.text, x.native))) < 0.65) return asText('text');
  const seen = new Set([unitOf(name), ...filled.flatMap((x) => [unitOf(x.text), x.format])].filter(Boolean));
  if (seen.delete(BUILT) && !/^[A-Z]{3}$/.test(unitOf(name))) seen.add('USD');
  const unit = seen.size > 1 ? 'mixed' : [...seen][0] || '', short = typed.find((s) => /\de\+/i.test(s) && SHORT.test(s));
  const note = short ? 'Some figures in “' + name + '” are cut short, such as ' + short + ', so a total is only about right.' :
    either && !told ? 'I read ' + either + ' in “' + name + '” as ' + numeric(either) + '.' : '';
  return { ...base, kind: 'number', unit, ...(note && { note }), ...(unit === 'mixed' && { units: [...seen].sort().slice(0, 4) }), parse: (s, format, native) => {
    const value = date.test(s) ? undefined : numeric(s, native);
    if (!Number.isFinite(value)) return null;
    return format === '%' ? value * 100 : value;
  } };
}

const plural = (n, one) => n.toLocaleString('en-US') + ' ' + one + (n === 1 ? '' : 's');
/** What the user should know about these columns before believing a number from them. */
const notesOf = (fields) => fields.flatMap((f) => [
  f.unsaved && (f.unsaved === 1 ? '1 formula' : plural(f.unsaved, 'formula')) + ' in “' + f.name + '” came without a result, so I don’t calculate with that column. Open the file in Excel, save it, and choose it again.',
  f.unit === 'mixed' && '“' + f.name + '” mixes ' + f.units.join(' and ') + ', so I don’t add it up.', f.note].filter(Boolean));

function catalog(files) {
  const tables = [], skipped = [], signatures = new Map();
  let rowCount = 0, cells = 0;
  for (const file of files) {
    const workbook = /^xls/.test(file.kind);
    const input = workbook ? excel(file.data) : csv(file.data);
    for (const { name, rows, marks, typed, hidden, unsaved = [], by } of input) {
      const source = file.name + (name ? ' · ' + name : '');
      // Rows that hold nothing but formulas without a result look like the empty end of a sheet.
      for (const [r] of unsaved) while (rows.length && rows.length <= r) rows.push([]);
      const undone = new Set(unsaved.map(([r, c]) => r * MAX_COLUMNS + c));
      if (hidden || !rows.length) { skipped.push(source + (hidden ? ' (hidden)' : ' (empty)')); continue; }
      // Find a header after a title or blank lines, without treating the date
      // printed above a table as one of its headings.
      const index = rows.slice(0, 12).findIndex((r) => r.filter((v) => v.trim()).length >= 2);
      const start = index < 0 ? rows.findIndex((r) => r.some((s) => s.trim())) : index;
      if (start < 0 || rows.length <= start + 1) { skipped.push(source + ' (no data)'); continue; }
      const header = rows[start].map(plain);
      if (header.length > MAX_COLUMNS || (rowCount += rows.length - start - 1) > MAX_ROWS ||
          (cells += header.length * (rows.length - start - 1)) > MAX_CELLS) tooBig();
      if (new Set(header.map(norm)).size !== header.length || header.some((h) => !h || h.length > 100)) throw Error('Give each column in ' + source + ' a short, distinct heading.');
      const columns = header.map((name, i) => ({ name, i })).sort((a, b) => norm(a.name).localeCompare(norm(b.name), 'en'));
      const key = JSON.stringify(columns.map((x) => norm(x.name)));
      if (!signatures.has(key)) {
        if (signatures.size >= 16) throw Error('Use at most 16 different table layouts.');
        signatures.set(key, { columns, records: [], sources: [], issues: [], excluded: 0, by });
      }
      const table = signatures.get(key), sourceInfo = { source, header: start + 1, rows: rows.length - start - 1, excluded: 0 };
      table.sources.push(sourceInfo);
      for (let r = start + 1; r < rows.length; r++) {
        const row = rows[r];
        let issue = row.length > header.length || (!workbook && row.length !== header.length) ? 'wrong number of cells' : !row.some((v) => v.trim()) ? (undone.size && columns.some(({ i }) => undone.has(r * MAX_COLUMNS + i)) ? 'only formulas without a saved result' : 'empty row') : null;
        const items = columns.map(({ i }) => {
          const text = (row[i] || '').trim();
          if (/^#(?:DIV\/0!|VALUE!|N\/A|REF!|NAME\?|NUM!|NULL!)$/.test(text)) issue = 'spreadsheet error';
          if (text.length > 8192) issue = 'cell longer than 8,192 characters';
          return { text, format: marks?.get(r * MAX_COLUMNS + i), native: !!typed && !typed.has(r * MAX_COLUMNS + i), unsaved: undone.has(r * MAX_COLUMNS + i) };
        });
        table.records.push({ sourceInfo, row: r + 1, items, issue });
      }
    }
  }
  if (!signatures.size) throw Error('I found no visible tables with headings and data.');
  for (const [, table] of [...signatures].sort(([a], [b]) => a.localeCompare(b, 'en'))) {
    const id = 't' + tables.length, broken = table.records.some((r) => r.items.some((x) => x.unsaved));
    const fields = table.columns.map(({ name }, i) => profile(name, table.records.filter((r) => !r.issue || /^only/.test(r.issue)).map((r) => r.items[i]), id + 'c' + i, table.by));
    const values = [];
    for (const { sourceInfo, row, items, issue } of table.records) {
      let reason = issue;
      const cells = items.map(({ text, format, native }, i) => {
        const v = fields[i].parse(text, format, native);
        if (v == null && text) reason ||= 'unexpected value in ' + fields[i].name;
        return v;
      });
      if (reason) {
        sourceInfo.excluded++;
        table.excluded++;
        if (table.issues.length < 16) table.issues.push({ source: sourceInfo.source, row, reason });
      } else values.push(cells);
    }
    if (!values.length && broken) throw Error('The formulas in ' + table.sources[0].source + ' were saved without their results. Open the file in Excel, save it, and choose it again.');
    if (!values.length) throw Error('No complete rows were found in ' + table.sources[0].source + '. Check its columns.');
    tables.push({ id, fields: fields.map(({ parse, ...rest }) => rest), notes: notesOf(fields), values, sources: table.sources, issues: table.issues, excluded: table.excluded });
  }
  return { tables, skipped };
}

module.exports = { catalog, norm, unitName, words, notesOf };

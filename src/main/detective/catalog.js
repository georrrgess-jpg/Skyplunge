'use strict';
const { readCsv, readXlsx, number, commaOf } = require('../toolkit/sheets');
const { book } = require('../rules/pages');
const { decode } = require('../library/texts');

const MAX_CELLS = 400000, MAX_ROWS = 100000, MAX_COLUMNS = 80;
const tooBig = () => { throw Error('Use at most 100,000 rows, 80 columns per table and 400,000 cells in all.'); };
const plain = (s) => s.replace(/[\p{Cf}\p{Cc}]/gu, ' ').replace(/\s+/g, ' ').trim();
const norm = (s) => plain(s).normalize('NFKC').toLowerCase().replace(/[_-]/g, ' ');
const date = /^\d{4}-\d{2}-\d{2}(?:[ T]\d\d:\d\d(?::\d\d)?)?$/;
function isDay(s) {
  if (!date.test(s)) return false;
  const d = new Date(s.replace(' ', 'T') + (s.length > 10 ? 'Z' : ''));
  return Number.isFinite(+d) && d.toISOString().slice(0, 10) === s.slice(0, 10);
}
const units = /\b(?:USD|EUR|GBP|CAD|AUD|JPY|INR|CNY|CHF|NZD|SEK|NOK|DKK|kg|g|mg|lbs?|oz|km|cm|mm|mi|m|ft|liters?|ml|hrs?|hours?|minutes?|mins?|seconds?|days?|pcs|kwh|gb|mb)\b|[$€£¥%]/gi;
const aliases = { '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', lbs: 'lb', hours: 'hr', hour: 'hr', hrs: 'hr', mins: 'min', minutes: 'min', minute: 'min', days: 'day', seconds: 'second' };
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

// Toolkit returns displayed cell values. Track format units separately so a mix
// of formatted dollars and euros cannot turn into a plain column of numbers.
function excel(data) {
  const b = book(Buffer.from(data)), styles = b.get('xl/styles.xml');
  const formats = new Map([[9, '%'], [10, '%']]);
  for (const x of styles.match(/<numFmt\b[^>]*>/g) || []) {
    const id = +/numFmtId="(\d+)"/.exec(x)?.[1];
    const format = (/formatCode="([^"]+)"/.exec(x)?.[1] || '').replace(/\[\$([^\]-]*)-[^\]]*\]/g, '$1');
    const u = format.match(/[$€£¥%]|\b(?:USD|EUR|GBP|CAD|AUD|JPY|INR|CNY|CHF)\b/i);
    if (u) formats.set(id, unitName(u[0]));
  }
  const looks = ((/<cellXfs\b[^>]*>([^]*?)<\/cellXfs>/.exec(styles)?.[1] || '').match(/<xf\b[^>]*>/g) || []).map((x) => formats.get(+/numFmtId="(\d+)"/.exec(x)?.[1]));
  const marks = new Map();
  let cells = 0, size = 0;
  const sheets = b.names.filter((n) => /^xl\/worksheets\/[^/]+\.xml$/i.test(n));
  if (sheets.length > 40) tooBig();
  for (const name of sheets) {
    const xml = b.get(name), map = new Map();
    if ((size += xml.length) > 48 << 20) tooBig();
    for (const [tag] of xml.matchAll(/<(?:c|row)\b[^>]*>/g)) {
      const ref = /\br="([A-Z]*)(\d+)"/.exec(tag);
      if (!ref) continue;
      const index = [...ref[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
      if (index > MAX_COLUMNS || +ref[2] > MAX_ROWS + 1 || ++cells > MAX_CELLS + MAX_ROWS) tooBig();
      const unit = looks[+/\bs="(\d+)"/.exec(tag)?.[1]];
      if (unit && index) map.set((+ref[2] - 1) * MAX_COLUMNS + index - 1, unit);
    }
    marks.set(name, map);
  }
  const rels = b.get('xl/_rels/workbook.xml.rels').match(/<Relationship\b[^>]*>/g) || [];
  const tags = b.get('xl/workbook.xml').match(/<sheet\b[^>]*>/g) || [];
  if (tags.length > 40) tooBig();
  const used = new Set();
  const order = tags.map((tag) => {
    const id = /r:id="([^"]+)"/.exec(tag)?.[1];
    const rel = rels.find((r) => /\bId="([^"]+)"/.exec(r)?.[1] === id);
    const target = /\bTarget="([^"]+)"/.exec(rel)?.[1];
    const key = target?.startsWith('/') ? target.slice(1) : 'xl/' + target;
    if (used.has(key) || !marks.has(key)) throw Error('Save each table as a separate workbook or CSV first.');
    used.add(key);
    return marks.get(key);
  });
  return readXlsx(data).map((s, i) => ({ ...s, marks: order[i] }));
}

function profile(name, items, id) {
  const filled = items.filter(({ text }) => text);
  const label = words(name), base = { id, name, label, missing: items.length - filled.length };
  const asText = (kind) => ({ ...base, kind, parse: (s) => s || null });
  if (!filled.length) return asText('empty');
  if (/\b(?:id|identifier|key|ref|code|sku|zip|postal|postcode|account|invoice|phone|number|no\.?)$/.test(label)) return asText('identifier');
  const ratio = (fn) => filled.filter(fn).length / filled.length;
  if (ratio((x) => isDay(x.text)) >= 0.65) return { ...base, kind: 'date', parse: (s) => isDay(s) ? s : null };
  if (filled.every((x) => /^(true|false|yes|no)$/i.test(x.text))) return { ...base, kind: 'flag', parse: (s) => s ? (/^(true|yes)$/i.test(s) ? 'Yes' : 'No') : null };
  const clean = (s) => s.replace(units, '').trim();
  const comma = commaOf(filled.map((x) => clean(x.text)));
  if (comma === null) return asText('ambiguous');
  const numeric = (s) => number(clean(s), comma)?.v;
  if (ratio((x) => !date.test(x.text) && Number.isFinite(numeric(x.text))) < 0.65) return asText('text');
  const seen = new Set([unitOf(name), ...filled.flatMap((x) => [unitOf(x.text), x.format])].filter(Boolean));
  const unit = seen.size > 1 ? 'mixed' : [...seen][0] || '';
  return { ...base, kind: 'number', unit, parse: (s, format) => {
    const value = date.test(s) ? undefined : numeric(s);
    if (!Number.isFinite(value)) return null;
    return format === '%' ? value * 100 : value;
  } };
}

function catalog(files) {
  const tables = [], skipped = [], signatures = new Map();
  let rowCount = 0, cells = 0;
  for (const file of files) {
    const workbook = /^xls/.test(file.kind);
    const input = workbook ? excel(file.data) : csv(file.data);
    for (const { name, rows, marks, hidden } of input) {
      const source = file.name + (name ? ' · ' + name : '');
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
        signatures.set(key, { columns, records: [], sources: [], issues: [], excluded: 0 });
      }
      const table = signatures.get(key), sourceInfo = { source, header: start + 1, rows: rows.length - start - 1, excluded: 0 };
      table.sources.push(sourceInfo);
      for (let r = start + 1; r < rows.length; r++) {
        const row = rows[r];
        let issue = row.length > header.length || (!workbook && row.length !== header.length) ? 'wrong number of cells' : !row.some((v) => v.trim()) ? 'empty row' : null;
        const items = columns.map(({ i }) => {
          const text = (row[i] || '').trim();
          if (/^#(?:DIV\/0!|VALUE!|N\/A|REF!|NAME\?|NUM!|NULL!)$/.test(text)) issue = 'spreadsheet error';
          if (text.length > 8192) issue = 'cell longer than 8,192 characters';
          return { text, format: marks?.get(r * MAX_COLUMNS + i) };
        });
        table.records.push({ sourceInfo, row: r + 1, items, issue });
      }
    }
  }
  if (!signatures.size) throw Error('I found no visible tables with headings and data.');
  for (const [, table] of [...signatures].sort(([a], [b]) => a.localeCompare(b, 'en'))) {
    const id = 't' + tables.length, valid = table.records.filter((r) => !r.issue);
    const fields = table.columns.map(({ name }, i) => profile(name, valid.map((r) => r.items[i]), id + 'c' + i));
    const values = [];
    for (const { sourceInfo, row, items, issue } of table.records) {
      let reason = issue;
      const cells = items.map(({ text, format }, i) => {
        const v = fields[i].parse(text, format);
        if (v == null && text) reason ||= 'unexpected value in ' + fields[i].name;
        return v;
      });
      if (reason) {
        sourceInfo.excluded++;
        table.excluded++;
        if (table.issues.length < 16) table.issues.push({ source: sourceInfo.source, row, reason });
      } else values.push(cells);
    }
    if (!values.length) throw Error('No complete rows were found in ' + table.sources[0].source + '. Check its columns.');
    tables.push({ id, fields: fields.map(({ parse, ...rest }) => rest), values, sources: table.sources, issues: table.issues, excluded: table.excluded });
  }
  return { tables, skipped };
}

module.exports = { catalog, norm, unitName, words };

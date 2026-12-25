'use strict';
// Adds one row to a CSV or Excel sheet on the disk, and takes that row out again. Nothing else in the sheet
// changes. What is put in are values: a text that begins like a formula stays a text.
const fs = require('fs');
const path = require('path');
const { book, make } = require('./pages');
const { decode } = require('../library/texts');

const HELD = new Set(['EBUSY', 'EPERM', 'EACCES', 'ETXTBSY']);
const LARGEST = 40 << 20;
const DAY = /^(\d{4})-(\d\d)-(\d\d)$/, NUMBER = /^-?\d{1,12}(?:\.\d{1,6})?$/;

const held = (file) => Object.assign(new Error(`${path.basename(file)} is open in another program`), { held: true });
const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const raw = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&');
const letters = (n) => (n < 26 ? '' : letters(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26));
const column = (ref) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const serial = (v) => { const [, y, m, d] = DAY.exec(v); return Math.round(Date.UTC(y, m - 1, d) / 86400e3) + 25569; };
const word = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Which value goes under which heading: by its name, and in their order where the sheet has no such headings. @returns [[column, cell]] */
function placed(heads, cells) {
  const names = heads.map(word), hits = cells.map((c) => (c.head ? names.indexOf(word(c.head)) : -1));
  if (!hits.some((h) => h >= 0)) return cells.map((c, i) => [i, c]);
  // Headings that are not there come behind the others, or their values would stand under a wrong one.
  let next = names.length;
  return cells.map((c, i) => [hits[i] >= 0 ? hits[i] : next++, c]);
}

// --- CSV --------------------------------------------------------------------------------------
const BREAK = /\r?\n|\r/;
const quoted = (v, sep) => {
  const safe = /^[=+@\t\r]|^-(?!\d+(?:[.,]\d+)?$)/.test(v) ? `'${v}` : v; // Excel would run it
  return safe.includes(sep) || /["\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
function fieldsOf(line, sep) {
  const out = [''];
  for (let i = 0, q = false; i < line.length; i++) {
    const c = line[i];
    if (q) c !== '"' ? (out[out.length - 1] += c) : line[i + 1] === '"' ? (out[out.length - 1] += line[++i]) : (q = false);
    else if (c === '"') q = true;
    else if (c === sep) out.push('');
    else out[out.length - 1] += c;
  }
  return out;
}
function csvWith(text, cells) {
  const nl = /\r\n/.test(text) || !text ? '\r\n' : '\n', [first = ''] = text.split(BREAK);
  const sep = [';', '\t', ','].map((s) => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0], by = sep[1] > 1 ? sep[0] : ',';
  if (!text.trim()) {
    const row = cells.map((c) => quoted(c.value, by)).join(by);
    return { text: `${cells.some((c) => c.head) ? cells.map((c) => quoted(c.head, by)).join(by) + nl : ''}${row}${nl}`, row };
  }
  const list = placed(fieldsOf(first, by), cells), out = Array(Math.max(fieldsOf(first, by).length, ...list.map(([i]) => i + 1))).fill('');
  for (const [i, c] of list) out[i] = quoted(c.value, by);
  const row = out.join(by);
  return { text: `${text}${/[\r\n]$/.test(text) ? '' : nl}${row}${nl}`, row };
}

// --- Excel ------------------------------------------------------------------------------------
const CELL = /<c\b([^>]*?)(?:\/>|>([^]*?)<\/c>)/g;
const attr = (s, name) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(s)?.[1] ?? '';

/** The first sheet of a workbook: { name, xml } */
function firstSheet(b) {
  const id = /<sheet\b[^>]*?r:id="([^"]+)"/.exec(b.get('xl/workbook.xml'))?.[1], rels = b.get('xl/_rels/workbook.xml.rels');
  const link = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map(([x]) => x).find((x) => attr(x, 'Id') === id);
  const target = link ? attr(link, 'Target') : 'worksheets/sheet1.xml', name = target.startsWith('/') ? target.slice(1) : path.posix.join('xl', target);
  const xml = b.get(name);
  if (!/<sheetData\b/.test(xml)) throw new Error('I cannot read this sheet');
  return { name, xml };
}
/** The rows with something in them: [{ n, cells: [{ at, s, t, v }] }] */
function rowsOf(xml, shared) {
  const out = [];
  let n = 0;
  for (const m of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([^]*?)<\/row>)/g)) {
    n = Number(attr(m[1], 'r')) || n + 1;
    let i = -1;
    const cells = [...(m[2] || '').matchAll(CELL)].map(([, a, inner = '']) => {
      const ref = attr(a, 'r'), t = attr(a, 't'), v = /<v[^>]*>([^<]*)<\/v>/.exec(inner)?.[1] ?? '';
      i = ref ? column(ref) : i + 1;
      return { at: i, s: attr(a, 's'), t, v: t === 's' ? shared()[Number(v)] ?? '' : t === 'inlineStr' ? textIn(inner) : raw(v), filled: /<(?:v|is|f)\b/.test(inner) };
    });
    if (cells.some((c) => c.filled)) out.push({ n, cells });
  }
  return out;
}
const textIn = (xml) => raw([...xml.matchAll(/<t\b[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]).join(''));

function xlsxWith(buf, cells) {
  const b = book(buf), { name, xml } = firstSheet(b);
  let list;
  const shared = () => (list ||= [...b.get('xl/sharedStrings.xml').matchAll(/<si\b[^>]*>([^]*?)<\/si>/g)].map((m) => textIn(m[1])));
  const rows = rowsOf(xml, shared), last = rows.at(-1), top = rows.find((r) => r.cells.filter((c) => c.filled).length > 1) || rows[0];
  const heads = [];
  for (const c of top?.cells || []) heads[c.at] = c.v;
  const body = rows.length > 1 && last !== top ? last : null; // its cells know how dates and sums look here
  const at = placed(Array.from(heads, (x) => x ?? ''), cells).sort((x, y) => x[0] - y[0]), n = (last?.n || 0) + 1;
  // A formula or a total at the foot of a table is no example for the look of a date.
  const like = (i) => body?.cells.find((c) => c.at === i && c.filled);
  const written = at.map(([i, { value }]) => {
    const was = like(i), ref = `${letters(i)}${n}`, s = was?.s ? ` s="${was.s}"` : '', plain = !was || was.t === '' || was.t === 'n';
    if (DAY.test(value) && was && plain && was.s) return `<c r="${ref}"${s}><v>${serial(value)}</v></c>`;
    if (NUMBER.test(value) && plain && !/^-?0\d/.test(value)) return `<c r="${ref}"${s}><v>${value}</v></c>`;
    return `<c r="${ref}"${was && !plain ? s : ''} t="inlineStr"><is><t xml:space="preserve">${esc(value)}</t></is></c>`;
  }).join('');
  const row = `<row r="${n}">${written}</row>`, clean = xml.replace(new RegExp(`<row\\b[^>]*?\\sr="${n}"[^>]*?(?:/>|>[^]*?</row>)`), ''); // an empty one with only a look
  const next = /<sheetData\s*\/>/.test(clean) ? clean.replace(/<sheetData\s*\/>/, () => `<sheetData>${row}</sheetData>`) : inOrder(clean, row, n);
  const changes = { [name]: next.replace(/(<dimension\b[^>]*ref=")([A-Z]+\d+)(?::([A-Z]+)(\d+))?"/, (_, a, from, col) => `${a}${from}:${letters(Math.max(col ? column(col) : 0, at.at(-1)[0]))}${n}"`), ...tables(b, name, last?.n, n) };
  return { data: b.with(changes), row, n };
}
/** Before the first row with a higher number, which is an empty one, or at the end. */
function inOrder(xml, row, n) {
  const later = [...xml.matchAll(/<row\b[^>]*?\sr="(\d+)"/g)].find((m) => Number(m[1]) > n);
  return later ? xml.slice(0, later.index) + row + xml.slice(later.index) : xml.replace('</sheetData>', () => `${row}</sheetData>`);
}
/** A table that ends at the last row grows with it. */
function tables(b, sheet, last, n) {
  const out = {}, rels = b.get(path.posix.join(path.posix.dirname(sheet), '_rels', `${path.posix.basename(sheet)}.rels`));
  for (const [link] of rels.matchAll(/<Relationship\b[^>]*\/table"[^>]*>/g)) {
    const target = attr(link, 'Target'), name = target.startsWith('/') ? target.slice(1) : path.posix.join(path.posix.dirname(sheet), target), xml = b.get(name);
    if (!xml || /totalsRowCount="[1-9]/.test(xml) || !new RegExp(`<table\\b[^>]*\\sref="[A-Z]+\\d+:[A-Z]+${last}"`).test(xml)) continue;
    out[name] = xml.replace(new RegExp(`(\\sref="[A-Z]+\\d+:[A-Z]+)${last}"`, 'g'), `$1${n}"`);
  }
  return out;
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/';
/** A new workbook with bold headings, days that are days, and sums with two places. */
function newBook(cells) {
  const heads = cells.map((c, i) => `<c r="${letters(i)}1" s="1" t="inlineStr"><is><t xml:space="preserve">${esc(c.head || `Column ${i + 1}`)}</t></is></c>`).join('');
  const row = `<row r="2">${cells.map((c, i) => {
    const ref = `${letters(i)}2`, v = c.value;
    return DAY.test(v) ? `<c r="${ref}" s="2"><v>${serial(v)}</v></c>` : NUMBER.test(v) && !/^-?0\d/.test(v) ? `<c r="${ref}"${/\.\d\d$/.test(v) ? ' s="3"' : ''}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  }).join('')}</row>`;
  const wide = cells.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(40, Math.max(13, c.value.length + 4))}" customWidth="1"/>`).join('');
  const data = make({
    '[Content_Types].xml': `${XML}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${NS}officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${NS}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${XML}<styleSheet xmlns="${NS}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${XML}<worksheet xmlns="${NS}spreadsheetml/2006/main"><dimension ref="A1:${letters(cells.length - 1)}2"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${wide}</cols><sheetData><row r="1">${heads}</row>${row}</sheetData></worksheet>`,
  });
  return { data, row, n: 2 };
}

// --- the disk -----------------------------------------------------------------------------------
/** Whether a program has it open. Excel leaves a small file beside it; on Windows it also holds it. */
async function isOpen(file) {
  if (await fs.promises.lstat(path.join(path.dirname(file), `~$${path.basename(file)}`)).catch(() => null)) return true;
  if (await fs.promises.lstat(path.join(path.dirname(file), `.~lock.${path.basename(file)}#`)).catch(() => null)) return true; // LibreOffice
  try {
    await (await fs.promises.open(file, 'r+')).close();
    return false;
  } catch (e) {
    if (HELD.has(e.code)) return true;
    if (e.code === 'ENOENT') return false;
    throw e;
  }
}
async function load(file) {
  const s = await fs.promises.stat(file).catch(() => null);
  if (!s) return null;
  if (s.size > LARGEST) throw new Error(`${path.basename(file)} is too large for this`);
  if (await isOpen(file)) throw held(file);
  return fs.promises.readFile(file);
}
/** The new one is finished before it takes the place of the old one. */
async function put(file, data, was) {
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  const tmp = path.join(path.dirname(file), `~bob-${process.pid}-${Date.now().toString(36)}.tmp`);
  try {
    await fs.promises.writeFile(tmp, data);
    if (was && !(await fs.promises.readFile(file).catch(() => null))?.equals(was)) throw held(file); // somebody has saved it meanwhile
    await fs.promises.rename(tmp, file);
  } catch (e) {
    await fs.promises.unlink(tmp).catch(() => {});
    throw HELD.has(e.code) ? held(file) : e;
  }
}

/**
 * @param cells [{ head, value }]  @param keep where a copy of the sheet as it was goes, or ''
 * @returns { row, n, made } for `takeOut`. An error with `held` means: try again later
 */
async function add(file, cells, { keep = '' } = {}) {
  const was = await load(file), csv = /\.csv$/i.test(file);
  if (was && keep) {
    await fs.promises.mkdir(path.dirname(keep), { recursive: true });
    await fs.promises.writeFile(keep, was);
  }
  if (csv) {
    const wide = was && was[0] === 0xff && was[1] === 0xfe, mark = !was || (was[0] === 0xef && was[1] === 0xbb), old = was ? decode(was).replace(/^\ufeff/, '') : '';
    const { text, row } = csvWith(old, cells);
    // The part that was there stays as it is, whatever letters it is written in.
    const data = !was ? Buffer.from(`\ufeff${text}`) : wide ? Buffer.concat([was, Buffer.from(text.slice(old.length), 'utf16le')]) : Buffer.concat([was, Buffer.from(text.slice(old.length), mark || Buffer.from(was).equals(Buffer.from(was.toString('utf8'))) ? 'utf8' : 'latin1')]);
    await put(file, data, was);
    return { row, made: !was };
  }
  const { data, row, n } = was ? xlsxWith(was, cells) : newBook(cells);
  await put(file, data, was);
  return { row, n, made: !was };
}

/** Takes the row out again. @returns false when it is not there any more as it was put in */
async function takeOut(file, { row, n }) {
  const was = await load(file);
  if (!was) return false;
  if (/\.csv$/i.test(file)) {
    const wide = was[0] === 0xff && was[1] === 0xfe, code = wide ? 'utf16le' : Buffer.from(was.toString('utf8')).equals(was) ? 'utf8' : 'latin1', text = was.toString(code);
    const at = Math.max(...['\r\n', '\n'].map((nl) => text.lastIndexOf(`\n${row}${nl}`)), text.endsWith(`\n${row}`) ? text.length - row.length - 1 : -1);
    if (at < 0) return false;
    const end = /^[^]*?(?:\r?\n|$)/.exec(text.slice(at + 1 + row.length))[0].length;
    await put(file, Buffer.from(text.slice(0, at + 1) + text.slice(at + 1 + row.length + end), code), was);
    return true;
  }
  const b = book(was), { name, xml } = firstSheet(b);
  let out = xml.includes(row) ? xml.replace(row, () => '') : '';
  if (!out) {
    // Saved by Excel since, which writes the same row down in another way.
    const shared = [...b.get('xl/sharedStrings.xml').matchAll(/<si\b[^>]*>([^]*?)<\/si>/g)].map((m) => textIn(m[1]));
    const values = (r) => r.cells.filter((c) => c.filled).map((c) => (NUMBER.test(c.v) ? String(Number(c.v)) : c.v)).join('\n');
    const mine = values(rowsOf(row, () => [])[0]), there = rowsOf(xml, () => shared).find((r) => r.n === n);
    if (!there || values(there) !== mine) return false;
    out = xml.replace(new RegExp(`<row\\b[^>]*?\\sr="${n}"[^>]*?>[^]*?</row>`), '');
  }
  const changes = { [name]: out };
  for (const [k, v] of Object.entries(tables(b, name, n, n - 1))) if (n > 2) changes[k] = v;
  await put(file, b.with(changes), was);
  return true;
}

module.exports = { add, takeOut, isOpen, csvWith, xlsxWith, placed, serial };

'use strict';
// Adds one row to a CSV or Excel sheet on the disk, and takes that row out again. Nothing else in the sheet
// changes. What is put in are values: a text that begins like a formula stays a text. `table` reads what is in the
// file, and `addAll` puts several rows under it at once, where nothing stands in the way.
const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');
const { book, make } = require('./pages');
const { decode } = require('../library/texts');
const { tablesIn, best, worked } = require('../office/lines');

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
const FIGURE = /^-(?:\d+|\d{1,3}(?:[.,' \u00a0\u202f]\d{3})+)(?:[.,]\d+)?(?:\s?(?:%|[$€£]|[A-Z]{3}))?$/; // also with thousands: -1.190,00
const quoted = (v, sep) => {
  const safe = /^[=+@\t\r]|^-/.test(v) && !FIGURE.test(v) ? `'${v}` : v; // Excel would run it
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

// --- a whole table, and several rows at once ------------------------------------------------------
const digest = (buf) => createHash('sha256').update(buf).digest('hex');
const changedNow = (file) => Object.assign(new Error(`${path.basename(file)} has changed in the meantime`), { changed: true });
const BUILT = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 14: 'm/d/yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'm/d/yyyy h:mm', 37: '#,##0', 38: '#,##0', 39: '#,##0.00', 40: '#,##0.00', 49: '@' };
const isDay = (format) => /[dy]/i.test(format.replace(/"[^"]*"|\\.|\[[^\]]*\]|general/gi, '')), isHour = (format) => !isDay(format) && /h/i.test(format.replace(/"[^"]*"|\\./g, ''));

/** One sheet of a workbook, the one in front unless another is named, as a grid of cells beside the formulas in them. */
function gridOf(b, sheet) {
  const about = b.get('xl/workbook.xml'), rels = [...b.get('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map(([x]) => x);
  const all = [...about.matchAll(/<sheet\b[^>]*>/g)].map(([x]) => { const target = attr(rels.find((r) => attr(r, 'Id') === attr(x, 'r:id')) || '', 'Target'); return { name: raw(attr(x, 'name')), hidden: /idden/.test(attr(x, 'state')), part: target.startsWith('/') ? target.slice(1) : path.posix.join('xl', target) }; });
  const front = all[Number(/\bactiveTab="(\d+)"/.exec(about)?.[1] || 0)], seen = all.filter((s) => !s.hidden && /worksheets\//.test(s.part));
  const it = sheet ? seen.find((s) => word(s.name) === word(sheet)) : seen.find((s) => s === front) || seen[0], xml = it && b.get(it.part);
  if (!xml || !/<sheetData\b/.test(xml)) throw new Error(sheet ? `there is no sheet “${sheet}”` : 'I cannot read this sheet');
  let list;
  const shared = () => (list ||= [...b.get('xl/sharedStrings.xml').matchAll(/<si\b[^>]*?(?:\/>|>([^]*?)<\/si>)/g)].map((m) => textIn((m[1] || '').replace(/<rPh\b[^]*?<\/rPh>/g, ''))));
  const look = b.get('xl/styles.xml'), own = Object.fromEntries([...look.matchAll(/<numFmt\s[^>]*>/g)].map(([x]) => [attr(x, 'numFmtId'), raw(attr(x, 'formatCode'))]));
  const formats = [...(/<cellXfs[^>]*>([^]*?)<\/cellXfs>/.exec(look)?.[1] || '').matchAll(/<xf\s[^>]*>/g)].map(([x]) => own[attr(x, 'numFmtId')] ?? BUILT[attr(x, 'numFmtId')] ?? ''), from1904 = /date1904="(?:1|true)"/.test(about);
  const values = [], formulas = [], at = [], styles = new Map();
  let n = 0;
  for (const m of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([^]*?)<\/row>)/g)) {
    n = Number(attr(m[1], 'r')) || n + 1;
    const line = [], f = [], s = [];
    let i = -1;
    for (const [, a, inner = ''] of (m[2] || '').matchAll(CELL)) {
      i = attr(a, 'r') ? column(attr(a, 'r')) : i + 1;
      const t = attr(a, 't'), v = raw(/<v[^>]*>([^<]*)<\/v>/.exec(inner)?.[1] ?? ''), format = formats[Number(attr(a, 's')) || 0] || '';
      s[i] = attr(a, 's');
      if (/<f\b/.test(inner)) f[i] = `=${raw(/<f\b[^>]*>([^<]*)<\/f>/.exec(inner)?.[1] ?? '') || 'A1'}`; // one that is shared says only once what it is
      const x = Number(v), day = x + (from1904 ? 1462 : 0);
      line[i] = t === 's' ? shared()[x] ?? '' : t === 'inlineStr' ? textIn(inner) : t === 'b' ? (v === '1' ? 'TRUE' : v && 'FALSE') : t || v === '' || !Number.isFinite(x) ? v
        : isDay(format) && day >= 1 ? { date: new Date(Math.round((day - 25569) * 86400) * 1000).toISOString().slice(0, 10) } : isHour(format) && x >= 0 && x < 1 ? new Date(Math.round(x * 86400) * 1000).toISOString().slice(11, 16) : x;
    }
    if (s.length) styles.set(n, s);
    if (!line.some((v) => v !== undefined && v !== '') && !f.length) continue;
    // A row far below the others is no part of a table with them.
    const before = at.at(-1) ?? n - 1;
    for (let k = before + 1; k < Math.min(n, before + 200); k++) values.push([]), formulas.push([]), at.push(k);
    values.push(Array.from(line, (v) => v ?? '')), formulas.push(Array.from(f, (v) => v ?? '')), at.push(n);
  }
  return { b, name: it.part, title: it.name, sheets: seen.length, xml, values, formulas, at, styles, formats, from1904 };
}

const WINDOWS = '€\x81‚ƒ„…†‡ˆ‰Š‹Œ\x8dŽ\x8f\x90‘’“”•–—˜™š›œ\x9dž\x9f';
/** The letters of a text file and how to write them again, byte for byte. */
function lettersOf(buf) {
  const wide = buf[0] === 0xff && buf[1] === 0xfe, utf8 = !wide && Buffer.from(buf.toString('utf8')).equals(buf);
  const text = wide ? buf.toString('utf16le') : utf8 ? buf.toString('utf8') : buf.toString('latin1').replace(/[\x80-\x9f]/g, (c) => WINDOWS[c.charCodeAt(0) - 128]);
  return { text, write(next) {
    if (wide) return Buffer.from(next, 'utf16le');
    if (utf8) return Buffer.from(next);
    const old = next.replace(/[^\x00-\x7f\xa0-\xff]/g, (c) => { const i = WINDOWS.indexOf(c); return i < 0 ? '\ufffd' : String.fromCharCode(128 + i); });
    return old.includes('\ufffd') ? Buffer.from(`\ufeff${next}`) : Buffer.from(old, 'latin1'); // a letter that it does not have yet
  } };
}
/** A text with separators as rows: [{ cells, whole: how each is written, end: where the line ends }]. A cell may go over several lines. */
function recordsOf(text) {
  const first = /^\ufeff?sep=(.)\r?\n/i.exec(text), lines = text.split(BREAK).filter((l) => l.trim()).slice(0, 50), rows = [];
  const by = first?.[1] || [',', ';', '\t', '|'].map((s) => { const n = lines.map((l) => l.replace(/"(?:[^"]|"")*"/g, '').split(s).length - 1), usual = n.toSorted((a, b) => a - b)[n.length >> 1]; return { s, usual, even: n.filter((x) => x === usual).length }; }).filter((x) => x.usual > 0).sort((a, b) => b.even - a.even || b.usual - a.usual)[0]?.s || '';
  let i = first ? first[0].length : text.charCodeAt(0) === 0xfeff ? 1 : 0;
  while (i < text.length) {
    const cells = [], whole = [];
    let from = i, quoted_ = false;
    for (; ; i++) {
      const c = text[i];
      if (c === '"' && (quoted_ || !text.slice(from, i).trim())) { quoted_ = !quoted_; continue; }
      if (i < text.length && (quoted_ || (c !== by && c !== '\n' && c !== '\r'))) continue;
      if (i >= text.length && quoted_) throw new Error('a quotation mark in this file is never closed');
      const w = text.slice(from, i);
      whole.push(w), cells.push((/^\s*"[^]*"\s*$/.test(w) ? w.trim().slice(1, -1).replace(/""/g, '"') : w).replace(/^'(?=[=+@-])/, '').trim());
      from = i + 1;
      if (c !== by || i >= text.length) break;
    }
    const end = i;
    i += text[i] === '\r' && text[i + 1] === '\n' ? 2 : 1;
    rows.push({ cells, whole, end });
  }
  return { rows, by, skipped: first ? 1 : 0 };
}

/** The same reading for both kinds: the table, and why nothing can simply be written under it. */
function tableOf(buf, file, sheet = '') {
  if (!/\.xls[xm]$/i.test(file)) {
    const letters_ = lettersOf(buf), { rows, by, skipped } = recordsOf(letters_.text), values = rows.map((r) => r.cells), tables = tablesIn(values), t = best(tables);
    return { csv: { ...letters_, rows, by }, values, formulas: [], at: rows.map((_, i) => i + 1 + skipped), t, title: '', sheets: 1, why: !t ? (values.some((r) => r.some(Boolean)) ? '' : 'empty') : t.total ? 'total' : tables.filter((x) => !x.weak).length > 1 ? 'several' : t.foot >= 0 ? 'below' : '' };
  }
  const g = gridOf(book(buf), sheet), tables = tablesIn(g.values, g.formulas), t = best(tables), { xml } = g;
  if (!t) return { ...g, t: null, why: 'empty' };
  const top = g.at[Math.max(0, t.top < 0 ? t.first : t.top)], last = g.at[Math.max(t.last, t.top)], w = t.right - t.left + 1, body = g.formulas.slice(t.first, t.last + 1).map((r) => Array.from({ length: w }, (_, j) => r[t.left + j] || '')), works = worked(g.values.slice(t.first, t.last + 1).map((r, i) => Array.from({ length: w }, (_, j) => body[i][j] || r[t.left + j])), w);
  const merged = [...xml.matchAll(/<mergeCell\b[^>]*\bref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)].some((m) => Number(m[4]) >= top && column(m[1]) <= t.right && column(m[3]) >= t.left);
  const sums = g.formulas.some((r, i) => (i < t.first || i > t.last) && r.some((f) => [...f.matchAll(/:\$?([A-Z]{1,3})\$?(\d+)/g)].some((m) => Number(m[2]) === last && column(m[1]) >= t.left && column(m[1]) <= t.right)));
  const why = /<sheetProtection\b[^>]*\bsheet="(?:1|true)"/.test(xml) ? 'protected' : /\.xlsm$/i.test(file) ? 'macros' : t.total ? 'total' : tables.filter((x) => !x.weak).length > 1 ? 'several' : works.some(Boolean) || t.ready ? 'formulas' : sums ? 'total' : merged ? 'merged' : t.foot >= 0 ? 'below' : /<filterColumn\b/.test(xml) ? 'filtered' : '';
  return { ...g, t, works, why };
}

/**
 * The table in a closed file as it stands there.
 * @returns { heads, rows: [{ n, cells: a text, a number or { date } }], formats, formulas, plain: whether rows can simply be put under it,
 *   why: '' or what speaks against it, hash, next, sheet, sheets, open: whether a program has the file open }
 */
async function table(file, { sheet = '' } = {}) {
  const s = await fs.promises.stat(file);
  if (s.size > LARGEST) throw new Error(`${path.basename(file)} is too large for this`);
  const open = await isOpen(file), buf = await fs.promises.readFile(file).catch((e) => { throw HELD.has(e.code) ? held(file) : e; }), g = tableOf(buf, file, sheet), { t } = g;
  if (!t) return { heads: [], rows: [], formats: [], formulas: [], plain: false, why: 'empty', hash: digest(buf), next: 1, sheet: g.title, sheets: g.sheets, open };
  const w = Math.min(40, t.right - t.left + 1), cut = (r) => Array.from({ length: w }, (_, j) => r[t.left + j] ?? ''), rows = [];
  for (let i = t.first; i <= t.last; i++) if (cut(g.values[i]).some((v) => v !== '')) rows.push({ n: g.at[i], cells: cut(g.values[i]) });
  const last = g.at[Math.max(t.last, t.first - 1)] ?? 0, s_ = g.styles?.get(last) || [];
  return {
    heads: t.top < 0 ? Array(w).fill('') : cut(g.values[t.top]).map((v) => String(v?.date || v)), rows: rows.slice(-5000), formats: Array.from({ length: w }, (_, j) => (rows.length && g.formats ? g.formats[Number(s_[t.left + j]) || 0] || '' : '')),
    formulas: Array.from({ length: w }, (_, j) => !!g.works?.[j]), plain: !g.why && !open, why: g.why || (open ? 'open' : ''), hash: digest(buf), next: last + 1, sheet: g.title, sheets: g.sheets, open,
  };
}

/** All that stands in the sheets of a closed file, for reading only: [{ sheet, values, at: the number of each row, tables }] */
async function sheetsOf(file, { most = 5 } = {}) {
  if ((await fs.promises.stat(file)).size > LARGEST) throw new Error(`${path.basename(file)} is too large for this`);
  const buf = await fs.promises.readFile(file).catch((e) => { throw HELD.has(e.code) ? held(file) : e; });
  if (!/\.xls[xm]$/i.test(file)) { const { values, at } = tableOf(buf, file); return [{ sheet: '', values, at, tables: tablesIn(values) }]; }
  const b = book(buf), names = [...b.get('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)].map(([x]) => x).filter((x) => !/idden/.test(attr(x, 'state'))).map((x) => raw(attr(x, 'name'))), out = [];
  for (const name of names.slice(0, most)) {
    let g;
    try { g = gridOf(b, name); } catch (e) { if (names.length === 1) throw e; continue; } // a chart that is a sheet of its own
    out.push({ sheet: g.title, values: g.values, at: g.at, tables: tablesIn(g.values, g.formulas) });
  }
  return Object.assign(out, { left: Math.max(0, names.length - most) });
}

/**
 * Puts rows under the table, all of them in one writing.
 * @param rows cells in the order of the headings: a text, a number, { date }, { time } or nothing  @param hash from `table`: nothing may have changed since
 * @returns { rows: [{ n }] }
 */
async function addAll(file, rows, { hash = '', sheet = '' } = {}) {
  const was = await load(file);
  if (!was || (hash && digest(was) !== hash)) throw changedNow(file);
  const g = tableOf(was, file, sheet), { t } = g;
  if (!t || g.why) throw Object.assign(new Error('rows cannot simply be put under this table'), { why: g.why || 'empty' });
  const from = (g.at[Math.max(t.last, t.first - 1)] ?? 0) + 1, w = t.right - t.left + 1, out = rows.map((_, i) => ({ n: from + i }));
  if (g.csv) {
    const { text, by, rows: lines } = g.csv, line = lines[Math.max(t.last, t.first - 1)], nl = /\r\n/.test(text) ? '\r\n' : /\n/.test(text) ? '\n' : '\r\n', body = t.last >= t.first ? line : null;
    const all = body && body.whole.filter((x) => x.trim()).length > 1 && body.whole.every((x) => !x.trim() || /^\s*"/.test(x)); // this program puts each cell in quotation marks
    const cell = (v) => { const s = String(v?.date || v?.time || v), q = /^\+[\d ()/.-]+$/.test(s) ? s : quoted(s, by || ','); return all && s && !q.startsWith('"') ? `"${q.replace(/"/g, '""')}"` : q; };
    const wide = Math.max(t.left + w, line.cells.length), next = rows.map((r) => Array.from({ length: wide }, (_, j) => (j >= t.left && j < t.left + w ? cell(r[j - t.left] ?? '') : '')).join(by || ',')).join(nl);
    await put(file, g.csv.write(`${text.slice(0, line.end)}${nl}${next}${text.slice(line.end) || nl}`), was);
    return { rows: out };
  }
  const { b, name } = g, above_ = t.last >= t.first ? g.styles.get(from - 1) || [] : [], sample = t.last >= t.first ? g.values[t.last] : [], changes = {};
  let { xml } = g, dated = '';
  // A list without entries has no day yet that shows how days look here.
  const day = () => {
    if (dated) return dated;
    const styles = b.get('xl/styles.xml'), n = [...(/<cellXfs[^>]*>([^]*?)<\/cellXfs>/.exec(styles)?.[1] || '').matchAll(/<xf\s/g)].length;
    changes['xl/styles.xml'] = styles.replace(/<cellXfs[^>]*>([^]*?)<\/cellXfs>/, (_, x) => `<cellXfs count="${n + 1}">${x}<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>`);
    return (dated = String(n));
  };
  rows.forEach((r, i) => {
    const n = from + i, had = g.styles.get(n) || [];
    const cells = Array.from({ length: Math.max(t.left + w, had.length) }, (_, j) => {
      const v = j >= t.left && j < t.left + w ? r[j - t.left] ?? '' : '', ref = `${letters(j)}${n}`, s = above_[j] || had[j] || '', format = g.formats[Number(s) || 0] || '', as = (x) => (x ? ` s="${x}"` : '');
      if (v === '') return s ? `<c r="${ref}"${as(s)}/>` : '';
      if (v.date) return `<c r="${ref}"${as(isDay(format) ? s : day())}><v>${serial(v.date) - (g.from1904 ? 1462 : 0)}</v></c>`;
      if (v.time) { const [h, m] = v.time.split(':').map(Number); return isHour(format) ? `<c r="${ref}"${as(s)}><v>${(h * 60 + m) / 1440}</v></c>` : `<c r="${ref}"${as(s)} t="inlineStr"><is><t>${esc(v.time)}</t></is></c>`; }
      if (typeof v === 'number') return `<c r="${ref}"${as(isDay(format) ? '' : s)}><v>${v}</v></c>`;
      return `<c r="${ref}"${as(typeof sample[j] === 'number' ? '' : s)} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    }).join('');
    const row = `<row r="${n}">${cells}</row>`;
    xml = xml.replace(new RegExp(`<row\\b[^>]*?\\sr="${n}"[^>]*?(?:/>|>[^]*?</row>)`), ''); // an empty one with only a look
    xml = /<sheetData\s*\/>/.test(xml) ? xml.replace(/<sheetData\s*\/>/, () => `<sheetData>${row}</sheetData>`) : inOrder(xml, row, n);
  });
  const end = from + rows.length - 1;
  xml = xml.replace(/(<dimension\b[^>]*ref="[A-Z]+\d+)(?::([A-Z]+)(\d+))?"/, (_, a, col, n) => `${a}:${letters(Math.max(col ? column(col) : 0, t.right))}${Math.max(Number(n) || 0, end)}"`)
    .replace(/(<autoFilter\b[^>]*ref="[A-Z]+\d+:[A-Z]+)(\d+)"/, (all, a, n) => (Number(n) === from - 1 ? `${a}${end}"` : all));
  await put(file, b.with({ ...changes, [name]: xml, ...tables(b, name, from - 1, end) }), was);
  return { rows: out };
}

/**
 * Takes rows out again that stand at the end of the table, without a copy of the file from before.
 * @param ns their numbers, as `table` gives them, with nothing of the table below them  @param hash from `table`
 */
async function cutEnd(file, ns, { hash, sheet = '' }) {
  const was = await load(file);
  if (!was || digest(was) !== hash) throw changedNow(file);
  const g = tableOf(was, file, sheet), first = Math.min(...ns), last = Math.max(...ns);
  if (g.csv) {
    const { text, write, rows } = g.csv, from = rows[g.at.indexOf(first) - 1].end, to = rows[g.at.indexOf(last)].end;
    return put(file, write(text.slice(0, from) + text.slice(to)), was);
  }
  const { b, name } = g;
  let { xml } = g;
  for (const n of ns) xml = xml.replace(new RegExp(`<row\\b[^>]*?\\sr="${n}"[^>]*?(?:/>|>[^]*?</row>)`), '');
  xml = xml.replace(/(<(?:dimension|autoFilter)\b[^>]*ref="[A-Z]+\d+:[A-Z]+)(\d+)"/g, (all, a, n) => (Number(n) === last ? `${a}${first - 1}"` : all));
  await put(file, b.with({ [name]: xml, ...(first > 2 && tables(b, name, last, first - 1)) }), was);
}

module.exports = { add, takeOut, table, sheetsOf, addAll, cutEnd, isOpen, csvWith, xlsxWith, placed, serial };

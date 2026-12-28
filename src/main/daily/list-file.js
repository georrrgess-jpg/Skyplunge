'use strict';
// Lists for "Fill in the rest": reads the table of an Excel or CSV file as one sees it there, and puts a filled column back into
// the same file. Everything else in the file stays as it is, byte for byte. A cell with something in it is never written over.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { book } = require('../rules/pages');
const { isOpen } = require('../rules/sheet');
const { decode } = require('../library/texts');
const { check } = require('./pattern');

const KINDS = ['.xlsx','.xlsm','.csv','.tsv','.txt'], LARGEST = 40 << 20;
const letters = (n) => (n < 26 ? '' : letters(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26));
const column = (ref) => [...ref.replace(/[^A-Z]/g,'')].reduce((n,c) => n * 26 + c.charCodeAt(0) - 64,0) - 1;
const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const raw = (s) => s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#x([\da-f]+);/gi,(_,n) => String.fromCodePoint(parseInt(n,16))).replace(/&#(\d+);/g,(_,n) => String.fromCodePoint(Number(n))).replace(/&amp;/g,'&');
const attr = (s,name) => raw(new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(s)?.[1] ?? '');
const flat = (s) => String(s).replace(/\s+/g,' ').trim();
const hash = (buf) => createHash('sha256').update(buf).digest('hex');
const trouble = (words,more) => Object.assign(Error(words),more);

// --- Excel -------------------------------------------------------------------------------------------------------------
const CELL = /<c\b([^>]*?)(?:\/>|>([^]*?)<\/c>)/g, ROW = /<row\b([^>]*?)(?:\/>|>([^]*?)<\/row>)/g;
const words = (xml) => raw([...xml.replace(/<rPh\b[^]*?<\/rPh>/g,'').matchAll(/<t\b[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]).join(''));
const BUILT = { 9:'0%', 10:'0.00%', 14:'m/d/yyyy', 15:'d-mmm-yy', 16:'d-mmm', 17:'mmm-yy', 18:'h:mm AM/PM', 19:'h:mm:ss AM/PM', 20:'h:mm', 21:'h:mm:ss', 22:'m/d/yyyy h:mm' };
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
/** The number formats of the cell styles, as Excel writes them: "m/d/yyyy", "0.00%" */
function looks(xml) {
  const own = {};
  for (const [,a] of xml.matchAll(/<numFmt\s([^>]*)>/g)) own[attr(a,'numFmtId')] = attr(a,'formatCode').split(';')[0].replace(/\[[^\]]*\]|_.|\*./g,'');
  return [...(/<cellXfs[^>]*>([^]*?)<\/cellXfs>/.exec(xml)?.[1] || '').matchAll(/<xf\s([^>]*)>/g)].map(([,a]) => own[attr(a,'numFmtId')] ?? BUILT[attr(a,'numFmtId')] ?? '');
}
/** A day or a time as the sheet shows it, so that "do it like this" is about what one sees. */
function shown(n,look,from1904) {
  const plain = String(Number(n.toPrecision(12))), code = look.replace(/"[^"]*"|\\./g,(q) => ' '.repeat(q.length));
  if (/%/.test(code)) return `${Number((n * 100).toPrecision(12)).toFixed(/\.(0+)/.exec(code)?.[1].length || 0)}%`;
  if (!/[ymdhs]/i.test(code) || /general/i.test(code) || n < 0) return plain;
  const at = new Date(Math.round((n + (from1904 ? 1462 : 0) - 25569) * 86400e3 / 1000) * 1000), noon = /am\/pm/i.test(code), two = (x) => String(x).padStart(2,'0');
  if (Number.isNaN(at.getTime())) return plain;
  let clock = false;
  return look.replace(/"([^"]*)"|\\(.)|am\/pm|y+|m+|d+|h+|s+/gi,(t,text,one) => {
    if (text !== undefined || one !== undefined) return text ?? one;
    const k = t[0].toLowerCase(), long = t.length;
    if (k === 'a') return at.getUTCHours() < 12 ? 'AM' : 'PM';
    if (k === 'y') return long > 2 ? String(at.getUTCFullYear()) : two(at.getUTCFullYear() % 100);
    if (k === 'h') { clock = true; const h = noon ? at.getUTCHours() % 12 || 12 : at.getUTCHours(); return long > 1 ? two(h) : String(h); }
    if (k === 's') return long > 1 ? two(at.getUTCSeconds()) : String(at.getUTCSeconds());
    if (k === 'd') return long === 1 ? String(at.getUTCDate()) : long === 2 ? two(at.getUTCDate()) : at.toLocaleDateString('en-US',{ weekday:long === 3 ? 'short' : 'long', timeZone:'UTC' });
    if (clock) { clock = false; return long > 1 ? two(at.getUTCMinutes()) : String(at.getUTCMinutes()); }
    const m = at.getUTCMonth();
    return long === 1 ? String(m + 1) : long === 2 ? two(m + 1) : long === 3 ? MONTHS[m].slice(0,3) : MONTHS[m];
  });
}
function sheetsOf(b) {
  const xml = b.get('xl/workbook.xml'), rels = [...b.get('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b([^>]*)>/g)].map(([,a]) => a);
  const all = [...xml.matchAll(/<sheet\b([^>]*)>/g)].map(([,a]) => {
    const target = attr(rels.find((r) => attr(r,'Id') === attr(a,'r:id')) || '','Target');
    return { name:attr(a,'name'), hidden:/idden/.test(attr(a,'state')), file:target.startsWith('/') ? target.slice(1) : path.posix.join('xl',target) };
  });
  const front = all[Number(/\bactiveTab="(\d+)"/.exec(xml)?.[1] || 0)];
  return { all:all.filter((s) => !s.hidden && /worksheets\//.test(s.file)), front:front?.name, from1904:/date1904="(?:1|true)"/.test(xml) };
}
function readBook(buf,sheet) {
  const b = book(buf), { all,front,from1904 } = sheetsOf(b);
  if (!all.length) throw trouble('I found no sheet with cells in that file.');
  const it = all.find((s) => s.name === sheet) || all.find((s) => s.name === front) || all[0], xml = b.get(it.file);
  const shared = [...b.get('xl/sharedStrings.xml').matchAll(/<si\b[^>]*?(?:\/>|>([^]*?)<\/si>)/g)].map((m) => words(m[1] || '')), styles = looks(b.get('xl/styles.xml'));
  const lines = [];
  let n = 0;
  for (const [,a,inner = ''] of xml.matchAll(ROW)) {
    n = Number(attr(a,'r')) || n + 1;
    const cells = [];
    let i = -1;
    for (const [,c,body = ''] of inner.matchAll(CELL)) {
      i = attr(c,'r') ? column(attr(c,'r')) : i + 1;
      const t = attr(c,'t'), v = raw(/<v[^>]*>([^<]*)<\/v>/.exec(body)?.[1] ?? '');
      cells[i] = flat(t === 's' ? (v ? shared[Number(v)] ?? '' : '') : t === 'inlineStr' ? words(body) : t === 'b' ? (v === '1' ? 'TRUE' : v ? 'FALSE' : '') : t || !v ? v : Number.isFinite(Number(v)) ? shown(Number(v),styles[Number(attr(c,'s'))] || '',from1904) : v);
    }
    lines.push({ n, cells:Array.from(cells,(x) => x || '') });
  }
  return { sheet:it.name, sheets:all.map((s) => s.name), ...block(lines) };
}
/** The table on a sheet: from its first row with more than one filled cell to the next empty row. A title above it does not count. */
function block(lines) {
  const full = lines.filter((l) => l.cells.some(Boolean)), many = (l) => l.cells.filter(Boolean).length;
  const first = full.find((l,i) => many(l) > 1 && full[i+1]?.n === l.n + 1) || full[0];
  if (!first) throw trouble('That sheet is empty.');
  const rows = [];
  for (let n = first.n, i = full.indexOf(first); full[i]?.n === n; n++, i++) rows.push(full[i]);
  const left = Math.min(...rows.map((l) => l.cells.findIndex(Boolean))), right = Math.max(...rows.map((l) => l.cells.length - 1 - [...l.cells].reverse().findIndex(Boolean)));
  return { top:first.n, left, below:full.at(-1).n - rows.at(-1).n, rows:rows.map((l) => Array.from({ length:right - left + 1 },(_,i) => l.cells[left + i] || '')) };
}
const FIGURE = /^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,10})?$/;
/** @param cells Map: number of the row → what goes there  @param head { n, text } or nothing  @returns the whole file again */
function writeBook(buf,{ sheet,col,cells,head }) {
  const b = book(buf), it = sheetsOf(b).all.find((s) => s.name === sheet), xml = it && b.get(it.file);
  if (!xml) throw trouble('That sheet is not in the file any more.');
  if (/<sheetProtection\b[^>]*\bsheet="(?:1|true)"/.test(xml)) throw trouble('That sheet is protected. Take the protection off in Excel first.');
  const all = new Map(cells), figures = [...cells.values()].every((v) => FIGURE.test(v));
  if (head) all.set(head.n,head.text);
  const left = new Set(all.keys());
  let n = 0;
  let next = xml.replace(ROW,(line,a,inner = '') => {
    n = Number(attr(a,'r')) || n + 1;
    if (!left.delete(n)) return line;
    const value = all.get(n), ref = letters(col) + n;
    let i = -1, at = inner.length, was = null, beside = '';
    for (const m of inner.matchAll(CELL)) {
      i = attr(m[1],'r') ? column(attr(m[1],'r')) : i + 1;
      if (i < col) beside = attr(m[1],'s');
      else if (i === col) { was = m; at = m.index; break; }
      else { at = m.index; break; }
    }
    if (was && /<(?:v|f)\b[^>]*>[^<]|<f\b|<t\b[^>]*>[^<]/.test(was[2] || '')) throw trouble(`Cell ${ref} has something in it now. Open the file again.`,{ changed:true });
    const number = figures && !(head && n === head.n), s = was ? attr(was[1],'s') : number ? '' : beside, style = s ? ` s="${s}"` : '';
    const cell = number ? `<c r="${ref}"${style}><v>${value}</v></c>` : `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${esc(value)}</t></is></c>`;
    return `<row${a.replace(/\s+spans="[^"]*"/,'').replace(/\s*$/,'')}>${inner.slice(0,at)}${cell}${inner.slice(at + (was ? was[0].length : 0))}</row>`;
  });
  if (left.size) throw trouble('Some rows are not in the file any more. Open it again.',{ changed:true });
  next = next.replace(/(<dimension\b[^>]*ref="[A-Z]+\d+:)([A-Z]+)(\d+")/,(_,a,to,z) => a + letters(Math.max(column(to),col)) + z);
  return b.with({ [it.file]:wide(next,col,Math.max(...[...all.values()].map((v) => v.length))) });
}
/** A new column is as wide as what is in it, or one sees only the beginnings. */
function wide(xml,col,most) {
  const it = `<col min="${col+1}" max="${col+1}" width="${Math.min(48,Math.max(10,most + 3))}" customWidth="1"/>`, cols = /<cols>([^]*?)<\/cols>/.exec(xml);
  if (!cols) return xml.replace(/<sheetData\b/,() => `<cols>${it}</cols><sheetData`);
  const list = [...cols[1].matchAll(/<col\b[^>]*>/g)].map(([x]) => x);
  if (list.some((x) => Number(attr(x,'min')) <= col + 1 && Number(attr(x,'max')) >= col + 1)) return xml;
  const at = list.findIndex((x) => Number(attr(x,'min')) > col + 1);
  list.splice(at < 0 ? list.length : at,0,it);
  return xml.replace(cols[0],() => `<cols>${list.join('')}</cols>`);
}

// --- CSV and text ------------------------------------------------------------------------------------------------------
const BREAK = /(\r\n|\n|\r)/;
/** The fields of a line as they are written, quotes and all. */
function pieces(line,sep) {
  const out = [];
  let from = 0, quoted = false;
  for (let i=0;i<line.length;i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (line[i] === sep && !quoted) { out.push(line.slice(from,i)); from = i + 1; }
  }
  if (quoted) throw trouble('A cell in that file goes over several lines. Save it as an Excel file, and I can read it.');
  return [...out,line.slice(from)];
}
const unquoted = (s) => (/^\s*"[^]*"\s*$/.test(s) ? s.trim().slice(1,-1).replace(/""/g,'"') : s);
function quoted(v,sep) {
  const safe = /^[=+@\t\r]|^-(?!\d+(?:[.,]\d+)?$)/.test(v) ? `'${v}` : v; // Excel would run it
  return safe.includes(sep) || /["\n\r]/.test(safe) ? `"${safe.replace(/"/g,'""')}"` : safe;
}
function linesOf(buf,file) {
  if (buf.subarray(0,4000).includes(0) && !(buf[0] === 0xff && buf[1] === 0xfe)) throw trouble('That file is no list of text.');
  const text = decode(buf).replace(/^\ufeff/,''), parts = text.split(BREAK), lines = [];
  for (let i=0;i<parts.length;i+=2) lines.push({ text:parts[i], end:parts[i+1] || '' });
  const some = lines.filter((l) => l.text.trim()).slice(0,50), count = (s) => some.map((l) => l.text.split(s).length - 1);
  // The sign that stands equally often in most of the lines keeps the columns apart.
  const seps = (/\.csv$/i.test(file) ? [',',';','\t','|'] : ['\t',';']).map((s) => { const n = count(s), usual = n.toSorted((a,b) => a-b)[n.length >> 1]; return { s, usual, even:n.filter((x) => x === usual).length }; }).filter((x) => x.usual > 0);
  const sep = seps.sort((a,b) => b.even - a.even || b.usual - a.usual)[0]?.s || (/\.csv$/i.test(file) ? ',' : '\t');
  return { lines, sep };
}
function readText(buf,file) {
  const { lines, sep } = linesOf(buf,file);
  const rows = lines.map((l,i) => ({ n:i + 1, cells:pieces(l.text,sep).map((s) => flat(unquoted(s))) }));
  return { sheet:'', sheets:[], ...block(rows), left:0 };
}
function writeText(buf,file,{ col,cells,head,width }) {
  const { lines, sep } = linesOf(buf,file), all = new Map(cells);
  if (head) all.set(head.n,head.text);
  for (const [n,value] of all) {
    const line = lines[n-1], parts = line && pieces(line.text,sep);
    if (!parts) throw trouble('Some rows are not in the file any more. Open it again.',{ changed:true });
    if (unquoted(parts[col] || '').trim()) throw trouble(`Row ${n} has something there now. Open the file again.`,{ changed:true });
    while (parts.length < Math.max(col,width)) parts.push('');
    parts[col] = quoted(value,sep);
    line.text = parts.join(sep);
  }
  const text = lines.map((l) => l.text + l.end).join('');
  if (buf[0] === 0xff && buf[1] === 0xfe) return Buffer.concat([buf.subarray(0,2),Buffer.from(text,'utf16le')]);
  const mark = buf[0] === 0xef && buf[1] === 0xbb;
  // An old file in the letters of Windows stays one, as long as those have what is new.
  const old = !mark && !Buffer.from(buf.toString('utf8')).equals(buf);
  if (old && /^[\x00-\x7f\xa0-\xff]*$/.test(text)) return Buffer.from(text,'latin1');
  return Buffer.concat([mark || old ? Buffer.from([0xef,0xbb,0xbf]) : Buffer.alloc(0),Buffer.from(text)]);
}

// --- the disk ------------------------------------------------------------------------------------------------------------
const isBook = (file) => /\.xls[xm]$/i.test(file);
async function bytesOf(file) {
  if (!path.isAbsolute(file) || !KINDS.includes(path.extname(file).toLowerCase())) throw trouble(/\.xls$/i.test(file) ? 'That is an old Excel file. Save it as .xlsx in Excel, and I can read it.' : 'I read Excel files (.xlsx), CSV files and text lists.');
  const s = await fs.promises.stat(file).catch(() => null);
  if (!s?.isFile()) throw trouble(`I can’t find ${path.basename(file)} any more.`,{ gone:true });
  if (s.size > LARGEST) throw trouble('That file is too large for me.');
  return fs.promises.readFile(file);
}
/** @returns { file, sheet, sheets, top, left, rows, below, hash } */
async function read(file,sheet = '') {
  const buf = await bytesOf(file);
  let got;
  try { got = isBook(file) ? readBook(buf,sheet) : readText(buf,file); }
  catch (e) { throw /^the sheet (has|is)/.test(e.message) ? trouble(/password/.test(e.message) ? 'That file has a password or is in an old form. Save it as .xlsx in Excel without a password.' : 'That file is damaged. I can’t read it.') : e; }
  check(got.rows);
  return { file, ...got, hash:hash(buf) };
}
/** The same file with one more column filled. Nothing is written yet. @param job { sheet, col, cells, head, width } @returns { was, data } */
async function filled(file,job) {
  const was = await bytesOf(file);
  return { was, data:isBook(file) ? writeBook(was,job) : writeText(was,file,job) };
}
const HELD = new Set(['EBUSY','EPERM','EACCES','ETXTBSY']), held = (file) => trouble(`${path.basename(file)} is open in another program. Close it there, and press again.`,{ held:true });
/** The new file is finished before it takes the place of the old one, and only if that is still the one it was made from. */
async function put(file,data,was) {
  if (await isOpen(file)) throw held(file);
  const tmp = path.join(path.dirname(file),`~bob-${process.pid}-${Date.now().toString(36)}.tmp`);
  try {
    await fs.promises.writeFile(tmp,data);
    if (!(await fs.promises.readFile(file)).equals(was)) throw trouble('The file was changed a moment ago. Look at it again.',{ changed:true });
    await fs.promises.rename(tmp,file);
  } catch (e) {
    await fs.promises.unlink(tmp).catch(() => {});
    throw HELD.has(e.code) ? held(file) : e;
  }
}

// --- what kind of list it is ---------------------------------------------------------------------------------------------
const HEADS = /^(?:(?:first|last|full|family|given|company|file|user|product|item|customer|client|street|e-?mail|phone|start|end|due|order|invoice|unit|zip|post(?:al)?|account|employee|project|bank|birth)[ _-]?)*(?:name|names?|surname|city|town|country|state|region|address|street|zip|code|date|day|month|year|time|e-?mail|phone|mobile|amount|sum|total|price|cost|net|gross|tax|qty|quantity|count|number|no\.?|nr\.?|id|sku|item|product|category|type|status|note|notes|comment|comments|description|title|department|team|role|manager|score|grade|result|value|currency|url|link|website|company|customer|client|order|invoice|project|task|owner|hours|rate|unit|units|size|color|colour|brand|author|isbn|age|gender|birthday|birth|start|end|due|from|to|first|last)$/i;
const DATA = /^[-+]?[$€£]?\s?[\d.,]+\s?[%$€£]?$|\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}|@|https?:|^\d/;
/** Is the first row the names of the columns? */
function headed(rows) {
  const [top,...rest] = rows, filled = top.filter(Boolean);
  if (rest.length < 2 || !filled.length || filled.some((s) => DATA.test(s) || s.length > 50) || new Set(filled.map((s) => s.toLowerCase())).size < filled.length) return false;
  if (filled.filter((s) => HEADS.test(s.trim())).length >= Math.ceil(filled.length / 2)) return true;
  // Words above a column of numbers, days or addresses.
  return top.some((s,i) => s && rest.filter((r) => DATA.test(r[i])).length > rest.length * .7);
}
/** Columns that have a heading and gaps: the first of them that begins filled and then stops is what they are at. */
function gaps(rows,named) {
  const out = [];
  for (let i=0;i<rows[0].length;i++) {
    const body = rows.slice(named ? 1 : 0).map((r) => r[i]), have = body.filter(Boolean).length;
    if (have < body.length && (have || (named && rows[0][i]))) out.push({ col:i, have, begun:have > 0 && have < body.length * .6 && body.slice(0,have).every(Boolean) });
  }
  return out;
}
module.exports = { read, filled, put, block, headed, gaps, quoted, letters, column, hash, bytesOf, KINDS };

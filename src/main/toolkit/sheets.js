'use strict';
// Whole tables between CSV and Excel. Numbers become numbers and days become days, so that they can be added up and
// sorted; whatever could lose something that way, such as 007 or a long card number, stays a text.
const path = require('path');
const { book, make } = require('../rules/pages');
const { decode } = require('../library/texts');

const ROWS = 1048576, COLUMNS = 16384;
const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const raw = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/_x000D_/g, '').replace(/&amp;/g, '&');
const letters = (n) => (n < 26 ? '' : letters(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26));
const column = (ref) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const attr = (s, name) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(s)?.[1] ?? '';

// --- CSV --------------------------------------------------------------------------------------------
/** @returns { rows, by } with the sign that stands between the cells */
function readCsv(bytes) {
  let text = (typeof bytes === 'string' ? bytes : decode(Buffer.from(bytes))).replace(/^\ufeff/, ''), by = '';
  const told = /^sep=(.)\r?\n/i.exec(text); // Excel writes and reads this
  if (told) (by = told[1]), (text = text.slice(told[0].length));
  if (!by) {
    const head = text.slice(0, 20000).split(/\r?\n|\r/).filter((l) => l.trim()).slice(0, 12).map((l) => l.replace(/"[^"]*"/g, ''));
    const even = (s) => { const n = head.map((l) => l.split(s).length - 1), least = Math.min(...n); return least > 0 ? least * 10 - (Math.max(...n) - least) : Math.max(...n) > 0 ? 0.5 : 0; };
    by = [',', ';', '\t', '|'].map((s) => [s, even(s)]).sort((a, b) => b[1] - a[1])[0];
    by = by[1] ? by[0] : ',';
  }
  const rows = [];
  let row = [], cell = '', quoted = false, begun = false;
  const next = () => (row.push(cell), (cell = ''), (begun = false)), line = () => (next(), rows.push(row), (row = []));
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') (cell += '"'), i++;
      else quoted = false;
    } else if (c === '"' && !begun) quoted = begun = true;
    else if (c === by) next();
    else if (c === '\n' || c === '\r') (c === '\r' && text[i + 1] === '\n' && i++), line();
    else (cell += c), (begun = true);
  }
  if (cell || row.length) line();
  while (rows.length && !rows.at(-1).some((s) => s.trim())) rows.pop();
  return { rows, by };
}

/** What would be worked out as a formula when somebody opens the file stays a text. */
const calm = (s) => (/^(?:[=@]|[+-](?=.*[a-z(!|]))/i.test(s) && !/^[+-]?[\d.,]+(?:e[+-]?\d+)?%?$/i.test(s) ? `'${s}` : s);
function writeCsv(rows, by = ',') {
  const cell = (v) => {
    const s = calm(String(v ?? ''));
    return s.includes(by) || /["\n\r]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const wide = Math.max(1, ...rows.map((r) => r.length));
  return Buffer.from(`\ufeff${rows.map((r) => Array.from({ length: wide }, (_, i) => cell(r[i])).join(by)).join('\r\n')}\r\n`);
}

// --- Excel to rows --------------------------------------------------------------------------------------
const DATES = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
/** Which looks show a number as a day or a time. */
function dayLooks(b) {
  const xml = b.get('xl/styles.xml'), own = new Map();
  for (const [t] of xml.matchAll(/<numFmt\b[^>]*>/g)) own.set(Number(attr(t, 'numFmtId')), raw(attr(t, 'formatCode')));
  const cells = /<cellXfs\b[^>]*>([^]*?)<\/cellXfs>/.exec(xml)?.[1] || '';
  return [...cells.matchAll(/<xf\b[^>]*>/g)].map(([t]) => {
    const id = Number(attr(t, 'numFmtId')), code = (own.get(id) || '').replace(/"[^"]*"|\\.|\[(?!h|m|s)[^\]]*\]/gi, '');
    return DATES.has(id) || /[ymdhs]/i.test(code.replace(/general|e[+-]/gi, ''));
  });
}
const two = (n) => String(n).padStart(2, '0');
function day(n) {
  const d = new Date(Math.round((n - 25569) * 86400e3)), time = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}${d.getUTCSeconds() ? `:${two(d.getUTCSeconds())}` : ''}`;
  if (n < 1) return time;
  return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}${n % 1 ? ` ${time}` : ''}`;
}
const plain = (v) => (/e/i.test(v) || /\.\d{12,}/.test(v) ? String(Number(Number(v).toPrecision(15))) : v); // 0.30000000000000004

/** @returns [{ name, rows, hidden, unsaved }] each sheet with what is seen in its cells; `unsaved` are the places [row, column] of
 *  formulas whose result is not in the file, as programs other than Excel leave them. Those cells look empty but are not. */
function readXlsx(bytes) {
  const b = book(Buffer.from(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength)), rels = [...b.get('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map(([x]) => x), looks = dayLooks(b);
  const textIn = (xml) => raw([...xml.replace(/<rPh\b[^]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]).join(''));
  const shared = [...b.get('xl/sharedStrings.xml').matchAll(/<si\b[^>]*?(?:\/>|>([^]*?)<\/si>)/g)].map((m) => textIn(m[1] || ''));
  const late = /<workbookPr\b[^>]*date1904="(?:1|true)"/.test(b.get('xl/workbook.xml')) ? 1462 : 0;
  return [...b.get('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)].map(([tag]) => {
    const link = rels.find((x) => attr(x, 'Id') === attr(tag, 'r:id')), target = link ? raw(attr(link, 'Target')) : '';
    const xml = target ? b.get(target.startsWith('/') ? target.slice(1) : path.posix.join('xl', target)) : '', rows = [], unsaved = [];
    for (const m of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([^]*?)<\/row>)/g)) {
      const n = Number(attr(m[1], 'r')) || rows.length + 1, row = [];
      let i = -1;
      if (n > ROWS) break;
      for (const [, a, inner = ''] of (m[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([^]*?)<\/c>)/g)) {
        const ref = attr(a, 'r'), t = attr(a, 't').replace(/^n$/, ''), v = /<v[^>]*>([^<]*)<\/v>/.exec(inner)?.[1] ?? '';
        i = ref ? column(ref) : i + 1;
        if (!v && !t && inner && /<f[\s/>]/.test(inner)) unsaved.push([n - 1, i]);
        row[i] = t === 's' ? shared[Number(v)] ?? '' : t === 'inlineStr' ? textIn(inner) : t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : t || !v ? raw(v) : looks[Number(attr(a, 's') || 0)] && Number(v) >= 0 ? day(Number(v) + late) : plain(v);
      }
      while (rows.length < n - 1 && rows.length < ROWS) rows.push([]);
      rows[n - 1] = Array.from(row, (x) => x ?? '');
    }
    while (rows.length && !rows.at(-1).some(Boolean)) rows.pop();
    return { name: raw(attr(tag, 'name')), rows, hidden: /\bstate="(?:hidden|veryHidden)"/.test(tag), unsaved };
  });
}

// --- rows to Excel ----------------------------------------------------------------------------------------
const NS = 'http://schemas.openxmlformats.org/', XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MONEY = { $: '"$"#,##0.00', '€': '#,##0.00\\ "€"', '£': '"£"#,##0.00' };
// The looks by number: 0 as it is, 1 heading, 2 day, 3 thousands with two places, 4 thousands, 5 percent, 6 percent with a place, 7 to 9 money
const LOOKS = [0, 0, 14, 4, 3, 9, 170, 171, 172, 173], OWN = [[170, '0.0%'], [171, MONEY.$], [172, MONEY['€']], [173, MONEY['£']]];

/** @param comma whether 1.234,56 is how numbers are written here @returns { v, s } or null for a text */
function number(said, comma = false) {
  let s = said.trim(), minus = false, look = 0;
  if (s.length > 24 || !/\d/.test(s)) return null;
  const at = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s);
  if (at) {
    const ms = Date.UTC(+at[1], at[2] - 1, +at[3]);
    return +at[1] >= 1901 && new Date(ms).getUTCDate() === +at[3] ? { v: ms / 86400e3 + 25569, s: 2 } : null;
  }
  if (/^\(.*\)$/.test(s)) (minus = true), (s = s.slice(1, -1));
  const sign = /^([-−+]?)\s?([$€£]?)\s?([-−]?)([\d.,' \u00a0\u202f]*\d)\s?([€$£%]?)$/.exec(s);
  if (!sign || (minus && !sign[2] && !/[.,]\d\d$/.test(sign[4]))) return null; // (2) is a note, (2.00) a loss
  if (sign[1] === '+') return null;
  minus ||= !!(sign[1] || sign[3]);
  const money = sign[2] || (sign[5] !== '%' ? sign[5] : ''), n = sign[4];
  const [group, dot] = comma ? ['[.\' \\u00a0\\u202f]', ','] : ['[,\' \\u00a0\\u202f]', '.'];
  if (!new RegExp(`^(?:\\d+|\\d{1,3}(?:${group}\\d{3})+)(?:\\${dot}\\d+)?$`).test(n)) return null;
  if (/^0\d/.test(n)) return null; // 007 and 0171 are names, not numbers
  const grouped = new RegExp(group).test(n), figures = n.replace(new RegExp(group, 'g'), '').replace(',', '.'), places = figures.split('.')[1]?.length || 0;
  if (figures.replace('.', '').length > 15) return null; // Excel would round it
  let v = Number(figures) * (minus ? -1 : 1);
  if (sign[5] === '%') (v = Number((v / 100).toPrecision(15))), (look = places ? 6 : 5);
  else if (money) look = { $: 7, '€': 8, '£': 9 }[money];
  else if (grouped) look = places ? 3 : 4;
  return { v, s: look };
}

const COMMAS = new Set(['de', 'fr', 'es', 'it', 'nl', 'pt', 'pl', 'da', 'sv', 'nb', 'nn', 'no', 'fi', 'cs', 'sk', 'hu', 'ro', 'bg', 'hr', 'sl', 'el', 'tr', 'ru', 'uk', 'id']);
/**
 * How the numbers of a column are written: by its own values first, "1.299,00" and "12,50", then by the language of the page.
 * @returns true for 1.234,56, false for 1,234.56, null when "1.299" can be read in two ways and nothing tells which
 */
function commaOf(values, lang = '') {
  let comma = 0, dot = 0, either = 0, high = 0;
  for (const v of values) {
    const s = String(v ?? '').trim();
    if (s.length > 24 || !/^[-−+(]?\s?[€$£]?\s?[-−]?\d[\d.,' \u00a0\u202f]*[)%€$£ ]*$/.test(s)) continue;
    const n = s.replace(/[^\d.,]/g, '').replace(/[.,]+$/, '');
    if (/\.\d{3},|,\d{1,2}$|,\d{4,}$|\.\d{3}\.|^0,\d/.test(n)) comma++;
    else if (/,\d{3}\.|\.\d{1,2}$|\.\d{4,}$|,\d{3},|^0\.\d/.test(n)) dot++;
    else if (/^\d{1,3}\.\d{3}$/.test(n)) either++;
    else if (/^\d{1,3},\d{3}$/.test(n)) high++;
  }
  if (comma && dot) return null;
  if (comma || dot) return comma > 0;
  if (!either && !high) return COMMAS.has(lang);
  if (either && high) return null;
  // Groups of three and nothing else: 1.299 is a thousand where a comma is written before the cents, and 1,299 where a point is.
  return either ? (COMMAS.has(lang) ? true : null) : COMMAS.has(lang) ? null : false;
}

const names = (sheets) => {
  const used = new Set();
  return sheets.map(({ name }, i) => {
    const bare = String(name || `Sheet${i + 1}`).replace(/[\\/?*[\]:\u0000-\u001f]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 28) || `Sheet${i + 1}`;
    let as = bare;
    for (let n = 2; used.has(as.toLowerCase()); n++) as = `${bare.slice(0, 26)} ${n}`;
    used.add(as.toLowerCase());
    return as;
  });
};

/** @param sheets [{ name, rows: [[text]], comma }] `comma` as in number(), or for each column its own; null there keeps the column as text  @returns the bytes of a workbook */
function writeXlsx(sheets) {
  const called = names(sheets), files = {};
  sheets.forEach(({ rows, comma }, k) => {
    const read = (s, x) => { const c = Array.isArray(comma) ? comma[x] : comma; return c === null ? null : number(s, c); };
    if (rows.length > ROWS || rows.some((r) => r.length > COLUMNS)) throw Object.assign(new Error(`that is more than a sheet of Excel holds (${ROWS.toLocaleString('en-US')} rows)`), { said: true });
    const wide = rows.reduce((n, r) => Math.max(n, r.length), 1), first = rows[0] || [];
    const head = rows.length > 1 && first.filter(Boolean).length > (wide > 1 ? 1 : 0) && first.every((s, x) => !read(String(s), x)) && new Set(first.filter(Boolean)).size === first.filter(Boolean).length;
    const width = Array(wide).fill(6), body = [];
    rows.forEach((r, y) => {
      let line = '';
      r.forEach((said, x) => {
        const s = String(said ?? '');
        if (!s) return;
        if (y < 400) width[x] = Math.max(width[x], Math.min(52, Math.max(...s.split('\n').map((l) => l.length))));
        const n = head && !y ? null : read(s, x), ref = `${letters(x)}${y + 1}`;
        line += n ? `<c r="${ref}"${n.s ? ` s="${n.s}"` : ''}><v>${n.v}</v></c>` : `<c r="${ref}"${head && !y ? ' s="1"' : ''} t="inlineStr"><is><t xml:space="preserve">${esc(s.slice(0, 32767))}</t></is></c>`;
      });
      if (line) body.push(`<row r="${y + 1}">${line}</row>`);
    });
    const pane = head ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : '';
    files[`xl/worksheets/sheet${k + 1}.xml`] = `${XML}<worksheet xmlns="${NS}spreadsheetml/2006/main"><dimension ref="A1:${letters(wide - 1)}${Math.max(1, rows.length)}"/><sheetViews><sheetView workbookViewId="0"${k ? '' : ' tabSelected="1"'}>${pane}</sheetView></sheetViews><cols>${width.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w + 3}" customWidth="1"/>`).join('')}</cols><sheetData>${body.join('')}</sheetData>${head ? `<autoFilter ref="A1:${letters(wide - 1)}${rows.length}"/>` : ''}</worksheet>`;
  });
  const part = 'vnd.openxmlformats-officedocument.spreadsheetml', rel = `${NS}officeDocument/2006/relationships`;
  return make({
    '[Content_Types].xml': `${XML}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/${part}.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/${part}.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/${part}.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${rel}"><sheets>${called.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${NS}package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${XML}<styleSheet xmlns="${NS}spreadsheetml/2006/main"><numFmts count="${OWN.length}">${OWN.map(([id, code]) => `<numFmt numFmtId="${id}" formatCode="${esc(code)}"/>`).join('')}</numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${LOOKS.length}">${LOOKS.map((id, i) => `<xf numFmtId="${id}" fontId="${i === 1 ? 1 : 0}" fillId="0" borderId="0" xfId="0"${i === 1 ? ' applyFont="1"' : id ? ' applyNumberFormat="1"' : ''}/>`).join('')}</cellXfs></styleSheet>`,
    ...files,
  });
}

/** The same for each column of a table whose first row may be its heads: what can be read in two ways stays text. */
const commasOf = (rows, lang) => Array.from({ length: rows.reduce((n, r) => Math.max(n, r.length), 0) }, (_, x) => commaOf(rows.slice(1).map((r) => r[x]), lang));

module.exports = { readCsv, writeCsv, readXlsx, writeXlsx, number, commaOf, commasOf };

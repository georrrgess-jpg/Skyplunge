'use strict';
// Everything there is in an Excel file: all sheets with the hidden ones, formulas and the results that were saved with
// them, names, tables, formats and links to other files. It only reads. ./copy.js writes a changed copy.
const { book } = require('../rules/pages');
const { readCsv, number, commaOf } = require('../toolkit/sheets');
const { plain } = require('../library/office');
const { spot, read: cellAt, LAST_COLUMN } = require('./refs');
const { parse, moved, write } = require('./formula');
const { format } = require('./styles');

const MOST_CELLS = 600000, MOST_FORMULAS = 120000;
const said = (message) => Object.assign(new Error(message), { said: true });
const attr = (s, name) => plain(new RegExp(`(?:^|\\s)(?:\\w+:)?${name}=(?:"([^"]*)"|'([^']*)')`).exec(s)?.slice(1).find((x) => x !== undefined) ?? '');
const own = (s, name) => plain(new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(s)?.[1] ?? '');
const yes = (s) => s === '1' || s === 'true';
const tagsOf = (xml, name) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${name}\\b([^>]*?)/?>`, 'g'))].map((m) => m[1]);
const inside = (xml, name) => new RegExp(`<(?:\\w+:)?${name}\\b[^>]*?(?:/>|>([^]*?)</(?:\\w+:)?${name}>)`).exec(xml)?.[1] || '';
const textIn = (xml) => [...xml.replace(/<(?:\w+:)?rPh\b[^]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t\b[^>]*?(?:\/>|>([^<]*)<)/g)].map((m) => plain(m[1] || '')).join('').replace(/_x([\dA-F]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const ROW = /<(?:\w+:)?row\b([^>]*?)(?:\/>|>([^]*?)<\/(?:\w+:)?row>)/g, CELL = /<(?:\w+:)?c\b((?:\s[^>]*?)?)(?:\/>|>([^]*?)<\/(?:\w+:)?c>)/g;
const VALUE = /<(?:\w+:)?v\b[^>]*>([^<]*)</, FORMULA = /<(?:\w+:)?f\b([^>]*?)(?:\/>|>([^<]*)<\/)/;

/** The parts of a document that one of them points to: { rId1: { target, type, outside } } */
function relations(zip, part) {
  const dir = part.split('/').slice(0, -1), out = {};
  for (const a of tagsOf(zip.get([...dir, '_rels', `${part.split('/').at(-1)}.rels`].join('/')), 'Relationship')) {
    const target = own(a, 'Target'), outside = own(a, 'TargetMode') === 'External', steps = target.startsWith('/') ? [] : [...dir];
    if (!outside) for (const s of target.split('/').filter(Boolean)) s === '..' ? steps.pop() : s !== '.' && steps.push(s);
    out[own(a, 'Id')] = { target: outside ? target : steps.join('/'), type: own(a, 'Type').split('/').at(-1), outside };
  }
  return out;
}

function looks(xml) {
  const codes = new Map(tagsOf(xml, 'numFmt').map((a) => [Number(own(a, 'numFmtId')), own(a, 'formatCode')]));
  return [...inside(xml, 'cellXfs').matchAll(/<(?:\w+:)?xf\b([^>]*?)(?:\/>|>)/g)].map(([, a]) => { const id = Number(own(a, 'numFmtId')); return { ...format(id, codes.get(id)), code: codes.get(id) || '' }; });
}

function readXlsx(bytes) {
  const zip = book(bytes), root = tagsOf(zip.get('_rels/.rels'), 'Relationship').find((a) => own(a, 'Type').endsWith('/officeDocument'));
  const wb = root ? own(root, 'Target').replace(/^\//, '') : 'xl/workbook.xml', xml = zip.get(wb);
  if (!xml) throw said(zip.names.includes('xl/workbook.bin') ? 'That is a binary workbook. Save it as .xlsx in Excel first.' : 'That is no Excel workbook.');
  const links = relations(zip, wb), styles = looks(zip.get(Object.values(links).find((l) => l.type === 'styles')?.target || 'xl/styles.xml'));
  const shared = [...zip.get(Object.values(links).find((l) => l.type === 'sharedStrings')?.target || 'xl/sharedStrings.xml').matchAll(/<(?:\w+:)?si\b[^>]*?(?:\/>|>([^]*?)<\/(?:\w+:)?si>)/g)].map((m) => textIn(m[1] || ''));
  const late = yes(own(tagsOf(xml, 'workbookPr')[0] || '', 'date1904')), calc = tagsOf(xml, 'calcPr')[0] || '';
  const out = { kind: 'xlsx', late, iterate: yes(own(calc, 'iterate')), manual: own(calc, 'calcMode') === 'manual', sheets: [], names: [], links: [], tables: [], unread: 0, empty: 0, formulas: 0 };
  let cells = 0;
  for (const a of tagsOf(xml, 'sheet')) {
    const link = links[attr(a, 'id')] || links[own(a, 'r:id')], state = own(a, 'state');
    const sheet = { name: own(a, 'name'), hidden: /idden$/.test(state), part: link?.target || '', cells: new Map(), rows: new Set(), cols: new Set(), wide: new Map(), h: 0, w: 0, kind: link?.type || 'worksheet', filtered: false };
    out.sheets.push(sheet);
    if (sheet.kind !== 'worksheet') continue;
    const s = zip.get(sheet.part), data = /<(?:\w+:)?sheetData\b/.exec(s)?.index ?? 0, head = s.slice(0, data);
    for (const c of tagsOf(inside(head, 'cols'), 'col')) {
      const from = Number(own(c, 'min')), to = Math.min(Number(own(c, 'max')), from + 400);
      for (let i = from; i <= to; i++) yes(own(c, 'hidden')) ? sheet.cols.add(i) : sheet.wide.set(i, Number(own(c, 'width')) || 9);
    }
    sheet.filtered = /<(?:\w+:)?autoFilter\b/.test(s);
    const masters = new Map();
    let r = 0;
    for (const m of s.matchAll(ROW)) {
      r = Number(own(m[1], 'r')) || r + 1;
      if (yes(own(m[1], 'hidden'))) sheet.rows.add(r);
      let c = 0;
      for (const [, ca, body = ''] of (m[2] || '').matchAll(CELL)) {
        const ref = own(ca, 'r'), p = ref && cellAt(ref);
        c = p ? p.c : c + 1;
        const cell = one(ca, body, r, c, { shared, styles, masters, out });
        if (!cell) continue;
        if (++cells > MOST_CELLS) throw said('This workbook has more than 600,000 filled cells. That is too much for me at once.');
        sheet.cells.set(spot(r, c), cell);
        sheet.h = Math.max(sheet.h, r);
        sheet.w = Math.max(sheet.w, c);
      }
    }
    const back = relations(zip, sheet.part);
    for (const l of Object.values(back)) if (l.type === 'table') {
      const t = zip.get(l.target), head1 = tagsOf(t, 'table')[0] || '', [from, to = from] = own(head1, 'ref').split(':').map(cellAt);
      if (from && to) out.tables.push({ name: own(head1, 'displayName') || own(head1, 'name'), sheet: out.sheets.length - 1, r1: from.r, c1: from.c, r2: to.r, c2: to.c, head: own(head1, 'headerRowCount') === '0' ? 0 : 1, total: Number(own(head1, 'totalsRowCount')) || 0, columns: tagsOf(t, 'tableColumn').map((x) => own(x, 'name')) });
    }
  }
  for (const m of xml.matchAll(/<(?:\w+:)?definedName\b([^>]*)>([^<]*)</g)) {
    const at = own(m[1], 'localSheetId'), text = plain(m[2]);
    let tree = null;
    try { tree = parse(text); } catch {}
    out.names.push({ name: own(m[1], 'name'), sheet: at === '' ? null : Number(at), text, tree });
  }
  // The number in [1]Sheet!A1 is the place in this list.
  for (const a of tagsOf(inside(xml, 'externalReferences'), 'externalReference')) {
    const part = links[attr(a, 'id')]?.target, l = part && Object.values(relations(zip, part)).find((x) => x.outside);
    out.links.push({ target: l?.target || '', part: part || '' });
  }
  return finish(out);
}

function one(a, body, r, c, { shared, styles, masters, out }) {
  const t = own(a, 't'), s = Number(own(a, 's') || 0), f = FORMULA.exec(body), raw = VALUE.exec(body)?.[1];
  const cell = { r, c, s, look: styles[s] || { kind: 'general' }, v: null };
  if (t === 's') cell.v = shared[Number(raw)] ?? '';
  else if (t === 'inlineStr') cell.v = textIn(body);
  else if (raw !== undefined && raw !== '') cell.v = t === 'str' ? plain(raw).replace(/_x([\dA-F]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16))) : t === 'b' ? raw === '1' : t === 'e' ? { e: plain(raw) } : t === 'd' ? Date.parse(raw) / 86400e3 + 25569 : Number(raw);
  else if (t === 'str') cell.v = '';
  if (f) {
    const kind = own(f[1], 't'), text = plain(f[2] || ''), id = own(f[1], 'si');
    if (++out.formulas > MOST_FORMULAS) throw said('This workbook has more than 120,000 formulas. That is too much for me at once.');
    if (raw === undefined || raw === '') t === 'str' || out.empty++;
    cell.f = text;
    if (kind === 'array') cell.array = own(f[1], 'ref') || true;
    if (kind === 'dataTable') return Object.assign(cell, { f: undefined, fixed: true });
    if (kind === 'shared') {
      cell.shared = id;
      if (text) masters.set(id, { r, c, text });
      else cell.from = masters.get(id) || { id };
    }
    if (yes(own(a, 'cm')) || own(a, 'cm')) cell.spills = true;
  } else if (cell.v === null || cell.v === '') return null;
  return cell;
}
/** Every formula gets its tree. One that cannot be read is left out of the checks, and is counted. */
function finish(out) {
  out.bySheet = new Map(out.sheets.map((s, i) => [s.name.toLowerCase(), i]));
  const trees = new Map();
  for (const [n, sheet] of out.sheets.entries()) for (const cell of sheet.cells.values()) {
    cell.n = n;
    if (cell.f === undefined) continue;
    try {
      if (cell.from) {
        if (!cell.from.text) throw said('no master');
        const key = `${n}\n${cell.shared}`, master = trees.get(key) || trees.set(key, parse(cell.from.text)).get(key);
        cell.tree = moved(master, cell.r - cell.from.r, cell.c - cell.from.c);
        cell.f = write(cell.tree);
        delete cell.from;
      } else cell.tree = parse(cell.f);
    } catch {
      cell.tree = null;
      out.unread++;
    }
  }
  return out;
}

/** A list as text has no formulas and no formats, only what was typed. */
function readList(bytes) {
  const { rows } = readCsv(bytes), sheet = { name: 'List', hidden: false, part: '', cells: new Map(), rows: new Set(), cols: new Set(), wide: new Map(), h: 0, w: 0, kind: 'worksheet' };
  // "1.234,50": how a column writes its numbers is told by the column, not by the language of this PC.
  const wide = rows.reduce((n, r) => Math.max(n, r.length), 0), commas = Array.from({ length: Math.min(wide, LAST_COLUMN) }, (_, j) => commaOf(rows.map((r) => r[j])) === true);
  rows.forEach((row, i) => row.forEach((s, j) => {
    const text = s.trim();
    if (!text || j >= LAST_COLUMN) return;
    const n = /^-?(?:\d{1,15}|\d{0,14}\.\d{1,14})$/.test(text) && !/^-?0\d/.test(text) && !(commas[j] && /\.\d{3}$/.test(text)) ? Number(text) : (commas[j] && /^-?\d[\d.,]*$/.test(text) && number(text, true)?.v) || s;
    sheet.cells.set(spot(i + 1, j + 1), { r: i + 1, c: j + 1, s: 0, look: { kind: 'general' }, v: n, n: 0 });
    if (sheet.cells.size > MOST_CELLS) throw said('This list has more than 600,000 filled cells. That is too much for me at once.');
    sheet.h = Math.max(sheet.h, i + 1);
    sheet.w = Math.max(sheet.w, j + 1);
  }));
  return finish({ kind: 'csv', late: false, sheets: [sheet], names: [], links: [], tables: [], unread: 0, empty: 0, formulas: 0 });
}

/** @param kind 'xlsx', 'xlsm', 'csv' or 'tsv' */
const read = (bytes, kind) => (kind === 'csv' || kind === 'tsv' ? readList(bytes) : readXlsx(bytes));
module.exports = { read, attr: own, tagsOf, relations };

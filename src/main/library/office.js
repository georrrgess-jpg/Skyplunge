'use strict';
// The words in Word, Excel and PowerPoint documents.
const zip = require('./zip');

const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (s) => (s.includes('&') ? s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, d, x, n) => (n ? ENTITY[n] ?? all : String.fromCodePoint(Math.min(0x10ffff, parseInt(d || x, d ? 10 : 16)) || 32))) : s);
const attr = (s, name) => plain(new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(s)?.[1] || '');
/** Every tag and every text, in order: fn(name, attributes, closing, text) */
function walk(xml, fn) {
  const re = /<(\/?)([\w:.-]+)([^>]*?)(\/?)>|([^<]+)/g;
  for (let m; (m = re.exec(xml)); ) m[5] === undefined ? fn(m[2], m[3], !!m[1], '', !!m[4]) : fn('', '', false, m[5]);
}
/** Where a part of the document points to: { rId1: 'xl/worksheets/sheet1.xml' } */
function links(doc, part) {
  const dir = part.split('/').slice(0, -1), out = {};
  for (const [, a] of doc.text([...dir, '_rels', `${part.split('/').at(-1)}.rels`].join('/')).matchAll(/<Relationship\s([^>]*)>/g)) {
    const target = attr(a, 'Target');
    const steps = target.startsWith('/') ? [] : [...dir];
    for (const s of target.split('/').filter(Boolean)) s === '..' ? steps.pop() : s !== '.' && steps.push(s);
    out[attr(a, 'Id')] = { path: steps.join('/'), type: attr(a, 'Type').split('/').at(-1) };
  }
  return out;
}

function docx(buf, out) {
  const doc = zip.open(buf), xml = doc.text('word/document.xml');
  if (!xml) throw new Error('not a Word document');
  const names = {}; // headings have their own names in every language, but a common one in the list of styles
  for (const [, a, inner] of doc.text('word/styles.xml').matchAll(/<w:style\s([^>]*)>([^]*?)<\/w:style>/g)) names[attr(a, 'w:styleId')] = attr(/<w:name([^>]*)>/.exec(inner)?.[1] || '', 'w:val');
  const marked = xml.includes('<w:lastRenderedPageBreak'); // Word notes where its pages ended
  const paged = marked || /<w:br [^>]*w:type="page"/.test(xml);
  let page = 1, text = '', style = '', open = false, row = [];
  const around = []; // the cells that the tables we are in stand in, from the outside in
  const turn = () => out.where(`page ${++page}`);
  if (paged) out.where('page 1');
  walk(xml.replace(/<mc:Fallback>[^]*?<\/mc:Fallback>/g, ''), (name, a, closing, words, empty) => {
    if (words) return void (open && (text += plain(words)));
    if (name === 'w:t') open = !closing && !empty;
    else if (name === 'w:pStyle') style = names[attr(a, 'w:val')] || attr(a, 'w:val');
    else if (name === 'w:tab' || name === 'w:cr') text += ' ';
    else if (name === 'w:br') attr(a, 'w:type') === 'page' ? !marked && turn() : (text += '\n');
    else if (name === 'w:lastRenderedPageBreak') turn();
    else if (name === 'w:tbl' && !closing) empty || (around.push({ text, row }), (text = ''), (row = []));
    else if (name === 'w:tbl') ({ text, row } = around.length ? around.pop() : { text, row }), /\S$/.test(text) && (text += ' ');
    else if (name === 'w:tc' && closing) row.push(text.trim()), (text = '');
    else if (name === 'w:tr' && closing && around.length > 1) {
      // A table within a cell belongs to that cell, or its rows would tear the row around it apart.
      const words = row.filter(Boolean).join(' ');
      if (words) around.at(-1).text += `${/\S$/.test(around.at(-1).text) ? '; ' : ''}${words}`;
      row = [];
    } else if (name === 'w:tr' && closing) out.para(out.rowText ? out.rowText(row) : row.filter(Boolean).join(' | ')), (row = []);
    else if (name === 'w:p' && closing) {
      if (around.length) text += ' ';
      else {
        /^(?:heading|title|überschrift|titre)/i.test(style) ? out.head(text) : out.para(text);
        text = '';
      }
      style = '';
    }
  });
  const notes = doc.text('word/footnotes.xml');
  if (notes) {
    out.where('footnotes');
    for (const [, note] of notes.matchAll(/<w:footnote\s[^>]*>([^]*?)<\/w:footnote>/g)) out.para([...note.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)</g)].map((m) => plain(m[1])).join(''));
  }
}

function pptx(buf, out) {
  const doc = zip.open(buf), main = 'ppt/presentation.xml', to = links(doc, main);
  const slides = [...doc.text(main).matchAll(/<p:sldId\s([^>]*)>/g)].map(([, a]) => to[attr(a, 'r:id')]?.path).filter(Boolean);
  if (!slides.length) throw new Error('not a presentation');
  slides.forEach((slide, i) => {
    if (out.full) return;
    out.where(`slide ${i + 1}`);
    const shapes = (path, notes) => {
      const lines = [];
      let text = '', open = false, title = false, skip = false, row;
      walk(doc.text(path), (name, a, closing, words, empty) => {
        if (words) return void (open && (text += plain(words)));
        if (name === 'a:t') open = !closing && !empty;
        else if (name === 'p:sp' && !closing) title = skip = false;
        else if (name === 'p:ph') (title = /^(?:title|ctrTitle)$/.test(attr(a, 'type'))), (skip = /^(?:sldNum|dt|ftr|sldImg|hdr)$/.test(attr(a, 'type')));
        else if (name === 'a:br') text += ' ';
        else if (out.rowText && name === 'a:tr' && !closing) row = [];
        else if (row && name === 'a:p' && closing) text += ' ';
        else if (row && name === 'a:tc' && closing) row.push(text), (text = '');
        else if (row && name === 'a:tr' && closing) lines.push(out.rowText(row)), (row = null);
        else if (name === 'a:tc' && closing) text += ' | ';
        else if ((name === 'a:p' && closing && !/\| $/.test(text)) || (name === 'a:tr' && closing)) {
          if (text.trim() && !skip) title && !notes ? out.head(text) : lines.push(text.replace(/(?: \| )+$/, ''));
          text = '';
        }
      });
      out.para(notes && lines.length ? `Notes: ${lines.join('\n')}` : lines.join('\n'));
    };
    out.section = '';
    shapes(slide);
    const notes = Object.values(links(doc, slide)).find((l) => l.type === 'notesSlide');
    if (notes) shapes(notes.path, true);
  });
}

const DATES = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
/** What the numbers of a column mean, as far as it matters here: 'date', 'percent' or ''. */
function formats(xml) {
  const own = {};
  for (const [, a] of xml.matchAll(/<numFmt\s([^>]*)>/g)) own[attr(a, 'numFmtId')] = attr(a, 'formatCode').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
  const cells = /<cellXfs[^>]*>([^]*?)<\/cellXfs>/.exec(xml)?.[1] || '';
  return [...cells.matchAll(/<xf\s([^>]*)>/g)].map(([, a]) => {
    const id = Number(attr(a, 'numFmtId')), code = own[id] || '';
    return DATES.has(id) || /[ymd]/i.test(code.replace(/general/i, '')) ? 'date' : id === 9 || id === 10 || code.includes('%') ? 'percent' : '';
  });
}
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
function dated(n, from1904) {
  const at = new Date(Math.round((n + (from1904 ? 1462 : 0) - 25569) * 86400e3));
  if (Number.isNaN(at.getTime()) || n < 1) return String(n);
  return `${MONTHS[at.getUTCMonth()]} ${at.getUTCDate()}, ${at.getUTCFullYear()}`;
}

// Search rounds for readability. A comparison must distinguish even the
// last stored digit, including times on the same day and fractional rates.
function exactCell(raw, how, from1904) {
  if (how === 'date') {
    const n = Number(raw), date = dated(n, from1904);
    if (/^\d+$/.test(raw) && n >= 1) return date;
    const ms = Math.round((n - Math.floor(n)) * 86400e3);
    const clock = new Date(ms).toISOString().slice(11, 23).replace(/\.000$/, '');
    return (n >= 1 ? date + ' ' : '') + clock + ' (' + raw + ')';
  }
  if (how !== 'percent') return raw;
  // Shift the decimal point without passing the stored digits through Number.
  const match = /^([+-]?)(\d*)(?:\.(\d*))?(?:[Ee]([+-]?\d+))?$/.exec(raw);
  if (!match || Math.abs(Number(match[4] || 0)) > 320) return raw + ' × 100%';
  const [, sign, whole, fraction = '', power = 0] = match;
  const digits = whole + fraction, at = whole.length + Number(power) + 2;
  const left = at <= 0 ? '0' : digits.slice(0, at).padEnd(at, '0').replace(/^0+(?=\d)/, '');
  const right = ('0'.repeat(Math.max(0, -at)) + digits.slice(Math.max(0, at))).replace(/0+$/, '');
  return sign + left + (right ? '.' + right : '') + '%';
}

/** Rows as "Item: Rent | Amount: 1200", so that each stands by itself. */
function table(rows, out) {
  // Evidence needs the original cell positions, including empty fields.
  if (out.table) return out.table(rows);
  let head = null;
  for (const row of rows) {
    if (out.full) return;
    const filled = row.filter((c) => c);
    if (!filled.length) continue;
    if (!head && filled.length > 1 && filled.every((c) => c.length < 60 && !/^[-$€£]?\d[\d.,]*%?$/.test(c))) {
      head = row;
      out.para(filled.join(' | '));
      continue;
    }
    out.para(row.map((c, i) => c && (head?.[i] && filled.length > 1 ? `${head[i]}: ${c}` : c)).filter(Boolean).slice(0, 16).join(' | '));
  }
}

const ROWS = 6000;
const column = (ref) => [...ref].reduce((n, c) => (c >= 'A' && c <= 'Z' ? n * 26 + c.charCodeAt(0) - 64 : n), 0) - 1;
function xlsx(buf, out) {
  const doc = zip.open(buf), book = 'xl/workbook.xml', xml = doc.text(book), to = links(doc, book);
  if (!xml) throw new Error('not a workbook');
  const strings = [...doc.text('xl/sharedStrings.xml').matchAll(/<si>([^]*?)<\/si>|<si\/>/g)].map((m) => [...(m[1] || '').replace(/<rPh[^]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([^<]*)</g)].map((t) => plain(t[1])).join(''));
  const styles = formats(doc.text('xl/styles.xml')), from1904 = /date1904="(?:1|true)"/.test(xml);
  for (const [, a] of xml.matchAll(/<sheet\s([^>]*)>/g)) {
    if (attr(a, 'state').includes('idden')) continue;
    const sheet = doc.text(to[attr(a, 'r:id')]?.path || '');
    out.where(`sheet ${attr(a, 'name')}`);
    const rows = [], rowNumbers = [];
    for (const [, rowAttrs, inner = ''] of sheet.matchAll(/<row(\s[^>]*?)?(?:\/>|>([^]*?)<\/row>)/g)) {
      if (rows.length > ROWS) break;
      if (out.exactValues) {
        const line = Number(attr(rowAttrs || '', 'r') || /<c\s[^>]*?\br="[A-Z]+(\d+)"/.exec(inner)?.[1]);
        rowNumbers.push(Number.isInteger(line) && line > 0 && line <= 1048576 ? line : (rowNumbers.at(-1) || 0) + 1);
      }
      const row = [];
      let next = 0; // some programs leave the place of a cell out: then it is the one after the last
      for (const [, c, body = ''] of inner.matchAll(/<c\s([^>]*?)(?:\/>|>([^]*?)<\/c>)/g)) {
        const ref = attr(c, 'r'), at = ref ? column(ref) : next;
        next = at + 1;
        const kind = attr(c, 't'), raw = plain(/<v[^>]*>([^<]*)</.exec(body)?.[1] ?? '');
        // A styled but empty cell is not shared string zero or boolean false.
        if (out.table && !raw.trim() && (kind === 's' || kind === 'b')) continue;
        let value = kind === 's' ? strings[Number(raw)] ?? '' : kind === 'inlineStr' ? [...body.matchAll(/<t(?:\s[^>]*)?>([^<]*)</g)].map((t) => plain(t[1])).join('') : kind === 'b' ? (raw === '1' ? 'yes' : 'no') : raw;
        if (!kind || kind === 'n') {
          const how = styles[Number(attr(c, 's'))], n = Number(raw);
          if (raw && Number.isFinite(n)) value = out.exactValues ? exactCell(raw, how, from1904) :
            how === 'date' ? dated(n, from1904) : how === 'percent' ? `${Number((n * 100).toPrecision(6))}%` : String(Number(n.toPrecision(12)));
        }
        row[at] = value.replace(/\s+/g, ' ').trim();
      }
      rows.push(Array.from(row, (v) => v || ''));
    }
    if (out.exactValues && out.table) out.table(rows, rowNumbers);
    else table(rows, out);
  }
}

module.exports = { docx, pptx, xlsx, table, plain };

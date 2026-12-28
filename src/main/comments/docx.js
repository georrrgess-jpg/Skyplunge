'use strict';
// A Word document as its comments see it: every comment with the words it hangs on, the replies under it, and the
// sentences around. Works on the bytes; what is not understood is left exactly as it stands.
const { posix } = require('node:path');
const { W, check, parse, decode, walk, child } = require('../library/revision-xml');
const { unpack } = require('../library/revision-package');
const { sentences } = require('../text/demands');

const W14 = 'http://schemas.microsoft.com/office/word/2010/wordml', W15 = 'http://schemas.microsoft.com/office/word/2012/wordml';
const TYPES = '[Content_Types].xml', LONG = 1600;
const fail = (text) => { throw Object.assign(Error(text), { said: true }); };
/** An attribute by its name without the prefix, which every program may choose for itself. */
const attr = (n, name) => { for (const k in n?.attrs) if (k === name || k.endsWith(':' + name)) return n.attrs[k]; };
const isOn = (v) => /^(?:1|true|on)$/.test(v ?? '');

function relations(files, part) {
  const file = part ? posix.join(posix.dirname(part), '_rels', posix.basename(part) + '.rels') : '_rels/.rels', out = [];
  if (!files[file]) return { file, all: out };
  for (const n of parse(decode(files[file])).children) if (n.name === 'Relationship' && n.attrs.TargetMode !== 'External') out.push({ id: n.attrs.Id, type: n.attrs.Type || '', part: n.attrs.Target?.startsWith('/') ? n.attrs.Target.slice(1) : posix.join(posix.dirname(part), n.attrs.Target || '') });
  return { file, all: out };
}

/** The paragraphs of the text in reading order, cells of tables within tables included.
 *  @param back (id) => whether a tracked change is to be read as if it had been refused */
function story(body, back = () => false) {
  const rows = [], marks = new Map(), waiting = [];
  let fields = 0, row = null;
  const mark = (id) => { if (!marks.has(id)) marks.set(id, {}); return marks.get(id); };
  const spot = () => ({ p: row.i, at: row.text.length, cut: row.gone.length });
  /** @param s { del, ins: the insertion this stands in directly, deep: an insertion further out, fixed } */
  function visit(n, s) {
    if (n.name === 'w:commentRangeStart') { const m = mark(n.attrs['w:id']); m.start ||= row ? spot() : null; m.startNode ||= n; if (!row) waiting.push(m); return; }
    if (n.name === 'w:commentRangeEnd') { const m = mark(n.attrs['w:id']); const last = rows.at(-1); m.end ||= row ? spot() : last ? { p: last.i, at: last.text.length, cut: last.gone.length } : null; m.endNode ||= n; return; }
    if (n.name === 'w:pPr' || n.name === 'w:sdtPr' || n.name === 'w:tblPr' || n.name === 'w:sectPr') return;
    if (n.name === 'w:p') return paragraph(n, s);
    if (n.name === 'w:tbl') { for (const c of n.children) visit(c, { ...s, table: (s.table || 0) + 1 }); return; }
    if (n.name === 'w:r') return row && run(n, s);
    if (n.name === 'w:del' || n.name === 'w:moveFrom') { const b = back(n.attrs['w:id']); for (const c of n.children) visit(c, b ? s : { ...s, del: true }); return; }
    if (n.name === 'w:ins' || n.name === 'w:moveTo') { const b = back(n.attrs['w:id']); for (const c of n.children) visit(c, b ? { ...s, del: true, lost: true } : { ...s, ins: n, deep: s.ins || s.deep }); return; }
    const fixed = s.fixed || n.name === 'w:fldSimple' || (n.name === 'w:sdt' && [...walk(child(n, 'w:sdtPr') || { children: [] })].some((x) => x.name === 'w:dataBinding' || (x.name === 'w:lock' && /content/i.test(x.attrs['w:val']))));
    for (const c of n.children) visit(c, { ...s, fixed, ins: n.name === 'w:sdt' || n.name === 'w:sdtContent' ? s.ins : null, deep: s.ins || s.deep });
  }
  function paragraph(n, s) {
    const outer = row, props = child(n, 'w:pPr');
    row = { i: rows.length, node: n, text: '', pieces: [], gone: [], table: s.table || 0, style: attr(child(props, 'w:pStyle'), 'val') || '', numbered: !!child(props, 'w:numPr') };
    rows.push(row);
    for (const m of waiting.splice(0)) m.start = spot();
    for (const c of n.children) visit(c, { ...s, ins: null, deep: null });
    row = outer;
  }
  function run(n, s) {
    for (const c of n.children) {
      if (c.name === 'w:fldChar') { const t = c.attrs['w:fldCharType']; if (t === 'begin') fields++; else if (t === 'end') fields = Math.max(0, fields - 1); }
      if (c.name === 'w:commentReference') { const m = mark(c.attrs['w:id']); m.ref ||= n; m.at ||= spot(); }
      const text = c.name === 'w:t' || c.name === 'w:delText' ? c.text : c.name === 'w:tab' ? '\t' : c.name === 'w:cr' || (c.name === 'w:br' && !/page|column/.test(c.attrs['w:type'] || '')) ? '\n' : c.name === 'w:noBreakHyphen' ? '\u2011' : '';
      if (!text) continue;
      if (s.del) { if (!s.lost) row.gone.push({ at: row.text.length, text }); continue; }
      const from = row.text.length;
      row.text += text;
      row.pieces.push({ from, to: row.text.length, run: n, node: c, ins: s.ins, fixed: !!(s.fixed || s.deep || fields > 0 || c.name === 'w:noBreakHyphen') });
    }
  }
  for (const c of body.children) visit(c, {});
  return { rows, marks };
}

/** @returns { files, main, xml, body, rows, threads, kinds of parts…, fixed: why nothing can be changed, or '' } */
function read(bytes, { back } = {}) {
  if (bytes.length > 7 && bytes.readUInt32BE(0) === 0xd0cf11e0) fail('This document has a password or is in the old .doc format. Save it as .docx without a password first.');
  let files, main, tree, xml;
  try {
    files = unpack(bytes);
    main = relations(files, '').all.find((r) => /\/officeDocument$/.test(r.type))?.part;
    check(main && files[main]);
    xml = decode(files[main]);
    tree = parse(xml);
  } catch { fail('I can’t read this Word document. It is damaged or written in an unusual way. Open it in Word, save it once more as .docx, and try again.'); }
  const body = child(tree, 'w:body'), types = decode(files[TYPES] || Buffer.alloc(0));
  if (!body || tree.attrs['xmlns:w'] !== W) fail('This document uses a form of Word’s format that I don’t know. Save it once more as a normal .docx.');
  if (/macroEnabled/i.test(types)) fail('This document has macros. Save it as a normal .docx first.');
  const { rows, marks } = story(body, back), links = relations(files, main), part = (kind) => links.all.find((r) => r.type.endsWith('/' + kind) && files[r.part])?.part;
  const doc = { files, main, xml, tree, body, rows, marks, links, comments: part('comments'), extended: part('commentsExtended'), settings: part('settings'), fixed: '' };
  const guard = doc.settings && [...walk(parse(decode(files[doc.settings])))].find((n) => n.name === 'w:documentProtection');
  if (guard && isOn(attr(guard, 'enforcement'))) doc.fixed = 'This document is protected against changes. I can read its comments, but not answer them in a copy.';
  if (Object.keys(files).some((f) => /^_xmlsignatures\//i.test(f))) doc.fixed = 'This document is signed, and a changed copy would lose its signature. I can only read the comments.';
  doc.threads = threads(doc);
  return doc;
}

function notes(doc) {
  if (!doc.comments) return [];
  const root = parse(decode(doc.files[doc.comments])), more = new Map();
  doc.notes = root;
  if (doc.extended) for (const n of parse(decode(doc.files[doc.extended])).children) if (n.name.endsWith(':commentEx')) more.set((attr(n, 'paraId') || '').toUpperCase(), { parent: (attr(n, 'paraIdParent') || '').toUpperCase(), done: isOn(attr(n, 'done')) });
  return root.children.filter((n) => n.name === 'w:comment').map((n) => {
    const all = [...walk(n)].filter((c) => c.name === 'w:p'), last = all.at(-1), para = (attr(last, 'paraId') || '').toUpperCase();
    const text = all.map((p) => [...walk(p)].map((c) => (c.name === 'w:t' ? c.text : c.name === 'w:tab' ? '\t' : c.name === 'w:br' ? '\n' : '')).join('')).join('\n').trim();
    return { id: n.attrs['w:id'], who: (attr(n, 'author') || '').trim() || 'Somebody', date: attr(n, 'date') || '', text, para, last, node: n, ...(more.get(para) || {}) };
  });
}
const place = (m) => (m?.start && m.end ? [m.start, m.end] : m?.at ? [m.at, m.at] : null);
/** One conversation each: the first comment, the replies under it, and where it hangs. */
function threads(doc) {
  const all = notes(doc), byPara = new Map(all.filter((c) => c.para).map((c) => [c.para, c])), out = new Map();
  const root = (c) => { const seen = new Set(); let r = c; while (r.parent && byPara.has(r.parent) && !seen.has(r)) { seen.add(r); r = byPara.get(r.parent); } return r; };
  const firsts = new Map(); // Google writes a reply as a comment on exactly the same words, and leaves out the part in which Word names itself
  for (const c of all) {
    let r = root(c);
    const m = place(doc.marks.get(c.id));
    if (r === c && !doc.extended && !doc.files['docProps/app.xml'] && m && m[0].p + m[0].at + m[1].at) {
      const key = JSON.stringify(m), before = firsts.get(key);
      if (before) r = before; else firsts.set(key, c);
    }
    if (r === c) out.set(c, { id: c.id, who: c.who, date: c.date, text: c.text, done: !!c.done, replies: [], all: [c], place: m });
    else { if (!out.has(r)) out.set(r, { id: r.id, who: r.who, date: r.date, text: r.text, done: !!r.done, replies: [], all: [r], place: place(doc.marks.get(r.id)) }); const t = out.get(r); t.replies.push({ who: c.who, date: c.date, text: c.text }); t.all.push(c); }
  }
  const list = [...out.values()];
  for (const t of list) Object.assign(t, passage(doc, t.place));
  return list.sort((a, b) => (a.place ? 0 : 1) - (b.place ? 0 : 1) || (a.place ? a.place[0].p - b.place[0].p || a.place[0].at - b.place[0].at : 0));
}
const cache = new WeakMap();
const cut = (row) => { if (!cache.has(row)) cache.set(row, sentences(row.text.replace(/\n/g, ' '))); return cache.get(row); };
/** The words a comment hangs on, and the whole sentences they stand in, paragraph by paragraph. */
function passage(doc, where) {
  if (!where) return { words: '', gone: '', spans: [], wide: false };
  const [a, b] = where, spans = [], words = [], gone = [];
  for (let p = a.p; p <= b.p; p++) {
    const row = doc.rows[p], from = p === a.p ? a.at : 0, to = p === b.p ? b.at : row.text.length;
    words.push(row.text.slice(from, to));
    gone.push(...row.gone.slice(p === a.p ? a.cut : 0, p === b.p ? b.cut : undefined).map((g) => g.text));
    if (p === b.p && p > a.p && !to) continue;
    let hit = cut(row).filter(([x, z]) => (from === to ? x <= from && from <= z : x < to && z > from));
    if (!hit.length && row.text.trim()) hit = [[row.text.length - row.text.trimStart().length, row.text.trimEnd().length]];
    if (hit.length) spans.push({ p, from: hit[0][0], to: hit.at(-1)[1] });
  }
  const size = spans.reduce((n, s) => n + s.to - s.from, 0);
  return { words: words.join('\n').trim(), gone: gone.join('').trim(), spans, wide: size > LONG || spans.length > 6 };
}
module.exports = { read, story, relations, attr, fail, W14, W15, TYPES };

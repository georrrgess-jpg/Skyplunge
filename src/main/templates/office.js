'use strict';
// Whole Word and Excel files as templates. Only the words in the places of the gaps are changed; every other byte of the file
// stays: its layout, pictures, headers and formulas. A number that is filled into a cell of its own is a number there, so that
// the formulas go on working. The file they made the template from is never written to.
const { book } = require('../rules/pages');
const { parse, walk, child, escape, words } = require('../library/revision-xml');
const { GAP, gapsIn, readAmount } = require('./gaps');

const LARGEST = 40 << 20;
const DOC = /^word\/(?:document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
const kindOf = (name) => (/\.(?:docx|dotx)$/i.test(name) ? 'word' : /\.(?:xlsx|xltx)$/i.test(name) ? 'excel' : '');
const local = (n) => n.name.replace(/^.*:/, '');
const EPOCH = Date.UTC(1899, 11, 30);

/** The pieces of text below a node, in order: [{ node or null for a tab or a break, text }]. Not those of a paragraph inside of it. */
function pieces(node, out = []) {
  for (const c of node.children) {
    const n = local(c);
    if (n === 't') out.push({ node: c, text: c.text });
    else if (n === 'tab' && node.name === 'w:r') out.push({ node: null, text: '\t' });
    else if ((n === 'br' || n === 'cr') && node.name === 'w:r') out.push({ node: null, text: '\n' });
    else if (n !== 'p' && n !== 'rPh' && n !== 'delText') pieces(c, out);
  }
  return out;
}
/** The changes to the pieces for [{ from, to, text }]: the new words get the look of the first letter they stand for. @returns [[node, text]] */
function redo(all, spans) {
  let at = 0;
  const out = new Map();
  const at0 = all.map((p) => { const from = at; at += p.text.length; return { ...p, from, to: at }; });
  for (const s of [...spans].sort((a, b) => b.from - a.from)) {
    let first = true;
    for (const p of at0) {
      if (!p.node || p.to <= s.from || p.from >= s.to) continue;
      const now = out.has(p.node) ? out.get(p.node) : p.text, a = Math.max(0, s.from - p.from), b = Math.min(p.text.length, s.to - p.from);
      out.set(p.node, now.slice(0, a) + (first ? s.text : '') + now.slice(b));
      first = false;
    }
  }
  return [...out];
}
const swap = (xml, edits) => { for (const [from, to, text] of edits.sort((a, b) => b[0] - a[0])) xml = xml.slice(0, from) + text + xml.slice(to); return xml; };

// --- Word --------------------------------------------------------------------------------------------------------------
function word(bytes) {
  const b = book(bytes), parts = b.names.filter((n) => DOC.test(n)).sort((x, y) => (y === 'word/document.xml') - (x === 'word/document.xml')), lines = [];
  if (!parts.includes('word/document.xml')) throw new Error('I can’t read this as a Word file.');
  const xml = Object.fromEntries(parts.map((n) => [n, b.get(n)]));
  for (const n of parts) for (const p of walk(parse(xml[n]))) if (p.name === 'w:p') { const all = pieces(p); if (all.length) lines.push({ part: n, all, text: all.map((x) => x.text).join('') }); }
  return {
    lines, place: () => '',
    save(changes) { // [[line, spans]]
      const by = {};
      for (const [l, spans] of changes) for (const [node, text] of redo(l.all, spans)) (by[l.part] ||= []).push([node.start, node.end, words(text) || '<w:t/>']);
      return b.with(Object.fromEntries(Object.entries(by).map(([n, e]) => [n, swap(xml[n], e)])));
    },
  };
}

// --- Excel -------------------------------------------------------------------------------------------------------------
const DAY_IDS = new Set([14, 15, 16, 17, 22, 27, 30, 36, 50, 57]);
function dayStyles(xml) {
  if (!xml) return () => false;
  const root = parse(xml), codes = new Map();
  for (const n of walk(root)) if (local(n) === 'numFmt') codes.set(Number(n.attrs.numFmtId), n.attrs.formatCode || '');
  const xfs = [...walk(root)].find((n) => local(n) === 'cellXfs')?.children || [];
  const days = xfs.map((x) => { const id = Number(x.attrs.numFmtId); return DAY_IDS.has(id) || (codes.has(id) && /[dy]/i.test(codes.get(id).replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''))); });
  return (s) => days[Number(s)] === true;
}
function excel(bytes) {
  const b = book(bytes), sheets = b.names.filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((x, y) => parseInt(x.replace(/\D/g, ''), 10) - parseInt(y.replace(/\D/g, ''), 10)), lines = [];
  if (!sheets.length || !b.names.includes('xl/workbook.xml')) throw new Error('I can’t read this as an Excel file.');
  const shared = b.get('xl/sharedStrings.xml'), texts = shared ? parse(shared).children.filter((n) => local(n) === 'si') : [], isDay = dayStyles(b.get('xl/styles.xml'));
  const xml = Object.fromEntries(sheets.map((n) => [n, b.get(n)]));
  for (const n of sheets) for (const c of walk(parse(xml[n]))) {
    if (local(c) !== 'c' || child(c, 'f')) continue; // a formula works itself out
    const t = c.attrs.t || 'n', v = c.children.find((x) => local(x) === 'v')?.text;
    const from = t === 's' ? texts[Number(v)] : t === 'inlineStr' ? c.children.find((x) => local(x) === 'is') : null;
    if (from) { const all = pieces(from); lines.push({ part: n, cell: c, all, inner: () => [from, t === 's' ? shared : xml[n]], text: all.map((x) => x.text).join('') }); }
    else if (t === 'n' && v && Number.isFinite(Number(v))) lines.push({ part: n, cell: c, all: null, text: isDay(c.attrs.s) ? new Date(EPOCH + Math.round(Number(v)) * 864e5).toISOString().slice(0, 10) : v });
  }
  const open = (c) => `<${c.name} r="${escape(c.attrs.r || '')}"${c.attrs.s ? ` s="${escape(c.attrs.s)}"` : ''}`;
  return {
    lines, place: (l) => l.cell.attrs.r || '',
    save(changes, { numbers = new Map() } = {}) {
      const by = {};
      for (const [l, spans] of changes) {
        const c = l.cell, n = numbers.get(l);
        let out;
        if (n !== undefined) out = `${open(c)}><v>${n}</v></${c.name}>`;
        else if (!l.all) { let t = l.text; for (const s of [...spans].sort((x, y) => y.from - x.from)) t = t.slice(0, s.from) + s.text + t.slice(s.to); out = `${open(c)} t="inlineStr"><is><t xml:space="preserve">${escape(t)}</t></is></${c.name}>`; }
        else {
          const [node, src] = l.inner(), edits = redo(l.all, spans).map(([x, text]) => [x.start - node.from, x.end - node.from, `<${x.name} xml:space="preserve">${escape(text)}</${x.name}>`]);
          out = `${open(c)} t="inlineStr"><is>${swap(src.slice(node.from, node.to), edits)}</is></${c.name}>`;
        }
        (by[l.part] ||= []).push([c.start, c.end, out]);
      }
      const files = Object.fromEntries(Object.entries(by).map(([n, e]) => [n, swap(xml[n], e)]));
      // What was worked out before is worked out anew when the file is opened.
      const wb = b.get('xl/workbook.xml');
      files['xl/workbook.xml'] = /<calcPr\b/.test(wb) ? wb.replace(/<calcPr\b([^>]*?)(\/?)>/, (_, a, z) => `<calcPr${a.replace(/\s*fullCalcOnLoad="[^"]*"/, '')} fullCalcOnLoad="1"${z}>`) : wb.replace(/(<\/(?:definedNames|sheets)>)(?![\s\S]*<\/(?:definedNames|sheets)>)/, '$1<calcPr fullCalcOnLoad="1"/>');
      return b.with(files);
    },
  };
}

function open(bytes, name) {
  if (bytes.length > LARGEST) throw new Error('That file is larger than 40 MB. I only make templates from smaller ones.');
  const kind = kindOf(name);
  if (!kind) throw new Error('I can make templates from Word (.docx) and Excel (.xlsx) files.');
  try { return (kind === 'word' ? word : excel)(bytes); } catch (e) { throw new Error(/password|\.xls form/.test(e.message) ? 'That file has a password or is in an old form. Save it as .docx or .xlsx without a password first.' : /^I can/.test(e.message) ? e.message : 'I can’t read that file safely, so I leave it alone.'); }
}
/** All of its text, a line for each paragraph or cell. @returns { text, places: ['B2', ...] of the lines, or '' } */
function textOf(bytes, name) {
  const o = open(bytes, name);
  return { text: o.lines.map((l) => l.text.replace(/\n/g, '\v')).join('\n'), places: o.lines.map((l) => o.place(l)) };
}
/** @param gaps [{ from, to, words: '‹price: amount›' }] in textOf().text  @returns the bytes of the template */
function make(bytes, name, gaps) {
  const o = open(bytes, name), changes = [];
  let at = 0;
  for (const l of o.lines) {
    const mine = gaps.filter((g) => g.from >= at && g.to <= at + l.text.length).map((g) => ({ from: g.from - at, to: g.to - at, text: g.words }));
    if (mine.length) changes.push([l, mine]);
    at += l.text.length + 1;
  }
  return o.save(changes);
}
/** @param settled { key: { text, number, date } }  @returns { bytes, open: names of gaps that are left } */
function fill(bytes, name, settled) {
  const o = open(bytes, name), changes = [], numbers = new Map(), left = new Set();
  for (const l of o.lines) {
    const all = gapsIn(l.text);
    if (!all.length) continue;
    const alone = o.place(l) && all.length === 1 && all[0].from === 0 && all[0].to === l.text.length ? settled[all[0].key] : null;
    if (alone?.date) numbers.set(l, Math.round((Date.UTC(alone.date.getFullYear(), alone.date.getMonth(), alone.date.getDate()) - EPOCH) / 864e5));
    else if (alone && all[0].kind === 'amount' && Number.isFinite(alone.number ?? readAmount(alone.text))) numbers.set(l, alone.number ?? readAmount(alone.text));
    changes.push([l, all.map((g) => { const v = settled[g.key]?.text; if (!v) left.add(g.name); return { from: g.from, to: g.to, text: v || `‹${g.name}›` }; })]);
  }
  return { bytes: o.save(changes, { numbers }), open: [...left] };
}

module.exports = { textOf, make, fill, kindOf, GAP };

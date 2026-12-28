'use strict';
// Marks in a Word file: its text with the place of every letter in the XML, and a copy with Word's own highlights. Runs are
// cut in two where a mark begins or ends; everything else stays as it is, byte for byte. The original is only read.
const { book } = require('../rules/pages');
const { parse, walk, child } = require('../library/revision-xml');

const MAIN = 'word/document.xml';
const AFTER = new Set(['w:u', 'w:effect', 'w:bdr', 'w:shd', 'w:fitText', 'w:vertAlign', 'w:rtl', 'w:cs', 'w:em', 'w:lang', 'w:eastAsianLayout', 'w:specVanish', 'w:oMath', 'w:rPrChange']);
const LATER = new Set([...AFTER].filter((n) => n !== 'w:u')); // the order in which Word wants them

function open(bytes) {
  let zip;
  try { zip = book(Buffer.from(bytes)); } catch { throw Error('That Word file is damaged, or it has a password.'); }
  const xml = zip.get(MAIN);
  if (!xml) throw Error('That is no Word file inside.');
  return { zip, xml, root: parse(xml) };
}

/** The letters of a piece of text and where each stands in the XML: "&amp;" is one letter and five in there. */
function letters(xml, t) {
  const out = [];
  let at = t.from;
  for (const raw of xml.slice(t.from, t.to).match(/&[^;]+;|[\s\S]/g) || []) {
    const code = /^&#(x?)([\da-f]+);$/i.exec(raw), text = code ? String.fromCodePoint(parseInt(code[2], code[1] ? 16 : 10)) : raw.length > 1 ? { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" }[raw] || '?' : raw;
    for (const c of text) out.push([c, at, at + raw.length]);
    at += raw.length;
  }
  return out;
}

/** @returns { title, blocks: [{ kind, text, at: [[the text node, its letter] or null] }] } */
function readFrom({ zip, xml, root }) {
  const names = new Map((zip.get('word/styles.xml').match(/<w:style\b[\s\S]*?<\/w:style>/g) || []).map((s) => [/w:styleId="([^"]*)"/.exec(s)?.[1], /<w:name w:val="([^"]*)"/.exec(s)?.[1] || '']));
  const blocks = [];
  (function go(n, now, run) {
    if (['w:del', 'w:moveFrom', 'mc:Fallback', 'w:instrText', 'w:sdtPr', 'm:oMath'].includes(n.name)) return;
    if (n.name === 'w:p') {
      const style = child(child(n, 'w:pPr'), 'w:pStyle')?.attrs['w:val'] || '', name = `${style} ${names.get(style) || ''}`;
      now = { kind: /heading|title|überschrift|titre|encabezado|\btoc\b/i.test(name) ? 'h' : 'p', text: '', at: [] };
      blocks.push(now);
    }
    if (n.name === 'w:r') run = n;
    if (now && n.name === 'w:t' && run) {
      for (const [c, from, to] of letters(xml, n)) now.text += /\s/.test(c) ? ' ' : c, now.at.push([run, n, from, to]);
      return;
    }
    if (now && ['w:tab', 'w:br', 'w:cr'].includes(n.name) && run) now.text += ' ', now.at.push(null);
    for (const c of n.children) go(c, now, run);
  })(root, null, null);
  const title = /<dc:title>([^<]{1,200})<\/dc:title>/.exec(zip.get('docProps/core.xml'))?.[1] || '';
  return { title, blocks: blocks.filter((b) => b.text.trim()) };
}
const read = async (bytes) => readFrom(open(bytes));

/** How a run looks with a mark on it. What speaks against something is underlined as well, so that it shows without color. */
function dressed(xml, format, against) {
  const kept = (format?.children || []).filter((c) => c.name !== 'w:highlight' && !(against && c.name === 'w:u')).map((c) => [c.name, xml.slice(c.start, c.end)]);
  const i = kept.findIndex(([name]) => AFTER.has(name)), at = i < 0 ? kept.length : i;
  kept.splice(at, 0, ['w:highlight', `<w:highlight w:val="${against ? 'cyan' : 'yellow'}"/>`]);
  if (against) { const j = kept.findIndex(([name]) => LATER.has(name)); kept.splice(j < 0 ? kept.length : j, 0, ['w:u', '<w:u w:val="dotted"/>']); }
  return `<w:rPr>${kept.map(([, x]) => x).join('')}</w:rPr>`;
}

/** @param marks [{ b, s, e, kind }] */
async function copy(bytes, marks) {
  const doc = open(bytes), { zip, xml } = doc, { blocks } = readFrom(doc), paint = new Map(); // run -> text node -> [[from, to, against]]
  let count = 0;
  for (const m of marks) {
    let any = false;
    for (let i = m.s; i < m.e; i++) {
      const at = blocks[m.b]?.at[i];
      if (!at) continue;
      const [run, t, from, to] = at, texts = paint.get(run) || paint.set(run, new Map()).get(run), list = texts.get(t) || texts.set(t, []).get(t), last = list.at(-1);
      if (last && last[1] === from && last[2] === (m.kind === 3)) last[1] = to;
      else list.push([from, to, m.kind === 3]);
      any = true;
    }
    if (any) count++;
  }
  const changes = [];
  for (const [run, texts] of paint) {
    const format = child(run, 'w:rPr'), parts = []; // [its XML, null | against]
    for (const c of run.children) {
      if (c === format) continue;
      const list = texts.get(c);
      if (!list) { parts.push([xml.slice(c.start, c.end), null]); continue; }
      const put = (a, b, how) => a < b && parts.push([`<w:t xml:space="preserve">${xml.slice(a, b)}</w:t>`, how]);
      let at = c.from;
      for (const [from, to, against] of list) put(at, from, null), put(from, to, against), at = to;
      put(at, c.to, null);
    }
    let out = '';
    for (let i = 0; i < parts.length;) {
      const how = parts[i][1];
      let inside = '';
      while (i < parts.length && parts[i][1] === how) inside += parts[i++][0];
      out += xml.slice(run.start, run.from) + (how === null ? (format ? xml.slice(format.start, format.end) : '') : dressed(xml, format, how)) + inside + '</w:r>';
    }
    changes.push([run.start, run.end, out]);
  }
  let made = '', at = 0;
  for (const [from, to, text] of changes.sort((a, b) => a[0] - b[0])) made += xml.slice(at, from) + text, at = to;
  made += xml.slice(at);
  // The words must be the same as before, to the letter.
  const was = [...walk(doc.root)].filter((n) => n.name === 'w:t').map((n) => n.text).join(''), now = [...walk(parse(made))].filter((n) => n.name === 'w:t').map((n) => n.text).join('');
  if (was !== now) throw Error('The copy didn’t come out right, so I saved nothing.');
  return { bytes: zip.with({ [MAIN]: made }), signed: zip.names.some((n) => /^_xmlsignatures\//.test(n)), count };
}

module.exports = { read, copy };

'use strict';
// Puts what was decided into a copy: tracked changes inside the sentences in question, short replies under the comments,
// and "resolved" where that was agreed to. The copy is read again before anybody gets it.
const { posix } = require('node:path');
const { RELS, HEAD, parse, decode, escape, words, raw, child, walk, append } = require('../library/revision-xml');
const { diff } = require('../library/revision-runs');
const { make } = require('../rules/pages');
const { read, attr, fail, W14, W15, TYPES } = require('./docx');

const EX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtended+xml', EX_LINK = 'http://schemas.microsoft.com/office/2011/relationships/commentsExtended';
const RSTYLE = /<w:(?:rStyle\s+w:val="CommentReference"|rPrChange\b[^]*?<\/w:rPrChange|ins\b[^>]*|del\b[^>]*)\s*\/?>/g;

/** What goes, what stays and what comes, without a change for every second word. */
function script(before, after) {
  const out = [];
  for (const [op, text] of diff(before, after, { left: 2000000 })) out.push({ op, text });
  for (let i = 1; i < out.length - 1; i++) if (out[i].op === 'keep' && !/[\p{L}\p{N}]/u.test(out[i].text) && out[i].text.length < 4) out[i].op = 'both';
  const steps = [];
  let at = 0, del = '', ins = '', from = 0;
  const flush = () => { if (del || ins) steps.push({ from, to: from + del.length, text: ins }); del = ins = ''; };
  for (const { op, text } of out) {
    if (op === 'keep') { flush(); at += text.length; from = at; continue; }
    if (op !== 'ins') { del += text; at += text.length; }
    if (op !== 'del') ins += text;
  }
  flush();
  return steps;
}

class Pen {
  constructor(doc, { author, date }) {
    this.doc = doc;
    this.by = `w:author="${escape(author)}" w:date="${date}"`;
    this.mine = new Set();
    this.changes = [];
    this.id = 0;
    for (const root of [doc.tree, doc.notes]) if (root) for (const n of walk(root)) { const v = Number(n.attrs['w:id']); if (Number.isInteger(v)) this.id = Math.max(this.id, v); }
    if (this.id > 2e9) fail('This document has numbers in it that I can’t go on from. Save it once more in Word first.');
    this.paras = new Set([doc.tree, doc.notes].filter(Boolean).flatMap((r) => [...walk(r)].map((n) => (attr(n, 'paraId') || '').toUpperCase())));
    this.para = 0x3b0b0000;
  }
  next(own = true) { this.id++; if (own) this.mine.add(String(this.id)); return this.id; }
  paraId() { let s; do s = (++this.para).toString(16).toUpperCase().padStart(8, '0'); while (this.paras.has(s)); this.paras.add(s); return s; }
  put(from, to, xml) { this.changes.push({ from, to, xml, n: this.changes.length }); }

  /** Changes one paragraph within [from, to). @returns the text it has then */
  edit(row, from, to, text) {
    const { xml } = this.doc, before = row.text.slice(from, to), cuts = new Map();
    const at = (x, after) => row.pieces.find((p) => (after ? p.from < x && x <= p.to : p.from <= x && x < p.to));
    const need = (p) => { if (!cuts.has(p.run)) cuts.set(p.run, { pieces: row.pieces.filter((q) => q.run === p.run), dels: [], ins: [] }); return cuts.get(p.run); };
    for (const s of script(before, text)) {
      const a = from + s.from, b = from + s.to;
      for (const p of row.pieces) if (p.from < b && p.to > a) { if (p.fixed) fail('There is a field or a protected part in this sentence. Change it in Word.'); need(p).dels.push([Math.max(a, p.from), Math.min(b, p.to)]); }
      if (!s.text) continue;
      // New words look like those which they replace, or else like those in front of them.
      const left = at(b, true), right = at(b, false), host = (b > a || b > from) && left && !left.fixed ? left : right && !right.fixed ? right : left && !left.fixed ? left : null;
      if (!host) fail('There is a field or a protected part in this sentence. Change it in Word.');
      need(host).ins.push({ at: b, after: host === left, text: s.text });
    }
    for (const [run, c] of cuts) this.put(run.start, run.end, this.split(xml, run, c));
    const all = row.text.slice(0, from) + text + row.text.slice(to);
    if (!all.trim() && row.text.trim()) this.close(row);
    return all;
  }
  split(xml, run, { pieces, dels, ins }) {
    const open = xml.slice(run.start, run.self ? run.from - 2 : run.from).replace(/>$/, '') + '>', look = raw(xml, child(run, 'w:rPr')), out = [], parent = pieces[0].ins;
    const add = (kind, body) => { if (out.at(-1)?.kind === kind) out.at(-1).body += body; else out.push({ kind, body }); };
    const come = (x, after) => { for (const i of ins) if (i.at === x && i.after === after && !i.put) { i.put = true; add('ins', words(i.text)); } };
    for (const c of run.children) {
      if (c.name === 'w:rPr') continue;
      const p = pieces.find((q) => q.node === c);
      if (!p) { add('keep', raw(xml, c)); continue; }
      const text = c.name === 'w:t' ? c.text : c.name === 'w:tab' ? '\t' : '\n', edges = [...new Set([p.from, p.to, ...dels.flat(), ...ins.map((i) => i.at)])].filter((x) => x >= p.from && x <= p.to).sort((a, b) => a - b);
      for (let i = 0; i < edges.length - 1; i++) {
        const [a, b] = [edges[i], edges[i + 1]], gone = dels.some(([x, z]) => x <= a && b <= z), part = text.slice(a - p.from, b - p.from);
        come(a, false);
        add(gone ? 'del' : 'keep', a === p.from && b === p.to && !gone ? raw(xml, c) : words(part, gone));
        come(b, true);
      }
    }
    const tag = (kind, inner) => `<w:${kind} w:id="${this.next()}" ${this.by}>${inner}</w:${kind}>`;
    return out.map(({ kind, body }) => {
      if (kind === 'keep') return `${open}${look}${body}</w:r>`;
      if (kind === 'del') return tag('del', `${open}${look}${body}</w:r>`);
      const fresh = tag('ins', `<w:r>${look.replace(RSTYLE, '')}${body}</w:r>`);
      // Inside the words that somebody else has added, mine stand beside theirs.
      return parent ? `</${parent.name}>${fresh}<${parent.name} w:id="${this.next(false)}" ${['author', 'date'].map((k) => (attr(parent, k) === undefined ? '' : `w:${k}="${escape(attr(parent, k))}"`)).join(' ')}>` : fresh;
    }).join('');
  }
  /** A paragraph that is empty now goes as well, unless a cell or a section needs it. */
  close(row) {
    const { xml } = this.doc, up = this.parents ||= new Map([...walk(this.doc.body)].flatMap((n) => n.children.map((c) => [c, n]))), all = up.get(row.node).children, next = all[all.indexOf(row.node) + 1], props = child(row.node, 'w:pPr');
    if (next?.name !== 'w:p' || child(props, 'w:sectPr') || row.gone.length || [...walk(row.node)].some((n) => /^w:(?:drawing|pict|object|footnoteReference|endnoteReference|bookmarkStart|bookmarkEnd)$/.test(n.name))) return;
    const mark = `<w:del w:id="${this.next()}" ${this.by}/>`, look = child(props, 'w:rPr');
    if (look && !look.self) return this.put(look.from, look.from, mark);
    if (look) return this.put(look.start, look.end, `<w:rPr>${mark}</w:rPr>`);
    if (props && !props.self) { const end = child(props, 'w:pPrChange')?.start ?? props.to; return this.put(end, end, `<w:rPr>${mark}</w:rPr>`); }
    if (props) return this.put(props.start, props.end, `<w:pPr><w:rPr>${mark}</w:rPr></w:pPr>`);
    if (!row.node.self) this.put(row.node.from, row.node.from, `<w:pPr><w:rPr>${mark}</w:rPr></w:pPr>`);
  }
  xml() {
    const all = this.changes.sort((a, b) => a.from - b.from || a.to - b.to || a.n - b.n), out = [];
    let at = 0;
    for (const c of all) { if (c.from < at) fail('Two changes touch the same words. Take one of them back.'); out.push(this.doc.xml.slice(at, c.from), c.xml); at = c.to; }
    return out.join('') + this.doc.xml.slice(at);
  }
}

/**
 * @param edits [{ p, from, to, text }] places from read(), one text for one paragraph
 * @param replies [{ id: the first comment of the conversation, text }]  @param resolve ids of conversations
 * @returns { bytes, changes, replies, resolved }
 */
function apply(bytes, { edits = [], replies = [], resolve = [], author = 'Bob', date = new Date().toISOString().slice(0, 19) + 'Z' }) {
  const doc = read(bytes);
  if (doc.fixed) fail(doc.fixed);
  const pen = new Pen(doc, { author, date }), files = { ...doc.files }, want = new Map(), byId = new Map(doc.threads.map((t) => [t.id, t]));
  const thread = (id) => byId.get(id) || fail('A comment is no longer there. Read the document again.');
  const rows = new Map();
  for (const e of edits) { if (!rows.has(e.p)) rows.set(e.p, []); rows.get(e.p).push(e); }
  for (const [p, list] of rows) {
    const row = doc.rows[p];
    list.sort((a, b) => a.from - b.from);
    if (list.some((e, i) => i && e.from < list[i - 1].to)) fail('Two changes touch the same words. Take one of them back.');
    // One pass for the whole paragraph, so that a run which two of them share is written once.
    const from = list[0].from, to = list.at(-1).to;
    let text = '', at = from;
    for (const e of list) { text += row.text.slice(at, e.from) + e.text.replace(/\s*\n\s*/g, ' '); at = e.to; }
    let [x, z] = [from, to];
    if (!text) { // with a sentence its space goes as well
      while (/[ \u00a0]/.test(row.text[z] || '')) z++;
      if (z === row.text.length) while (x > 0 && /[ \u00a0]/.test(row.text[x - 1])) x--;
    }
    want.set(p, pen.edit(row, x, z, text));
  }
  let notes = '';
  const added = [], marks = new Map(), lasts = new Map();
  const paraOf = (c) => {
    if (c.para) return c.para;
    if (!marks.has(c)) marks.set(c, pen.paraId());
    return marks.get(c);
  };
  for (const r of replies) {
    const t = thread(r.id), m = doc.marks.get(t.id), n = pen.next(), para = pen.paraId(), last = t.all.findLast((c) => doc.marks.get(c.id)?.ref);
    const lines = r.text.trim().split(/\n+/);
    notes += `<w:comment w:id="${n}" ${pen.by} w:initials="${escape(author.split(/\s+/).map((s) => s[0]).join('').slice(0, 3).toUpperCase())}">${lines.map((l, i) => `<w:p${i === lines.length - 1 ? ` xmlns:w14="${W14}" w14:paraId="${para}" w14:textId="77777777"` : ''}><w:r>${words(l)}</w:r></w:p>`).join('')}</w:comment>`;
    if (m?.startNode && m.endNode) { pen.put(m.startNode.end, m.startNode.end, `<w:commentRangeStart w:id="${n}"/>`); pen.put(m.endNode.end, m.endNode.end, `<w:commentRangeEnd w:id="${n}"/>`); }
    const ref = last && doc.marks.get(last.id).ref;
    if (ref) pen.put(ref.end, ref.end, `<w:r>${raw(doc.xml, child(ref, 'w:rPr'))}<w:commentReference w:id="${n}"/></w:r>`);
    added.push({ para, parent: paraOf(t.all[0]), id: t.id });
    lasts.set(t.id, r.text);
  }
  const done = new Set(resolve.map((id) => thread(id)));
  for (const t of done) t.all.forEach(paraOf);
  // Without that part it is the place alone that tells a reply. Once there is one, all of them have to stand in it.
  if (!doc.extended && (added.length || done.size)) for (const t of doc.threads) if (t.replies.length) t.all.forEach(paraOf);
  if (notes || marks.size) {
    let xml = decode(files[doc.comments]);
    const edits = [];
    if (notes) edits.push([doc.notes.to, notes]);
    for (const [c, id] of marks) if (c.last) {
      // Said twice, the name of the namespace would make the file unreadable for Word. One that stands for something else gets out of the way.
      const said = c.last.attrs['xmlns:w14'], at = said === undefined || said === W14 ? 'w14' : 'bw14';
      edits.push([c.last.start + 1 + c.last.name.length, `${said === W14 ? '' : ` xmlns:${at}="${W14}"`} ${at}:paraId="${id}"`]);
    }
    for (const [at, text] of edits.sort((a, b) => b[0] - a[0])) xml = xml.slice(0, at) + text + xml.slice(at);
    files[doc.comments] = Buffer.from(xml);
  }
  if (added.length || done.size) extend(doc, files, { added, done, paraOf });
  files[doc.main] = Buffer.from(pen.xml());
  const out = make(files);
  verify(doc, out, { want, pen, lasts, done });
  return { bytes: out, changes: edits.length, replies: replies.length, resolved: done.size };
}

/** The part that says which comment answers which, and what is resolved. Documents without one get one. */
function extend(doc, files, { added, done, paraOf }) {
  const part = doc.extended || posix.join(posix.dirname(doc.comments), 'commentsExtended.xml'), finished = new Set([...done].flatMap((t) => t.all.map(paraOf)));
  const entry = (para, parent, on) => `<w15:commentEx xmlns:w15="${W15}" w15:paraId="${para}"${parent ? ` w15:paraIdParent="${parent}"` : ''} w15:done="${on ? 1 : 0}"/>`;
  let xml = doc.extended ? decode(doc.files[part]) : `${HEAD}<w15:commentsEx xmlns:w15="${W15}"></w15:commentsEx>`;
  const root = parse(xml), known = new Map(root.children.map((n) => [(attr(n, 'paraId') || '').toUpperCase(), n])), edits = [];
  for (const p of finished) {
    const n = known.get(p), key = n && Object.keys(n.attrs).find((k) => k.endsWith(':done'));
    if (n && isDone(n)) continue;
    if (n && key) { const tag = xml.slice(n.start, n.from); edits.push([n.start, n.from, tag.replace(new RegExp(`(${key}\\s*=\\s*)(?:"[^"]*"|'[^']*')`), '$1"1"')]); }
    else if (n) edits.push([n.start, n.from, xml.slice(n.start, n.from).replace(/\s*\/?>$/, (end) => ` ${n.name.split(':')[0]}:done="1"${end.trim()}`)]);
  }
  // Every conversation that is not in the list yet comes in with its replies, so that they stay together.
  const fresh = [], seen = new Set(known.keys()), list = (para, parent, on) => { if (!seen.has(para)) { seen.add(para); fresh.push(entry(para, parent, on)); } };
  for (const t of doc.threads) if (done.has(t) || added.some((a) => a.id === t.id) || (!doc.extended && t.replies.length)) { const first = paraOf(t.all[0]); t.all.forEach((c, i) => list(paraOf(c), i ? first : '', done.has(t) || c.done)); }
  for (const a of added) list(a.para, a.parent, finished.has(a.parent));
  const end = root.self ? null : root.to;
  if (end === null) xml = xml.replace(/\/>\s*$/, `>${fresh.join('')}</${root.name}>`); else edits.push([end, end, fresh.join('')]);
  for (const [a, b, text] of edits.sort((x, y) => y[0] - x[0])) xml = xml.slice(0, a) + text + xml.slice(b);
  files[part] = Buffer.from(xml);
  if (doc.extended) return;
  const types = decode(files[TYPES]);
  files[TYPES] = Buffer.from(append(types, parse(types), `<Override PartName="/${part}" ContentType="${EX}"/>`));
  const ids = new Set(doc.links.all.map((r) => r.id)), rels = files[doc.links.file] ? decode(files[doc.links.file]) : `${HEAD}<Relationships xmlns="${RELS}"></Relationships>`;
  for (const n of parse(rels).children) ids.add(n.attrs.Id);
  let i = 1;
  while (ids.has('rId' + i)) i++;
  files[doc.links.file] = Buffer.from(append(rels, parse(rels), `<Relationship Id="rId${i}" Type="${EX_LINK}" Target="${posix.relative(posix.dirname(doc.main), part)}"/>`));
}
const isDone = (n) => /^(?:1|true)$/.test(attr(n, 'done') || '');

/** With all changes taken the text is the new one, with mine refused it is the old one, and nothing else is different. */
function verify(doc, bytes, { want, pen, lasts, done }) {
  const wrong = () => fail('The copy did not come out as it should. I saved nothing.');
  let next, old;
  try { next = read(bytes); old = read(bytes, { back: (id) => pen.mine.has(id) }); } catch { wrong(); }
  if (next.rows.length !== doc.rows.length || next.threads.length !== doc.threads.length) wrong();
  doc.rows.forEach((row, i) => {
    if (next.rows[i].text !== (want.get(i) ?? row.text) || old.rows[i].text !== row.text) wrong();
    if (next.rows[i].gone.length < row.gone.length) wrong();
  });
  for (const t of doc.threads) {
    const now = next.threads.find((x) => x.id === t.id);
    if (!now || now.text !== t.text || now.who !== t.who || now.replies.length !== t.replies.length + (lasts.has(t.id) ? 1 : 0) || now.done !== (t.done || done.has(t))) wrong();
    if (lasts.has(t.id) && now.replies.at(-1).text.replace(/\s+/g, ' ') !== lasts.get(t.id).trim().replace(/\s+/g, ' ')) wrong();
    if (JSON.stringify(now.place?.map((x) => x.p)) !== JSON.stringify(t.place?.map((x) => x.p))) wrong();
  }
  const may = new Set([doc.main, doc.comments, next.extended, TYPES, doc.links.file]);
  for (const f of new Set([...Object.keys(doc.files), ...Object.keys(next.files)])) if (!may.has(f) && !(doc.files[f] && next.files[f]?.equals(doc.files[f]))) wrong();
}
module.exports = { apply, script };

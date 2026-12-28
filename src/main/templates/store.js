'use strict';
// Templates as simple files in Documents, Bob, Templates: a few lines about it, a line of dashes, and the text as it is. Whoever
// gets such a file puts it into the same folder, and it is there. A Word or Excel template is the file itself, with a small text
// file beside it for its mark. How often each was used is kept apart, so that a shared file tells nothing about them.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { writeSync } = require('../safe-file');
const { each } = require('./gaps');

const END = '.template.txt', BOOK = /\.template\.(docx|xlsx)$/i, MOST = 2000, LARGEST = 200e3;
const KINDS = ['text', 'mail', 'word', 'excel'];
const idOf = (file) => createHash('sha1').update(file.toLowerCase()).digest('hex').slice(0, 16);
const BAD = /[<>:"/\\|?*\p{Cc}]/gu, TAKEN = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;
/** A name that a file can have on Windows. */
const fileName = (name) => { const s = name.replace(BAD, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 80); return !s || TAKEN.test(s) ? `Template ${s}`.trim() : s; };

/** @returns { name, mark, kind, subject, file, text } */
function read(source, name = '') {
  const s = source.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), cut = /^-{3,}[ \t]*\n/m.exec(s), t = { name, mark: '', kind: 'text', subject: '', file: '', text: s };
  if (!cut) return t;
  const head = s.slice(0, cut.index).split('\n').filter((l) => l.trim());
  if (head.some((l) => !/^\s*(?:name|mark|kind|subject|file)\s*:/i.test(l))) return t; // dashes in a text that somebody has put there as it is
  for (const l of head) { const [, k, v] = /^\s*(\w+)\s*:\s*(.*?)\s*$/.exec(l); t[k.toLowerCase()] = v; }
  t.kind = KINDS.includes(t.kind.toLowerCase()) ? t.kind.toLowerCase() : 'text';
  t.name ||= name;
  t.text = s.slice(cut.index + cut[0].length).replace(/\n+$/, '');
  return t;
}
const line = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const written = (t) => [`Name: ${line(t.name)}`, t.mark && `Mark: ${line(t.mark)}`, `Kind: ${t.kind}`, t.subject && `Subject: ${line(t.subject)}`, t.file && `File: ${line(t.file)}`].filter(Boolean).concat('---', t.text || '', '').join('\n');

class Store {
  /** @param dir the folder  @param usage () => { id: { used, at } } */
  constructor(dir) {
    this.dir = dir;
    this.seen = new Map(); // file -> { stamp, item }
    this.list = [];
  }
  /** Looks at the folder again; a file that didn't change isn't read again. */
  scan() {
    let names = [];
    try { names = fs.readdirSync(this.dir); } catch {}
    const here = new Set(names), out = [], with_ = new Set();
    for (const f of names.filter((n) => n.toLowerCase().endsWith(END)).sort().slice(0, MOST)) {
      const file = path.join(this.dir, f);
      try {
        const s = fs.lstatSync(file), stamp = `${s.mtimeMs} ${s.size}`, had = this.seen.get(f);
        if (!s.isFile() || s.size > LARGEST) continue;
        const item = had?.stamp === stamp ? had.item : { id: idOf(f), at: s.mtimeMs, path: file, ...read(fs.readFileSync(file, 'utf8'), f.slice(0, -END.length)) };
        this.seen.set(f, { stamp, item });
        if (['word', 'excel'].includes(item.kind)) {
          // Only a file right beside it: a shared template can't point anywhere else on this PC.
          const book = path.basename(item.file || '');
          item.missing = !BOOK.test(book) || !here.has(book);
          item.book = item.missing ? '' : path.join(this.dir, book);
          with_.add(book);
        }
        item.gaps = each(`${item.subject}\n${item.text}`);
        out.push(item);
      } catch {}
    }
    for (const f of names.filter((n) => BOOK.test(n) && !with_.has(n)).sort()) out.push({ id: idOf(f), at: 0, path: path.join(this.dir, f), book: path.join(this.dir, f), name: f.replace(BOOK, ''), mark: '', kind: /docx$/i.test(f) ? 'word' : 'excel', subject: '', text: '', file: f, gaps: [] });
    for (const f of this.seen.keys()) if (!here.has(f)) this.seen.delete(f);
    return (this.list = out);
  }
  get(id) { return this.list.find((t) => t.id === id); }
  /** A name that no other file has: "Offer", "Offer 2" */
  #free(name, ending, own) {
    const had = new Set((() => { try { return fs.readdirSync(this.dir); } catch { return []; } })().map((n) => n.toLowerCase()));
    if (own) had.delete(own.toLowerCase());
    for (let n = 1; ; n++) { const f = `${fileName(name)}${n > 1 ? ` ${n}` : ''}${ending}`; if (!had.has(f.toLowerCase())) return f; }
  }
  /** @param t { id, name, mark, kind, subject, text, bytes for a Word or Excel file }  @returns the item as it is kept now */
  save(t) {
    fs.mkdirSync(this.dir, { recursive: true });
    const was = t.id ? this.get(t.id) : null, own = was?.path.toLowerCase().endsWith(END) ? path.basename(was.path) : '', f = this.#free(t.name, END, own);
    const book = ['word', 'excel'].includes(t.kind);
    let file = was?.book && !t.bytes ? path.basename(was.book) : '';
    if (book && t.bytes) {
      file = was?.book ? path.basename(was.book) : this.#free(t.name, t.kind === 'word' ? '.template.docx' : '.template.xlsx');
      const to = path.join(this.dir, file), tmp = `${to}.new`;
      fs.writeFileSync(tmp, t.bytes);
      fs.renameSync(tmp, to);
    }
    writeSync(path.join(this.dir, f), written({ ...t, file, text: book ? '' : t.text }));
    if (own && own !== f) this.#gone(path.join(this.dir, own));
    this.scan();
    return this.get(idOf(f));
  }
  /** @returns what brings it back */
  drop(id) {
    const t = this.get(id);
    if (!t) return null;
    const files = [...new Set([t.path, t.book].filter(Boolean))].map((p) => [p, fs.readFileSync(p)]);
    for (const [p] of files) this.#gone(p);
    this.scan();
    return () => { fs.mkdirSync(this.dir, { recursive: true }); for (const [p, bytes] of files) if (!fs.existsSync(p)) fs.writeFileSync(p, bytes); this.scan(); };
  }
  // The copy that safe-file.js keeps beside each file goes as well: deleted is deleted.
  #gone(p) { for (const x of [p, `${p}.bak`]) fs.rmSync(x, { force: true }); }
}

module.exports = { Store, read, written, fileName, END, BOOK };

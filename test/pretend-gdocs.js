'use strict';
// A browser with Google Docs, a mail and a sheet, and Word beside it, as far as writing into them goes: tabs that come
// to the front, a cursor in the wrong box, a paste that arrives by half or twice. What the keys do was written down from
// how these programs behave; it is no proof of what the real ones do. The rig in rig.js gets it as its desktop.
const { sleep } = require('./rig');

const EDIT = 50004, DOCUMENT = 50030, WINDOW = 7;
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

/** The paragraphs of a pasted piece: [{ kind, text }] */
function parse(html, plain) {
  if (!html) return plain.split('\n').map((text) => ({ kind: 'p', text }));
  const out = [];
  for (const [, tag, look, inner] of html.matchAll(/<(h[1-6]|p|li|tr|blockquote)\b([^>]*)>([^]*?)(?=<\/?(?:h[1-6]|p|li|tr|blockquote|ul|ol|table)\b)/g)) {
    const text = decode(tag === 'tr' ? [...inner.matchAll(/<t[hd][^>]*>([^]*?)<\/t[hd]>/g)].map((m) => m[1]).join('\t').replace(/<[^>]+>/g, '') : inner.replace(/<[^>]+>/g, ''));
    out.push({ kind: tag === 'blockquote' ? 'p' : tag, text, look });
  }
  return out;
}

const toHtml = (paras) => `<b id="docs-internal-guid">${paras.map((p) => (p.kind === 'tr' ? `<table><tr>${p.text.split('\t').map((c) => `<td>${c}</td>`).join('')}</tr></table>` : p.kind === 'li' ? `<ul><li>${p.text}</li></ul>` : `<${p.kind}${p.look || ''}><span>${p.text}</span></${p.kind}>`)).join('')}</b>`;

class Doc {
  constructor({ id, title, text = '', kind = 'Google Docs', tab = 't.0', mode = '' }) {
    Object.assign(this, { id, title, kind, tab, mode, paras: text.split('\n').map((t) => ({ kind: 'p', text: t })), mark: null, undo: [], fields: {}, cells: [] });
    this.at = this.text.length;
  }

  get text() { return this.paras.map((p) => p.text).join('\n'); }
  spot(at) { // which paragraph a place in the text is in
    let i = 0;
    for (; i < this.paras.length - 1 && at > this.paras[i].text.length; i++) at -= this.paras[i].text.length + 1;
    return [i, at];
  }
  range() { return this.mark === null ? [this.at, this.at] : [this.mark, this.at].sort((a, b) => a - b); }
  save() { this.undo.push({ paras: this.paras.map((p) => ({ ...p })), at: this.at }); }
  back() { const u = this.undo.pop(); if (u) Object.assign(this, u, { mark: null }); }
  put(pieces) {
    const [from, to] = this.range(), [i, a] = this.spot(from), [j, b] = this.spot(to), first = this.paras[i], tail = this.paras[j].text.slice(b), head = first.text.slice(0, a);
    const all = pieces.map((p) => ({ ...p }));
    if (!all.length) return;
    // The first piece goes on in the paragraph with the cursor, and takes its kind along only when that one is empty.
    all[0] = { ...(head ? first : all[0]), text: head + all[0].text };
    const end = all.at(-1).text.length;
    all.at(-1).text += tail;
    this.paras.splice(i, j - i + 1, ...all);
    this.at = this.paras.slice(0, i + all.length - 1).reduce((n, p) => n + p.text.length + 1, 0) + end;
    this.mark = null;
  }
  chosen() {
    const [from, to] = this.range(), [i, a] = this.spot(from), [j, b] = this.spot(to);
    return this.paras.slice(i, j + 1).map((p, k, l) => ({ kind: p.kind, look: p.look, text: p.text.slice(k ? 0 : a, k === l.length - 1 ? b : undefined) }));
  }
}

const BOX = { title: 'Rename', find: 'Find in document', comment: 'Comment or add others with @', share: 'Add people, groups, and calendar events', subject: 'Subject', to: 'To recipients', header: 'Document content', wordheader: 'Header -Section 1-', body: 'Document content', mail: 'Message Body', loading: '' };

/**
 * Sets it up on a rig. @param docs the tabs, the first is in front  @param o { focus, exe, happens: { key: (world, n) => true when it took the key } }
 */
function world(r, docs, { focus = 'body', exe = 'chrome', happens = {} } = {}) {
  const w = { docs: docs.map((d) => new Doc(d)), front: 0, focus, stolen: [], count: {}, keys: [], arrive: (pieces) => pieces, times: 1, late: 0 };
  const { input, uia, board } = r;
  Object.defineProperty(w, 'doc', { get: () => w.docs[w.front] });
  const titled = () => (exe === 'chrome' ? `${w.doc.title} - ${w.doc.kind} - Google Chrome` : `${w.doc.title} - Word`);
  input.listWindows = () => [{ id: WINDOW, exe, title: titled(), front: true }];
  input.front = () => input.listWindows()[0];
  input.foregroundTitle = titled;
  input.foreground = () => WINDOW;
  input.foregroundExe = () => exe;
  w.show = (i) => void (w.front = i);
  const paper = () => ['body', 'mail', 'loading'].includes(w.focus);
  const combo = async (combo) => {
    const k = combo.join('+'), d = w.doc;
    w.keys.push(k);
    w.count[k] = (w.count[k] || 0) + 1;
    if (happens[k]?.(w, w.count[k])) return;
    if (k === 'ctrl+v') {
      const got = Object.fromEntries(await Promise.all(Object.entries(board.held).map(async ([t, v]) => [t, typeof v === 'string' ? v : await v.text()])));
      const plain = got['text/plain'] || '';
      if (d.kind === 'Google Sheets') return void (d.cells = w.arrive(plain.split('\n').map((l) => l.split('\t'))));
      if (!paper()) {
        if (w.focus === 'title') d.title = plain.replace(/\s+/g, ' ').slice(0, 60);
        else w.stolen.push([w.focus, plain]);
        return;
      }
      if (w.focus === 'loading' || d.mode === 'View only') return;
      const pieces = parse(got['text/html'], plain);
      const put = () => { d.save(); for (let i = 0; i < w.times; i++) d.put(i ? [{ kind: 'p', text: '' }, ...w.arrive(pieces)] : w.arrive(pieces)); w.arrive = (p) => p; w.times = 1; };
      if (w.late) setTimeout(put, w.late);
      else put();
    } else if (k === 'ctrl+c') {
      if (d.kind === 'Google Sheets') return void (board.held = { 'text/plain': d.cells.map((c) => c.map((x) => (x[0] === '=' ? '7' : x)).join('\t')).join('\n') });
      const chosen = paper() ? d.chosen() : [];
      if (!paper() || d.mark === null || d.mark === d.at) return;
      board.held = { 'text/plain': chosen.map((p) => (p.kind === 'li' ? `* ${p.text}` : p.text)).join('\n'), 'text/html': toHtml(chosen) };
    } else if (!paper()) {
      if (k === 'esc') w.focus = 'body';
      if (k === 'tab' && w.focus === 'subject') w.focus = 'mail';
    } else if (k === 'ctrl+a') { d.mark = 0; d.at = d.text.length; } else if (k === 'ctrl+shift+home') d.mark = 0; else if (k === 'ctrl+shift+up') {
      if (d.mark === null) d.mark = d.at;
      // The far end moves up; the cursor stays where it was, for the way back to the right.
      const [i, a] = d.spot(d.mark), before = d.paras.slice(0, a ? i : Math.max(0, i - 1)).reduce((n, p) => n + p.text.length + 1, 0);
      d.mark = Math.min(before, d.mark);
    } else if (k === 'right' || k === 'left') {
      if (d.mark !== null) [d.at, d.mark] = [d.range()[k === 'right' ? 1 : 0], null];
      else d.at = Math.max(0, Math.min(d.text.length, d.at + (k === 'right' ? 1 : -1)));
    } else if (k === 'ctrl+end') Object.assign(d, { at: d.text.length, mark: null });
    else if (k === 'ctrl+home') Object.assign(d, { at: 0, mark: null });
    else if (k === 'enter' || k === 'ctrl+enter') { d.save(); d.put([{ kind: 'p', text: '' }, { kind: 'p', text: '' }]); } else if (k === 'ctrl+z') d.back();
  };
  input.combo = combo;
  const box = () => ({ name: BOX[w.focus], type: w.focus === 'loading' ? DOCUMENT : EDIT, x: 1, y: 1, w: 9, h: 9 });
  uia.focused = async () => box();
  uia.address = async () => ({ hidden: false, address: exe !== 'chrome' ? '' : w.doc.kind === 'Gmail' ? 'mail.google.com/mail/u/0/#inbox?compose=new' : `docs.google.com/${w.doc.kind === 'Google Sheets' ? 'spreadsheets' : 'document'}/d/${w.doc.id}/edit?tab=${w.doc.tab}` });
  uia.find = async (_w, names) => { const now = w.focus === 'header' ? 'Different first page' : w.doc.mode; return names.includes(now) ? { name: now, wanted: now } : null; };
  uia.sees = async (_w, names) => names.some((n) => titled().includes(n));
  uia.text = async () => (w.doc.kind === 'Google Docs' && exe === 'chrome' ? 'File Edit View Insert' : w.doc.text);
  uia.behind = async (n) => (w.doc.kind === 'Google Docs' && exe === 'chrome' ? { text: '', readonly: false } : paper() ? { text: w.doc.text.slice(Math.max(0, w.doc.at - n), w.doc.at) } : { text: '' });
  uia.selection = async () => ({ text: w.doc.mark === null ? '' : w.doc.chosen().map((p) => p.text).join('\n'), known: true });
  return w;
}

module.exports = { world, Doc, sleep, WINDOW };

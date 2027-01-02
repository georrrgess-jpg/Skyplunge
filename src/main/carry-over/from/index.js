'use strict';
// Where values can come from, and which of these is meant.
//   find(wish) -> [Ref]     what is meant; several when it cannot be told, none when there is nothing
//   read(ref) -> Source     its words, tables and boxes, see section 4 of DESIGN-carry.md; lines with secrets are still in it
//   files(wish) -> { folder, name, refs, left }   for many; left: how many there are of no use
//   fresh(source) -> whether it is still the same as when it was read
// "This" is, in this order: what is selected, what he has just made or shown, the window in front, a file picked in Explorer.
// The target is never its own source: with "put this into my expenses" said in front of the expenses, "this" is what lies behind.
const fs = require('node:fs');
const path = require('node:path');
const { natural, inside } = require('../../undo/pick');
const { away, clear, fits } = require('../to/common');
const { LIMITS, Trouble } = require('../types');
const File = require('./file');

const JUST = 2 * 60e3; // so long what he made or read out is still "this"
const MOST = 5; // that many may be a question
const WHAT = { // how files of a kind are called, in the languages of the papers
  invoice: /invoice|\binv\b|bill|rechnung|\bre\b|factur|fattura|faktura|nota|credit|gutschrift/i, receipt: /receipt|slip|beleg|quittung|bon\b|kassen|ticket|recu|reçu|recibo|scontrino|ricevuta|\bbonnetje/i,
  letter: /letter|brief|schreiben|einladung|invitation|lettre|carta|lettera/i, table: /list|table|tabelle|liste/i,
};
const FOLDERS = new Set(['downloads', 'desktop', 'documents']);
const SHEETS = new Set(['excel', 'sheet-file', 'paste', '']);

module.exports = (ctx) => {
  const scan = require('./scan')(ctx), file = File(ctx, scan), screen = require('./screen')(ctx), mail = require('./mail')(ctx), last = new Map(); // source id → its Ref
  const found = () => ctx.parts.toolkit?.inside?.found || null, now = () => ctx.now?.() || Date.now();
  const lower = (f) => String(f || '').replace(/\\/g, '/').toLowerCase();
  let forms = null; // read in when somebody fills in a form

  /** What the user points at in Explorer: { folder, files } of the window in front, or of the one that has something selected */
  async function picked(w = null) {
    const all = (await Promise.resolve(found()?.selected?.()).catch(() => [])) || [], mine = w ? all.filter((r) => String(r.id) === String(w.id)) : all;
    const tab = mine.length > 1 && w ? mine.filter((r) => r.name && w.title.toLowerCase().startsWith(r.name.toLowerCase())) : mine;
    return (tab.length ? tab : mine).filter((r) => r.files.length || w)[0] || null;
  }
  const isExplorer = (w) => /^explorer$/i.test(w?.exe || '');
  const shown = async (w) => { const f = await Promise.resolve(found()?.shown?.(w)).catch(() => ''); return f && path.isAbsolute(f) && File.reads(f) ? f : ''; };

  // --- never the target itself ------------------------------------------------------------------------------
  function targetOf(wish) {
    // The page hands over a whole path when a file was chosen there.
    const { kind = '', name: given = '', ref = null } = wish.to || {}, whole = path.isAbsolute(given) || /[\\/]/.test(given), name = whole ? path.win32.parse(given).name : given, said = name || (ref && !['calendar', 'list'].includes(ref.kind) ? path.parse(ref.name || '').name.replace(/, sheet .*$/, '') : '');
    return {
      file: (f) => !!f && (whole ? lower(given) === lower(f) : (ref?.file && lower(ref.file) === lower(f)) || (!!said && fits(said, path.basename(f)) === 3 && (kind === 'document' ? /\.docx?$/i : File.SHEET).test(f))),
      async window(w) {
        const title = screen.nameOf(w), sheet = /^excel$/i.test(w.exe || '') || /(?:google sheets|google tabellen|excel (?:for the web|online)| - excel)/i.test(w.title);
        if (ref?.id === `form:${w.id}`) return true;
        if (said && kind !== 'form') { if (SHEETS.has(kind) ? sheet && fits(said, title) > 0 : kind === 'document' && /^winword$/i.test(w.exe || '') && fits(said, title) > 0) return true; }
        if (!said && ((['excel', 'sheet-file', 'paste'].includes(kind) && sheet) || (kind === 'document' && /^winword$/i.test(w.exe || '')))) return true;
        if (kind === 'calendar') return /\b(?:calendar|kalender|agenda|calendrier|calendario)\b/i.test(w.title) && !(await shown(w));
        if (kind === 'form' && screen.kindOf(w) && !['book', 'document'].includes(screen.kindOf(w))) {
          if (said && fits(said, title)) return true;
          if (await shown(w)) return false;
          return !!(await Promise.resolve((forms ||= require('../to/form')(ctx)).isForm(w)).catch(() => false));
        }
        return false;
      },
    };
  }

  // --- one ------------------------------------------------------------------------------------------------------
  /** What a window shows as a source, or null: the file rather than the picture of it, the mail rather than its window. */
  async function ofWindow(w, wish, { signal }) {
    if (isExplorer(w)) { const p = await picked(w); return p ? p.files.filter(File.reads).map(File.refOf) : []; }
    const kind = screen.kindOf(w);
    if (!kind) return [];
    if (screen.closed(w)) throw new Trouble('That window is private, so I leave it alone.', 'no-source');
    if (/^outlook$/i.test(w.exe)) { const m = await mail.open({ signal }); return m ? [m] : [screen.refOf(w)]; }
    if (kind === 'book' || kind === 'document' || /^notepad$/i.test(w.exe)) return [screen.refOf(w)]; // with what is not saved yet
    const f = await shown(w);
    return [f ? File.refOf(f) : screen.refOf(w)];
  }
  /** What he has just made, found or read out, when it is something to read. */
  function atHand() {
    const e = ctx.parts.hand?.latest?.(['file', 'mail', 'table', 'document']);
    if (!e || now() - e.at > JUST) return null;
    const f = [e.file, e.path, e.id].find((x) => typeof x === 'string' && path.isAbsolute(x) && File.reads(x));
    if (f) return File.refOf(f);
    const n = e.kind === 'mail' && Number(e.n ?? e.id);
    return n && ctx.parts.connections?.mail ? { ...mail.refOf({ n }), name: e.name || 'the mail' } : null;
  }

  async function pointed(wish, { signal }) {
    const from = wish.from || {}, target = targetOf(wish), all = screen.windows(), first = all.find((w) => w.front) || all[0], order = first ? [first, ...all.filter((w) => w !== first)] : [];
    const own = first && !isExplorer(first) && (await target.window(first)), only = ({ scan: (r) => r.file && /\.(?:pdf|png|jpe?g|webp|bmp|tiff?|heic)$/i.test(r.file), file: (r) => !!r.file || ['book', 'document', 'window'].includes(r.kind), page: (r) => r.kind === 'page' })[from.kind] || (() => true);
    // A word that happens to be marked is not what "this invoice" means, and a selection in the form that is to be filled in is none.
    if (!from.kind && !own && first && !isExplorer(first)) {
      const s = await screen.selection({ signal });
      if (s && s.letters >= 20) return [s];
    }
    const hand = !from.kind || from.kind === 'file' ? atHand() : null, usable = (refs) => refs.filter((r) => r && only(r) && !(r.file && target.file(r.file)));
    let trouble = null;
    const look = async (w) => { try { return usable(await ofWindow(w, wish, { signal })); } catch (e) { if (signal?.aborted) throw e; trouble ||= e; return []; } };
    // What is seen in front counts more than what he made a moment ago, as nobody knows since when it is in front.
    if (first && !own) {
      const refs = await look(first);
      signal?.throwIfAborted();
      if (refs.length && !(hand && refs[0].kind === 'window')) return refs;
      if (trouble && !hand) throw trouble; // a private window in front is not passed over in silence
    }
    if (hand && !target.file(hand.file)) return [hand];
    if (own) {
      for (const w of order.slice(1, 6)) {
        if (screen.talks(w) || (await target.window(w))) continue;
        const refs = isExplorer(w) ? usable(((await picked(w))?.files || []).filter(File.reads).map(File.refOf)) : await look(w);
        signal?.throwIfAborted();
        if (refs.length) return refs;
        trouble = null; // what lies behind and is private was not meant
      }
    }
    const p = await picked();
    return usable((p?.files || []).filter(File.reads).map(File.refOf));
  }

  async function inFolder(name) {
    const f = found(), dir = f ? await f.folderFor(name === 'this' ? 'here' : name) : '';
    if (!dir) throw new Trouble('I can’t look into that folder.', 'no-source');
    return dir;
  }
  const placeOf = (dir) => ctx.parts.undo?.inside?.where?.name?.(dir) || path.basename(dir);

  /** By name: what is open, then files, then mails. */
  async function named(wish, { signal }) {
    const from = wish.from, name = clear(from.name), what = from.what || '', target = targetOf(wish), free = (refs) => refs.filter((r) => !(r.file && target.file(r.file)));
    if (!name && !wish.folder) return [];
    const open = [];
    if (name && !wish.folder && !['mail', 'scan'].includes(from.kind)) {
      for (const w of screen.windows()) {
        const kind = screen.kindOf(w);
        if (!kind || (from.kind === 'page' && kind !== 'page') || screen.closed(w) || !(fits(name, screen.nameOf(w)) >= 2) || (await target.window(w))) continue;
        const [ref] = await ofWindow(w, wish, { signal }).catch(() => []);
        if (ref && ref.kind !== 'mail') open.push(ref);
      }
      signal?.throwIfAborted();
      if (open.length) return free(open);
    }
    if (from.kind === 'page' || from.kind === 'window') return [];
    if (from.kind === 'mail') return mail.find(name, { signal });
    const good = (f) => File.reads(f) && (from.kind !== 'scan' || File.PICTURE.test(f) || /\.pdf$/i.test(f)) && !(from.kind === 'file' && what === 'table' && !File.SHEET.test(f));
    let hits;
    if (wish.folder) {
      const dir = await inFolder(wish.folder), all = (await inside(dir).catch(() => [])).filter((f) => !f.dir && good(f.name) && !target.file(f.file));
      const mine = name ? all.filter((f) => fits(name, f.name) > 0) : all, kind = WHAT[what] ? mine.filter((f) => WHAT[what].test(f.name)) : [];
      hits = (kind.length ? kind : mine).sort((a, b) => b.time - a.time).map((f) => ({ file: f.file, time: f.time, score: name ? fits(name, f.name) : 1 }));
    } else {
      const all = async (q) => (await Promise.resolve(ctx.files?.find?.(q)).catch(() => []) || []).filter((h) => good(h.file) && !target.file(h.file));
      hits = await all(name);
      // "The Harbour Print invoice" may be called invoice-harbour-print or only after the firm.
      if (WHAT[what] && hits.length > 1) { const kind = hits.filter((h) => WHAT[what].test(path.basename(h.file))); if (kind.length) hits = kind; }
    }
    signal?.throwIfAborted();
    if (hits.length) {
      const top = Math.max(...hits.map((h) => h.score)), best = hits.filter((h) => h.score === top);
      return best.slice(0, best.length > MOST ? MOST : best.length).map((h) => File.refOf(h.file)).map(apart);
    }
    // A mail is called after the one who wrote it.
    return name && !wish.folder && !from.kind && ctx.parts.connections?.mail && what !== 'table' ? mail.find(name, { signal, count: 3 }) : [];
  }
  /** Two files of one name are told apart by their folder. */
  const apart = (ref, i, all) => (all.some((r, k) => k !== i && r.name === ref.name) ? { ...ref, name: `${ref.name} in ${placeOf(path.dirname(ref.file))}` } : ref);

  async function find(wish, { signal } = {}) {
    const from = wish.from || {};
    if (from.ref) return [from.ref];
    signal?.throwIfAborted();
    if (from.kind === 'clipboard') return [await screen.clipboard({ signal })].filter(Boolean);
    if (from.kind === 'selection') {
      const s = await screen.selection({ signal, asked: true });
      if (s) return [s];
      const p = await picked();
      return (p?.files || []).filter(File.reads).map(File.refOf);
    }
    if (clear(from.name) || (wish.folder && wish.folder !== 'this')) return named(wish, { signal });
    if (from.kind === 'mail') {
      const w = screen.windows().find((x) => x.front), page = w && screen.kindOf(w) === 'page' && /\b(?:gmail|outlook|mail|posteingang|inbox|webmail|yahoo)\b/i.test(w.title);
      if (page) return screen.closed(w) ? [] : [screen.refOf(w)];
      const hand = atHand(), open = hand?.kind === 'mail' ? hand : await mail.open({ signal });
      return open ? [open] : mail.find('', { signal, count: 3 });
    }
    return pointed(wish, { signal });
  }

  async function read(ref, { signal, deep = false, step = () => {} } = {}) {
    signal?.throwIfAborted();
    let got;
    if (ref.kind === 'mail') got = await mail.read(ref, { signal });
    else if (ref.kind === 'file') got = await file.read(ref, { signal, deep, step });
    else {
      got = await screen.read(ref, { signal });
      if (got.file && !got.passages) got = { ...(await file.read(File.refOf(got.file), { signal, deep, step })), name: ref.name };
    }
    last.set(got.id, ref);
    while (last.size > 20) last.delete(last.keys().next().value);
    return got;
  }
  async function fresh(source) {
    if (!source) return false;
    if (source.kind === 'mail') return true;
    const ref = last.get(source.id);
    if (source.file && source.kind !== 'book') return file.fresh(source);
    return !!ref && screen.fresh(source, ref);
  }

  // --- many ----------------------------------------------------------------------------------------------------
  async function files(wish, { signal } = {}) {
    const from = wish.from || {}, target = targetOf(wish), before = wish.last || null, count = wish.count || 0;
    if (from.kind === 'mail') {
      const refs = (await mail.find(clear(from.name), { signal, count: count || 20 })).filter((r) => r.id !== before?.id);
      return { folder: '', name: from.name ? `the mails from ${clear(from.name)}` : 'the mails', refs, left: 0 };
    }
    let dir = '', all = null, of = '';
    if (!wish.folder || wish.folder === 'this') {
      // Several that are selected are meant, one alone stands for its folder.
      const w = screen.windows().find((x) => x.front), p = (isExplorer(w) && (await picked(w))) || (await picked());
      signal?.throwIfAborted();
      if (p?.files.length > 1) {
        const stats = await Promise.all(p.files.map(async (f) => ({ file: f, name: path.basename(f), s: await fs.promises.stat(f).catch(() => null) })));
        all = stats.filter((x) => x.s?.isFile()).map((x) => ({ file: x.file, name: x.name, time: x.s.mtimeMs, size: x.s.size, away: away(x.s) }));
        dir = p.folder && path.isAbsolute(p.folder) ? p.folder : path.dirname(p.files[0]);
        of = `${all.length} selected files`;
        if (stats.length === 1 || !all.length) all = null;
      }
      if (!all) dir = (before?.file && !wish.folder ? path.dirname(before.file) : '') || (isExplorer(w) && p?.folder && path.isAbsolute(p.folder) ? p.folder : '') || (before?.file ? path.dirname(before.file) : '') || (p?.folder && path.isAbsolute(p.folder) ? p.folder : '');
      if (!dir) throw new Trouble('I can’t tell which folder you mean. Open it, or tell me its name.', 'no-source');
    } else dir = path.isAbsolute(wish.folder) ? wish.folder : await inFolder(wish.folder);
    if (!all) all = (await inside(dir).catch(() => { throw new Trouble('I can’t open that folder.', 'no-source'); })).filter((f) => !f.dir);
    signal?.throwIfAborted();
    const good = all.filter((f) => File.reads(f.name) && !target.file(f.file) && f.size !== 0), name = clear(from.name);
    let mine = from.kind === 'scan' ? good.filter((f) => File.PICTURE.test(f.name) || /\.pdf$/i.test(f.name)) : good;
    if (name) { const by = mine.filter((f) => fits(name, f.name) > 0); mine = by; }
    // "The receipts in my downloads" are not everything that lies there. Where no name tells, the folder is taken as a whole.
    if (WHAT[from.what] && !of && (FOLDERS.has(wish.folder) || mine.length > LIMITS.files)) { const by = mine.filter((f) => WHAT[from.what].test(f.name.replace(/[_-]+/g, ' '))); if (by.length) mine = by; }
    if (count) mine = [...mine].sort((a, b) => b.time - a.time).slice(0, count);
    mine.sort((a, b) => natural(a.name, b.name));
    const refs = mine.map((f) => File.refOf(f.file)), left = all.filter((f) => !File.reads(f.name) && !/^(?:~\$|\.|desktop\.ini$|thumbs\.db$)/i.test(f.name)).length;
    return { folder: dir, name: of || placeOf(dir), refs, left };
  }

  return { find, read, files, fresh };
};

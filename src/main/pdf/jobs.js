'use strict';
// The jobs of "Work on a PDF", as ../toolkit/worker.js runs them beside Bob: bytes in, bytes or answers out. None of them
// writes a file, and none of them knows where the original is.
const { open, save, said } = require('./open');
const { find } = require('./find');
const { second } = require('./second');
const { wanted, mine } = require('./seek');
const { details } = require('./scrub');
const { sealed, proof, REFUSED, NEUTRAL, UNREAD, placeAndDate } = require('./fake');
const { frame } = require('./frame');
const { every, Walker, bounds } = require('./walk');
const { sweep } = require('./tidy');

let count = 0;
/** Opens it for the hidden page as well, without its lock, and closes it there again. */
async function drawn(ask, bytes, o, fn) {
  const key = `job-${process.pid}-${require('worker_threads').threadId}-${++count}`, plain = o.password || o.locked ? await bare(bytes, o) : bytes;
  const lay = () => ask('pdfopen', { key, bytes: plain });
  // The hidden page goes home when nobody has asked it for a while, and forgets what was open.
  const again = async (name, args) => { try { return await ask(name, args); } catch (e) { if (e.code === 'none') throw e; await lay(); return ask(name, args); } };
  await lay();
  try { return await fn(key, again); } finally { await ask('pdfclose', { key }).catch(() => {}); }
}
const bare = async (bytes, o) => save(Object.assign(await open(bytes, o.name, { password: o.password, need: 'copy' }), { lock: null }));
const load = (o, need = 'change') => open(o.bytes, o.name, { password: o.password, need });

/** The words on a page of a scan, in points as it is seen. null when nothing here can read pictures. */
async function read(ask, key, page, f, more = {}) {
  const got = await ask('pdfread', { key, page, ...more });
  return got && { ...got, lines: got.lines.map((l) => l.map((w) => ({ text: w.text, x: w.x * f.w, y: w.y * f.h, w: w.w * f.w, h: w.h * f.h }))) };
}
/** Which pages are pictures of paper. */
function scans(doc) {
  const walker = new Walker(doc), out = [];
  for (const [i, page] of doc.getPages().entries()) {
    walker.budget = 1e6;
    const f = frame(page), node = walker.page(page), letters = [...every(node, 'glyphs')].filter((g) => g.text.trim()).length, large = [...every(node, 'images')].some((x) => { const b = bounds(x.quad); return (b.x1 - b.x0) * (b.y1 - b.y0) > f.box.w * f.box.h * 0.45; });
    if (large) out.push({ page: i + 1, words: letters > 20 });
  }
  return out;
}

/**
 * Why nothing of one's own may be written on it, or ''. The words of a scan come from the reader of pictures; without them nobody knows.
 * @param o.no what was found when it was opened. It counts for every later copy too, or it would be enough to black out the heading first.
 */
async function standing(doc, o, ask) {
  if (typeof o.no === 'string') return o.no;
  const no = require('./change').barred(doc, undefined, o.name), paper = no ? [] : scans(doc).filter((s) => !s.words).slice(0, 6);
  if (!paper.length) return no;
  return drawn(ask, o.bytes, { ...o, locked: !!doc.lock }, async (key, ask) => {
    const pages = doc.getPages(), text = [];
    for (const { page } of paper) {
      const got = await read(ask, key, page, frame(pages[page - 1])).catch(() => null);
      if (!got) return UNREAD;
      text.push(...got.lines.map((l) => l.map((w) => w.text).join(' ')));
    }
    const p = proof(text.join('\n'), { file: o.name });
    return p ? REFUSED(p.name) : '';
  });
}

/** Boxes and lines on a scan, found by the eyes that "Fill in a form" has for them. */
function onPaper({ f, pic, text }) {
  const k = pic.w / f.w, words = (text?.lines || []).flat().map((w) => ({ text: w.text, x: w.x * k, y: w.y * k, w: w.w * k, h: w.h * k }));
  return require('../paperwork/doc-layout').locate({ image: pic.bytes, width: pic.w, height: pic.h, scale: k, words, native: [], scanned: true })
    .filter((b) => b.label !== 'Unlabeled box' || Math.min(b.w, b.h) / k > 8).map((b) => ({ x: b.x / k, y: b.y / k, w: b.w / k, h: b.h / k, how: b.kind === 'checkbox' ? 'check' : b.line ? 'line' : 'box', label: b.label === 'Unlabeled box' ? '' : b.label, side: 'left' }));
}

const JOBS = {
  /** What there is to know before anything is done with it. */
  async about(o) {
    const doc = await load(o, 'copy'), pages = doc.getPages().map((p) => { const f = frame(p); return { w: f.w, h: f.h }; }), { barred } = require('./change');
    let forbidden = false;
    if (doc.lock && doc.lock.as === 'user') forbidden = !(doc.lock.p & 8);
    return { pages, hidden: details(doc, o.bytes), sealed: sealed(doc), proof: barred(doc, undefined, o.name), scans: scans(doc), fields: require('./fill').fields(doc).filter((f) => !f.locked).length, locked: !!doc.lock?.password, forbidden };
  },
  /** Why nothing of one's own may be written on it, or ''. */
  async standing(o, { ask }) { return { no: await standing(await load(o, 'copy'), o, ask) }; },
  /** For the page and the hidden one, which open it without a password. */
  bare: async (o) => ({ bytes: await bare(o.bytes, o) }),

  /** @param said "my address and all account numbers"  @param known what stands in "About me" */
  async find(o, { ask, report }) {
    const want = { kinds: [], texts: [] }, missing = [];
    for (const w of wanted(o.said)) {
      if (w.kind) want.kinds.push(w.kind);
      else if (w.text) want.texts.push({ text: w.text });
      else if (w.ask) missing.push('name');
      else {
        const own = mine(w.mine, o.known);
        if (!own.length) missing.push(w.mine);
        want.texts.push(...own.map((text) => ({ text, kind: w.mine })));
        if (w.mine === 'address' && own.length) want.town = o.known?.city;
        // An address that is not known yet is at least shown wherever one stands.
        if (!own.length && ['address', 'phone', 'mail', 'birth'].includes(w.mine)) want.kinds.push(w.mine);
      }
    }
    if (!want.kinds.length && !want.texts.length) return { places: [], pages: [], missing, nothing: true };
    const doc = await load(o), other = await second(o.password || doc.lock ? await bare(o.bytes, o) : o.bytes), seen = new Map();
    try {
      const got = await drawn(ask, o.bytes, { ...o, locked: !!doc.lock }, (key, ask) => find(doc, want, { report, theirs: (n) => other?.items(n), seen: async (n, f) => { const r = await read(ask, key, n, f).catch(() => null); seen.set(n, !!r); return r && r.lines; } }));
      return { ...got, places: got.places.map((p) => ({ ...p, text: p.text.replace(/\s+/g, ' ') })), missing, unread: got.pages.flatMap((p, i) => (p.unread ? [i + 1] : [])) };
    } finally { await other?.close(); }
  },
  /** @param places [{ page, rects, texts }] in the file, @param drawn [{ page, x, y, w, h }] as it is seen, @param told what shall be nowhere any more */
  async erase(o, { ask, report }) {
    const { erase } = require('./erase'), doc = await load(o), pages = doc.getPages();
    const own = (o.drawn || []).map((d) => ({ page: d.page, rects: [frame(pages[d.page - 1]).rectToPage(d)], own: true }));
    if (!o.places.length && !own.length) throw said('There is nothing marked yet', 'none');
    const seen = (n, f) => drawn(ask, o.bytes, { ...o, locked: !!doc.lock }, (key, ask) => read(ask, key, n, f)).then((r) => r && r.lines, () => null);
    return erase(o.bytes, { name: o.name, password: o.password, places: [...o.places, ...own], told: o.told || [], ask, seen, report });
  },
  /** Only what is hidden in it goes: author, old versions, attachments, scripts. */
  async clean(o) {
    const doc = await load(o), { scrub } = require('./scrub');
    scrub(doc, []);
    sweep(doc);
    return { bytes: await save(doc) };
  },

  async where(o) {
    const { where, seat } = require('./sign'), doc = await load(o, 'copy'), got = where(doc, { name: o.signer });
    return { sealed: sealed(doc), spots: got.spots.map((s) => ({ ...s, seat: seat(s, o.ratio || 3) })) };
  },
  async sign(o, { ask }) {
    const doc = await load(o, 'fill');
    if (o.items?.some((i) => i.kind === 'text' && !placeAndDate(i.text)) && (await standing(doc, o, ask))) throw said('It looks like a paper that proves something, so I only put a place and a date beside your signature', 'proof');
    await require('./sign').sign(doc, o);
    return { bytes: await save(doc) };
  },

  /** Fields and printed blanks, in the order in which one fills them in. */
  async blanks(o, { ask }) {
    const doc = await load(o, 'copy'), { fields } = require('./fill'), { blanks } = require('./blanks'), real = fields(doc), walker = new Walker(doc), out = [], unread = [];
    const flat = scans(doc);
    for (const [i, page] of doc.getPages().entries()) {
      const own = real.filter((f) => f.page === i + 1);
      walker.budget = 1e6;
      let list = blanks(page, walker).blanks;
      const scan = flat.find((s) => s.page === i + 1);
      if (scan && !own.length) {
        const seen = await drawn(ask, o.bytes, { ...o, locked: !!doc.lock }, async (key, ask) => { const f = frame(page), pic = await ask('pdfpage', { key, page: i + 1, dpi: 150, to: 'png', most: 2600 }); return { f, pic, text: await read(ask, key, i + 1, f).catch(() => null) }; });
        if (!seen.text) unread.push(i + 1);
list = onPaper(seen);
      }
      list = list.filter((b) => !own.some((f) => f.x < b.x + b.w && f.x + f.w > b.x && f.y < b.y + b.h && f.y + f.h > b.y));
      out.push(...own, ...list.filter((b) => b.label || b.how !== 'box').map(({ at, ...b }, k) => ({ ...b, id: `p${i + 1}-${k}`, page: i + 1, kind: b.how === 'check' ? 'check' : 'text', printed: true, value: b.how === 'check' ? false : '' })));
    }
    out.sort((a, b) => a.page - b.page || (Math.abs(a.y + a.h - b.y - b.h) < 7 ? a.x - b.x : a.y + a.h - b.y - b.h));
    return { fields: out, unread, sealed: sealed(doc) };
  },
  /** @param answers [{ id, value }] for fields, @param printed for lines and boxes, see ./fill.js */
  async fill(o, { ask }) {
    const doc = await load(o, 'fill'), { fill, printed } = require('./fill');
    if (o.printed?.some((p) => p.how === 'free')) { const no = await standing(doc, o, ask); if (no) throw said(no, 'proof'); }
    if (o.answers?.length) fill(doc, o.answers);
    if (o.printed?.length) printed(doc, o.printed);
    return { bytes: await save(doc) };
  },

  /** Where these words stand, to choose from. */
  async spots(o) {
    const { occurrences, barred } = require('./change'), doc = await load(o, 'copy'), pages = doc.getPages(), walker = new Walker(doc), no = o.no || barred(doc, walker, o.name);
    if (no) throw said(no, 'proof');
    walker.budget = 6e6;
    const { boxes, textOf } = require('./lines');
    return { spots: occurrences(pages.map((p) => walker.page(p)), o.from).map((h, i) => ({ i, page: h.page, text: h.text, line: textOf(h.run.glyphs).replace(/\s+/g, ' ').trim().slice(0, 160), seen: boxes(h.glyphs).map((r) => frame(pages[h.page - 1]).rectToView(r)) })) };
  },
  async change(o) {
    if (o.no) throw said(o.no, 'proof');
    const doc = await load(o), got = await require('./change').change(doc, { from: o.from, to: o.to, only: o.only, file: o.name });
    sweep(doc);
    const bytes = await save(doc);
    // Read again: the new words have to be there, and as many of the old ones less.
    const again = await open(bytes, o.name, { password: o.password, need: 'own' }), { occurrences } = require('./change'), walker = new Walker(again), tops = again.getPages().map((p) => walker.page(p));
    if (occurrences(tops, o.to).length < got.places.length) throw said('I could not read the new words in the copy again, so I have left it as it was', 'unread');
    return { ...got, bytes };
  },

  /** @param list [{ page, turn }] */
  async arrange(o) {
    const doc = await load(o, 'pages');
    require('./sheets').arrange(doc, o.list);
    return { bytes: await save(doc), pages: o.list.length };
  },
  async numbers(o) { const doc = await load(o, 'fill'), all = doc.getPages().map((_, i) => i + 1), list = o.skip ? all.slice(1) : all; require('./pen').numbers(doc, list.length ? list : all, o); return { bytes: await save(doc) }; },
  async stamp(o, { ask }) {
    const doc = await load(o, 'fill'), all = doc.getPages().map((_, i) => i + 1);
    if (!NEUTRAL.test(o.text.trim()) && (await standing(doc, o, ask))) throw said('It looks like a paper that proves something, or I can’t read it. On those I only stamp words like Copy, Draft or Confidential, so that nobody takes it for something else', 'proof');
    require('./pen').stamp(doc, o.first ? [1] : all, o);
    return { bytes: await save(doc) };
  },

  /** Lays the pages of a scan straight. */
  async straighten(o, { ask, report }) {
    const { look } = require('../ocr/improve'), doc = await load(o), list = scans(doc).map((s) => s.page), tilts = [], turns = [];
    if (!list.length) throw said('There is no scanned page in it. Its pages are straight already', 'none');
    await drawn(ask, o.bytes, { ...o, locked: !!doc.lock }, async (key, ask) => {
      const pages = doc.getPages();
      for (const [k, page] of list.entries()) {
        report(k, list.length);
        // Which way up the letters stand only the reader of pictures knows.
        const f = frame(pages[page - 1]), got = await read(ask, key, page, f, { upright: true }).catch(() => null), quarter = got?.quarter || 0;
        if (quarter) turns.push({ page, turn: quarter });
        const { bytes } = await ask('pdfpage', { key, page, dpi: 150, to: 'png', most: 1900 }), pic = require('../ocr/pixels').decode(bytes), tilt = pic ? look(pic).tilt : 0;
        if (Math.abs(tilt) >= 0.2) tilts.push({ page, degrees: tilt });
      }
    });
    const sheets = require('./sheets'), many = sheets.straighten(doc, tilts);
    if (turns.length) sheets.arrange(doc, doc.getPages().map((_, i) => ({ page: i + 1, turn: turns.find((t) => t.page === i + 1)?.turn || 0 })));
    return { bytes: many || turns.length ? await save(doc) : null, tilts: tilts.slice(0, many || 0), turns, pages: list.length };
  },
  /** Puts the words of scans behind their pictures. */
  async searchable(o, { ask, report }) {
    const doc = await load(o), pages = doc.getPages(), list = scans(doc).filter((s) => !s.words), out = [];
    if (!list.length) throw said(scans(doc).length ? 'The words in it can be searched already' : 'It is no scan. Its words can be searched already', 'none');
    await drawn(ask, o.bytes, { ...o, locked: !!doc.lock }, async (key, ask) => {
      for (const [k, { page }] of list.entries()) {
        report(k, list.length);
        const got = await read(ask, key, page, frame(pages[page - 1]));
        if (!got) throw said('This PC has no reader for pictures. In the settings of Windows, add a language with “Optical character recognition”, then try again', 'reader');
        if (got.lines.length) out.push({ page, lines: got.lines });
      }
    });
    const words = require('./sheets').searchable(doc, out);
    return { bytes: words ? await save(doc) : null, words, pages: out.length, of: list.length };
  },

  async word(o, { ask, report }) {
    const doc = await load(o, 'copy'), pages = doc.getPages(), seen = new Map(), { word } = require('./word');
    return drawn(ask, o.bytes, { ...o, locked: !!doc.lock }, async (key, ask) => {
      for (const s of scans(doc)) if (!s.words) { const got = await read(ask, key, s.page, frame(pages[s.page - 1])).catch(() => null); if (got?.lines.length) seen.set(s.page, got.lines); }
      return word(doc, { title: o.name.replace(/\.pdf$/i, ''), seen, report, crop: (page, crop) => ask('pdfpage', { key, page, dpi: 180, to: 'png', crop }) });
    });
  },
  /** All levels at once, to compare. @returns [{ level, bytes }] from the largest to the smallest */
  async sizes(o, { ask, report }) {
    const { levels } = require('../toolkit/pdf');
    return { was: o.bytes.length, ...(await levels(o.bytes, o.name, { password: o.password, report, shrink: (p) => ask('shrink', p) })) };
  },
};

module.exports = { JOBS, scans, proof, REFUSED };

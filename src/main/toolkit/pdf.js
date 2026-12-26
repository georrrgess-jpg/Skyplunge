'use strict';
// Changes PDFs: puts them together, takes pages out, turns them, makes them smaller. Bytes go in and bytes come
// out; it runs in ./worker.js, so that a long one never holds Bob up.
const zlib = require('zlib');

let lib = null;
function pdfLib() {
  try {
    return (lib ??= require('pdf-lib/dist/pdf-lib.min.js'));
  } catch {
    throw new Error('the part of me that changes PDFs is missing; install me once more');
  }
}

const said = (message) => Object.assign(new Error(message), { said: true });

async function open(bytes, name = 'that PDF') {
  const { PDFDocument } = pdfLib();
  if (!Buffer.from(bytes.buffer, bytes.byteOffset, Math.min(1024, bytes.byteLength)).includes('%PDF-')) throw said(`“${name}” is not a real PDF inside`);
  let doc;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false, parseSpeed: 1500 });
    doc.getPageCount();
  } catch (e) {
    throw said(/encrypted/i.test(e.message) ? `“${name}” is protected with a password, so its pages can’t be changed` : `“${name}” is damaged, so I can’t read it`);
  }
  if (!doc.getPageCount()) throw said(`“${name}” has no pages`);
  return doc;
}

/** Throws out what no page needs any more. Without it, a page that was taken out would still be in the file, for anybody who looks. */
function sweep(doc) {
  const { PDFRef, PDFDict, PDFArray, PDFStream, PDFName } = pdfLib(), { context } = doc;
  const pages = new Set(doc.getPages().map((p) => p.ref.tag));
  // A link to a page that is not in here any more would keep that page alive.
  const gone = (dest) => {
    const to = dest instanceof PDFArray && dest.size() ? dest.get(0) : null;
    return to instanceof PDFRef && !pages.has(to.tag);
  };
  for (const p of doc.getPages()) {
    const notes = p.node.Annots();
    for (let i = (notes?.size() || 0) - 1; i >= 0; i--) {
      const a = notes.lookup(i);
      if (!(a instanceof PDFDict)) continue;
      const act = a.lookup(PDFName.of('A')), dest = a.lookup(PDFName.of('Dest'));
      if (gone(dest) || (act instanceof PDFDict && gone(act.lookup(PDFName.of('D'))))) notes.remove(i);
      else if (a.get(PDFName.of('P')) instanceof PDFRef) a.set(PDFName.of('P'), p.ref);
    }
    p.node.delete(PDFName.of('B')); // threads through the whole document
    p.node.delete(PDFName.of('StructParents'));
  }
  const seen = new Set(), next = [context.trailerInfo.Root, context.trailerInfo.Info, context.trailerInfo.ID].filter(Boolean);
  while (next.length) {
    const it = next.pop();
    if (it instanceof PDFRef) {
      if (seen.has(it.tag)) continue;
      seen.add(it.tag);
      const there = context.lookup(it);
      if (there) next.push(there);
    } else if (it instanceof PDFStream) next.push(it.dict);
    else if (it instanceof PDFDict) next.push(...it.values());
    else if (it instanceof PDFArray) next.push(...it.asArray());
  }
  for (const [ref] of context.enumerateIndirectObjects()) if (!seen.has(ref.tag)) context.delete(ref);
}

const save = async (doc) => doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false, objectsPerTick: Infinity });

/** A new document with these pages of an old one. @param order numbers from 1 */
async function pick(doc, order) {
  const { PDFDocument } = pdfLib(), out = await PDFDocument.create({ updateMetadata: false });
  for (const p of await out.copyPages(doc, order.map((n) => n - 1))) out.addPage(p);
  const title = doc.getTitle(), author = doc.getAuthor();
  if (title) out.setTitle(title);
  if (author) out.setAuthor(author);
  sweep(out);
  return save(out);
}

const WIDE = 595.28; // points, as wide as a sheet of A4

/**
 * Several to one, in this order.
 * @param list [{ name, kind: 'pdf' | 'jpg' | 'png', bytes }]
 * @param paper 'a4' | 'letter' puts pictures on such a sheet with a margin; without it the page is as the picture is
 */
async function merge(list, { paper = '', report = () => {} } = {}) {
  // As in pick(), identical pages should not produce a different file solely
  // because the export ran a second later.
  const { PDFDocument } = pdfLib(), out = await PDFDocument.create({ updateMetadata: false });
  let pages = 0;
  for (const [i, f] of list.entries()) {
    report(i, list.length);
    if (f.kind === 'pdf') {
      const doc = await open(f.bytes, f.name);
      for (const p of await out.copyPages(doc, doc.getPageIndices())) out.addPage(p);
      if (!i && doc.getTitle()) out.setTitle(doc.getTitle());
      pages += doc.getPageCount();
      continue;
    }
    const img = await (f.kind === 'png' ? out.embedPng(f.bytes) : out.embedJpg(f.bytes)).catch(() => {
      throw said(`“${f.name}” is damaged, so I can’t put it in`);
    });
    const lying = img.width > img.height, size = { a4: [595.28, 841.89], letter: [612, 792] }[paper];
    const [w, h] = size ? (lying ? [size[1], size[0]] : size) : lying ? [(WIDE * img.width) / img.height, WIDE] : [WIDE, (WIDE * img.height) / img.width];
    const page = out.addPage([w, Math.min(14400, h)]), edge = size ? 28 : 0, k = Math.min((w - edge * 2) / img.width, (page.getHeight() - edge * 2) / img.height);
    page.drawImage(img, { x: (w - img.width * k) / 2, y: (page.getHeight() - img.height * k) / 2, width: img.width * k, height: img.height * k });
    pages++;
  }
  sweep(out);
  return { bytes: await save(out), pages };
}

/** Turns pages by so many degrees, clockwise. The document stays as it is otherwise. */
async function turn(doc, list, by) {
  const { degrees } = pdfLib(), pages = doc.getPages();
  for (const n of new Set(list)) pages[n - 1].setRotation(degrees((((pages[n - 1].getRotation().angle + by) % 360) + 360) % 360));
  return save(doc);
}

// --- smaller --------------------------------------------------------------------------------------
const FEW = 24 << 10; // a picture this small is left as it is

/** The rows of a picture that was packed the way of a PNG, each with a filter of its own. */
function unfilter(raw, wide, high, n) {
  const line = wide * n, out = Buffer.alloc(line * high);
  if (raw.length < (line + 1) * high) return null;
  for (let y = 0; y < high; y++) {
    const how = raw[y * (line + 1)], at = y * (line + 1) + 1, to = y * line;
    for (let x = 0; x < line; x++) {
      const a = x >= n ? out[to + x - n] : 0, b = y ? out[to + x - line] : 0, c = x >= n && y ? out[to + x - line - n] : 0;
      let add = 0;
      if (how === 1) add = a;
      else if (how === 2) add = b;
      else if (how === 3) add = (a + b) >> 1;
      else if (how === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (how) return null;
      out[to + x] = raw[at + x] + add;
    }
  }
  return out;
}

/** The pictures in it that can be made smaller: [{ ref, bytes, kind: 'jpg' | 'raw', w, h, n }] */
function pictures(doc) {
  const { PDFName, PDFRawStream, PDFNumber, PDFArray, PDFDict, PDFStream } = pdfLib(), { context } = doc, out = [];
  const N = (d, k) => { const v = d.lookup(PDFName.of(k)); return v instanceof PDFNumber ? v.asNumber() : 0; };
  /** How many colours a dot has; 0 for the kinds that would come out in wrong ones. */
  const colours = (v) => {
    if (v === PDFName.of('DeviceRGB') || v === PDFName.of('CalRGB')) return 3;
    if (v === PDFName.of('DeviceGray') || v === PDFName.of('CalGray')) return 1;
    if (!(v instanceof PDFArray) || !v.size()) return 0;
    const kind = v.lookup(0), more = v.size() > 1 ? v.lookup(1) : null;
    if (kind === PDFName.of('ICCBased') && more instanceof PDFStream) return [1, 3].includes(N(more.dict, 'N')) ? N(more.dict, 'N') : 0;
    return kind === PDFName.of('CalRGB') ? 3 : kind === PDFName.of('CalGray') ? 1 : 0;
  };
  for (const [ref, o] of context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream) || o.dict.lookup(PDFName.of('Subtype')) !== PDFName.of('Image') || o.contents.length < FEW) continue;
    const { dict } = o, w = N(dict, 'Width'), h = N(dict, 'Height'), n = colours(dict.lookup(PDFName.of('ColorSpace')));
    if (!n || w < 32 || h < 32 || N(dict, 'BitsPerComponent') !== 8 || ['Mask', 'Decode', 'ImageMask'].some((k) => dict.has(PDFName.of(k)))) continue;
    let filter = dict.lookup(PDFName.of('Filter'));
    if (filter instanceof PDFArray) filter = filter.size() === 1 ? filter.lookup(0) : null;
    if (filter === PDFName.of('DCTDecode')) out.push({ ref, bytes: o.contents, kind: 'jpg', w, h, n });
    else if (filter === PDFName.of('FlateDecode') && w * h < 60e6) {
      let how = dict.lookup(PDFName.of('DecodeParms'));
      if (how instanceof PDFArray) how = how.size() ? how.lookup(0) : null;
      const guess = how instanceof PDFDict ? N(how, 'Predictor') : 1;
      try {
        const raw = zlib.inflateSync(o.contents, { maxOutputLength: (w * n + 1) * h + 1024 });
        const rows = guess >= 10 ? unfilter(raw, w, h, n) : guess <= 1 ? raw : null;
        if (rows && rows.length >= w * h * n) out.push({ ref, bytes: rows.subarray(0, w * h * n), kind: 'raw', w, h, n, was: o.contents.length });
      } catch {} // it stays as it is
    }
  }
  return out;
}

/** Puts a smaller JPG where a picture was. */
function swap(doc, { ref }, { bytes, w, h }) {
  const { PDFName, PDFNumber, PDFRawStream } = pdfLib(), { context } = doc, dict = context.lookup(ref).dict.clone(context);
  for (const k of ['DecodeParms', 'Length', 'Intent']) dict.delete(PDFName.of(k));
  for (const [k, v] of [['Filter', PDFName.of('DCTDecode')], ['ColorSpace', PDFName.of('DeviceRGB')], ['Width', PDFNumber.of(w)], ['Height', PDFNumber.of(h)], ['BitsPerComponent', PDFNumber.of(8)]]) dict.set(PDFName.of(k), v);
  context.assign(ref, PDFRawStream.of(dict, new Uint8Array(bytes)));
}

const LEVELS = [{ most: 1700, quality: 0.72 }, { most: 1250, quality: 0.58 }, { most: 900, quality: 0.42 }];

/**
 * Smaller pictures, and nothing kept twice; the words stay words.
 * @param shrink ({ bytes, kind, w, h, n, most, quality }) => { bytes, w, h } from the darkroom
 * @param under so many bytes, or 0 for as small as it goes while it still looks good
 */
async function smaller(bytes, name, { under = 0, shrink, report = () => {} }) {
  let best = null;
  for (const [i, level] of LEVELS.entries()) {
    const doc = await open(bytes, name), list = pictures(doc);
    for (const [k, p] of list.entries()) {
      report(k, list.length);
      const got = await shrink({ bytes: p.bytes, kind: p.kind, w: p.w, h: p.h, n: p.n, ...level }).catch(() => null);
      if (got && got.bytes.length < (p.was || p.bytes.length) * 0.92) swap(doc, p, got);
    }
    sweep(doc);
    const now = await save(doc);
    if (!best || now.length < best.length) best = now;
    if (!under || best.length <= under || !list.length || i === LEVELS.length - 1) return { bytes: best, pictures: list.length, reached: !under || best.length <= under };
  }
}

/**
 * Writes on the pages: their number at the bottom, or a word across each of them.
 * @param list numbers of pages  @param across the word, or '' for the numbers
 */
async function stamp(doc, list, across = '') {
  const { StandardFonts, rgb, degrees } = pdfLib(), font = await doc.embedFont(across ? StandardFonts.HelveticaBold : StandardFonts.Helvetica), all = doc.getPages(), grey = rgb(0.45, 0.45, 0.47);
  for (const n of list) {
    const page = all[n - 1], { x, y, width, height } = page.getCropBox(), turned = ((page.getRotation().angle % 360) + 360) % 360, [w, h] = turned % 180 ? [height, width] : [width, height];
    /** From where it is seen to where it is on a page that is shown turned. */
    const at = (a, b) => ({ 0: [a, b], 90: [width - b, a], 180: [width - a, height - b], 270: [b, height - a] })[turned] || [a, b];
    const put = (text, a, b, size, lean, opacity) => {
      const [px, py] = at(a, b);
      page.drawText(text, { x: x + px, y: y + py, size, font, color: grey, opacity, rotate: degrees(lean + turned) });
    };
    try {
      if (!across) {
        const text = String(n), size = 10;
        put(text, (w - font.widthOfTextAtSize(text, size)) / 2, Math.max(14, h * 0.028), size, 0, 1);
      } else {
        const lean = Math.atan2(h, w), size = Math.min(140, (Math.hypot(w, h) * 0.68) / font.widthOfTextAtSize(across, 1)), half = font.widthOfTextAtSize(across, size) / 2, up = size * 0.36;
        put(across, w / 2 - half * Math.cos(lean) + up * Math.sin(lean), h / 2 - half * Math.sin(lean) - up * Math.cos(lean), size, (lean * 180) / Math.PI, 0.2);
      }
    } catch (e) {
      throw /encode/i.test(e.message) ? said('I can only write Latin letters on a PDF') : e;
    }
  }
  return save(doc);
}

module.exports = { stamp, open, pick, merge, turn, smaller, pictures, unfilter, pdfLib };

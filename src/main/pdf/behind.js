'use strict';
// What stands behind what is shown, and what nobody sees until a word is copied or read aloud: the texts that a program puts
// round letters and pictures, remarks between two orders, the place and the camera in a photo, and names inside the file.
// Taken out of every page, form and pattern, also where no letter was changed.
const { pdfLib } = require('./open');
const { N, I, contentsOf, Walker, every, doubts } = require('./walk');
const { flows } = require('./lines');
const { read, Name, Text } = require('./content');
const { plain, waysOf, unpack } = require('./filters');

/** How a field or a note can look, each way of it. @returns [[the list it stands in, its name there, the stream, whether that is what one sees now]] */
function* ways(doc) {
  const { PDFDict, PDFRawStream } = pdfLib();
  for (const d of dictsOf(doc.context)) {
    const look = d.lookup(N('AP'));
    if (!(look instanceof PDFDict)) continue;
    const off = (d.lookup(N('F'))?.asNumber?.() || 0) & (2 | 32); // it is on the page, and hidden there
    for (const k of look.keys()) {
      const v = look.lookup(k), now = k === N('N') && !off;
      if (v instanceof PDFRawStream) yield [look, k, v, now];
      else if (v instanceof PDFDict) for (const s of v.keys()) if (v.lookup(s) instanceof PDFRawStream) yield [v, s, v.lookup(s), now && s === d.lookup(N('AS'))];
    }
  }
}
/**
 * What is written in orders that are no page, by the types they use: there a letter may be any number.
 * @param walker the same one for a whole file  @returns { texts, blind }, `blind` when something is in it that cannot be read
 */
function decoded(doc, stream, walker) {
  const { PDFDict } = pdfLib(), form = doc.catalog.lookup(N('AcroForm'));
  walker.budget = 1e6;
  try {
    const node = walker.stream(plain(stream), stream.dict.lookup(N('Resources')) || (form instanceof PDFDict && form.lookup(N('DR'))) || doc.context.obj({}), I, null, 1), list = [...every(node, 'glyphs', { mask: true })];
    const dumb = list.filter((g) => (!g.text && !g.space) || (g.font.guess && g.text.trim())).length;
    return { texts: list.length ? flows(list).map((f) => f.text) : [], blind: dumb > 2 || doubts(node).length > 0 || !every(node, 'images', { mask: true }).next().done };
  } catch {
    return { texts: [], blind: true };
  }
}
/**
 * How a field would look in another state, such as ticked: nobody sees it, so nobody can mark it. Where the words stand in it, or where
 * nobody can tell, it looks like nothing from now on.
 * @returns how many
 */
function looks(doc, has) {
  const { context } = doc, all = [...ways(doc)], seen = new Set(all.filter((w) => w[3]).map((w) => w[2])), walker = new Walker(doc), told = new Map();
  let many = 0;
  for (const [list, name, stream] of all) {
    if (seen.has(stream)) continue;
    if (!told.has(stream)) { const { texts, blind } = decoded(doc, stream, walker); told.set(stream, blind || [...texts, ...written(plain(stream))].some(has)); }
    if (!told.get(stream)) continue;
    list.set(name, context.register(context.flateStream('', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 1, 1] })));
    many++;
  }
  return many;
}

/** Every stream that holds orders and is no page: forms, patterns, letters that are drawn. */
function* sheets(context) {
  const { PDFDict, PDFRawStream } = pdfLib(), seen = new Set();
  const one = function* (s, ref) { if (s instanceof PDFRawStream && !seen.has(s)) { seen.add(s); yield [s, ref]; } };
  for (const [ref, o] of context.enumerateIndirectObjects()) {
    if (o instanceof PDFRawStream) {
      const kind = o.dict.lookup(N('Subtype'));
      if (kind === N('Form') || o.dict.lookup(N('PatternType'))?.asNumber?.() === 1 || (o.dict.has(N('BBox')) && !o.dict.has(N('ShadingType')) && kind !== N('Image'))) yield* one(o, ref);
    } else if (o instanceof PDFDict && o.lookup(N('CharProcs')) instanceof PDFDict) for (const k of o.lookup(N('CharProcs')).keys()) yield* one(o.lookup(N('CharProcs')).lookup(k), ref);
  }
  // Some programs forget to say what these are.
  for (const d of dictsOf(context)) if (d.has(N('AP'))) {
    const look = d.lookup(N('AP'));
    for (const v of look instanceof PDFDict ? look.values().map((x) => context.lookup(x)) : []) for (const s of v instanceof PDFDict ? v.values().map((x) => context.lookup(x)) : [v]) yield* one(s);
  }
}

const LABEL = new Set(['BMC', 'BDC', 'MP', 'DP']);
/** The orders without the texts round them. Only what switches a layer on or off keeps its name. @returns Buffer, or null when it can stay */
function bare(bytes, always = false) {
  if (!always && !/\b(?:BMC|BDC|MP|DP)\b/.test(bytes.latin1Slice(0, bytes.length))) return null;
  const { ops, hurt } = read(bytes);
  if (hurt) return null; // whoever blacks out makes a picture of such a page, see ./erase.js
  const parts = [], end = Buffer.from('\n');
  let some = always;
  for (const o of ops) {
    if (LABEL.has(o.op) && !(o.op === 'BDC' && o.args[0] instanceof Name && o.args[0].name === 'OC' && o.args[1] instanceof Name)) {
      some = true;
      if (/^B/.test(o.op)) parts.push(Buffer.from('/Span BMC\n'));
    } else parts.push(bytes.subarray(o.start, o.end), end);
  }
  return some ? Buffer.concat(parts) : null;
}

/** @param always also takes out remarks, for which every page is written anew */
function labels(doc, { always = false } = {}) {
  const { PDFDict } = pdfLib(), { context } = doc;
  for (const page of doc.getPages()) {
    const { bytes, hurt } = contentsOf(page), got = !hurt && bare(bytes, always);
    if (got) page.node.set(N('Contents'), context.register(context.flateStream(new Uint8Array(got))));
  }
  for (const [s] of sheets(context)) {
    let b;
    try { b = plain(s); } catch { continue; }
    const got = bare(b, always);
    if (!got) continue;
    s.contents = new Uint8Array(require('zlib').deflateSync(got));
    for (const k of ['F', 'DP', 'DecodeParms']) s.dict.delete(N(k));
    s.dict.set(N('Filter'), N('FlateDecode'));
  }
  // The lists that such texts stand in when they are not in the orders themselves. Layers stay.
  for (const d of dictsOf(context)) {
    const list = d.lookup(N('Properties'));
    if (!(list instanceof PDFDict)) continue;
    for (const k of list.keys()) { const v = list.lookup(k), type = v instanceof PDFDict && v.lookup(N('Type')); if (type !== N('OCG') && type !== N('OCMD')) list.delete(k); }
  }
  // Who has made a layer, and with what.
  for (const d of dictsOf(context)) if (d.lookup(N('Type')) === N('OCG')) { const use = d.lookup(N('Usage')); if (use instanceof PDFDict) for (const k of ['CreatorInfo', 'User']) use.delete(N(k)); }
}
function* dictsOf(context) { for (const [d] of require('./scrub').dicts(context)) yield d; }

/** All that is written in the orders of a stream, as one would put it together: the parts of a word that was moved letter by letter, and the texts round it. */
function written(bytes) {
  const out = [], line = [], deep = (v, to) => { if (v instanceof Text) to.push(v.bytes); else if (Array.isArray(v)) v.forEach((x) => deep(x, to)); else if (v && typeof v === 'object' && !(v instanceof Name)) Object.values(v).forEach((x) => deep(x, to)); else if (v instanceof Name) to.push(Buffer.from(v.name, 'latin1')); };
  const say = (b) => { out.push(b.toString('latin1').replace(/\0/g, '')); if (b[0] === 254 && b[1] === 255) out.push(Buffer.from(b.subarray(2, b.length & ~1)).swap16().toString('utf16le')); else out.push(b.toString('utf8')); };
  for (const { op, args } of read(bytes).ops) {
    if (LABEL.has(op)) { const own = []; args.forEach((a) => deep(a, own)); own.forEach(say); continue; }
    if (!/^(?:Tj|TJ|'|")$/.test(op)) continue;
    const own = [];
    deep(args.at(-1), own);
    line.push(Buffer.concat(own));
  }
  if (line.length) say(Buffer.concat(line)), say(Buffer.concat(line.flatMap((b) => [b, Buffer.from(' ')])));
  return out;
}

// --- photos -----------------------------------------------------------------------------------------------------------
/** A JPEG without what the camera and other programs wrote into it. The picture itself is not packed anew. @returns Buffer, or null when nothing is in it */
function photo(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const keep = [b.subarray(0, 2)];
  let i = 2, some = false;
  while (i + 3 < b.length) {
    if (b[i] !== 0xff) return null; // not as it should be; better leave it than break it
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m === 0xd9) { keep.push(b.subarray(i, i + 2)); if (i + 2 < b.length) some = true; return some ? Buffer.concat(keep) : null; }
    const size = b.readUInt16BE(i + 2), to = i + 2 + size, tag = b.latin1Slice(i + 4, i + 16);
    if (size < 2 || to > b.length) return null;
    // What a reader needs: the size of a point, the colors, and how they are mixed.
    const needed = m === 0xe0 ? /^JFIF\0/.test(tag) : m === 0xe2 ? /^ICC_PROFILE\0/.test(tag) : m === 0xee ? /^Adobe/.test(tag) : !(m === 0xfe || (m >= 0xe0 && m <= 0xef));
    if (needed) keep.push(b.subarray(i, to)); else some = true;
    i = to;
    if (m !== 0xda) continue;
    let k = i;
    while (k + 1 < b.length && !(b[k] === 0xff && b[k + 1] !== 0 && b[k + 1] !== 0xff && !(b[k + 1] >= 0xd0 && b[k + 1] <= 0xd7))) k++;
    if (k + 1 >= b.length) k = b.length;
    keep.push(b.subarray(i, k));
    i = k;
  }
  return some ? Buffer.concat(keep) : null;
}
/** The same for JPEG 2000, which is put together from boxes. */
function photo2(b) {
  if (b.length < 12 || b.latin1Slice(4, 8) !== 'jP  ') return null;
  const keep = [];
  let some = false;
  for (let i = 0; i + 8 <= b.length;) {
    let size = b.readUInt32BE(i), head = 8;
    const kind = b.latin1Slice(i + 4, i + 8);
    if (size === 1 && i + 16 <= b.length) { size = Number(b.readBigUInt64BE(i + 8)); head = 16; } else if (size === 0) size = b.length - i;
    if (size < head || i + size > b.length) return null;
    if (['jP  ', 'ftyp', 'jp2h', 'jp2c', 'jpch', 'jplh'].includes(kind)) keep.push(b.subarray(i, i + size)); else some = true;
    i += size;
  }
  return some ? Buffer.concat(keep) : null;
}
/** Takes place, camera, owner and small previews out of the photos in it. @returns how many had some */
function photos(doc) {
  const { PDFRawStream } = pdfLib();
  let many = 0;
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream)) continue;
    const ways = waysOf(o.dict), last = ways.at(-1)?.name;
    if (last !== 'DCTDecode' && last !== 'JPXDecode') continue;
    let got = null;
    try { const { bytes } = unpack(o); got = (last === 'DCTDecode' ? photo : photo2)(bytes); } catch {}
    if (!got) continue;
    const parms = ways.at(-1).parms;
    o.contents = new Uint8Array(got);
    for (const k of ['F', 'DP', 'DecodeParms']) o.dict.delete(N(k));
    o.dict.set(N('Filter'), N(last));
    if (parms) o.dict.set(N('DecodeParms'), parms);
    many++;
  }
  return many;
}

// --- names ------------------------------------------------------------------------------------------------------------
/** The names that somebody can give in a file: of a place in it, and of the ways a field can stand. @returns [[dict, key, isKey]] */
function* called(doc) {
  const { PDFDict, PDFName } = pdfLib(), places = doc.catalog.lookup(N('Dests'));
  if (places instanceof PDFDict) for (const k of places.keys()) yield [places, k, true];
  for (const d of dictsOf(doc.context)) {
    for (const k of ['D', 'Dest', 'AS', 'V', 'DV']) if (d.lookup(N(k)) instanceof PDFName) yield [d, N(k), false];
    const look = d.lookup(N('AP'));
    if (look instanceof PDFDict) for (const k of look.keys()) { const v = look.lookup(k); if (v instanceof PDFDict) for (const s of v.keys()) yield [v, s, true]; }
  }
}
/** Gives them another name where a text stands in them that shall be gone, the same one everywhere. @returns how many */
function rename(doc, has) {
  const fresh = new Map(), other = (n) => { if (!fresh.has(n)) fresh.set(n, N(`Bob${fresh.size + 1}`)); return fresh.get(n); };
  for (const [d, k, key] of [...called(doc)]) {
    const n = key ? k : d.lookup(k);
    if (!has(n.decodeText())) continue;
    if (key) { const v = d.get(k); d.delete(k); d.set(other(n), v); } else d.set(k, other(n));
  }
  return fresh.size;
}

module.exports = { ways, looks, decoded, labels, bare, written, sheets, photos, photo, photo2, rename, called };

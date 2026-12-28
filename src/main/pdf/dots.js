'use strict';
// The points of a picture inside a PDF, to wipe a part of them out for good. What is packed as bare points is changed right
// there and nothing else of it moves; what is a JPEG or a fax goes through the hidden page, which can read all of them.
const zlib = require('zlib');
const { pdfLib } = require('./open');
const { unpack } = require('./filters');

const N = (s) => pdfLib().PDFName.of(s);
const LARGEST = 110e6;

/** How many numbers a point has, 0 when that is not known. */
function perPoint(cs) {
  const { PDFName, PDFArray, PDFStream } = pdfLib();
  const name = (v) => (v instanceof PDFName ? v.decodeText() : ''), one = { DeviceGray: 1, CalGray: 1, G: 1, DeviceRGB: 3, CalRGB: 3, RGB: 3, Lab: 3, DeviceCMYK: 4, CMYK: 4, Indexed: 1, I: 1, Separation: 1, Pattern: 0 };
  if (cs instanceof PDFName) return one[name(cs)] || 0;
  if (!(cs instanceof PDFArray) || !cs.size()) return 0;
  const kind = name(cs.lookup(0));
  if (kind === 'ICCBased') { const p = cs.lookup(1); return p instanceof PDFStream ? p.dict.lookup(N('N'))?.asNumber?.() || 0 : 0; }
  if (kind === 'DeviceN') return cs.lookup(1)?.size?.() || 0;
  return one[kind] || 0;
}
/** @returns { w, h, bits, per, mask, left } */
function about(dict) {
  const { PDFBool } = pdfLib(), n = (k) => dict.lookup(N(k))?.asNumber?.() || 0, m = dict.lookup(N('ImageMask')), mask = m instanceof PDFBool && m.asBoolean();
  return { w: n('Width'), h: n('Height'), bits: mask ? 1 : n('BitsPerComponent') || 8, per: mask ? 1 : perPoint(dict.lookup(N('ColorSpace'))), mask };
}

/** Calls back with each row and the points from..to of it that lie in one of the shapes. The shapes are convex. */
function rows(polys, w, h, fn) {
  for (const p of polys) {
    const ys = p.map((q) => q[1]), top = Math.max(0, Math.floor(Math.min(...ys))), end = Math.min(h - 1, Math.ceil(Math.max(...ys)) - 1);
    for (let y = top; y <= end; y++) {
      let a = Infinity, b = -Infinity;
      // Where the edges are between the top and the foot of this row of points.
      for (let i = 0; i < p.length; i++) {
        const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length];
        for (const v of [y, y + 1]) if ((y0 - v) * (y1 - v) <= 0 && y0 !== y1) { const x = x0 + ((x1 - x0) * (v - y0)) / (y1 - y0); (a = Math.min(a, x)), (b = Math.max(b, x)); }
        if (y0 >= y && y0 <= y + 1) (a = Math.min(a, x0)), (b = Math.max(b, x0));
      }
      const from = Math.max(0, Math.floor(a)), to = Math.min(w - 1, Math.ceil(b) - 1);
      if (from <= to) fn(y, from, to);
    }
  }
}

/** Sets points of a bare picture to one value. */
function blot(bytes, { w, h, bits, per }, polys, value = 0) {
  const row = Math.ceil((w * bits * per) / 8), size = bits * per;
  rows(polys, w, h, (y, from, to) => {
    const at = y * row;
    if (size >= 8) return void bytes.fill(value ? 255 : 0, at + (from * size) / 8, at + ((to + 1) * size) / 8);
    for (let b = from * size; b < (to + 1) * size; b++) value ? (bytes[at + (b >> 3)] |= 128 >> (b & 7)) : (bytes[at + (b >> 3)] &= ~(128 >> (b & 7)));
  });
  return bytes;
}
/** Whether all points in the shapes are the same. */
function blank(bytes, { w, h, bits, per }, polys) {
  const row = Math.ceil((w * bits * per) / 8), size = bits * per;
  let first = null, same = true;
  rows(polys, w, h, (y, from, to) => {
    for (let x = from; same && x <= to; x++) {
      let v = 0;
      if (size >= 8) for (let k = 0; k < size / 8; k++) v = v * 257 + (bytes[y * row + (x * size) / 8 + k] ?? 0);
      else for (let k = 0; k < size; k++) v = v * 2 + ((bytes[y * row + ((x * size + k) >> 3)] >> (7 - ((x * size + k) & 7))) & 1);
      if (first === null) first = v;
      else if (v !== first) same = false;
    }
  });
  return same;
}

/** A PDF with nothing but this picture on it, one point for each point, for the page that can draw them all. */
async function alone(context, stream) {
  const { PDFDocument, PDFObjectCopier, PDFName } = pdfLib(), doc = await PDFDocument.create({ updateMetadata: false }), { w, h, mask } = about(stream.dict);
  const copy = PDFObjectCopier.for(context, doc.context).copy(stream);
  for (const k of ['SMask', 'Mask', 'Metadata', 'Alternates', 'OC', 'SMaskInData', 'Interpolate']) copy.dict.delete(PDFName.of(k));
  if (mask) copy.dict.delete(PDFName.of('Decode'));
  const page = doc.addPage([w, h]), ref = doc.context.register(copy);
  page.node.set(PDFName.of('Resources'), doc.context.obj({ XObject: { I: ref } }));
  page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.stream(`q ${w} 0 0 ${h} 0 0 cm /I Do Q`)));
  return doc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false });
}

/**
 * A picture with these shapes wiped out.
 * @param polys corners in points of the picture, from its top left  @param ask(name, args) the hidden page
 * @param value what is put there, for masks
 * @returns a new stream, or throws when it can't be done
 */
async function wipe(context, stream, polys, ask, { value = 0 } = {}) {
  const { PDFName, PDFNumber, PDFRawStream } = pdfLib(), a = about(stream.dict), { bytes, left } = unpack(stream), dict = stream.dict.clone(context);
  if (!(a.w > 0 && a.h > 0) || a.w * a.h > LARGEST) throw new Error('a picture is too large');
  const set = (o) => { for (const [k, v] of Object.entries(o)) v === null ? dict.delete(PDFName.of(k)) : dict.set(PDFName.of(k), v); };
  set({ Metadata: null, Alternates: null, OPI: null, Measure: null, PtData: null });
  if (!left) {
    if (!a.per) throw new Error('a picture has unusual colors');
    const need = Math.ceil((a.w * a.bits * a.per) / 8) * a.h, raw = Buffer.alloc(need, 0);
    bytes.copy(raw, 0, 0, need);
    blot(raw, a, polys, value);
    set({ Filter: PDFName.of('FlateDecode'), DecodeParms: null, F: null, DP: null });
    return PDFRawStream.of(dict, new Uint8Array(zlib.deflateSync(raw)));
  }
  const plain = a.per === 1 && !/Indexed/.test(String(stream.dict.lookup(N('ColorSpace')) || '')), two = a.mask || (a.bits === 1 && plain && /CCITT|JBIG2/.test(left)), to = two ? 'bits' : left === 'DCTDecode' || left === 'JPXDecode' ? 'jpg' : 'gray';
  const got = await ask('pdfdots', { bytes: await alone(context, stream), w: a.w, h: a.h, black: polys, to, light: !!value });
  set({ Filter: PDFName.of(to === 'jpg' ? 'DCTDecode' : 'FlateDecode'), DecodeParms: null, F: null, DP: null, Decode: null, SMaskInData: null, Intent: null,
    ...(two ? { BitsPerComponent: PDFNumber.of(1), ...(a.mask ? {} : { ColorSpace: PDFName.of('DeviceGray') }) } : { BitsPerComponent: PDFNumber.of(8), ColorSpace: PDFName.of(to === 'jpg' ? 'DeviceRGB' : 'DeviceGray') }) });
  return PDFRawStream.of(dict, new Uint8Array(to === 'jpg' ? got.bytes : zlib.deflateSync(got.bytes)));
}
/** Whether nothing is to be seen in these shapes of a picture. */
async function wiped(context, stream, polys, ask) {
  const a = about(stream.dict), { bytes, left } = unpack(stream);
  if (!left) return !!a.per && blank(bytes, a, polys);
  return !!(await ask('pdfdots', { bytes: await alone(context, stream), w: a.w, h: a.h, look: polys })).blank;
}

module.exports = { wipe, wiped, about, blot, blank, alone, rows };

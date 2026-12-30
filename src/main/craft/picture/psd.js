'use strict';
// Writes a layered Photoshop file (PSD), as Adobe's file format specification describes it, which Photoshop, GIMP, Photopea,
// Affinity and Krita open: layers of pixels with their names, places, blend modes, opacity and visibility, and the whole picture for
// programs that only show it.
const BLEND = {
  normal: 'norm', multiply: 'mul ', screen: 'scrn', overlay: 'over', darken: 'dark', lighten: 'lite', 'color-dodge': 'div ', 'color-burn': 'idiv', 'hard-light': 'hLit',
  'soft-light': 'sLit', difference: 'diff', exclusion: 'smud', hue: 'hue ', saturation: 'sat ', color: 'colr', luminosity: 'lum ', 'plus-lighter': 'lddg',
};

const u16 = (...n) => { const b = Buffer.alloc(n.length * 2); n.forEach((v, i) => b.writeUInt16BE(v, i * 2)); return b; };
const u32 = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((v, i) => b.writeUInt32BE(v >>> 0, i * 4)); return b; };
const i16 = (n) => { const b = Buffer.alloc(2); b.writeInt16BE(n); return b; };
const i32 = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((v, i) => b.writeInt32BE(v, i * 4)); return b; };
const ascii = (s) => Buffer.from(s, 'latin1');
const sized = (b) => Buffer.concat([u32(b.length), b]);
const even = (b) => (b.length % 2 ? Buffer.concat([b, Buffer.alloc(1)]) : b);

/** PackBits, the packing of runs that every reader of PSD knows. */
function pack(row, out, at) {
  const n = row.length;
  let i = 0;
  while (i < n) {
    let run = 1;
    while (run < 128 && i + run < n && row[i + run] === row[i]) run++;
    if (run > 2) { out[at++] = 257 - run; out[at++] = row[i]; i += run; continue; }
    const from = i;
    while (i < n && i - from < 128 && !(i + 2 < n && row[i] === row[i + 1] && row[i] === row[i + 2])) i++;
    out[at++] = i - from - 1;
    row.copy(out, at, from, i);
    at += i - from;
  }
  return at;
}

/** One channel, packed. @returns { counts: the length of each row, body } */
function channel({ w, h, data }, c, plain) {
  const counts = Buffer.alloc(h * 2), body = Buffer.allocUnsafe(h * (w + Math.ceil(w / 128) + 2)), row = Buffer.allocUnsafe(w);
  let at = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0, p = y * w * 4 + c; x < w; x++, p += 4) row[x] = plain && c < 3 ? over(data[p], data[p - c + 3]) : data[p];
    const to = pack(row, body, at);
    counts.writeUInt16BE(to - at, y * 2);
    at = to;
  }
  return { counts, body: Buffer.from(body.subarray(0, at)) };
}
const over = (v, a) => (a === 255 ? v : Math.round(v * (a / 255) + 255 * (1 - a / 255))); // the whole picture stands on white

function pascal(s) {
  const b = Buffer.from(s.replace(/[^\x20-\x7e]/g, '?').slice(0, 60), 'latin1'), out = Buffer.alloc(Math.ceil((b.length + 1) / 4) * 4);
  out[0] = b.length;
  b.copy(out, 1);
  return out;
}
/** The name as it is really written, for all scripts. */
function unicode(s) {
  const t = Buffer.from(s.slice(0, 200), 'utf16le').swap16(), body = Buffer.concat([u32(t.length / 2), t]), pad = Buffer.alloc((4 - (body.length % 4)) % 4);
  return Buffer.concat([ascii('8BIMluni'), u32(body.length + pad.length), body, pad]);
}

function records(layers) {
  const heads = [], bodies = [];
  for (const l of layers) {
    const { image, x, y } = l, parts = [3, 0, 1, 2].map((c) => channel(image, c));
    heads.push(i32(y, x, y + image.h, x + image.w), u16(4), ...[-1, 0, 1, 2].map((id, i) => Buffer.concat([i16(id), u32(2 + parts[i].counts.length + parts[i].body.length)])));
    const extra = Buffer.concat([u32(0), u32(0), pascal(l.name), unicode(l.name)]);
    heads.push(ascii('8BIM'), ascii(BLEND[l.blend] || 'norm'), Buffer.from([Math.round((l.opacity ?? 1) * 255), 0, l.hidden ? 2 | 8 : 8, 0]), sized(extra));
    for (const p of parts) bodies.push(u16(1), p.counts, p.body);
  }
  return Buffer.concat([...heads, ...bodies]);
}

/**
 * @param o { w, h, dpi, layers: from the bottom up [{ name, x, y, image: { w, h, data: RGBA }, opacity: 0 to 1, blend: as CSS calls it, hidden }], whole: the picture as it looks }
 * @returns the file
 */
function write({ w, h, dpi = 72, layers, whole }) {
  if (w > 30000 || h > 30000) throw new Error('a PSD can’t be larger than 30000 pixels');
  const res = Buffer.alloc(16);
  res.writeUInt32BE(Math.round(dpi * 65536), 0); res.writeUInt16BE(1, 4); res.writeUInt16BE(1, 6);
  res.writeUInt32BE(Math.round(dpi * 65536), 8); res.writeUInt16BE(1, 12); res.writeUInt16BE(1, 14);
  const resources = Buffer.concat([ascii('8BIM'), u16(1005), u16(0), sized(res)]);
  const info = even(Buffer.concat([i16(layers.length), records(layers)]));
  const flat = [0, 1, 2].map((c) => channel(whole, c, true));
  return Buffer.concat([
    ascii('8BPS'), u16(1), Buffer.alloc(6), u16(3), u32(h, w), u16(8, 3), u32(0),
    sized(resources), sized(Buffer.concat([sized(info), u32(0)])),
    u16(1), ...flat.map((p) => p.counts), ...flat.map((p) => p.body),
  ]);
}

module.exports = { write, BLEND };

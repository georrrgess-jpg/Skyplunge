'use strict';
// Reads and writes PNG, for looking at what was rendered and for the layers of a PSD. Only what Chromium and we write
// ourselves: 8 bits, no interlacing.
const zlib = require('zlib');

const HEAD = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** @returns { w, h, data: RGBA } */
function decode(png) {
  if (!png.subarray(0, 8).equals(HEAD)) throw new Error('that is no PNG');
  let w = 0, h = 0, kind = 6;
  const parts = [];
  for (let at = 8; at < png.length;) {
    const n = png.readUInt32BE(at), type = png.toString('latin1', at + 4, at + 8), body = png.subarray(at + 8, at + 8 + n);
    if (type === 'IHDR') {
      w = body.readUInt32BE(0); h = body.readUInt32BE(4); kind = body[9];
      if (body[8] !== 8 || body[12] || ![0, 2, 4, 6].includes(kind)) throw new Error('that kind of PNG is not read here');
    } else if (type === 'IDAT') parts.push(body);
    at += n + 12;
  }
  const c = { 0: 1, 2: 3, 4: 2, 6: 4 }[kind], raw = zlib.inflateSync(Buffer.concat(parts)), line = w * c, px = Buffer.allocUnsafe(line * h);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (line + 1)], from = y * (line + 1) + 1, to = y * line, up = to - line;
    if (!filter) { raw.copy(px, to, from, from + line); continue; }
    for (let x = 0; x < line; x++) {
      const v = raw[from + x], a = x >= c ? px[to + x - c] : 0, b = y ? px[up + x] : 0;
      let add = 0;
      if (filter === 1) add = a;
      else if (filter === 2) add = b;
      else if (filter === 3) add = (a + b) >> 1;
      else {
        const d = x >= c && y ? px[up + x - c] : 0, p = a + b - d, pa = Math.abs(p - a), pb = Math.abs(p - b), pd = Math.abs(p - d);
        add = pa <= pb && pa <= pd ? a : pb <= pd ? b : d;
      }
      px[to + x] = v + add;
    }
  }
  if (c === 4) return { w, h, data: px };
  const data = Buffer.allocUnsafe(w * h * 4);
  for (let i = 0, n = w * h; i < n; i++) {
    const g = c < 3;
    data[i * 4] = px[i * c]; data[i * 4 + 1] = px[i * c + (g ? 0 : 1)]; data[i * 4 + 2] = px[i * c + (g ? 0 : 2)]; data[i * 4 + 3] = c === 2 ? px[i * 2 + 1] : 255;
  }
  return { w, h, data };
}

const crc = (buf) => zlib.crc32(buf) >>> 0;
const chunk = (type, body) => {
  const out = Buffer.alloc(body.length + 12);
  out.writeUInt32BE(body.length, 0);
  out.write(type, 4, 'latin1');
  body.copy(out, 8);
  out.writeUInt32BE(crc(out.subarray(4, body.length + 8)), body.length + 8);
  return out;
};

/** @param dpi written into the file, so that programs show it in its real size on paper */
function encode({ w, h, data }, { dpi = 0 } = {}) {
  const head = Buffer.alloc(13), raw = Buffer.alloc((w * 4 + 1) * h);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  for (let y = 0; y < h; y++) data.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([HEAD, chunk('IHDR', head), ...(dpi ? [chunk('pHYs', phys(dpi))] : []), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}
const phys = (dpi) => { const b = Buffer.alloc(9), n = Math.round(dpi / 0.0254); b.writeUInt32BE(n, 0); b.writeUInt32BE(n, 4); b[8] = 1; return b; };

/** Puts the size on paper into a PNG that is there already, without packing it anew. */
const withDpi = (png, dpi) => Buffer.concat([png.subarray(0, 33), chunk('pHYs', phys(dpi)), png.subarray(33)]);

/** A part of a picture, turned over where asked. */
function cut({ w, data }, x, y, cw, ch, { flipX = false, flipY = false } = {}) {
  const out = Buffer.allocUnsafe(cw * ch * 4);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) data.copy(out, (j * cw + i) * 4, ((y + (flipY ? ch - 1 - j : j)) * w + x + (flipX ? cw - 1 - i : i)) * 4, ((y + (flipY ? ch - 1 - j : j)) * w + x + (flipX ? cw - 1 - i : i)) * 4 + 4);
  return { w: cw, h: ch, data: out };
}

module.exports = { decode, encode, cut, withDpi };

'use strict';
// PNG to shades of grey and back, for the thread that makes pictures easier to read (./worker.js).
// Only what screenshots and the helper write: eight bits, not interlaced. Everything else is null, and is read as it is.
const zlib = require('zlib');

const HEAD = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const PER = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const MOST = 40e6; // pixels

/** @returns { w, h, gray } or null */
function decode(png) {
  const buf = Buffer.from(png.buffer, png.byteOffset, png.length);
  if (buf.length < 45 || !buf.subarray(0, 8).equals(HEAD)) return null;
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20), kind = buf[25], bpp = PER[kind];
  if (buf[24] !== 8 || !bpp || buf[28] || !w || !h || w * h > MOST) return null;
  const parts = [];
  let shades = null;
  for (let at = 33; at + 8 <= buf.length;) {
    const size = buf.readUInt32BE(at), name = buf.toString('latin1', at + 4, at + 8), body = buf.subarray(at + 8, at + 8 + size);
    if (name === 'IDAT') parts.push(body);
    else if (name === 'PLTE') shades = Uint8Array.from({ length: body.length / 3 }, (_, i) => grey(body[i * 3], body[i * 3 + 1], body[i * 3 + 2]));
    else if (name === 'IEND') break;
    at += size + 12;
  }
  const row = w * bpp, raw = zlib.inflateSync(Buffer.concat(parts), { maxOutputLength: (row + 1) * h });
  if (raw.length < (row + 1) * h) return null;
  const gray = new Uint8Array(w * h);
  let above = new Uint8Array(row), line = new Uint8Array(row);
  for (let y = 0, at = 0; y < h; y++) {
    const how = raw[at++];
    if (how === 0) for (let i = 0; i < row; i++) line[i] = raw[at + i];
    else if (how === 1) for (let i = 0; i < row; i++) line[i] = raw[at + i] + (i < bpp ? 0 : line[i - bpp]);
    else if (how === 2) for (let i = 0; i < row; i++) line[i] = raw[at + i] + above[i];
    else if (how === 3) for (let i = 0; i < row; i++) line[i] = raw[at + i] + (((i < bpp ? 0 : line[i - bpp]) + above[i]) >> 1);
    else {
      for (let i = 0; i < row; i++) {
        const a = i < bpp ? 0 : line[i - bpp], b = above[i], c = i < bpp ? 0 : above[i - bpp], pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        line[i] = raw[at + i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
    }
    at += row;
    let o = y * w;
    if (kind === 6) for (let i = 0; i < row; i += 4) gray[o++] = over(grey(line[i], line[i + 1], line[i + 2]), line[i + 3]);
    else if (kind === 2) for (let i = 0; i < row; i += 3) gray[o++] = grey(line[i], line[i + 1], line[i + 2]);
    else if (kind === 4) for (let i = 0; i < row; i += 2) gray[o++] = over(line[i], line[i + 1]);
    else if (kind === 3) for (let i = 0; i < row; i++) gray[o++] = shades?.[line[i]] ?? 0;
    else gray.set(line, o);
    [above, line] = [line, above];
  }
  return { w, h, gray };
}
const grey = (r, g, b) => (r * 77 + g * 150 + b * 29) >> 8;
/** What one can see through lies on white. */
const over = (v, a) => (a === 255 ? v : 255 - (((255 - v) * a) / 255 | 0));

/** Four numbers for each point, as Windows and Chromium keep pictures (blue first), or one. */
function fromRaw(raw, w, h, per = 4) {
  if (raw.length < w * h * per) return null;
  if (per === 1) return { w, h, gray: new Uint8Array(raw.subarray(0, w * h)) };
  const gray = new Uint8Array(w * h);
  for (let i = 0, o = 0; o < gray.length; i += 4) gray[o++] = grey(raw[i + 2], raw[i + 1], raw[i]);
  return { w, h, gray };
}

const chunk = (name, body) => {
  const all = Buffer.alloc(body.length + 12);
  all.writeUInt32BE(body.length, 0);
  all.write(name, 4, 'latin1');
  body.copy(all, 8);
  all.writeUInt32BE(zlib.crc32(all.subarray(4, 8 + body.length)), 8 + body.length);
  return all;
};
function encode({ w, h, gray }) {
  const head = Buffer.alloc(13), raw = Buffer.alloc((w + 1) * h);
  head.writeUInt32BE(w, 0), head.writeUInt32BE(h, 4), (head[8] = 8);
  for (let y = 0; y < h; y++) {
    raw[y * (w + 1)] = 0;
    raw.set(gray.subarray(y * w, (y + 1) * w), y * (w + 1) + 1);
  }
  return Buffer.concat([HEAD, chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 1 })), chunk('IEND', Buffer.alloc(0))]);
}

module.exports = { decode, encode, fromRaw };

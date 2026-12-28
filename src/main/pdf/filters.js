'use strict';
// Unpacks what is packed in a PDF, with the ways of putting rows together that pictures use. What only a picture program
// can read (JPEG, fax and the like) is left as it is, and said so.
const zlib = require('zlib');
const { pdfLib } = require('./open');

const N = (s) => pdfLib().PDFName.of(s);
const SHORT = { AHx: 'ASCIIHexDecode', A85: 'ASCII85Decode', LZW: 'LZWDecode', Fl: 'FlateDecode', RL: 'RunLengthDecode', CCF: 'CCITTFaxDecode', DCT: 'DCTDecode' };
const MOST = 1 << 30;

function inflate(b) {
  // A damaged end is common; what came before it still counts.
  const options = { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength: MOST };
  try { return zlib.inflateSync(b, options); } catch (e) {
    try { return zlib.inflateRawSync(b.subarray(2), options); } catch { throw e; }
  }
}
function lzw(b, early) {
  const out = [], table = Array.from({ length: 258 }, (_, i) => (i < 256 ? Buffer.of(i) : null));
  let bits = 0, have = 0, size = 9, last = null, total = 0;
  for (const c of b) {
    bits = ((bits << 8) | c) >>> 0;
    have += 8;
    while (have >= size) {
      const code = (bits >>> (have - size)) & ((1 << size) - 1);
      have -= size;
      bits &= (1 << have) - 1;
      if (code === 256) { table.length = 258; size = 9; last = null; continue; }
      if (code === 257) return Buffer.concat(out);
      const now = code < table.length ? table[code] : last && Buffer.concat([last, last.subarray(0, 1)]);
      if (!now) return Buffer.concat(out);
      out.push(now);
      if ((total += now.length) > MOST) throw new Error('too large');
      if (last && table.length < 4096) table.push(Buffer.concat([last, now.subarray(0, 1)]));
      last = now;
      size = table.length + early >= 2048 ? 12 : table.length + early >= 1024 ? 11 : table.length + early >= 512 ? 10 : 9;
    }
  }
  return Buffer.concat(out);
}
function ascii85(b) {
  const out = [];
  let v = 0, n = 0;
  for (const c of b) {
    if (c === 126) break;
    if (c === 122 && !n) { out.push(0, 0, 0, 0); continue; }
    if (c < 33 || c > 117) continue;
    v = v * 85 + c - 33;
    if (++n === 5) out.push((v / 16777216) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255), (v = n = 0);
  }
  if (n > 1) {
    for (let i = n; i < 5; i++) v = v * 85 + 84;
    out.push(...[(v / 16777216) & 255, (v >>> 16) & 255, (v >>> 8) & 255].slice(0, n - 1));
  }
  return Buffer.from(out);
}
function runs(b) {
  const out = [];
  for (let i = 0; i < b.length && b[i] !== 128;) {
    const n = b[i++];
    if (n < 128) out.push(b.subarray(i, (i += n + 1)));
    else out.push(Buffer.alloc(257 - n, b[i++]));
  }
  return Buffer.concat(out);
}
/** Undoes the difference to the point before or above. */
function unpredict(raw, { kind, colors, bits, columns }) {
  const row = Math.ceil((columns * colors * bits) / 8), per = Math.max(1, (colors * bits) >> 3);
  if (kind === 2) {
    const out = Buffer.from(raw);
    if (bits === 8) for (let y = 0; y + row <= out.length; y += row) for (let x = per; x < row; x++) out[y + x] += out[y + x - per];
    else if (bits === 16) for (let y = 0; y + row <= out.length; y += row) for (let x = per; x + 1 < row; x += 2) out.writeUInt16BE((out.readUInt16BE(y + x) + out.readUInt16BE(y + x - per)) & 65535, y + x);
    else throw new Error('an unusual picture');
    return out;
  }
  const high = Math.ceil(raw.length / (row + 1)), out = Buffer.alloc(high * row);
  for (let y = 0; y < high; y++) {
    const how = raw[y * (row + 1)], from = y * (row + 1) + 1, to = y * row;
    for (let x = 0; x < row && from + x < raw.length; x++) {
      const a = x >= per ? out[to + x - per] : 0, b = y ? out[to + x - row] : 0;
      let add = 0;
      if (how === 1) add = a;
      else if (how === 2) add = b;
      else if (how === 3) add = (a + b) >> 1;
      else if (how === 4) {
        const c = x >= per && y ? out[to + x - row - per] : 0, p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[to + x] = raw[from + x] + add;
    }
  }
  return out;
}

/** The ways it is packed, first to last: [{ name, parms }] */
function waysOf(dict) {
  const { PDFArray, PDFName, PDFDict } = pdfLib(), list = (v) => (v instanceof PDFArray ? Array.from({ length: v.size() }, (_, i) => v.lookup(i)) : v ? [v] : []);
  const parms = list(dict.lookup(N('DecodeParms')) || dict.lookup(N('DP')));
  return list(dict.lookup(N('Filter')) || dict.lookup(N('F'))).filter((f) => f instanceof PDFName).map((f, i) => ({ name: SHORT[f.decodeText()] || f.decodeText(), parms: parms[i] instanceof PDFDict ? parms[i] : null }));
}
/** @returns { bytes, left } where `left` is the first way that is not known here, as DCTDecode */
function unpack(stream) {
  const { PDFNumber, PDFRawStream } = pdfLib();
  if (!(stream instanceof PDFRawStream)) return { bytes: Buffer.from(stream.getUnencodedContents ? stream.getUnencodedContents() : stream.getContents()), left: null };
  const { dict } = stream;
  let bytes = Buffer.from(stream.contents.buffer, stream.contents.byteOffset, stream.contents.byteLength);
  for (const { name, parms } of waysOf(dict)) {
    const n = (k, or) => { const v = parms?.lookup(N(k)); return v instanceof PDFNumber ? v.asNumber() : or; };
    if (name === 'Crypt') continue;
    if (name === 'FlateDecode') bytes = inflate(bytes);
    else if (name === 'LZWDecode') bytes = lzw(bytes, n('EarlyChange', 1));
    else if (name === 'ASCII85Decode') bytes = ascii85(bytes);
    else if (name === 'ASCIIHexDecode') bytes = Buffer.from(bytes.toString('latin1').split('>')[0].replace(/[^0-9a-f]/gi, '').replace(/^(?:..)*.$/, '$&0'), 'hex');
    else if (name === 'RunLengthDecode') bytes = runs(bytes);
    else return { bytes, left: name };
    const kind = n('Predictor', 1);
    if (kind > 1 && /^(?:Flate|LZW)/.test(name)) bytes = unpredict(bytes, { kind, colors: n('Colors', 1), bits: n('BitsPerComponent', 8), columns: n('Columns', 1) });
  }
  return { bytes, left: null };
}
/** All of it, or a mistake. */
function plain(stream) {
  const { bytes, left } = unpack(stream);
  if (left) throw new Error(`${left} is not for text`);
  return bytes;
}

module.exports = { unpack, plain, waysOf };

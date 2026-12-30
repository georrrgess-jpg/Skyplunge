'use strict';
// Reads single files out of a Word, Excel or PowerPoint document, which is a zip archive.
const zlib = require('zlib');

const LARGEST = 80 << 20; // unpacked; more than that is no document but a trap

function open(buf) {
  const damaged = () => new Error('the document is damaged');
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65600); i--) if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('not a document that can be read');
  const entries = new Map();
  let at = buf.readUInt32LE(end + 16);
  for (let n = buf.readUInt16LE(end + 10); n > 0 && at + 46 <= buf.length && buf.readUInt32LE(at) === 0x02014b50; n--) {
    const name = buf.toString('utf8', at + 46, at + 46 + buf.readUInt16LE(at + 28));
    entries.set(name.replace(/\\/g, '/').replace(/^\//, ''), { method: buf.readUInt16LE(at + 10), size: buf.readUInt32LE(at + 20), at: buf.readUInt32LE(at + 42) });
    at += 46 + buf.readUInt16LE(at + 28) + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return {
    names: [...entries.keys()],
    /** @returns the text of one file, '' when it is not there */
    text(name) {
      const e = entries.get(name);
      if (!e) return '';
      if (e.at + 30 > buf.length || buf.readUInt32LE(e.at) !== 0x04034b50) throw damaged();
      const from = e.at + 30 + buf.readUInt16LE(e.at + 26) + buf.readUInt16LE(e.at + 28);
      if (from + e.size > buf.length || (e.method !== 0 && e.method !== 8)) throw damaged(); // half a text is not to pass for a whole one
      const packed = buf.subarray(from, from + e.size);
      return (e.method === 0 ? packed : zlib.inflateRawSync(packed, { maxOutputLength: LARGEST })).toString('utf8');
    },
  };
}

module.exports = { open };

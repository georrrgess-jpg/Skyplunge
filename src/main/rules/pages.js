'use strict';
// Changes a few files inside an Excel workbook, which is a zip archive, and leaves every other one as it
// is, byte for byte: macros, pictures, charts and all that this program knows nothing about.
const zlib = require('zlib');

const LARGEST = 120 << 20;

/** @returns { get(name) text or '', names, with(changes) the whole archive again with these texts in it;
 *  null takes a file out, and a name that was not there is added at the end } */
function book(buf) {
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65600); i--) if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error(buf.length > 8 && buf.readUInt32BE(0) === 0xd0cf11e0 ? 'the sheet has a password or is in the old .xls form' : 'the sheet is damaged');
  const entries = [];
  for (let at = buf.readUInt32LE(end + 16), n = buf.readUInt16LE(end + 10); n > 0; n--) {
    if (at + 46 > buf.length || buf.readUInt32LE(at) !== 0x02014b50) throw new Error('the sheet is damaged');
    const names = buf.readUInt16LE(at + 28), all = 46 + names + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
    const head = Buffer.from(buf.subarray(at, at + all)), from = buf.readUInt32LE(at + 42), size = buf.readUInt32LE(at + 20);
    if (from + 30 > buf.length || buf.readUInt32LE(from) !== 0x04034b50 || size === 0xffffffff) throw new Error('the sheet is damaged');
    const data = from + 30 + buf.readUInt16LE(from + 26) + buf.readUInt16LE(from + 28);
    entries.push({ name: buf.toString('utf8', at + 46, at + 46 + names), head, named: names, method: buf.readUInt16LE(at + 10), data: buf.subarray(data, data + size) });
    at += all;
  }
  const get = (name) => {
    const e = entries.find((x) => x.name === name);
    return e ? (e.method === 0 ? e.data : zlib.inflateRawSync(e.data, { maxOutputLength: LARGEST })).toString('utf8') : '';
  };
  return { names: entries.map((e) => e.name), get, with: (changes) => pack([
    ...entries.filter((e) => changes[e.name] !== null).map((e) => (Object.hasOwn(changes, e.name) ? fresh(e.name, changes[e.name], e.head) : e)),
    ...Object.keys(changes).filter((n) => changes[n] !== null && !entries.some((e) => e.name === n)).map((n) => fresh(n, changes[n])),
  ]) };
}

function fresh(name, text, was) {
  const raw = Buffer.from(text), data = zlib.deflateRawSync(raw), n = Buffer.from(name);
  const head = was ? Buffer.from(was) : Buffer.concat([Buffer.alloc(46), n]);
  if (!was) {
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(20, 6);
    head.writeUInt16LE(0x5a21, 14); // the first of January 2025
    head.writeUInt16LE(n.length, 28);
  }
  head.writeUInt16LE(8, 10);
  head.writeUInt32LE(zlib.crc32(raw), 16);
  head.writeUInt32LE(data.length, 20);
  head.writeUInt32LE(raw.length, 24);
  return { name, head, named: n.length, method: 8, data };
}

function pack(entries) {
  const out = [], index = [];
  let at = 0;
  for (const { head, named, data } of entries) {
    const h = Buffer.from(head);
    h.writeUInt16LE(h.readUInt16LE(8) & ~8, 8); // the sizes stand in front, not behind
    h.writeUInt32LE(at, 42);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    h.copy(local, 4, 6, 28 + 2);
    local.writeUInt16LE(0, 28);
    const piece = [local, h.subarray(46, 46 + named), data];
    out.push(...piece);
    index.push(h);
    at += piece.reduce((s, b) => s + b.length, 0);
  }
  const list = Buffer.concat(index), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...out, list, end]);
}

const make = (files) => pack(Object.entries(files).map(([name, text]) => fresh(name, text)));

module.exports = { book, make };

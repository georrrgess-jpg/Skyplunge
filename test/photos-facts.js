'use strict';
// Writes an invented date and place into a JPEG, as a camera would. For the tests of photo search.

/** The piece of a JPEG in which a camera says when and where. @param when 'YYYY:MM:DD hh:mm:ss' */
function facts({ when = '', lat, lon, model = '' } = {}) {
  const chunks = [];
  let at = 0;
  const data = (b) => { const from = at; chunks.push(b); at += b.length; if (b.length % 2) chunks.push(Buffer.alloc(1)), at++; return from; };
  const text = (s) => Buffer.from(`${s}\0`, 'latin1'), three = (x) => { const b = Buffer.alloc(24), a = Math.abs(x), d = Math.floor(a), m = Math.floor((a - d) * 60), s = Math.round(((a - d) * 60 - m) * 6e5); [[d, 1], [m, 1], [s, 1e4]].forEach(([n, k], i) => (b.writeUInt32LE(n, i * 8), b.writeUInt32LE(k, i * 8 + 4))); return b; };
  const own = [], more = [], gps = [];
  if (model) own.push([0x110, 2, text(model)]);
  if (when) more.push([0x9003, 2, text(when)]);
  if (lat !== undefined) gps.push([1, 2, text(lat < 0 ? 'S' : 'N')], [2, 5, three(lat), 3], [3, 2, text(lon < 0 ? 'W' : 'E')], [4, 5, three(lon), 3]);
  const size = (l) => 2 + l.length * 12 + 4, n = own.length + (more.length ? 1 : 0) + (gps.length ? 1 : 0);
  const first = 8, second = first + 2 + n * 12 + 4, third = second + (more.length ? size(more) : 0), base = third + (gps.length ? size(gps) : 0);
  const dir = (l) => {
    const b = Buffer.alloc(size(l));
    b.writeUInt16LE(l.length, 0);
    l.forEach(([tag, kind, v, many], i) => {
      const o = 2 + i * 12;
      b.writeUInt16LE(tag, o), b.writeUInt16LE(kind, o + 2), b.writeUInt32LE(many || (kind === 4 ? 1 : v.length), o + 4);
      if (kind === 4) b.writeUInt32LE(v, o + 8);
      else if (v.length <= 4) v.copy(b, o + 8);
      else b.writeUInt32LE(base + data(v), o + 8);
    });
    return b;
  };
  if (more.length) own.push([0x8769, 4, second]);
  if (gps.length) own.push([0x8825, 4, third]);
  const table = Buffer.concat([Buffer.from('II*\0\x08\0\0\0', 'latin1'), dir(own), ...(more.length ? [dir(more)] : []), ...(gps.length ? [dir(gps)] : []), ...chunks]);
  const head = Buffer.alloc(4);
  head.writeUInt16BE(0xffe1, 0), head.writeUInt16BE(table.length + 8, 2);
  return Buffer.concat([head, Buffer.from('Exif\0\0', 'latin1'), table]);
}
/** The same JPEG with those facts in it. */
const withFacts = (jpg, about) => Buffer.concat([jpg.subarray(0, 2), facts(about), jpg.subarray(2)]);

module.exports = { facts, withFacts };

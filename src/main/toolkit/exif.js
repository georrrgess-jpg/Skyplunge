'use strict';
// What a photo says about itself: how it was held and when it was taken. A new JPG made from it gets the same
// again, or the pictures of a holiday would lose their dates.

/** The piece of a JPG with these facts, with its place, or null. */
function piece(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let at = 2; at + 4 < b.length && b[at] === 0xff; ) {
    const kind = b[at + 1], size = (b[at + 2] << 8) | b[at + 3];
    if (kind === 0xda || size < 2) return null;
    if (kind === 0xe1 && b.toString('latin1', at + 4, at + 10) === 'Exif\0\0') return { from: at, to: at + 2 + size };
    at += 2 + size;
  }
  return null;
}

/** Where the way it was held is written: [place, little] */
function held(b, { from, to }) {
  const t = from + 10, little = b.toString('latin1', t, t + 2) === 'II', u16 = (o) => (little ? b.readUInt16LE(o) : b.readUInt16BE(o)), u32 = (o) => (little ? b.readUInt32LE(o) : b.readUInt32BE(o));
  const dir = t + u32(t + 4);
  if (dir + 2 > to) return null;
  for (let i = 0, n = u16(dir); i < n && dir + 14 + i * 12 <= to; i++) if (u16(dir + 2 + i * 12) === 0x0112) return [dir + 2 + i * 12 + 8, little, u16(dir + 2 + i * 12 + 8)];
  return null;
}

/** 1 for a photo that is stored the right way up, 2 to 8 for one that has to be turned. */
function orientation(bytes) {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), p = piece(b);
  try {
    return (p && held(b, p)?.[2]) || 1;
  } catch {
    return 1;
  }
}

/** The new JPG with what the old one said about itself, but the right way up. */
function carry(old, made) {
  const a = Buffer.from(old.buffer, old.byteOffset, old.byteLength), b = Buffer.from(made.buffer, made.byteOffset, made.byteLength), p = piece(a);
  if (!p || b[0] !== 0xff || b[1] !== 0xd8 || piece(b)) return b;
  const facts = Buffer.from(a.subarray(p.from, p.to));
  try {
    const at = held(facts, { from: 0, to: facts.length });
    if (at) at[1] ? facts.writeUInt16LE(1, at[0]) : facts.writeUInt16BE(1, at[0]);
  } catch {
    return b;
  }
  return Buffer.concat([b.subarray(0, 2), facts, b.subarray(2)]);
}

module.exports = { orientation, carry, piece };

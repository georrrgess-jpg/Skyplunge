'use strict';
// When a photo was taken, from the notes that cameras leave in it (EXIF).
const fs = require('fs');

const PHOTO = /\.(?:jpe?g|jpe|heic|heif|avif|tiff?|webp|dng|cr2|nef|arw)$/i;
const FIRST = 256 << 10; // the notes are near the beginning

/** @returns the time in these bytes, or null */
function readTaken(b) {
  const t = notes(b, 0); // a TIFF begins with them
  if (t) return t;
  for (let mark = -1; (mark = b.indexOf('Exif\0\0', mark + 1, 'latin1')) >= 0; ) { // a HEIC says the word more than once
    const found = notes(b, mark + 6);
    if (found) return found;
  }
  return null;
}

function notes(b, at) {
  const order = b.toString('latin1', at, at + 2);
  if (order !== 'II' && order !== 'MM') return null;
  const little = order === 'II';
  const n16 = (o) => (o + 2 > b.length ? 0 : little ? b.readUInt16LE(o) : b.readUInt16BE(o));
  const n32 = (o) => (o + 4 > b.length ? 0 : little ? b.readUInt32LE(o) : b.readUInt32BE(o));
  if (n16(at + 2) !== 42) return null;
  /** The entries of one table, as tag → where its value is. */
  const table = (from) => {
    const out = new Map();
    for (let i = 0, n = Math.min(n16(from), 200); i < n; i++) out.set(n16(from + 2 + i * 12), from + 2 + i * 12);
    return out;
  };
  const main = table(at + n32(at + 4));
  const more = main.has(0x8769) ? table(at + n32(main.get(0x8769) + 8)) : new Map();
  for (const entry of [more.get(0x9003), more.get(0x9004), main.get(0x0132)]) {
    if (!entry) continue;
    const from = at + n32(entry + 8);
    const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(b.toString('latin1', from, from + 19));
    if (!m) continue;
    const t = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    if (+m[1] > 1900 && t.getMonth() === m[2] - 1) return t; // a camera without a clock writes zeros
  }
  return null;
}

/** When a photo was taken, otherwise when the file was last changed. */
async function takenAt(file, mtimeMs) {
  if (PHOTO.test(file)) {
    const f = await fs.promises.open(file, 'r').catch(() => null);
    if (f) {
      try {
        const b = Buffer.alloc(FIRST), { bytesRead } = await f.read(b, 0, FIRST, 0);
        const t = readTaken(b.subarray(0, bytesRead));
        if (t) return t;
      } catch {} finally {
        await f.close();
      }
    }
  }
  return new Date(mtimeMs);
}

module.exports = { takenAt, readTaken };

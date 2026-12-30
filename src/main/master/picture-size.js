'use strict';
// How wide and high a picture is, from its first bytes: enough to tell whether an export changed its size.
const fs = require('fs');

async function sizeOf(file) {
  const h = await fs.promises.open(file, 'r').catch(() => null);
  if (!h) return null;
  try {
    const b = Buffer.alloc(65536), { bytesRead: n } = await h.read(b, 0, b.length, 0);
    if (n > 24 && b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    if (n > 10 && b.toString('latin1', 0, 3) === 'GIF') return { w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
    if (n > 26 && b.toString('latin1', 0, 2) === 'BM') return { w: b.readInt32LE(18), h: Math.abs(b.readInt32LE(22)) };
    if (n > 4 && b.readUInt16BE(0) === 0xffd8) {
      for (let i = 2; i + 9 < n;) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
        if (m === 0xff || (m >= 0xd0 && m <= 0xd9)) { i += m === 0xff ? 1 : 2; continue; }
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    await h.close();
  }
}

module.exports = { sizeOf };
